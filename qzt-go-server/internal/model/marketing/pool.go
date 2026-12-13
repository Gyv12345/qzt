package marketing

import (
	"qzt-go-server/internal/model/base"
)

// pool.go P3 全渠道线索中心:表单渠道 + 线索池。
// 任意落地页/外部表单系统通过「渠道提交 URL + token」POST JSON 即接入,
// 线索先进统一池(待处理),人工查重后一键转 CRM 线索(入公海,联动自动分配+评分)。
// 已认证渠道(官网留言/抖音同步)保持直通 CRM 公海,不经过本池——本池是"新增/未认证表单渠道"的收口。

// MarketingFormChannel 表单渠道(提交凭证=URL 里的 token)。
type MarketingFormChannel struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 渠道名(转 CRM 线索时作为来源 source)
	Name string `json:"name" gorm:"size:64;not null;comment:渠道名"`
	// 提交凭证(URL 路径段,32 位随机 hex,唯一)
	Token string `json:"token" gorm:"size:64;uniqueIndex;not null;comment:提交凭证"`
	// 备注(投放位置/落地页说明)
	Remark string `json:"remark" gorm:"size:255;comment:备注"`
	// 1启用 0停用(停用后公开提交拒绝)
	Enabled int8 `json:"enabled" gorm:"default:1;index;comment:1启用 0停用"`
	// 创建人
	CreatedBy uint `json:"created_by" gorm:"comment:创建人"`
	base.BaseModel
}

func (MarketingFormChannel) TableName() string { return "marketing_form_channel" }

// 池线索状态。
const (
	PoolLeadStatusPending   int8 = 0 // 待处理
	PoolLeadStatusConverted int8 = 1 // 已转 CRM
	PoolLeadStatusIgnored   int8 = 2 // 已忽略
)

// MarketingPoolLead 线索池行(渠道提交原始数据,转化/忽略后只改状态不删)。
type MarketingPoolLead struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 渠道ID
	ChannelID uint `json:"channel_id" gorm:"index;not null;comment:渠道ID"`
	// 渠道名(冗余,列表免 JOIN)
	ChannelName string `json:"channel_name" gorm:"size:64;not null;comment:渠道名"`
	// 姓名
	Name string `json:"name" gorm:"size:64;not null;comment:姓名"`
	// 电话
	Phone string `json:"phone" gorm:"size:30;index;comment:电话"`
	// 邮箱
	Email string `json:"email" gorm:"size:100;comment:邮箱"`
	// 公司
	Company string `json:"company" gorm:"size:255;comment:公司"`
	// 留言内容
	Message string `json:"message" gorm:"type:text;comment:留言内容"`
	// 提交来源页 URL(表单携带,可空)
	SourceURL string `json:"source_url" gorm:"size:255;comment:提交来源页URL"`
	// 提交 IP
	IP string `json:"ip" gorm:"size:64;comment:提交IP"`
	// 0待处理 1已转CRM 2已忽略
	Status int8 `json:"status" gorm:"default:0;index;comment:0待处理 1已转CRM 2已忽略"`
	// 转化后的 CRM 线索ID
	CrmLeadID *uint `json:"crm_lead_id" gorm:"index;comment:转化后的CRM线索ID"`
	base.BaseModel
}

func (MarketingPoolLead) TableName() string { return "marketing_pool_lead" }
