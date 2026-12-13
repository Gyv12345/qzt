package service

import (
	"context"

	entsvc "qzt-go-server/internal/module/enterprise/service"
	"qzt-go-server/pkg/xlogger"
)

// job.go SCRM 定时任务注册。bean_class 见 docs/sql/scrm.sql 的 sys_job 种子。

// scrmExternalContactSyncJob 企微外部联系人每日同步。
type scrmExternalContactSyncJob struct{}

func (h *scrmExternalContactSyncJob) Execute(ctx context.Context) error {
	res, err := NewSyncService().Sync(ctx)
	if err != nil {
		// 未配置(没填 WECOM_EXTERNAL_SECRET)是常态,记 info 即可不污染告警
		xlogger.InfofCtx(ctx, "SCRM 外部联系人同步未执行: %v", err)
		return err
	}
	xlogger.InfofCtx(ctx, "SCRM 外部联系人同步完成: 成员=%d 客户=%d upsert=%d 自动绑定=%d 非致命错误=%d",
		res.FollowUsers, res.ExternalCnt, res.Upserted, res.AutoBound, len(res.Errors))
	return nil
}

func init() {
	entsvc.RegisterJobHandler("scrm.external_contact.sync", &scrmExternalContactSyncJob{})
}
