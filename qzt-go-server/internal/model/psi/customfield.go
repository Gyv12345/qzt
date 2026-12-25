package psi

import (
	crmmodel "qzt-go-server/internal/model/crm"
)

// customfield.go 进销存自定义字段值表(通用两张表,resource_type 区分实体)。
//
// 字段定义复用 CRM 引擎的 sys_module_form / sys_module_field / sys_module_field_blob
// (form_key 见下方 FormKey 常量);值不落逐实体表,统一存:
//   - psi_custom_field_value      单值类型(VARCHAR255)
//   - psi_custom_field_value_blob 大值类型(TEXT)
// resource_id 存业务实体 uint 主键的字符串形式。
// 后续仓库/资产等新实体接入自定义字段无需再建表,新增 FormKey 常量即可。

// PSI 自定义字段表单标识(字段定义挂在 CRM 引擎的 sys_module_form 上)。
const (
	FormKeySupplier      crmmodel.FormKey = "SUPPLIER"
	FormKeyPurchaseOrder crmmodel.FormKey = "PURCHASE_ORDER"
	FormKeySalesOrder    crmmodel.FormKey = "SALES_ORDER"
)

// 自定义字段 resource_type(与 FormKey 同值,独立常量便于值表查询语义清晰)。
const (
	CustomFieldResourceSupplier      = "SUPPLIER"
	CustomFieldResourcePurchaseOrder = "PURCHASE_ORDER"
	CustomFieldResourceSalesOrder    = "SALES_ORDER"
)

// PsiCustomFieldValue 自定义字段值(单值类型)。
type PsiCustomFieldValue struct {
	ID string `json:"id" gorm:"primaryKey;size:32"`
	// 实体类型(SUPPLIER/PURCHASE_ORDER/SALES_ORDER)
	ResourceType string `json:"resource_type" gorm:"index:idx_rfv,priority:1;size:50;not null;comment:实体类型"`
	// 业务实体ID(uint 主键字符串化)
	ResourceID string `json:"resource_id" gorm:"index:idx_rfv,priority:2;size:32;not null;comment:业务实体ID"`
	// 字段ID(sys_module_field.id)
	FieldID string `json:"field_id" gorm:"index:idx_rfv,priority:3;index;size:32;not null;comment:字段ID"`
	// 字段值
	FieldValue string `json:"field_value" gorm:"size:255;not null;comment:字段值"`
}

func (PsiCustomFieldValue) TableName() string { return "psi_custom_field_value" }

// PsiCustomFieldValueBlob 自定义字段大值(BLOB 类型字段)。
type PsiCustomFieldValueBlob struct {
	ID           string `json:"id" gorm:"primaryKey;size:32"`
	ResourceType string `json:"resource_type" gorm:"index:idx_blob,priority:1;size:50;not null"`
	ResourceID   string `json:"resource_id" gorm:"index:idx_blob,priority:2;size:32;not null"`
	FieldID      string `json:"field_id" gorm:"index;size:32;not null"`
	FieldValue   string `json:"field_value" gorm:"type:text;not null"`
}

func (PsiCustomFieldValueBlob) TableName() string { return "psi_custom_field_value_blob" }
