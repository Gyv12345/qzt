package model

// SysAuditLog 行为审计表:截图/下载/上传记录操作人与 IP。
// 上传/下载由后端接口埋点写入(api.Upload、api.Sign、cloud.CreateFile、cloud 分享下载、kb 上传);
// 截图由前端 PrintScreen 键监听上报(浏览器无法感知系统级截图工具,属尽力而为)。
type SysAuditLog struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 操作人用户ID(免登录分享下载为 NULL)
	UserID *uint `json:"user_id" gorm:"index;comment:操作人用户ID(免登录为NULL)"`
	// 操作人用户名(冗余,免登录为空)
	Username string `json:"username" gorm:"size:64;comment:操作人用户名(冗余,免登录为空)"`
	// 行为类型:upload/download/screenshot
	Action string `json:"action" gorm:"size:32;index;comment:行为类型:upload/download/screenshot"`
	// 详情(文件名/对象/来源场景)
	Detail string `json:"detail" gorm:"size:500;comment:详情(文件名/对象/来源场景)"`
	// 客户端IP
	IP string `json:"ip" gorm:"size:64;index;comment:客户端IP"`
	// User-Agent
	UserAgent string `json:"user_agent" gorm:"size:255;comment:User-Agent"`
	// IP归属地(查询时由ipregion解析填充,不入库)
	Region string `json:"region" gorm:"-"`
	BaseModel
}

func (SysAuditLog) TableName() string {
	return "sys_audit_log"
}
