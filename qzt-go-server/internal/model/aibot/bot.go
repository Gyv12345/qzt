package aibot

import (
	"qzt-go-server/internal/model/base"
)

// bot.go AI 获客助手(aibot)模型:独立对话机器人渠道(官网挂件/公众号双号/企微微信客服)。
// 对话引擎画像-定级-线索链路从 leadbot 独立项目产品化迁入;知识源=qzt kb 知识库向量 RAG,
// 留资线索进 marketing_pool_lead(P3 池)走既有转 CRM 链。
// 配置(aibot_config)与数据表均不在 qztgo.sql 基线种子内(demoWeeklyReset 重放不触碰,配置持久)。

// BotConfig 配置表:key-value 形态,存话术/开关/预算等运行时配置(不走 sys_config,
// 避免演示冻结与每周重置清场;admin「AI助手-渠道与话术」页直接读写)。
// 已知 key: chat_enabled / prompt / redlines / contact_info / daily_budget / site_key / allowed_origins
type BotConfig struct {
	// 配置键
	Key string `json:"key" gorm:"primaryKey;size:64;comment:配置键"`
	// 配置值(长文本:prompt/redlines 为大段话术)
	Value string `json:"value" gorm:"type:text;comment:配置值"`
	base.BaseModel
}

func (BotConfig) TableName() string { return "aibot_config" }

// 访客来源渠道。
const (
	ChannelWeb     = "web"      // 官网挂件
	ChannelMpSub   = "mp_sub"   // 订阅号(被动回复)
	ChannelMpSvc   = "mp_svc"   // 服务号(客服消息)
	ChannelWecomKF = "wecom_kf" // 企微微信客服
)

// 意向等级(代码规则定级,只升不降)。
const (
	IntentHot    = "A" // 立即跟进:需求明确+预算或时间已明+无红旗
	IntentWarm   = "B" // 培育:需求明确,预算与时间未明
	IntentCool   = "C" // 低意向:仅了解/学习,或带红旗
	IntentNotFit = "D" // 非目标:同行/闲聊
)

// Visitor 访客:跨会话渠道身份+画像+意向。
type Visitor struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 来源渠道(web/mp_sub/mp_svc/wecom_kf)
	Channel string `json:"channel" gorm:"size:20;not null;comment:来源渠道"`
	// 渠道内唯一标识(web=cookie id,微信=openid,企微=external_userid)
	ChannelUID string `json:"channel_uid" gorm:"size:64;not null;comment:渠道内唯一标识"`
	// 访客称呼(留资时填或画像推断)
	Name string `json:"name" gorm:"size:64;comment:称呼"`
	// 公司
	Company string `json:"company" gorm:"size:255;comment:公司"`
	// 联系方式(手机号/邮箱/微信号)
	Contact string `json:"contact" gorm:"size:100;comment:联系方式"`
	// 画像 JSON(role/industry/scale/need_type/need_desc/budget/timeline/red_flag)
	ProfileJSON string `json:"profile_json" gorm:"type:text;comment:画像JSON"`
	// 意向等级 A/B/C/D,空=未定级
	Intent string `json:"intent" gorm:"size:4;index;comment:意向等级"`
	// 定级原因
	IntentReason string `json:"intent_reason" gorm:"size:100;comment:定级原因"`
	// 红旗说明(白嫖/要免费demo/同行)
	RedFlag string `json:"red_flag" gorm:"size:100;comment:红旗说明"`
	// 已推送 P3 线索池的池行 ID(升级时更新该行,不重复插)
	PoolLeadID *uint `json:"pool_lead_id" gorm:"index;comment:关联线索池行ID"`
	base.BaseModel
}

func (Visitor) TableName() string { return "aibot_visitor" }

