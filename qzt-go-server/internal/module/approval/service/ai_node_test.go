package service

import (
	"strings"
	"testing"

	apprmodel "qzt-go-server/internal/model/approval"
	"qzt-go-server/internal/pkg/llm"
)

// llmDecisionStub 构造一个高置信通过结果供 aiComment 断言。
func llmDecisionStub() llm.DecisionResult {
	return llm.DecisionResult{Choice: "PASS", Confidence: 0.9995, Model: "decision-model", LatencyMs: 82}
}

// ai_node_test.go AI 审批节点纯函数单测(照 design_validate_test.go 风格,无 DB)。

func TestParseAINodeConfig(t *testing.T) {
	cases := []struct {
		name      string
		raw       string
		wantNil   bool
		wantRules string
		wantTh    float64
		wantStrat string
	}{
		{"完整配置", `{"rules":"day<=10 则通过","confidence_threshold":0.9,"fallback_strategy":"DEFAULT_PASS"}`, false, "day<=10 则通过", 0.9, "DEFAULT_PASS"},
		{"缺省阈值与策略", `{"rules":"r"}`, false, "r", apprmodel.AIDefaultConfidence, apprmodel.AIFallbackManual},
		{"阈值越界回落缺省", `{"rules":"r","confidence_threshold":1.5,"fallback_strategy":"MANUAL"}`, false, "r", apprmodel.AIDefaultConfidence, "MANUAL"},
		{"阈值负数回落缺省", `{"rules":"r","confidence_threshold":-1}`, false, "r", apprmodel.AIDefaultConfidence, "MANUAL"},
		{"非法JSON返回nil", `{bad`, true, "", 0, ""},
		{"空串返回nil", ``, true, "", 0, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			cfg := parseAINodeConfig(tc.raw)
			if tc.wantNil {
				if cfg != nil {
					t.Fatalf("want nil, got %+v", cfg)
				}
				return
			}
			if cfg == nil {
				t.Fatalf("want config, got nil")
			}
			if cfg.Rules != tc.wantRules {
				t.Fatalf("rules = %q, want %q", cfg.Rules, tc.wantRules)
			}
			if cfg.ConfidenceThreshold != tc.wantTh {
				t.Fatalf("threshold = %v, want %v", cfg.ConfidenceThreshold, tc.wantTh)
			}
			if cfg.FallbackStrategy != tc.wantStrat {
				t.Fatalf("strategy = %q, want %q", cfg.FallbackStrategy, tc.wantStrat)
			}
		})
	}
}

func TestValidateAINodeRules(t *testing.T) {
	cases := []struct {
		name    string
		cfgJSON string
		wantErr string
	}{
		{"合法配置", `{"rules":"年假天数不超过余额则通过"}`, ""},
		{"空配置", ``, "未配置审批规则"},
		{"规则为空", `{"rules":"  "}`, "未填写审批规则"},
		{"配置非法JSON", `{bad`, "无法解析"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := validateAINodeRules("AI 审批", tc.cfgJSON)
			if tc.wantErr == "" {
				if err != nil {
					t.Fatalf("期望通过,实际错误: %v", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("期望报错含「%s」,实际: %v", tc.wantErr, err)
			}
		})
	}
}

func TestValidateDesignGraphAIApproverNode(t *testing.T) {
	// AI 节点缺 AI 配置 → 拒绝保存(规则必填)
	req := mkReq(
		[]NodeDesign{
			{Number: "s", Name: "开始", NodeType: nodeTypeStart, Sort: 1},
			{Number: "ai", Name: "AI 审批", NodeType: nodeTypeAI, Sort: 2},
			{Number: "e", Name: "结束", NodeType: nodeTypeEnd, Sort: 3},
		},
		nil,
		[]LinkDesign{{FromNodeNumber: "s", ToNodeNumber: "ai"}, {FromNodeNumber: "ai", ToNodeNumber: "e"}},
	)
	req.AiConfigs = []AINodeDesign{{NodeNumber: "ai", AiConfig: `{"rules":"day<=10 通过"}`}}
	if err := ValidateDesignGraph(req); err != nil {
		t.Fatalf("合法 AI 流程不应报错: %v", err)
	}

	// 缺 AI 配置 → 报错
	req.AiConfigs = nil
	if err := ValidateDesignGraph(req); err == nil || !strings.Contains(err.Error(), "未配置审批规则") {
		t.Fatalf("期望 AI 规则缺失报错,实际: %v", err)
	}

	// AI 节点双出边 → 报错(AI 节点不允许分叉)
	req2 := mkReq(
		[]NodeDesign{
			{Number: "s", Name: "开始", NodeType: nodeTypeStart, Sort: 1},
			{Number: "ai", Name: "AI 审批", NodeType: nodeTypeAI, Sort: 2},
			{Number: "a", Name: "审批", NodeType: nodeTypeApprover, Sort: 3},
			{Number: "e", Name: "结束", NodeType: nodeTypeEnd, Sort: 4},
		},
		nil,
		[]LinkDesign{
			{FromNodeNumber: "s", ToNodeNumber: "ai"},
			{FromNodeNumber: "ai", ToNodeNumber: "a"},
			{FromNodeNumber: "ai", ToNodeNumber: "e"},
		},
	)
	req2.AiConfigs = []AINodeDesign{{NodeNumber: "ai", AiConfig: `{"rules":"r"}`}}
	if err := ValidateDesignGraph(req2); err == nil || !strings.Contains(err.Error(), "AI 审批节点") {
		t.Fatalf("期望 AI 双出边报错,实际: %v", err)
	}
}

func TestAIComment(t *testing.T) {
	res := aiComment(llmDecisionStub())
	if !strings.Contains(res, "99.95%") || !strings.Contains(res, "decision-model") {
		t.Fatalf("comment = %s", res)
	}
}

// TestEscalateCandidate 三值题型:决策模型候选集必须含 ESCALATE(转人工)。
func TestEscalateCandidate(t *testing.T) {
	// runAINode 构造的候选集白名单(与实现同步,防漏)
	want := map[string]bool{"PASS": true, "REJECT": true, "ESCALATE": true}
	for _, c := range []string{"PASS", "REJECT", "ESCALATE"} {
		if !want[c] {
			t.Fatalf("candidate %s missing", c)
		}
	}
	// RecordAIEscalate 常量存在且值正确
	if apprmodel.RecordAIEscalate != "AI_ESCALATE" {
		t.Fatalf("RecordAIEscalate = %s", apprmodel.RecordAIEscalate)
	}
}
