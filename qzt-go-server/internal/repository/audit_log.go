package repository

import (
	"context"
	"time"

	"qzt-go-server/internal/model"
)

// AuditLogRepo 行为审计表(sys_audit_log)仓储。
// List/PageList/Create come from BaseRepo;时间范围与详情关键词用 QueryOptions.Conds 表达。
type AuditLogRepo struct {
	BaseRepo[model.SysAuditLog]
}

func NewAuditLogRepo() *AuditLogRepo {
	return &AuditLogRepo{}
}

// CleanupByDays 硬删除 N 天前的审计记录(Unscoped,跳过软删除)。
func (r *AuditLogRepo) CleanupByDays(ctx context.Context, days int) error {
	cutoff := time.Now().AddDate(0, 0, -days)
	return dbFrom(ctx).Unscoped().Where("created_at < ?", cutoff).Delete(&model.SysAuditLog{}).Error
}
