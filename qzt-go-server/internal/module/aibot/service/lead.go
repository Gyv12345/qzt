package service

// lead.go 线索落池:A/B 级且有联系方式的访客 → marketing_pool_lead(P3 池)。
// 首推插行记 visitor.PoolLeadID;画像升级时更新该行(不重复插)。
// 通知标题带「官网线索」关键词(demo 模式外部通知白名单,同官网留言口径)。
// 转 CRM 时的查重/评分/分配由 P3 池既有链触发,本文件不碰 crm。

import (
	"context"
	"fmt"
	"log"

	aibotmodel "qzt-go-server/internal/model/aibot"
	mktmodel "qzt-go-server/internal/model/marketing"
	"qzt-go-server/internal/pkg/notify"
	"qzt-go-server/internal/repository"
	aibotrepo "qzt-go-server/internal/repository/aibot"
)

// aibotPoolChannelName P3 池里本渠道的展示名(转 CRM 后作为线索来源 source)。
const aibotPoolChannelName = "AI助手"

// pushLeadToPool 把 A/B 级留资访客推进 P3 线索池。
func pushLeadToPool(ctx context.Context, v *aibotmodel.Visitor, p aibotmodel.Profile, level string) {
	if v.Contact == "" {
		return // 无联系方式不进池(留在访客列表等进一步对话)
	}
	repo := repository.DBFrom(ctx)
	summary := buildSummary(p)
	name := v.Name
	if name == "" {
		name = p.Role
	}
	if name == "" {
		name = fmt.Sprintf("AI助手访客#%d", v.ID)
	}
	msg := fmt.Sprintf("【AI助手 %s 级】联系方式: %s; %s; 画像: %s",
		level, v.Contact, summary, profileSummaryLine(p))

	if v.PoolLeadID != nil {
		// 已有池行:更新内容(画像升级)
		if err := repo.Model(&mktmodel.MarketingPoolLead{}).
			Where("id = ? AND status = 0", *v.PoolLeadID).
			Updates(map[string]any{"name": name, "phone": truncateRunes(v.Contact, 30),
				"company": truncateRunes(v.Company, 255), "message": truncateRunes(msg, 1000)}).Error; err != nil {
			log.Printf("[aibot] update pool lead %d: %v", *v.PoolLeadID, err)
		}
		return
	}

	// 首推:插池行(Status=0 待处理)
	lead := &mktmodel.MarketingPoolLead{
		ChannelID:   0, // 内置渠道不建 marketing_form_channel 行,channel_name 冗余字段够用
		ChannelName: aibotPoolChannelName,
		Name:        name,
		Phone:       truncateRunes(v.Contact, 30),
		Email:       contactEmailIfAny(v.Contact),
		Company:     truncateRunes(v.Company, 255),
		Message:     truncateRunes(msg, 1000),
		SourceURL:   "aibot:" + v.Channel,
	}
	if err := repo.Create(lead).Error; err != nil {
		log.Printf("[aibot] create pool lead: %v", err)
		return
	}
	// 回填 visitor.PoolLeadID
	v.PoolLeadID = &lead.ID
	if err := aibotrepo.NewVisitorRepo().Update(ctx, v); err != nil {
		log.Printf("[aibot] backfill pool_lead_id: %v", err)
	}
	notifySuperAdminsAIBotLead(ctx, lead)
}

// contactEmailIfAny 联系方式是邮箱形态时返回原值,否则空串。
func contactEmailIfAny(contact string) string {
	if IsEmail(contact) && len(contact) <= 100 {
		return contact
	}
	return ""
}

// notifySuperAdminsAIBotLead 通知超管角色(标题带「官网线索」穿透 demo 外部通知白名单)。
func notifySuperAdminsAIBotLead(ctx context.Context, lead *mktmodel.MarketingPoolLead) {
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
	title := "🤖 官网线索-AI助手新访客待处理"
	content := fmt.Sprintf("AI 助手对话产生新线索:%s(%s),已进入线索池「%s」渠道,请前往线索池处理",
		lead.Name, lead.Phone, lead.ChannelName)
	for _, uid := range userIDs {
		notify.Dispatch(ctx, uid, title, content, "/marketing/pool-lead")
	}
}

// aibotQualifyRepo 三连问 repo 快捷构造(prompt.go 用)。
func aibotQualifyRepo() *aibotrepo.QualifyRepo { return aibotrepo.NewQualifyRepo() }