// Message 对话消息(user/assistant 成对落库)。
type Message struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 访客 ID
	VisitorID uint `json:"visitor_id" gorm:"index;not null;comment:访客ID"`
	// 角色 user / assistant
	Role string `json:"role" gorm:"size:12;not null;comment:角色"`
	// 内容
	Content string `json:"content" gorm:"type:text;not null;comment:内容"`
	// 来源渠道(冗余)
	Channel string `json:"channel" gorm:"size:20;comment:渠道"`
	// 未知问题轮(模板降级/LLM失败/预算超限——机器人没真正答上)
	Unknown bool `json:"unknown" gorm:"not null;default:0;comment:未知问题轮"`
	// 本轮 RAG 检索无命中(知识库缺口的原始信号)
	RagMissed bool `json:"rag_missed" gorm:"not null;default:0;comment:RAG检索无命中"`

	base.BaseModel
}

func (Message) TableName() string { return "aibot_message" }

// Dedup 渠道消息幂等去重(微信重试 3 次防重复处理;7 天前记录由维护清理)。
type Dedup struct {
	// 渠道消息 ID(渠道前缀+原生 ID)
	MsgID string `json:"msg_id" gorm:"primaryKey;size:128;comment:消息ID"`
	// 首次见到时间(unix 秒)
	SeenAt int64 `json:"seen_at" gorm:"comment:首次见到时间"`
}

func (Dedup) TableName() string { return "aibot_dedup" }

// Qualify 三连问状态(做什么形态/预算/上线时间,各记已问已答)。
type Qualify struct {
	// 访客 ID(主键,一访客一行)
	VisitorID        uint `json:"visitor_id" gorm:"primaryKey;comment:访客ID"`
	AskedForm        bool `json:"asked_form" gorm:"comment:已问形态"`
	AnsweredForm     bool `json:"answered_form" gorm:"comment:已答形态"`
	AskedBudget      bool `json:"asked_budget" gorm:"comment:已问预算"`
	AnsweredBudget   bool `json:"answered_budget" gorm:"comment:已答预算"`
	AskedTimeline    bool `json:"asked_timeline" gorm:"comment:已问上线时间"`
	AnsweredTimeline bool `json:"answered_timeline" gorm:"comment:已答上线时间"`
	ContactAsked     bool `json:"contact_asked" gorm:"comment:已邀请留资"`
	base.BaseModel
}

func (Qualify) TableName() string { return "aibot_qualify" }

// Takeover 人工接管(转人工后引擎不再自动回复该访客)。
type Takeover struct {
	// 访客 ID(主键)
	VisitorID uint `json:"visitor_id" gorm:"primaryKey;comment:访客ID"`
	// 接管时间(unix 秒)
	TakenAt int64 `json:"taken_at" gorm:"comment:接管时间"`
}

func (Takeover) TableName() string { return "aibot_takeover" }

// Profile 画像结构(存 Visitor.ProfileJSON)。
type Profile struct {
	Role     string `json:"role,omitempty"`      // 角色:老板/销售/IT/学生/未知
	Industry string `json:"industry,omitempty"`  // 行业
	Scale    string `json:"scale,omitempty"`     // 规模(人数量级)
	NeedType string `json:"need_type,omitempty"` // 自用选型/定制开发/学习了解/同行/闲聊
	NeedDesc string `json:"need_desc,omitempty"` // 需求一句话
	Budget   string `json:"budget,omitempty"`    // 预算表述
	Timeline string `json:"timeline,omitempty"`  // 上线时间表述
	RedFlag  string `json:"red_flag,omitempty"`  // 红旗
	Topic    string `json:"topic,omitempty"`     // 咨询主题(≤8字,如「华为云部署OA」;兜底建线索的线索名素材)
}

// SysOauthConfig 的 aibot provider 常量(凭证存 sys_oauth_config,在 demo_reset 备份回填名单,重置免疫)。
const (
	ProviderMpSub   = "aibot_mp_sub"   // 订阅号:app_id/app_secret, extra: token/aes_key
	ProviderMpSvc   = "aibot_mp_svc"   // 服务号:app_id/app_secret, extra: token/aes_key
	ProviderWecomKF = "aibot_wecom_kf" // 企微客服:app_id=corp_id/app_secret=客服secret, extra: token/aes_key/open_kfids
)
