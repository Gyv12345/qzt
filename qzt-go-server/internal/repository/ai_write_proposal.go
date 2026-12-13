package repository

import (
	"context"
	"time"

	"qzt-go-server/internal/model/ai"
)

// AIWriteProposalRepo AI 悬浮球写操作提案 repository。
// 状态迁移全部走 CAS(WHERE status='pending'),保证提案只会被执行/拒绝一次。
type AIWriteProposalRepo struct {
	BaseRepo[ai.AiWriteProposal]
}

func NewAIWriteProposalRepo() *AIWriteProposalRepo { return &AIWriteProposalRepo{} }

// ClaimPending CAS 获得执行权:仅 pending 且未占用(decided_at IS NULL)且未过期
// (created_at ≥ now-ttl)时把 decided_at 置为当前时间作为占用标记——第一笔 UPDATE
// 成功者获得执行权,并发双击/已决定/已过期的提案 CAS 落空(返回 false)。状态仍保持
// pending,执行结束后由 FinishExecuted/FinishFailed 落终态。
func (r *AIWriteProposalRepo) ClaimPending(ctx context.Context, id, userID uint, ttl time.Duration) (bool, error) {
	deadline := time.Now().Add(-ttl)
	res := DBFrom(ctx).Model(&ai.AiWriteProposal{}).
		Where("id = ? AND user_id = ? AND status = ? AND decided_at IS NULL AND created_at >= ?",
			id, userID, ai.WriteProposalStatusPending, deadline).
		Update("decided_at", time.Now())
	return res.RowsAffected == 1, res.Error
}

// FinishExecuted 执行成功落终态(executed + 结果摘要)。
func (r *AIWriteProposalRepo) FinishExecuted(ctx context.Context, id uint, resultSummary string) error {
	return DBFrom(ctx).Model(&ai.AiWriteProposal{}).
		Where("id = ? AND status = ?", id, ai.WriteProposalStatusPending).
		Updates(map[string]any{
			"status":         ai.WriteProposalStatusExecuted,
			"result_summary": resultSummary,
			"executed_at":    time.Now(),
		}).Error
}

// FinishFailed 执行失败落终态(failed + 错误摘要)。
func (r *AIWriteProposalRepo) FinishFailed(ctx context.Context, id uint, resultSummary string) error {
	return DBFrom(ctx).Model(&ai.AiWriteProposal{}).
		Where("id = ? AND status = ?", id, ai.WriteProposalStatusPending).
		Updates(map[string]any{
			"status":         ai.WriteProposalStatusFailed,
			"result_summary": resultSummary,
			"executed_at":    time.Now(),
		}).Error
}

// RejectPending CAS 拒绝:仅 pending → rejected;返回 false 表示已不是待批准态。
func (r *AIWriteProposalRepo) RejectPending(ctx context.Context, id, userID uint) (bool, error) {
	res := DBFrom(ctx).Model(&ai.AiWriteProposal{}).
		Where("id = ? AND user_id = ? AND status = ?", id, userID, ai.WriteProposalStatusPending).
		Updates(map[string]any{
			"status":     ai.WriteProposalStatusRejected,
			"decided_at": time.Now(),
		})
	return res.RowsAffected == 1, res.Error
}
