package service

import (
	"context"

	entsvc "qzt-go-server/internal/module/enterprise/service"
	entrepo "qzt-go-server/internal/repository/enterprise"
	"qzt-go-server/pkg/xlogger"
)

// joblog_cleanup_job.go 任务执行日志保留期清理定时任务(bean_class=sys.joblog.cleanup)。
//
// 背景:job24(Webhook投递)/job26(官网CMS到点推送)每分钟各落一行 sys_job_log,
// 10 天即 ~2.7 万行、为全库最大表,此前无任何清理机制。本任务每日 03:40
// 硬删 14 天前的执行日志(成功失败一视同仁)。sys_job 种子见 docs/sql/db_cleanup_20261203.sql。

// jobLogRetentionDays 任务日志保留天数。
const jobLogRetentionDays = 14

type jobLogCleanupJob struct{}

// Execute 删除保留期之前的任务执行日志(硬删)。
func (j *jobLogCleanupJob) Execute(ctx context.Context) error {
	n, err := entrepo.NewJobLogRepo().DeleteOlderThan(ctx, jobLogRetentionDays)
	if err != nil {
		return err
	}
	if n > 0 {
		xlogger.InfofCtx(ctx, "任务日志清理完成:删除 %d 条 %d 天前的 sys_job_log", n, jobLogRetentionDays)
	}
	return nil
}

func init() {
	// 注册到 enterprise JobHandlerRegistry,sys_job.bean_class=sys.joblog.cleanup
	// (cron 种子见 docs/sql/db_cleanup_20261203.sql,每日 03:40,错开 03:00 每周重置与 03:30 webhook 清理)。
	entsvc.RegisterJobHandler("sys.joblog.cleanup", &jobLogCleanupJob{})
}
