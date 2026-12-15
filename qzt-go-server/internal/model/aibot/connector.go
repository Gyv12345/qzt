package aibot

import (
	"qzt-go-server/internal/model/base"
)

// connector.go AI 助手连接器实例(多实例模型,对标 ChatWiki 多渠道接入)。
// 一个「类型」下可挂多个连接器实例:如两个服务号、多个企微客服账号;后续新渠道
// (WhatsApp/抖音私信等)只新增 type 值即可,配置页与管理逻辑零改动。
// 回调路由:消息里的 appid(公众号=appid/企微=corpid)匹配实例——同一回调 URL 服务多实例。
// 存放于本表而非 sys_oauth_config:与 aibot_config 同口径(不在基线内容段,每周重置免疫)。

// 连接器类型(与渠道 channel 值一致;新增渠道在此追加)。
const (
	ConnectorTypeMpSub   = "mp_sub"   // 订阅号(被动回复)
	ConnectorTypeMpSvc   = "mp_svc"   // 服务号(回调+客服消息)
	ConnectorTypeWecomKF = "wecom_kf" // 企微微信客服(回调+拉取)
)

// Connector 连接器实例。
type Connector struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 类型(mp_sub/mp_svc/wecom_kf,新增渠道追加值)
	Type string `json:"type" gorm:"size:20;not null;index;comment:连接器类型"`
	// 实例显示名(如「行简服务号」「客户A企微」)
	Name string `json:"name" gorm:"size:100;not null;comment:实例显示名"`
	// app_id:公众号=appid;企微=corp_id(回调按此匹配实例)
	AppID string `json:"app_id" gorm:"size:128;not null;default:'';index;comment:appid或corpid"`
	// 凭证 secret(公众号 appsecret/企微客服应用 secret;接口脱敏只回尾4;
	// 留空=引用信源管理账号(mp_account,RefAccountID)取其 secret,凭据一处维护)
	Secret string `json:"-" gorm:"size:255;not null;default:'';comment:凭证secret"`
	// 引用信源管理账号 ID(mp_account;>0 且 secret 为空时运行时取引用账号的 secret)
	RefAccountID uint `json:"ref_account_id" gorm:"not null;default:0;comment:引用mp_account(信源管理)账号ID"`
	// 扩展配置 JSON(token/aes_key/open_kf_ids;各类型字段见 service 层)
	Extra string `json:"extra" gorm:"type:text;comment:扩展配置JSON"`
	// 启用(1启用 0停用;启用前置校验凭证齐全)
	Enabled int8 `json:"enabled" gorm:"not null;default:0;index;comment:1启用0停用"`
	// 最近一次成功收发消息时间(unix 秒;0=尚无交互;状态派生依据)
	LastOKAt int64 `json:"last_ok_at" gorm:"not null;default:0;comment:最近成功收发时间"`
	// 备注
	Remark string `json:"remark" gorm:"size:255;not null;default:'';comment:备注"`

	base.BaseModel
}

func (Connector) TableName() string { return "aibot_connector" }

// ConnectorExtra 扩展配置(Extra JSON;各类型共用,字段按需填写)。
type ConnectorExtra struct {
	Token     string   `json:"token"`       // 回调配置 Token
	AESKey    string   `json:"aes_key"`     // 回调 EncodingAESKey(43字符;空=明文模式)
	OpenKfIDs []string `json:"open_kf_ids"` // 企微客服接管账号(空=全部)
	OriginID  string   `json:"origin_id"`  // 公众号原始ID gh_(明文模式多实例路由用,可选)
}
