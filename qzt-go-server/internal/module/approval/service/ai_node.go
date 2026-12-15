package service

// ai_node.go AI 审批节点引擎(node_type=AI_APPROVER)。
//
// 到达 AI 节点时调决策模型(百炼 decision-model,systemone 协议):输入业务表单数据
// (复用条件求值的 buildFormData 全量行数据)与节点配置的审批规则,输出校准概率;
// confidence ≥ 阈值且命中 PASS/REJECT 时自动通过/拒绝并留痕,否则按降级策略处理。
// 设计对齐 flowlong 的 FlowAiHandler:置信度阈值 + 三档降级(MANUAL/DEFAULT_PASS/DEFAULT_REJECT)。
//
// 留痕:AI 节点不落 ApprovalTask 行(自动完成无待办语义),审批记录 TaskID=nil、
// Result=AI_PASS/AI_REJECT(降级=AI_FALLBACK),Comment 承载决策依据/置信度/模型/
// 耗时/降级原因;token/耗时另落 sys_llm_usage(feature=ai.approval_decision)。
//
// 全局熔断:sys_config approval.ai_enabled 非 "1" 时,AI 节点一律按 MANUAL 降级转人工。

import (
	"context"
	"encoding/json"
	"fmt"

	apprmodel "qzt-go-server/internal/model/approval"
	"qzt-go-server/internal/pkg/llm"
	"qzt-go-server/internal/pkg/setting"
	"qzt-go-server/pkg/xlogger"
)

// aiNodeConfig AI 节点配置(approval_node_ai.ai_config JSON)。
type aiNodeConfig struct {
	// Rules 审批规则(自然语言,喂给决策模型的评判标准)。
	Rules string `json:"rules"`
	// ConfidenceThreshold 置信度阈值(0-1,缺省 0.8)。
	ConfidenceThreshold float64 `json:"confidence_threshold"`
	// FallbackStrategy 降级策略(MANUAL/DEFAULT_PASS/DEFAULT_REJECT,缺省 MANUAL)。
	FallbackStrategy string `json:"fallback_strategy"`
}

// AIEnabled 审批 AI 全局开关(sys_config approval.ai_enabled,缺省关)。
func AIEnabled(ctx context.Context) bool {
	return setting.Get(ctx, apprmodel.AIEnabledConfigKey) == "1"
}

// loadAINodeConfig 读节点 AI 配置(无配置行/解析失败返回 nil)。
func (s *ApprovalService) loadAINodeConfig(ctx context.Context, nodeID uint) *aiNodeConfig {
	row, err := s.aiRepo.GetByNodeID(ctx, nodeID)
	if err != nil {
		return nil
	}
	cfg := parseAINodeConfig(row.AIConfig)
	if cfg == nil {
		xlogger.ErrorfCtx(ctx, "AI 节点配置解析失败 node=%d", nodeID)
	}
	return cfg
}

// parseAINodeConfig 解析 AI 配置 JSON 并补缺省(阈值越界/降级策略为空);
// 解析失败返回 nil。纯函数,便于单测。
func parseAINodeConfig(raw string) *aiNodeConfig {
	var cfg aiNodeConfig
	if err := json.Unmarshal([]byte(raw), &cfg); err != nil {
		return nil
	}
	if cfg.ConfidenceThreshold <= 0 || cfg.ConfidenceThreshold > 1 {
		cfg.ConfidenceThreshold = apprmodel.AIDefaultConfidence
	}
	if cfg.FallbackStrategy == "" {
		cfg.FallbackStrategy = apprmodel.AIFallbackManual
	}
	return &cfg
}

