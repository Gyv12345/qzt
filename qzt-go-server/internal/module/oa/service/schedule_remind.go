package service

// schedule_remind.go OA 日程提醒 job(oa.schedule.remind,每分钟扫描)。
// 此前 RemindType 只存不推(半成品)——日程建了提醒却从不会推送。本 job 补齐:
// 扫描「已设提醒、未提醒过、开始时间落入提醒窗口」的日程,notify 双发(站内信+企微)。
// 档位差值:MIN5/MIN15/MIN30/HOUR1/DAY1;NONE 不提醒。
// 防重复:RemindedAt 标记(提醒过一次即置位,日程改期自动获得新一轮提醒)。

import (
	"context"
	"fmt"
	"time"

	oamodel "qzt-go-server/internal/model/oa"
	"qzt-go-server/internal/pkg/notify"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xlogger"

	entsvc "qzt-go-server/internal/module/enterprise/service"
)

// remindLeadMinutes 档位 → 提前量(分钟)。
var remindLeadMinutes = map[string]int{
	"MIN5": 5, "MIN15": 15, "MIN30": 30, "HOUR1": 60, "DAY1": 1440,
}

// scheduleRemindJob 日程提醒任务。
type scheduleRemindJob struct{}

func (h *scheduleRemindJob) Execute(ctx context.Context) error {
	now := time.Now()
	repo := repository.DBFrom(ctx)

	// 扫描:PENDING、设了提醒、未提醒过、开始时间在窗口内(提前量以内且未过期)
	var schedules []oamodel.OaSchedule
	if err := repo.Where("`status` = 'PENDING' AND `remind_type` != 'NONE' AND `reminded_at` = 0").
		Where("`start_time` > ? AND `start_time` <= ?", now, now.Add(24*time.Hour)).
		Find(&schedules).Error; err != nil {
		return fmt.Errorf("查询待提醒日程: %w", err)
	}

	sent := 0
	for i := range schedules {
		sch := &schedules[i]
		lead, ok := remindLeadMinutes[sch.RemindType]
		if !ok {
			continue
		}
		remindAt := sch.StartTime.Time().Add(-time.Duration(lead) * time.Minute)
		if now.Before(remindAt) || now.After(sch.StartTime.Time()) {
			continue // 还没到提醒时刻,或日程已开始(过期不补发)
		}
		content := fmt.Sprintf("%s 即将开始(%s,提前%s):%s",
			sch.Title, sch.StartTime.Time().Format("15:04"), remindTypeName(sch.RemindType), sch.Location)
		// 站内信落库(notify.Dispatch 只发 SSE+外部通道,不落库——双发补齐,同 crm.SetMessageClient 口径)
		if err := NewMessageService().SendSystemMessageWithPath(ctx, sch.CreatorID,
			"⏰ 日程提醒:"+truncateTitle(sch.Title, 40), content, "/oa/schedule"); err != nil {
			xlogger.ErrorfCtx(ctx, "日程 %d 站内信失败: %v", sch.ID, err)
		}
		// SSE 实时+外部 IM(企微等,按 notify.external_channel 路由)
		notify.Dispatch(ctx, sch.CreatorID, "⏰ 日程提醒:"+truncateTitle(sch.Title, 40), content, "/oa/schedule")
		if err := repo.Model(sch).Update("reminded_at", now.Unix()).Error; err != nil {
			xlogger.ErrorfCtx(ctx, "日程 %d 提醒标记失败: %v", sch.ID, err)
			continue
		}
		sent++
	}
	if sent > 0 {
		xlogger.InfofCtx(ctx, "日程提醒:本次推送 %d 条", sent)
	}
	return nil
}

// truncateTitle 按 rune 截断标题(通知标题限长)。
func truncateTitle(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n]) + "…"
}

// remindTypeName 档位中文名。
func remindTypeName(t string) string {
	switch t {
	case "MIN5":
		return "5分钟前"
	case "MIN15":
		return "15分钟前"
	case "MIN30":
		return "30分钟前"
	case "HOUR1":
		return "1小时前"
	case "DAY1":
		return "1天前"
	}
	return t
}

func init() {
	entsvc.RegisterJobHandler("oa.schedule.remind", &scheduleRemindJob{})
}
