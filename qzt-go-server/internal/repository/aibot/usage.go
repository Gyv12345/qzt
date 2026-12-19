package aibot

import (
	"context"
	"time"

	"qzt-go-server/internal/repository"
)

// usage.go 查 sys_llm_usage 中 aibot 的当日用量(预算控制依据;复用既有 llm 记账表,不建新表)。

type UsageRepo struct {
	repository.BaseRepo[struct{}]
}

func NewUsageRepo() *UsageRepo { return &UsageRepo{} }

// TodayByFeature 按功能前缀汇总当日(本地时区)prompt/completion tokens。
// feature 匹配语义:完全相等或以 "feature." 开头(如 aibot 覆盖 aibot.chat/aibot.analyze)。
// 时间条件用半开区间而不是 DATE(created_at)=?:后者让 created_at 索引失效,每次都全表扫。
func (r *UsageRepo) TodayByFeature(ctx context.Context, featurePrefix string, prompt, completion *int64) error {
	now := time.Now()
	dayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	var row struct {
		P int64
		C int64
	}
	err := repoDB(ctx).Raw(`SELECT COALESCE(SUM(prompt_tokens),0) AS p, COALESCE(SUM(completion_tokens),0) AS c
		FROM sys_llm_usage
		WHERE created_at >= ? AND created_at < ? AND (feature = ? OR feature LIKE ?)`,
		dayStart, dayStart.AddDate(0, 0, 1), featurePrefix, featurePrefix+".%").Scan(&row).Error
	if err != nil {
		return err
	}
	*prompt, *completion = row.P, row.C
	return nil
}
