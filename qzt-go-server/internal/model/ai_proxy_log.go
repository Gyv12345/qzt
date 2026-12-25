package model

import "qzt-go-server/pkg/xtime"

// SysAIProxyLog 模型代理调用日志（/open/v1/ai/chat/completions 逐次记录）。
// 借鉴 OneAPI 的日志思路：记录发起员工、token 流量、输入提示词与模型回复，
// 供后台按员工统计与审计查看。纯日志表：只插入不更新；prompt/response 均经
// 截断后落库（超长内容尾部省略），表结构见 docs/sql/ai_proxy_log.sql。
type SysAIProxyLog struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 发起员工用户ID（API Key 归属人 / JWT 用户）
	UserID uint `json:"user_id" gorm:"index;not null;comment:员工用户ID"`
	// 用户名快照（用户改名/删除后仍可追溯）
	Username string `json:"username" gorm:"size:64;comment:用户名快照"`
	// API Key ID（0=JWT 调用）
	APIKeyID uint `json:"api_key_id" gorm:"column:api_key_id;comment:API Key ID(0=JWT)"`
	// API Key 名称快照（JWT 调用为空）
	APIKeyName string `json:"api_key_name" gorm:"size:128;comment:API Key 名称快照"`
	// 认证方式：jwt / api_key
	AuthMethod string `json:"auth_method" gorm:"size:16;comment:认证方式 jwt/api_key"`
	// 调用方 IP
	ClientIP string `json:"client_ip" gorm:"size:45;comment:调用方IP"`
	// IP归属地（查询时由 ipregion 解析填充，不入库）
	Region string `json:"region" gorm:"-"`
	// 实际使用的模型（当前生效 AI 模型档案）
	Model string `json:"model" gorm:"size:64;comment:生效模型"`
	// 是否流式请求
	Stream bool `json:"stream" gorm:"comment:是否流式"`
	// 请求体字节数
	RequestBytes int `json:"request_bytes" gorm:"comment:请求体字节数"`
	// 输入/输出/总 token（来自上游 usage；流式由 include_usage 末包返回）
	PromptTokens     int `json:"prompt_tokens" gorm:"comment:输入token数"`
	CompletionTokens int `json:"completion_tokens" gorm:"comment:输出token数"`
	TotalTokens      int `json:"total_tokens" gorm:"comment:总token数"`
	// 调用耗时（毫秒，从发起上游请求到响应结束）
	LatencyMs int64 `json:"latency_ms" gorm:"comment:调用耗时(毫秒)"`
	// 上游 HTTP 状态码（本地校验失败/开关关闭为 0 或对应错误码）
	HTTPStatus int `json:"http_status" gorm:"column:http_status;comment:HTTP状态码"`
	// ok / error
	Status string `json:"status" gorm:"size:16;comment:ok/error"`
	// 失败原因摘要（截断）
	ErrMsg string `json:"err_msg" gorm:"size:255;comment:失败原因摘要"`
	// 输入消息结构化 JSON（截断，含 role/content/tool_calls/tool_call_id）
	PromptJSON string `json:"prompt_json" gorm:"column:prompt_json;type:mediumtext;comment:输入消息(截断)"`
	// 模型回复文本（截断，含工具调用摘要）
	ResponseText string         `json:"response_text" gorm:"type:mediumtext;comment:模型回复(截断)"`
	CreatedAt    xtime.DateTime `json:"created_at" gorm:"autoCreateTime"`
}

func (SysAIProxyLog) TableName() string { return "sys_ai_proxy_log" }
