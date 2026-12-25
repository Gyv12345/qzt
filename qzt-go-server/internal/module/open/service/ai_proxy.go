// ai_proxy.go 行简模型代理服务：让外部 agent（DeepSeek Harness 等）用行简
// API Key 直接复用「AI 模型」档案里配置的模型，无需再次填写供应商密钥。
//
// 成本闸门与 AI 助手同款：sys_config ai.chat_enabled=1 才可用（后台可关）。
// 供应商三元组由 internal/pkg/llm 的生效客户端持有，本服务不接触明文 Key。
package service

import (
	"context"
	"errors"
	"net/http"

	"qzt-go-server/internal/pkg/llm"
	"qzt-go-server/internal/pkg/setting"
)

// AIProxyEnabledKey AI 能力总开关（与 /api/ai/chat 共用，写入后缓存自动刷新）。
const AIProxyEnabledKey = "ai.chat_enabled"

// ErrAIProxyDisabled 总开关关闭时的对外错误。
var ErrAIProxyDisabled = errors.New("AI 能力未开启，请在 系统管理 → 参数配置 中开启 ai.chat_enabled")

// AIModelInfo OpenAI 模型列表中的一行。
type AIModelInfo struct {
	ID      string `json:"id"`
	Object  string `json:"object"`
	OwnedBy string `json:"owned_by"`
}

// AIModelList OpenAI GET /models 响应。
type AIModelList struct {
	Object string        `json:"object"`
	Data   []AIModelInfo `json:"data"`
}

// AIProxyService 模型代理服务。
type AIProxyService struct{}

// NewAIProxyService 构造服务。
func NewAIProxyService() *AIProxyService { return &AIProxyService{} }

// Enabled 报告 AI 能力总开关是否开启。
func (s *AIProxyService) Enabled(ctx context.Context) bool {
	return setting.Get(ctx, AIProxyEnabledKey) == "1"
}

// ChatCompletion 转发一段 OpenAI 兼容请求体，返回未读取的上游响应。
func (s *AIProxyService) ChatCompletion(ctx context.Context, body []byte) (*http.Response, error) {
	if !s.Enabled(ctx) {
		return nil, ErrAIProxyDisabled
	}
	return llm.Default().ProxyChatCompletion(ctx, body)
}

// EffectiveModel 当前生效模型名（日志记账用；网关未装配/未配置时可能为空）。
func (s *AIProxyService) EffectiveModel() string {
	model, _, _ := llm.Default().ProfileInfo()
	return model
}

// Models 返回当前生效模型（OpenAI 兼容列表；未配置时为空列表，客户端据此提示）。
func (s *AIProxyService) Models() AIModelList {
	out := AIModelList{Object: "list", Data: []AIModelInfo{}}
	model, _, configured := llm.Default().ProfileInfo()
	if configured && model != "" {
		out.Data = append(out.Data, AIModelInfo{ID: model, Object: "model", OwnedBy: "qzt"})
	}
	return out
}
