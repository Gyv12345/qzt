package desktop

// desktop.go 桌面设备配对三表模型(AI Workspace P1,docs/sql/desktop.sql)。
// 与 sys_oauth_config(client 侧第三方登录配置)严格区隔:本套是 provider 侧
// 给桌面签发凭证,一律 desktop_ 前缀。

import "time"

// AuthTxn 桌面配对事务:桌面发起 → 浏览器确认 → 桌面轮询换取令牌。
// status: pending/authorized/denied/consumed/expired;15 分钟过期,
// authorized 后换 token 一次性(consumed),防 device_code 重放。
type AuthTxn struct {
	ID            uint       `gorm:"primaryKey;column:id" json:"id"`
	DeviceCode    string     `gorm:"column:device_code;uniqueIndex" json:"device_code"`
	UserCode      string     `gorm:"column:user_code;uniqueIndex" json:"user_code"`
	DeviceName    string     `gorm:"column:device_name" json:"device_name"`
	Platform      string     `gorm:"column:platform" json:"platform"`
	ClientVersion string     `gorm:"column:client_version" json:"client_version"`
	Status        string     `gorm:"column:status" json:"status"`
	UserID        *uint      `gorm:"column:user_id" json:"user_id"`
	DeviceID      *uint      `gorm:"column:device_id" json:"device_id"`
	IP            string     `gorm:"column:ip" json:"ip"`
	ExpiresAt     time.Time  `gorm:"column:expires_at" json:"expires_at"`
	AuthorizedAt  *time.Time `gorm:"column:authorized_at" json:"authorized_at"`
	ConsumedAt    *time.Time `gorm:"column:consumed_at" json:"consumed_at"`
	CreatedAt     time.Time  `gorm:"column:created_at" json:"created_at"`
	UpdatedAt     time.Time  `gorm:"column:updated_at" json:"updated_at"`
	DeletedAt     *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

func (AuthTxn) TableName() string { return "desktop_auth_txn" }

// Device 设备档案。撤销后重新配对会新建一行(旧行保留 revoked 历史)。
type Device struct {
	ID            uint       `gorm:"primaryKey;column:id" json:"id"`
	UserID        uint       `gorm:"column:user_id;index" json:"user_id"`
	Name          string     `gorm:"column:name" json:"name"`
	Platform      string     `gorm:"column:platform" json:"platform"`
	ClientVersion string     `gorm:"column:client_version" json:"client_version"`
	Status        string     `gorm:"column:status" json:"status"`
	LastSeenAt    *time.Time `gorm:"column:last_seen_at" json:"last_seen_at"`
	RevokedAt     *time.Time `gorm:"column:revoked_at" json:"revoked_at"`
	CreatedAt     time.Time  `gorm:"column:created_at" json:"created_at"`
	UpdatedAt     time.Time  `gorm:"column:updated_at" json:"updated_at"`
	DeletedAt     *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

func (Device) TableName() string { return "desktop_device" }

// DeviceSession 设备刷新会话:一设备一 active 会话(UNIQUE device_id),
// refresh_token_hash 每次刷新轮换更新,旧 refresh 立即失效。
type DeviceSession struct {
	ID               uint       `gorm:"primaryKey;column:id" json:"id"`
	DeviceID         uint       `gorm:"column:device_id;uniqueIndex" json:"device_id"`
	RefreshTokenHash string     `gorm:"column:refresh_token_hash" json:"-"`
	Status           string     `gorm:"column:status" json:"status"`
	LastRefreshAt    *time.Time `gorm:"column:last_refresh_at" json:"last_refresh_at"`
	CreatedAt        time.Time  `gorm:"column:created_at" json:"created_at"`
	UpdatedAt        time.Time  `gorm:"column:updated_at" json:"updated_at"`
	DeletedAt        *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

func (DeviceSession) TableName() string { return "desktop_device_session" }

// 事务/设备/会话状态常量。
const (
	TxnStatusPending    = "pending"
	TxnStatusAuthorized = "authorized"
	TxnStatusDenied     = "denied"
	TxnStatusConsumed   = "consumed"
	TxnStatusExpired    = "expired"

	DeviceStatusActive  = "active"
	DeviceStatusRevoked = "revoked"

	SessionStatusActive  = "active"
	SessionStatusRevoked = "revoked"

	// SessionIDPrefix 桌面 access token 的 session_id 前缀(JWTAuth 据此查撤销缓存)。
	SessionIDPrefix = "ds_"
)
