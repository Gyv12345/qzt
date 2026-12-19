package model

// 菜单类型。
const (
	MenuTypeDir    int8 = 0 // 目录
	MenuTypeMenu   int8 = 1 // 菜单（页面）
	MenuTypeButton int8 = 2 // 按钮（权限点）
)

// SysMenu 菜单/权限节点。type=2 的按钮节点承载 permission 权限串，
// 并通过 sys_menu_api 关联到具体接口，Casbin 策略据此自动生成。
type SysMenu struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 父菜单ID
	ParentID  uint   `json:"parent_id" gorm:"default:0;comment:父菜单ID"`
	Name      string `json:"name" gorm:"size:64;not null"`
	Path      string `json:"path" gorm:"size:255"`
	Component string `json:"component" gorm:"size:255"`
	Icon      string `json:"icon" gorm:"size:64"`
	Sort      int    `json:"sort" gorm:"default:0"`
	// 0-目录 1-菜单 2-按钮
	Type int8 `json:"type" gorm:"comment:0-目录 1-菜单 2-按钮"`
	// 权限标识
	Permission string `json:"permission" gorm:"size:128;comment:权限标识"`
	// 1-显示 0-隐藏
	Visible int8 `json:"visible" gorm:"default:1;comment:1-显示 0-隐藏"`
	// 1-正常 0-禁用
	Status   int8       `json:"status" gorm:"default:1;comment:1-正常 0-禁用"`
	APIs     []SysAPI   `json:"apis,omitempty" gorm:"many2many:sys_menu_api;"`
	Children []*SysMenu `json:"children,omitempty" gorm:"-"`
	// 多语言菜单名称(仅查询时填充;落库见 sys_menu_i18n)
	I18n []SysMenuI18n `json:"i18n,omitempty" gorm:"-"`
	BaseModel
}

func (SysMenu) TableName() string {
	return "sys_menu"
}

// SysMenuI18n 菜单名称多语言文本。按 (menu_id, lang) 挂接;
// 缺失语言回落 SysMenu.Name(中文)。
type SysMenuI18n struct {
	ID     uint   `json:"id" gorm:"primaryKey"`
	MenuID uint   `json:"menu_id" gorm:"uniqueIndex:idx_menu_i18n_key,priority:1;not null;comment:菜单ID"`
	Lang   string `json:"lang" gorm:"uniqueIndex:idx_menu_i18n_key,priority:2;size:16;not null;comment:语言码(BCP-47)"`
	Name   string `json:"name" gorm:"size:64;not null;comment:该语言菜单名称"`
	BaseModel
}

func (SysMenuI18n) TableName() string {
	return "sys_menu_i18n"
}
