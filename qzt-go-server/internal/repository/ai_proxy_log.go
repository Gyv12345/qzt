package repository

import (
	"context"
	"time"

	"gorm.io/gorm"

	"qzt-go-server/internal/model"
	"qzt-go-server/internal/pkg/dialect"
	"qzt-go-server/pkg/xtime"
)

// ai_proxy_log.go 模型代理调用日志（sys_ai_proxy_log）仓储。
// 写入方是 open 模块的代理 handler/service（每次 /open/v1/ai/chat/completions
// 调用落一条）；查询方是 system 模块的「模型代理日志」管理页。
type AIProxyLogRepo struct {
	BaseRepo[model.SysAIProxyLog]
}

func NewAIProxyLogRepo() *AIProxyLogRepo { return &AIProxyLogRepo{} }

// Create 落一条调用日志。失败由调用方记日志降级，不影响代理响应。
func (r *AIProxyLogRepo) Create(ctx context.Context, m *model.SysAIProxyLog) error {
	return r.BaseRepo.Create(ctx, m)
}

// AIProxySummary 时间范围内的汇总指标。
type AIProxySummary struct {
	Requests         int64 `json:"requests" gorm:"column:requests"`
	ActiveUsers      int64 `json:"active_users" gorm:"column:active_users"`
	ErrorCount       int64 `json:"error_count" gorm:"column:error_count"`
	PromptTokens     int64 `json:"prompt_tokens" gorm:"column:prompt_tokens"`
	CompletionTokens int64 `json:"completion_tokens" gorm:"column:completion_tokens"`
	TotalTokens      int64 `json:"total_tokens" gorm:"column:total_tokens"`
}

// AIProxyUserStat 按员工聚合的用量行。
type AIProxyUserStat struct {
	UserID           uint           `json:"user_id" gorm:"column:user_id"`
	Username         string         `json:"username" gorm:"column:username"`
	Nickname         string         `json:"nickname" gorm:"column:nickname"`
	Requests         int64          `json:"requests" gorm:"column:requests"`
	PromptTokens     int64          `json:"prompt_tokens" gorm:"column:prompt_tokens"`
	CompletionTokens int64          `json:"completion_tokens" gorm:"column:completion_tokens"`
	TotalTokens      int64          `json:"total_tokens" gorm:"column:total_tokens"`
	LastUsedAt       xtime.DateTime `json:"last_used_at" gorm:"column:last_used_at"`
}

// AIProxyDailyStat 按日趋势行。
type AIProxyDailyStat struct {
	Date             string `json:"date" gorm:"column:date"`
	Requests         int64  `json:"requests" gorm:"column:requests"`
	PromptTokens     int64  `json:"prompt_tokens" gorm:"column:prompt_tokens"`
	CompletionTokens int64  `json:"completion_tokens" gorm:"column:completion_tokens"`
	TotalTokens      int64  `json:"total_tokens" gorm:"column:total_tokens"`
}

// AIProxyModelStat 按模型分布行。
type AIProxyModelStat struct {
	Model            string `json:"model" gorm:"column:model"`
	Requests         int64  `json:"requests" gorm:"column:requests"`
	PromptTokens     int64  `json:"prompt_tokens" gorm:"column:prompt_tokens"`
	CompletionTokens int64  `json:"completion_tokens" gorm:"column:completion_tokens"`
	TotalTokens      int64  `json:"total_tokens" gorm:"column:total_tokens"`
}

func withAIProxyTimeRange(db *gorm.DB, start, end time.Time) *gorm.DB {
	if !start.IsZero() {
		db = db.Where("created_at >= ?", start)
	}
	if !end.IsZero() {
		db = db.Where("created_at <= ?", end)
	}
	return db
}

// Summary 时间范围内汇总。
func (r *AIProxyLogRepo) Summary(ctx context.Context, start, end time.Time) (AIProxySummary, error) {
	var row AIProxySummary
	db := withAIProxyTimeRange(DBFrom(ctx).Table("sys_ai_proxy_log"), start, end)
	err := db.Select("COUNT(*) AS requests, " +
		"COUNT(DISTINCT user_id) AS active_users, " +
		"COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END), 0) AS error_count, " +
		"COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens, " +
		"COALESCE(SUM(completion_tokens), 0) AS completion_tokens, " +
		"COALESCE(SUM(total_tokens), 0) AS total_tokens").
		Scan(&row).Error
	return row, err
}

// ByUser 按员工聚合（token 用量降序）。nickname 从 sys_user 实时取，用户已删则为空。
func (r *AIProxyLogRepo) ByUser(ctx context.Context, start, end time.Time) ([]AIProxyUserStat, error) {
	var rows []AIProxyUserStat
	// created_at 必须带表别名：两张表都有 created_at，裸列名会歧义。
	db := withAIProxyTimeRangeAliased(DBFrom(ctx).Table("sys_ai_proxy_log AS l").
		Joins("LEFT JOIN sys_user u ON u.id = l.user_id"), start, end)
	err := db.Select("l.user_id AS user_id, " +
		"COALESCE(MAX(l.username), '') AS username, " +
		"COALESCE(MAX(u.nickname), '') AS nickname, " +
		"COUNT(*) AS requests, " +
		"COALESCE(SUM(l.prompt_tokens), 0) AS prompt_tokens, " +
		"COALESCE(SUM(l.completion_tokens), 0) AS completion_tokens, " +
		"COALESCE(SUM(l.total_tokens), 0) AS total_tokens, " +
		"MAX(l.created_at) AS last_used_at").
		Group("l.user_id").
		Order("total_tokens DESC, requests DESC").
		Scan(&rows).Error
	return rows, err
}

func withAIProxyTimeRangeAliased(db *gorm.DB, start, end time.Time) *gorm.DB {
	if !start.IsZero() {
		db = db.Where("l.created_at >= ?", start)
	}
	if !end.IsZero() {
		db = db.Where("l.created_at <= ?", end)
	}
	return db
}

// Daily 按日趋势（日期升序）。
func (r *AIProxyLogRepo) Daily(ctx context.Context, start, end time.Time) ([]AIProxyDailyStat, error) {
	var rows []AIProxyDailyStat
	dateExpr := dialect.DateFormat("created_at", "%Y-%m-%d")
	db := withAIProxyTimeRange(DBFrom(ctx).Table("sys_ai_proxy_log"), start, end)
	err := db.Select(dateExpr + " AS date, " +
		"COUNT(*) AS requests, " +
		"COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens, " +
		"COALESCE(SUM(completion_tokens), 0) AS completion_tokens, " +
		"COALESCE(SUM(total_tokens), 0) AS total_tokens").
		Group(dateExpr).
		Order("date ASC").
		Scan(&rows).Error
	return rows, err
}

// ByModel 按模型分布（token 降序）。
func (r *AIProxyLogRepo) ByModel(ctx context.Context, start, end time.Time) ([]AIProxyModelStat, error) {
	var rows []AIProxyModelStat
	db := withAIProxyTimeRange(DBFrom(ctx).Table("sys_ai_proxy_log"), start, end)
	err := db.Select("model AS model, " +
		"COUNT(*) AS requests, " +
		"COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens, " +
		"COALESCE(SUM(completion_tokens), 0) AS completion_tokens, " +
		"COALESCE(SUM(total_tokens), 0) AS total_tokens").
		Group("model").
		Order("total_tokens DESC, requests DESC").
		Scan(&rows).Error
	return rows, err
}
