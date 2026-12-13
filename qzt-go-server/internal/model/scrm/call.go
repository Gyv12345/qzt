package scrm

import (
	"qzt-go-server/internal/model/base"
	"qzt-go-server/pkg/xtime"
)

// call.go 云外呼回拨通话记录。

// 通话状态。
const (
	CallStatusDialing   int8 = 1 // 呼叫中(已发起,未接通)
	CallStatusConnected int8 = 2 // 已接通(双方通话中)
	CallStatusFinished  int8 = 3 // 已完成(通话结束)
	CallStatusFailed    int8 = 4 // 未接通/失败
)

// ScrmCallRecord 通话记录。
type ScrmCallRecord struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 通话编号(numbergen CALL 规则,DH+日期+序号)
	CallNo string `json:"call_no" gorm:"size:64;index;comment:通话编号"`
	// 发起销售(sys_user.id)
	OwnerID uint `json:"owner_id" gorm:"index;comment:发起销售"`
	// 关联 CRM 客户
	CustomerID uint `json:"customer_id" gorm:"index;comment:关联CRM客户"`
	// 关联 CRM 联系人(可空)
	ContactID *uint `json:"contact_id" gorm:"comment:关联CRM联系人"`
	// 销售侧手机号(线路呼销售用)
	SalesPhone string `json:"sales_phone" gorm:"size:20;comment:销售侧手机号"`
	// 客户侧手机号
	CustomerPhone string `json:"customer_phone" gorm:"size:20;comment:客户侧手机号"`
	// 1呼叫中 2已接通 3已完成 4未接通/失败
	Status int8 `json:"status" gorm:"default:1;index;comment:1呼叫中 2已接通 3已完成 4未接通"`
	// 通话时长(秒,0=未接通)
	Duration int `json:"duration" gorm:"default:0;comment:通话时长(秒)"`
	// 录音地址(OSS 转存后填,骨架期可空)
	RecordURL string `json:"record_url" gorm:"size:500;comment:录音地址"`
	// 供应商(mock/aliyun)
	Provider string `json:"provider" gorm:"size:16;default:mock;comment:供应商"`
	// 供应商侧通话ID(回调对账)
	ProviderCallID string `json:"provider_call_id" gorm:"size:128;index;comment:供应商通话ID"`
	// 发起时间
	StartedAt xtime.NullDateTime `json:"started_at" gorm:"type:datetime;comment:发起时间"`
	// 结束时间
	EndedAt xtime.NullDateTime `json:"ended_at" gorm:"type:datetime;comment:结束时间"`

	base.BaseModel
}

// TableName 表名。
func (ScrmCallRecord) TableName() string { return "scrm_call_record" }