// runAINode AI 节点执行入口(createNodeTasks 的 AI_APPROVER 分支调用):
// 决策命中 → 自动通过/拒绝;未命中/失败/未启用 → 按降级策略处理。
func (s *ApprovalService) runAINode(ctx context.Context, node *apprmodel.ApprovalNode, instance *apprmodel.ApprovalInstance, operator uint) error {
	cfg := s.loadAINodeConfig(ctx, node.ID)
	if cfg == nil || cfg.Rules == "" {
		return s.aiFallback(ctx, node, instance, apprmodel.AIFallbackManual, "节点未配置 AI 审批规则")
	}
	// 全局开关:关闭时一律转人工(全局熔断,不动流程定义)
	if !AIEnabled(ctx) {
		return s.aiFallback(ctx, node, instance, apprmodel.AIFallbackManual, "AI 审批未启用(全局开关关闭)")
	}
	if !llm.DecisionEnabled() {
		return s.aiFallback(ctx, node, instance, apprmodel.AIFallbackManual, "决策模型未配置")
	}

	// 决策输入:业务表单全量行数据(与条件求值同源);三值题型:
	// PASS 通过 / REJECT 拒绝 / ESCALATE 转人工(模型主动判定该单据超出自动办理范围,
	// 如大额/复杂场景)——行为等同降级 MANUAL,建人工任务。
	formData := s.buildFormData(ctx, instance)

	res, err := llm.Decide(ctx, llm.DecisionRequest{
		State:        formData,
		Instructions: cfg.Rules,
		Choices: map[string]string{
			"PASS":      "符合审批规则,应通过",
			"REJECT":    "不符合审批规则,应拒绝",
			"ESCALATE":  "按规则应转人工复核(如大额/复杂/规则要求人工确认的场景),不自动办理",
		},
		UserID:  instance.SubmitterID,
		Feature: apprmodel.AIDecisionFeature,
	})
	if err != nil {
		// 异常正文可能含供应商响应,只落类型与摘要,业务数据照旧不进日志正文
		xlogger.ErrorfCtx(ctx, "AI 节点决策失败 instance=%d node=%d: %v", instance.ID, node.ID, err)
		return s.aiFallback(ctx, node, instance, cfg.FallbackStrategy, "决策模型调用失败:"+err.Error())
	}
	if res.Confidence < cfg.ConfidenceThreshold {
		reason := fmt.Sprintf("置信度 %.4f 低于阈值 %.2f", res.Confidence, cfg.ConfidenceThreshold)
		return s.aiFallback(ctx, node, instance, cfg.FallbackStrategy, reason)
	}

	switch res.Choice {
	case "PASS":
		return s.aiApprove(ctx, node, instance, operator, cfg, res)
	case "REJECT":
		return s.aiReject(ctx, node, instance, cfg, res)
	case "ESCALATE":
		round := s.getNodeRound(ctx, instance.ID, node.ID)
		s.saveAIRecord(ctx, instance.ID, node.ID, round, apprmodel.RecordAIEscalate, aiComment(res))
		xlogger.InfofCtx(ctx, "AI 审批转人工 instance=%d node=%d(%s) confidence=%.4f", instance.ID, node.ID, node.Name, res.Confidence)
		// ESCALATE 固定走 MANUAL(转人工),不采纳节点降级策略——模型已明确要求人工
		return s.aiFallback(ctx, node, instance, apprmodel.AIFallbackManual, "AI 判断该单据应转人工复核("+aiComment(res)+")")
	default:
		return s.aiFallback(ctx, node, instance, cfg.FallbackStrategy, "决策结果不在候选集: "+res.Choice)
	}
}

// aiComment 组装 AI 审批记录 comment(审计摘要:决策/置信度/模型/耗时)。
func aiComment(res llm.DecisionResult) string {
	return fmt.Sprintf("AI 审批:置信度 %.2f%%,模型 %s,耗时 %dms", res.Confidence*100, res.Model, res.LatencyMs)
}

// aiApprove AI 决策通过:写 AI_PASS 记录(仿 autoPassNode 不落任务行)并推进到下一节点。
func (s *ApprovalService) aiApprove(ctx context.Context, node *apprmodel.ApprovalNode, instance *apprmodel.ApprovalInstance, operator uint, cfg *aiNodeConfig, res llm.DecisionResult) error {
	round := s.getNodeRound(ctx, instance.ID, node.ID)
	s.saveAIRecord(ctx, instance.ID, node.ID, round, apprmodel.RecordAIApprove, aiComment(res))
	xlogger.InfofCtx(ctx, "AI 审批通过 instance=%d node=%d(%s) confidence=%.4f", instance.ID, node.ID, node.Name, res.Confidence)
	return s.onTaskApproved(ctx, &apprmodel.ApprovalTask{
		InstanceID: instance.ID, NodeID: node.ID, NodeRound: round,
	}, operator)
}

