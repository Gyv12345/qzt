package scrm

import (
	"context"

	"qzt-go-server/internal/model/scrm"
	"qzt-go-server/internal/repository"
)

// external.go 企微外部联系人镜像 repository。

type ExternalContactRepo struct {
	repository.BaseRepo[scrm.ScrmExternalContact]
}

func NewExternalContactRepo() *ExternalContactRepo { return &ExternalContactRepo{} }

// GetByExternalUserID 按企微外部联系人ID取镜像行(软删过滤)。
func (r *ExternalContactRepo) GetByExternalUserID(ctx context.Context, externalUserID string) (*scrm.ScrmExternalContact, error) {
	return r.GetOne(ctx, &repository.QueryOptions{
		Where: map[string]any{"external_userid": externalUserID},
	})
}

// ListByBindStatus 按绑定状态列全部(自动绑定重跑用,数量小不分页)。
func (r *ExternalContactRepo) ListByBindStatus(ctx context.Context, bindStatus int8) ([]scrm.ScrmExternalContact, error) {
	return r.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"bind_status": bindStatus},
	})
}

// AllRemarkPhones 全部未绑定行的备注手机号 → external_userid 映射(反向触发撞库用)。
func (r *ExternalContactRepo) ListUnclaimed(ctx context.Context) ([]scrm.ScrmExternalContact, error) {
	return r.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"bind_status": scrm.BindUnbound},
	})
}
