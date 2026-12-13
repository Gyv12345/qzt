package scrm

import (
	"qzt-go-server/internal/model/base"
)

// external.go 企微外部联系人镜像表(SCRM 客户同步)。
// 企微「客户联系」的外部联系人定时同步进 qzt,并与 CRM 客户/联系人建立映射——
// 让 qzt 知道企微侧每个客户是谁(对应哪个 CRM 客户),为企微侧 AI 总结归户打地基。

// 绑定状态。
const (
	BindUnbound int8 = 0 // 未绑定(待认领)
	BindAuto    int8 = 1 // 自动绑定(手机号撞库命中)
	BindManual  int8 = 2 // 手动绑定
)

// ScrmExternalContact 企微外部联系人镜像。
type ScrmExternalContact struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 企微外部联系人唯一ID(wo开头)
	ExternalUserID string `json:"external_userid" gorm:"column:external_userid;size:64;uniqueIndex:uk_ext_uid;comment:企微外部联系人ID(wo开头)"`
	// 客户昵称(企微侧展示名)
	Name string `json:"name" gorm:"size:128;comment:客户昵称"`
	// 1=微信用户 2=企业微信用户
	Type int8 `json:"type" gorm:"default:1;comment:1微信用户 2企业微信用户"`
	// 职位(企业微信用户才有)
	Position string `json:"position" gorm:"size:64;comment:职位"`
	// 外部企业简称(企业微信用户)
	CorpName string `json:"corp_name" gorm:"size:128;comment:外部企业简称"`
	// 主跟进员工的备注(常为真实姓名)
	Remark string `json:"remark" gorm:"size:128;comment:主跟进员工备注"`
	// 备注企业名称
	RemarkCorpName string `json:"remark_corp_name" gorm:"size:128;comment:备注企业名称"`
	// 备注手机号(逗号分隔,员工手填,自动绑定的撞库依据)
	RemarkPhones string `json:"remark_phones" gorm:"size:255;comment:备注手机号(逗号分隔)"`
	// 添加来源(1扫码 2搜手机号 3名片分享 8群聊等)
	AddWay int8 `json:"add_way" gorm:"default:0;comment:添加来源"`
	// 主跟进企微员工 userid(最早添加者)
	FollowUserID string `json:"follow_userid" gorm:"column:follow_userid;size:64;index;comment:主跟进企微员工userid"`
	// 全部跟进员工 userid(逗号分隔)
	FollowUserIDs string `json:"follow_userids" gorm:"column:follow_userids;size:512;comment:全部跟进员工userid(逗号分隔)"`
	// 企微侧添加时间(秒级时间戳)
	AddTime int64 `json:"add_time" gorm:"comment:企微侧添加时间(秒)"`
	// 0未绑定 1自动 2手动
	BindStatus int8 `json:"bind_status" gorm:"default:0;index;comment:0未绑定 1自动 2手动"`
	// 绑定依据(auto_phone=手机号命中 / manual=人工)
	BindReason string `json:"bind_reason" gorm:"size:64;comment:绑定依据"`
	// 关联 CRM 客户(未绑定时 NULL)
	CustomerID *uint `json:"customer_id" gorm:"index;comment:关联CRM客户"`
	// 关联 CRM 联系人(可空)
	ContactID *uint `json:"contact_id" gorm:"comment:关联CRM联系人"`
	// 最近同步时间(秒级时间戳)
	LastSyncAt int64 `json:"last_sync_at" gorm:"comment:最近同步时间(秒)"`
	// 同步开关:0=人工删除,后续同步跳过不再复活;1=正常同步
	SyncEnabled int8 `json:"sync_enabled" gorm:"column:sync_enabled;default:1;comment:0人工删除不再同步 1正常同步"`

	base.BaseModel
}

// TableName 表名。
func (ScrmExternalContact) TableName() string { return "scrm_external_contact" }