// aiReject AI 决策拒绝:写 AI_REJECT 记录并驳回实例(正常终态,提交事务)。
func (s *ApprovalService) aiReject(ctx context.Context, node *apprmodel.ApprovalNode, instance *apprmodel.ApprovalInstance, cfg *aiNodeConfig, res llm.DecisionResult) error {
	round := s.getNodeRound(ctx, instance.ID, node.ID)
	s.saveAIRecord(ctx, instance.ID, node.ID, round, apprmodel.RecordAIReject, aiComment(res))
	xlogger.InfofCtx(ctx, "AI 审批拒绝 instance=%d node=%d(%s) confidence=%.4f", instance.ID, node.ID, node.Name, res.Confidence)
	return s.failInstance(ctx, instance, "AI 审批节点「"+node.Name+"」决策为拒绝("+aiComment(res)+")")
}

// aiFallback 降级处理:先留 AI_FALLBACK 审计记录,再按策略执行。
//   - MANUAL: 按节点审批人配置建任务(未配走空审批人兜底,含 fail-fast 自动驳回)
//   - DEFAULT_PASS: 自动通过
//   - DEFAULT_REJECT: 自动驳回
func (s *ApprovalService) aiFallback(ctx context.Context, node *apprmodel.ApprovalNode, instance *apprmodel.ApprovalInstance, strategy, reason string) error {
	round := s.getNodeRound(ctx, instance.ID, node.ID)
	strategyLabel := map[string]string{
		apprmodel.AIFallbackManual:        "转人工",
		apprmodel.AIFallbackDefaultPass:   "默认通过",
		apprmodel.AIFallbackDefaultReject: "默认拒绝",
	}[strategy]
	if strategyLabel == "" {
		strategyLabel = strategy
	}
	s.saveAIRecord(ctx, instance.ID, node.ID, round, "AI_FALLBACK",
		fmt.Sprintf("AI 审批降级(%s)|原因:%s", strategyLabel, reason))
	xlogger.InfofCtx(ctx, "AI 节点降级 instance=%d node=%d strategy=%s reason=%s", instance.ID, node.ID, strategy, reason)

	switch strategy {
	case apprmodel.AIFallbackDefaultPass:
		return s.autoPassNode(ctx, node, instance, apprmodel.AIApproverUserID)
	case apprmodel.AIFallbackDefaultReject:
		return s.failInstance(ctx, instance, "AI 审批节点「"+node.Name+"」按降级策略默认拒绝(原因:"+reason+")")
	default:
		// MANUAL(及未知值):转人工
		approverIDs, err := s.resolveApprovers(ctx, node, instance.SubmitterID)
		if err != nil {
			return err
		}
		if len(approverIDs) == 0 {
			return s.handleEmptyApprover(ctx, node, instance, apprmodel.AIApproverUserID)
		}
		return s.createTasks(ctx, node, instance, approverIDs)
	}
}

// saveAIRecord 写 AI 节点审批记录(不落任务行,TaskID=nil;AI_PASS/AI_REJECT/AI_FALLBACK)。
func (s *ApprovalService) saveAIRecord(ctx context.Context, instanceID, nodeID uint, nodeRound int, result, comment string) {
	record := &apprmodel.ApprovalRecord{
		InstanceID: instanceID,
		TaskID:     nil,
		NodeID:     nodeID,
		NodeRound:  nodeRound,
		Result:     result,
		Comment:    comment,
	}
	if err := s.recordRepo.Create(ctx, record); err != nil {
		xlogger.ErrorfCtx(ctx, "写 AI 审批记录失败 instance=%d node=%d: %v", instanceID, nodeID, err)
	}
}
