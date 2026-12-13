package service

import (
	"context"
	"fmt"
	"regexp"
	"time"

	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/pkg/notify"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xlogger"
)
// ai_lead.go AI 悬浮球留资(demo 演示访客留电话 → crm_lead 入公海 + 企微推超管)。
// 登录态接口:公开演示模式的访客在 AI 球留资卡提交手机号,直接落线索池,
// 通知标题含「演示环境留资」命中企微豁免名单(notify.go isOfficialLeadNotice),
// demo.mode=1 下仍真实送达——这是公开演示漏斗的真实获客通道,非业务写操作。

var phoneRe = regexp.MustCompile(`^1\d{10}$`)

// aiLeadRatePerMinute 单用户每分钟留资提交上限。
const aiLeadRatePerMinute = 3

// AILeadRequest AI 球留资请求。
type AILeadRequest struct {
	// 手机号(必填,11 位大陆手机号)
	Phone string `json:"phone" binding:"required"`
	// 称呼(选填,缺省「演示访客」)
	Name string `json:"name" binding:"max=50"`
	// 备注需求(选填)
	Message string `json:"message" binding:"max=500"`
}

// AILead 提交一条演示环境留资:手机号校验 + 全局查重(已有未删线索手机号命中即拒)
// → 建 crm_lead 入默认公海 → 企微通知超管(豁免名单标题)。
// 返回 lead 实体:评分→自动分配链在 handler 层接续(评分在 crm/service,
// 该包反向依赖本包,不能在 service 层 import)。
func AILead(ctx context.Context, userID uint, req AILeadRequest) (*crmmodel.CrmLead, error) {
	phone := phoneRe.FindString(req.Phone)
	if phone == "" {
		return nil, fmt.Errorf("请输入 11 位手机号")
	}

	// 频控:同用户每分钟 aiLeadRatePerMinute 次
	rateKey := "ai:lead:" + fmt.Sprint(userID)
	if count, _ := cache.GetStore().Incr(rateKey); count == 1 {
		cache.GetStore().Expire(rateKey, time.Minute)
	} else if count > aiLeadRatePerMinute {
		return nil, fmt.Errorf("提交过于频繁,请稍后再试")
	}

	// 手机号查重:同号已有未删除线索则拒绝(抖音线索同步 sync.go 同款口径)
	var exist int64
	if err := repository.DBFrom(ctx).Model(&crmmodel.CrmLead{}).
		Where("phone = ? AND deleted_at IS NULL", phone).Count(&exist).Error; err != nil {
		return nil, fmt.Errorf("提交失败,请稍后重试")
	}
	if exist > 0 {
		return nil, fmt.Errorf("该手机号已有线索在跟进中,顾问会尽快联系您")
	}

	leadNo, _ := numbergen.Generate(ctx, "lead")
	name := req.Name
	if name == "" {
		name = "演示访客"
	}
	var poolID *uint
	var defaultPool crmmodel.CrmLeadPool
	if err := repository.DBFrom(ctx).
		Where("is_default = 1 AND enabled = 1 AND deleted_at IS NULL").
		First(&defaultPool).Error; err == nil {
		poolID = &defaultPool.ID
	}
	lead := &crmmodel.CrmLead{
		Name:        name,
		LeadNo:      leadNo,
		ContactName: name,
		Phone:       phone,
		Source:      "演示环境留资",
		Status:      crmmodel.LeadStatusNew,
		InPool:      crmmodel.InPoolPublic,
		PoolID:      poolID,
		Remark:      req.Message,
	}
	if err := repository.DBFrom(ctx).Create(lead).Error; err != nil {
		xlogger.ErrorfCtx(ctx, "ai: 留资建线索失败 user=%d err=%v", userID, err)
		return nil, fmt.Errorf("提交失败,请稍后重试")
	}
	xlogger.InfofCtx(ctx, "ai: 演示留资已落线索 user=%d lead=%d phone=%s", userID, lead.ID, phone)

	// 企微通知(标题含「演示环境留资」命中豁免名单,demo 模式下真实送达);
	// 评分定级→自动分配链由 handler 层异步接续(评分在 crm/service,反向依赖本包)。
	notifyAILeadAdmins(lead)
	return lead, nil
}

// notifyAILeadAdmins 通知超管有新演示留资(标题含「演示环境留资」命中企微豁免名单)。
func notifyAILeadAdmins(lead *crmmodel.CrmLead) {
	ctx := context.Background()
	var userIDs []uint
	err := repository.DBFrom(ctx).
		Table("sys_user_role AS ur").
		Joins("JOIN sys_role AS r ON r.id = ur.sys_role_id").
		Joins("JOIN sys_user AS u ON u.id = ur.sys_user_id").
		Where("r.code = ? AND u.status = 1 AND u.deleted_at IS NULL", "super_admin").
		Pluck("ur.sys_user_id", &userIDs).Error
	if err != nil || len(userIDs) == 0 {
		return
	}
	title := "📢 演示环境留资"
	content := fmt.Sprintf("%s(%s)在演示环境 AI 助手留下电话,请尽快联系", lead.Name, lead.Phone)
	for _, uid := range userIDs {
		notify.Dispatch(ctx, uid, title, content, "/crm/lead-pool")
	}
}
