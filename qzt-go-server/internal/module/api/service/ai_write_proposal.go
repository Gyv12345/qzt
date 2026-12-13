package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	aimodel "qzt-go-server/internal/model/ai"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xlogger"
)

// ai_write_proposal.go AI 悬浮球写操作提案 service。
// 工具循环拦截写调用(ai_chat_tools.go)时调 createWriteProposal 落 pending 提案;
// 用户在悬浮球确认卡上点「批准」走 ExecuteProposal(CAS 占用执行权→按提案从库中
// 取工具名+参数以发起人身份重走 MCP 直调,不信任前端回传参数),点「拒绝」走
// RejectProposal。execute 惰性校验 15 分钟过期(不挂后台 job)。

const (
	// aiWriteProposalTTL 提案有效期:创建超过该时长的 pending 提案执行时视为过期
	// (业务数据可能已变化,须重新发起)。惰性判定,不挂后台 job。
	aiWriteProposalTTL = 15 * time.Minute

	// aiWriteProposalResultMax 提案执行结果摘要落库截断长度(字节)。
	aiWriteProposalResultMax = 500
)

// AIWriteProposalView 随对话响应返回给前端的提案视图(确认卡渲染数据)。
type AIWriteProposalView struct {
	ID   uint   `json:"id"`
	Tool string `json:"tool"`
	// 工具中文名(注册时的 Description,如「更新CRM客户信息」;确认卡主标题展示)
	Description string `json:"description"`
	// 完整入参 JSON 字符串(前端逐行人话展示)
	Args string `json:"args"`
	// 创建时的固定状态,恒为 pending(执行/拒绝后的状态流转由前端本地维护+接口结果驱动)
	Status string `json:"status"`
}

// ErrAIProposalNotFound 提案不存在或不属于当前用户。
var ErrAIProposalNotFound = errors.New("提案不存在")

// ErrAIProposalNotPending 提案已处理(批准/拒绝/过期),不能重复操作。
var ErrAIProposalNotPending = errors.New("提案已处理,不能重复操作")

// ErrAIProposalExpired 提案已超过有效期,请重新发起。
var ErrAIProposalExpired = errors.New("提案已超过 15 分钟有效期,请让 AI 重新发起")

// createWriteProposal 创建一条 pending 写提案并返回提案 ID 与前端视图。
func createWriteProposal(ctx context.Context, userID uint, tool, argsJSON string) (*AIWriteProposalView, error) {
	rec := &aimodel.AiWriteProposal{
		UserID:   userID,
		Tool:     tool,
		ArgsJSON: argsJSON,
		Status:   aimodel.WriteProposalStatusPending,
	}
	if err := repository.NewAIWriteProposalRepo().Create(ctx, rec); err != nil {
		xlogger.ErrorfCtx(ctx, "ai: 写提案创建失败 user=%d tool=%s err=%v", userID, tool, err)
		return nil, err
	}
	xlogger.InfofCtx(ctx, "ai: 写提案已创建 user=%d tool=%s proposal=%d", userID, tool, rec.ID)
	desc := ""
	if chatToolDescription != nil {
		desc = chatToolDescription(tool)
	}
	return &AIWriteProposalView{ID: rec.ID, Tool: tool, Description: desc, Args: argsJSON, Status: aimodel.WriteProposalStatusPending}, nil
}

// ExecuteProposal 执行一条待批准提案:归属校验 → CAS 占用执行权(防双击/过期) →
// 按提案从库中取工具名+参数,以发起人身份重走 MCP 直调(权限/数据范围全继承) →
// 落终态与审计。返回工具执行结果文本(供前端追加进对话续聊)。
func ExecuteProposal(ctx context.Context, userID uint, proposalID uint) (string, error) {
	repo := repository.NewAIWriteProposalRepo()
	rec, err := repo.GetByID(ctx, proposalID)
	if err != nil || rec == nil || rec.UserID != userID {
		return "", ErrAIProposalNotFound
	}
	if rec.Status != aimodel.WriteProposalStatusPending {
		return "", ErrAIProposalNotPending
	}
	// 惰性过期判定(claim 的 WHERE 同时兜底,这里先给出可读错误文案)。
	if time.Since(rec.CreatedAt.Time()) > aiWriteProposalTTL {
		return "", ErrAIProposalExpired
	}

	// CAS 占用执行权:仅 pending 且未占用/未过期时成功,并发双击只有一笔通过。
	ok, err := repo.ClaimPending(ctx, proposalID, userID, aiWriteProposalTTL)
	if err != nil {
		return "", err
	}
	if !ok {
		return "", ErrAIProposalNotPending
	}

	start := time.Now()
	result, invokeErr := chatToolInvoker(ctx, userID, rec.Tool, rec.ArgsJSON)
	ms := time.Since(start).Milliseconds()

	if invokeErr != nil {
		summary := aiTruncate(fmt.Sprintf("执行失败: %v", invokeErr), aiWriteProposalResultMax)
		if ferr := repo.FinishFailed(ctx, proposalID, summary); ferr != nil {
			xlogger.ErrorfCtx(ctx, "ai: 提案落失败终态错误 proposal=%d err=%v", proposalID, ferr)
		}
		logToolCallAudit(ctx, userID, rec.Tool, rec.ArgsJSON, summary, false, ms)
		xlogger.InfofCtx(ctx, "ai: 提案执行失败 user=%d proposal=%d tool=%s ms=%d err=%v", userID, proposalID, rec.Tool, ms, invokeErr)
		return "", invokeErr
	}

	summary := aiTruncate(result, aiWriteProposalResultMax)
	if ferr := repo.FinishExecuted(ctx, proposalID, summary); ferr != nil {
		xlogger.ErrorfCtx(ctx, "ai: 提案落成功终态错误 proposal=%d err=%v", proposalID, ferr)
	}
	logToolCallAudit(ctx, userID, rec.Tool, rec.ArgsJSON, summary, true, ms)
	xlogger.InfofCtx(ctx, "ai: 提案执行成功 user=%d proposal=%d tool=%s ms=%d", userID, proposalID, rec.Tool, ms)
	return result, nil
}

// RejectProposal 拒绝一条待批准提案(仅提案本人可操作;CAS 保证只拒绝一次)。
func RejectProposal(ctx context.Context, userID uint, proposalID uint) error {
	ok, err := repository.NewAIWriteProposalRepo().RejectPending(ctx, proposalID, userID)
	if err != nil {
		return err
	}
	if !ok {
		return ErrAIProposalNotPending
	}
	xlogger.InfofCtx(ctx, "ai: 提案已拒绝 user=%d proposal=%d", userID, proposalID)
	return nil
}
