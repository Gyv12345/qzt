package model

// SysDict 字典。用于枚举型业务数据（如客户状态：潜在/正式/流失），避免硬编码。
type SysDict struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 字典名称
	Name string `json:"name" gorm:"size:64;not null;comment:字典名称"`
	// 字典编码
	Code string `json:"code" gorm:"uniqueIndex;size:64;not null;comment:字典编码"`
	// 排序
	Sort int `json:"sort" gorm:"default:0;comment:排序"`
	// 1-启用 0-禁用
	Status int8          `json:"status" gorm:"default:1;comment:1-启用 0-禁用"`
	Remark string        `json:"remark" gorm:"size:255"`
	Items  []SysDictItem `json:"items,omitempty" gorm:"foreignKey:DictID"`
	// 多语言字典名称(仅查询时填充;落库见 sys_dict_i18n)
	I18n []SysDictI18n `json:"i18n,omitempty" gorm:"-"`
	BaseModel
}

func (SysDict) TableName() string {
	return "sys_dict"
}

// SysDictItem 字典项。
type SysDictItem struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 所属字典ID
	DictID uint `json:"dict_id" gorm:"index;not null;comment:所属字典ID"`
	// 显示文本
	Label string `json:"label" gorm:"size:128;not null;comment:显示文本"`
	// 存储值
	Value string `json:"value" gorm:"size:128;not null;comment:存储值"`
	Sort  int    `json:"sort" gorm:"default:0"`
	// 1-启用 0-禁用
	Status int8   `json:"status" gorm:"default:1;comment:1-启用 0-禁用"`
	Remark string `json:"remark" gorm:"size:255"`
	// 多语言覆盖文本(仅查询时填充,按 value 匹配;落库见 sys_dict_item_i18n)
	I18n []SysDictItemI18n `json:"i18n,omitempty" gorm:"-"`
	BaseModel
}

func (SysDictItem) TableName() string {
	return "sys_dict_item"
}

// SysDictItemI18n 字典项多语言文本。按 (dict_id, value, lang) 挂接而非 item_id——
// 字典项编辑时先删后建整体重建、ID 会变,value 才是稳定键;缺失语言回落 SysDictItem.Label(中文)。
type SysDictItemI18n struct {
	ID     uint   `json:"id" gorm:"primaryKey"`
	DictID uint   `json:"dict_id" gorm:"uniqueIndex:idx_dict_item_i18n_key,priority:1;not null;comment:所属字典ID"`
	Value  string `json:"value" gorm:"uniqueIndex:idx_dict_item_i18n_key,priority:2;size:128;not null;comment:字典项存储值"`
	Lang   string `json:"lang" gorm:"uniqueIndex:idx_dict_item_i18n_key,priority:3;size:16;not null;comment:语言码(BCP-47)"`
	Label  string `json:"label" gorm:"size:128;not null;comment:该语言显示文本"`
	BaseModel
}

func (SysDictItemI18n) TableName() string {
	return "sys_dict_item_i18n"
}

// SysDictI18n 字典名称多语言文本。按 (dict_id, lang) 挂接;
// 缺失语言回落 SysDict.Name(中文)。
type SysDictI18n struct {
	ID     uint   `json:"id" gorm:"primaryKey"`
	DictID uint   `json:"dict_id" gorm:"uniqueIndex:idx_dict_i18n_key,priority:1;not null;comment:字典ID"`
	Lang   string `json:"lang" gorm:"uniqueIndex:idx_dict_i18n_key,priority:2;size:16;not null;comment:语言码(BCP-47)"`
	Name   string `json:"name" gorm:"size:64;not null;comment:该语言字典名称"`
	BaseModel
}

func (SysDictI18n) TableName() string {
	return "sys_dict_i18n"
}
