package scrm

import (
	"context"

	"qzt-go-server/internal/model/scrm"
	"qzt-go-server/internal/repository"
)

// call.go 通话记录 repository。

type CallRecordRepo struct {
	repository.BaseRepo[scrm.ScrmCallRecord]
}

func NewCallRecordRepo() *CallRecordRepo { return &CallRecordRepo{} }

// CountByNoPrefix 统计 call_no LIKE 前缀% 的记录数(numbergen CALL 规则用)。
func (r *CallRecordRepo) CountByNoPrefix(ctx context.Context, prefix string) (int64, error) {
	var n int64
	err := repository.DBFrom(ctx).Unscoped().Model(&scrm.ScrmCallRecord{}).
		Where("call_no LIKE ?", prefix+"%").
		Where("call_no != ''").
		Count(&n).Error
	return n, err
}

// GetByProviderCallID 按供应商通话ID查记录(话单回调对账)。
func (r *CallRecordRepo) GetByProviderCallID(ctx context.Context, callID string) (*scrm.ScrmCallRecord, error) {
	return r.GetOne(ctx, &repository.QueryOptions{
		Where: map[string]any{"provider_call_id": callID},
	})
}
