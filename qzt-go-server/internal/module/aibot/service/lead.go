package service

// lead.go 线索直入公海:A/B 级且有手机号的访客 → 直接建 CRM 线索入默认公海
// (同官网留言/AI 球留资口径:评分+自动分配,三获客入口归一),不再经
// marketing_pool_lead 中转——原「线索池→人工转 CRM」多一道无增益的人工闸,
// 已随线索池/表单渠道页退役(2026-12-14)。
//
// 反依赖核查:aibot 与 crm service 双向无包依赖(go list -deps 实证),可直接引用;
// 评分/分配在 service 层直调(异步,不阻塞对话;与 ai_lead.go 同顺序)。
// 通知标题带「官网线索」关键词(demo 模式外部通知白名单,同官网留言口径)。

import (
	"context"
	"fmt"
	"log"
	"strings"

	aibotmodel "qzt-go-server/internal/model/aibot"
	crmmodel "qzt-go-server/internal/model/crm"
	crmsvc "qzt-go-server/internal/module/crm/service"
	"qzt-go-server/internal/pkg/notify"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/repository"
	aibotrepo "qzt-go-server/internal/repository/aibot"
)

// aibotLeadSource 建 CRM 线索时的来源标识(公海页/线索详情可见)。
const aibotLeadSource = "AI助手"

// 手机号提取复用 contact.go 的 phoneRe(1[3-9] 开头 11 位)。

// pushLeadToCRM 把 A/B 级留资访客直建 CRM 线索入默认公海(评分+自动分配);
// 函数名沿用 pushLeadToPool 语义(引擎调用点不变),实现已直入公海。
// 重复防护:同手机号已有未删除线索则跳过(首次接触已在 CRM,不再重建);
// 非手机号联系方式(邮箱等):无自动评分抓手,仅通知人工跟进,不建线索。
func pushLeadToPool(ctx context.Context, v *aibotmodel.Visitor, p aibotmodel.Profile, level string) {
	if v.Contact == "" {
		return // 无联系方式不建线索(留在访客列表等进一步对话)
	}
	phone := phoneRe.FindString(v.Contact)
	if phone == "" {
		log.Printf("[aibot] A/B 级访客 %d 联系方式非手机号(%s),通知人工跟进不自动建线", v.ID, truncateRunes(v.Contact, 20))
		notifyAIBotContactOnly(ctx, v, p, level)
		return
	}

	// 手机号查重:同号已有未删除线索则不重建(与 ai_lead.go 同口径)
	var exist int64
	if err := repository.DBFrom(ctx).Model(&crmmodel.CrmLead{}).
		Where("phone = ? AND deleted_at IS NULL", phone).Count(&exist).Error; err != nil {
		log.Printf("[aibot] lead dup check: %v", err)
		return
	}
	if exist > 0 {
		return
	}

	leadNo, _ := numbergen.Generate(ctx, "lead")
	name := v.Name
	if name == "" {
		name = leadTopicName(p)
	}
	if name == "" {
		name = p.Role
	}
	if name == "" {
		name = fmt.Sprintf("AI助手访客#%d", v.ID)
	}

	// 默认公海(必须挂池,否则公海页面查不到)
	var poolID *uint
	var defaultPool crmmodel.CrmLeadPool
	if err := repository.DBFrom(ctx).
		Where("is_default = 1 AND enabled = 1 AND deleted_at IS NULL").
		First(&defaultPool).Error; err == nil {
		poolID = &defaultPool.ID
	}

	lead := &crmmodel.CrmLead{
		Name:    name,
		LeadNo:  leadNo,
		Phone:   phone,
		Source:  aibotLeadSource,
		PoolID:  poolID,
		Status:  crmmodel.LeadStatusNew,
		Company: truncateRunes(v.Company, 255),
		Remark: fmt.Sprintf("【AI助手 %s 级】对话留资;画像: %s",
			level, truncateRunes(buildSummary(p), 500)),
		OwnerID: nil, // 入公海,无负责人
	}
	if err := repository.DBFrom(ctx).Create(lead).Error; err != nil {
		log.Printf("[aibot] create crm lead: %v", err)
		return
	}

	// 评分定级 → 自动分配(异步,不阻塞对话;与 ai_lead.go 同顺序)
	go func(l *crmmodel.CrmLead) {
		bg := context.Background()
		_ = crmsvc.NewLeadScoreService().RefreshOne(bg, l.ID)
		crmsvc.NewAutoAssignService().AssignNewPoolLead(bg, l)
	}(lead)

	notifyAIBotLead(ctx, lead, level)
}

