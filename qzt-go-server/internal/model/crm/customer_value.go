package crm

import (
	"qzt-go-server/internal/model/base"
	"qzt-go-server/pkg/xtime"
)

// customer_value.go P-F12 客户价值分析(RFM):按客户聚合合同数(F)/累计回款(M)/最近回款(R)
// 三指标物化表,由定时任务/手动刷新重算,等级与八象限分层在写入时定档(阈值 sys_config crm.rfm.thresholds)。
// 只读分析面:业务写路径仍在客户/合同/回款原表,本表可随时全量重建。

// CrmCustomerValue 客户价值物化行(每客户一行,全量重建)。
type CrmCustomerValue struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 客户ID
	CustomerID uint `json:"customer_id" gorm:"uniqueIndex;not null;comment:客户ID"`
	// 客户名称(冗余,列表免 JOIN)
	CustomerName string `json:"customer_name" gorm:"size:255;not null;comment:客户名称"`
	// 负责人ID(公海客户为NULL)
	OwnerID *uint `json:"owner_id" gorm:"index;comment:负责人ID(公海客户为NULL)"`
	// 最近回款日期(从未回款为NULL)
	LastPaymentDate xtime.NullDateTime `json:"last_payment_date" gorm:"type:date;comment:最近回款日期(从未回款为NULL)"`
	// 距最近回款天数(从未回款为NULL)
	RDays *int `json:"r_days" gorm:"comment:距最近回款天数(从未回款为NULL)"`
	// 有效合同数(F)
	ContractCount int `json:"contract_count" gorm:"default:0;comment:未软删合同数(F)"`
	// 累计回款金额(M)
	TotalAmount float64 `json:"total_amount" gorm:"type:decimal(14,2);default:0;comment:累计回款金额(M)"`
	// R 高低(1高 0低)
	RLevel int8 `json:"r_level" gorm:"default:0;comment:R高低(1高 0低)"`
	// F 高低(1高 0低)
	FLevel int8 `json:"f_level" gorm:"default:0;comment:F高低(1高 0低)"`
	// M 高低(1高 0低)
	MLevel int8 `json:"m_level" gorm:"default:0;comment:M高低(1高 0低)"`
	// 八象限分层(重要价值客户/重要保持客户/...)
	Segment string `json:"segment" gorm:"size:32;index;comment:八象限分层"`
	// 计算时间
	ComputedAt xtime.DateTime `json:"computed_at" gorm:"comment:计算时间"`
	base.BaseModel
}

func (CrmCustomerValue) TableName() string { return "crm_customer_value" }
