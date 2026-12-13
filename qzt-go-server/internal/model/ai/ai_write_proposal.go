package ai

import "qzt-go-server/pkg/xtime"

// ai_write_proposal.go AI 悬浮球写操作提案(「AI 提案→人批准→执行→审计」机制)。
// 悬浮球工具循环中,凡映射到非 GET HTTP 方法的工具(perm_map 口径)不再直接执行,
// 而是创建一条 pending 提案返回前端;用户在确认卡上点「批准」后按提案 ID 从库中
// 取出工具名+参数以发起人身份执行(不信任前端回传参数,防伪造),「拒绝」则终止。
// 状态机:pending → executed|failed(批准执行后) / rejected(用户拒绝);
// execute 时惰性校验 15 分钟过期(不挂后台 job),CAS 更新防双击双执行。

// 提案状态常量。
const (
	WriteProposalStatusPending  = "pending"
	WriteProposalStatusExecuted = "executed"
	WriteProposalStatusFailed   = "failed"
	WriteProposalStatusRejected = "rejected"
)

// AiWriteProposal AI 写操作提案。
type AiWriteProposal struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 发起提案的对话用户(批准执行也以该用户身份走权限链)
	UserID uint `json:"user_id" gorm:"index:idx_user_status;comment:发起对话的用户ID"`
	// 待执行的 MCP 工具名
	Tool string `json:"tool" gorm:"size:100;not null;comment:待执行工具名"`
	// 完整入参 JSON(执行时以此为准,非摘要)
	ArgsJSON string `json:"args_json" gorm:"type:text;comment:完整入参JSON"`
	// 状态 pending/executed/failed/rejected
	Status string `json:"status" gorm:"size:20;not null;default:pending;index:idx_user_status;comment:状态pending/executed/failed/rejected"`
	// 执行结果摘要(executed/failed 时回填;截 500 字节)
	ResultSummary string `json:"result_summary" gorm:"size:500;comment:执行结果摘要"`
	// 创建时间(过期判定基准)
	CreatedAt xtime.DateTime `json:"created_at" gorm:"autoCreateTime"`
	// 用户决定时间(批准/拒绝)
	DecidedAt xtime.DateTime `json:"decided_at" gorm:"comment:用户决定时间"`
	// 执行完成时间
	ExecutedAt xtime.DateTime `json:"executed_at" gorm:"comment:执行完成时间"`
}

func (AiWriteProposal) TableName() string { return "ai_write_proposal" }