// ensurePhoneLead 手机号兜底建线索:访客只要在对话里留过手机号就建 CRM 线索入默认公海,
// 不再要求 A/B 定级(口径:有手机号即可反向联系,宁可有联系线索不漏);需求未明/低意向/红旗
// 访客同样建,级别写进备注供人工判断。同手机号已有未删除线索则跳过(A/B 主路径已建或已入 CRM)。
// 命名:「咨询+主题」(画像 topic;兜底取需求描述),如「咨询华为云部署OA」。
func ensurePhoneLead(ctx context.Context, v *aibotmodel.Visitor, p aibotmodel.Profile, level string) {
	phone := phoneRe.FindString(v.Contact)
	if phone == "" {
		return
	}
	var exist int64
	if err := repository.DBFrom(ctx).Model(&crmmodel.CrmLead{}).
		Where("phone = ? AND deleted_at IS NULL", phone).Count(&exist).Error; err != nil {
		log.Printf("[aibot] ensurePhoneLead dup check: %v", err)
		return
	}
	if exist > 0 {
		return
	}

	leadNo, _ := numbergen.Generate(ctx, "lead")
	name := leadTopicName(p)
	if name == "" {
		name = fmt.Sprintf("AI助手访客#%d", v.ID)
	}

	var poolID *uint
	var defaultPool crmmodel.CrmLeadPool
	if err := repository.DBFrom(ctx).
		Where("is_default = 1 AND enabled = 1 AND deleted_at IS NULL").
		First(&defaultPool).Error; err == nil {
		poolID = &defaultPool.ID
	}

	levelLabel := level
	if levelLabel == "" {
		levelLabel = "未定级"
	}
	lead := &crmmodel.CrmLead{
		Name:    name,
		LeadNo:  leadNo,
		Phone:   phone,
		Source:  aibotLeadSource,
		PoolID:  poolID,
		Status:  crmmodel.LeadStatusNew,
		Company: truncateRunes(v.Company, 255),
		Remark: fmt.Sprintf("【AI助手 手机号兜底·%s】对话留资;画像: %s",
			levelLabel, truncateRunes(buildSummary(p), 500)),
		OwnerID: nil, // 入公海,无负责人
	}
	if err := repository.DBFrom(ctx).Create(lead).Error; err != nil {
		log.Printf("[aibot] ensurePhoneLead create crm lead: %v", err)
		return
	}

	// 评分定级 → 自动分配(异步,与主路径同顺序)
	go func(l *crmmodel.CrmLead) {
		bg := context.Background()
		_ = crmsvc.NewLeadScoreService().RefreshOne(bg, l.ID)
		crmsvc.NewAutoAssignService().AssignNewPoolLead(bg, l)
	}(lead)

	notifyAIBotLead(ctx, lead, levelLabel)
}

// leadTopicName 线索主题名:咨询+画像 topic(≤8字);topic 缺失退需求描述/需求类型,再缺返回空串。
func leadTopicName(p aibotmodel.Profile) string {
	topic := strings.TrimSpace(p.Topic)
	if topic == "" {
		topic = strings.TrimSpace(truncateRunes(p.NeedDesc, 10))
	}
	if topic == "" {
		topic = strings.TrimSpace(truncateRunes(p.NeedType, 10))
	}
	if topic == "" {
		return ""
	}
	return "咨询" + topic
}

// notifyAIBotLead 通知超管有新 AI 线索入公海(标题带「官网线索」白名单关键词)。
func notifyAIBotLead(ctx context.Context, lead *crmmodel.CrmLead, level string) {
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
	title := "🤖 官网线索-AI助手新访客已入公海"
	content := fmt.Sprintf("AI 助手对话留资(%s 级)已自动入公海:%s / %s,请及时跟进",
		level, lead.Name, lead.Phone)
	for _, uid := range userIDs {
		notify.Dispatch(ctx, uid, title, content, "/crm/lead-sea")
	}
}

// notifyAIBotContactOnly 非手机号留资(邮箱等):仅通知人工跟进,不自动建线索。
func notifyAIBotContactOnly(ctx context.Context, v *aibotmodel.Visitor, p aibotmodel.Profile, level string) {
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
	title := "🤖 官网线索-AI助手访客(非手机号)需人工跟进"
	content := fmt.Sprintf("AI 助手对话出现 %s 级访客:%s / 联系方式 %s(非手机号,未自动建线索),请人工判断跟进方式",
		level, visitorDisplayName(v, p), truncateRunes(v.Contact, 50))
	for _, uid := range userIDs {
		notify.Dispatch(ctx, uid, title, content, "/crm/lead-sea")
	}
}

// visitorDisplayName 访客展示名(称呼 > 角色 > 兜底编号)。
func visitorDisplayName(v *aibotmodel.Visitor, p aibotmodel.Profile) string {
	if v.Name != "" {
		return v.Name
	}
	if p.Role != "" {
		return p.Role
	}
	return fmt.Sprintf("AI助手访客#%d", v.ID)
}

// aibotQualifyRepo 三连问 repo 快捷构造(prompt.go 用)。
func aibotQualifyRepo() *aibotrepo.QualifyRepo { return aibotrepo.NewQualifyRepo() }
