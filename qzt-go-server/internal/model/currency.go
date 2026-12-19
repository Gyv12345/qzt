package model

// SysCurrency 币种与汇率。系统以基准币种(is_base=1,通常 CNY)记账,
// 其他币种维护对基准币种的换算率 rate_to_base(1 该币 = rate_to_base 基准币);
// 展示层按用户所选显示币种换算,单据落库仍为基准币种,不随显示偏好变化。
type SysCurrency struct {
	ID     uint    `json:"id" gorm:"primaryKey"`
	// 币种代码(ISO 4217,如 CNY/USD/EUR)
	Code   string  `json:"code" gorm:"uniqueIndex;size:8;not null;comment:币种代码(ISO 4217)"`
	// 币种名称
	Name   string  `json:"name" gorm:"size:64;not null;comment:币种名称"`
	// 符号(如 ¥/$/€)
	Symbol string  `json:"symbol" gorm:"size:8;comment:符号"`
	// 对基准币种换算率(1 该币 = rate 基准币)
	RateToBase float64 `json:"rate_to_base" gorm:"type:decimal(18,8);not null;default:1;comment:对基准币种换算率"`
	// 是否基准币种(全系统唯一,恒为 1)
	IsBase int8    `json:"is_base" gorm:"default:0;comment:是否基准币种 1-是"`
	Sort   int     `json:"sort" gorm:"default:0;comment:排序"`
	// 1-启用 0-停用
	Status int8    `json:"status" gorm:"default:1;comment:1-启用 0-停用"`
	BaseModel
}

func (SysCurrency) TableName() string {
	return "sys_currency"
}
