package llm

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"
)

// proxy.go 入站代理：把外部客户端（DSH 等 OpenAI 兼容调用方）的
// chat/completions 请求转发到当前生效的模型档案。
//
// 与 Chat 的区别：Chat 是「进程内业务代码 → 供应商」的出站调用，负责重试/限流/
// 缓存/记账；本文件是「外部 agent → 行简 → 供应商」的透传通道，必须保留流式
// (SSE) 与工具调用原样，因此不聚合响应、不改写 choices。
//
// 安全边界：供应商 API Key 只在本包内读取，绝不写入响应或日志；请求体里的
// model 一律被替换为当前生效档案的模型，调用方不能借代理指定别的模型。

// proxyHTTPClient 透传专用客户端：不设整体超时（长 agent 回合与流式响应都可能
// 持续很久），只限制等待响应头的时间，请求生命周期由调用方 context 控制。
var proxyHTTPClient = func() *http.Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.ResponseHeaderTimeout = 2 * time.Minute
	return &http.Client{Transport: transport}
}()

// ProfileInfo 当前生效档案的可公开信息（模型名与端点根地址，不含 Key）。
// configured=false 表示网关未装配或未配置 API Key。
func (c *Client) ProfileInfo() (model string, baseURL string, configured bool) {
	if c == nil {
		return "", "", false
	}
	model = c.opts.Model
	if p, ok := c.provider.(*openAICompat); ok {
		baseURL = p.baseURL
	}
	return model, baseURL, c.opts.APIKey != ""
}

// ProxyChatCompletion 把一段 OpenAI 兼容的 chat completions 请求体转发给当前
// 生效档案的供应商，返回未读取的原始响应（调用方负责关闭 Body 并原样回写，
// 流式响应因此保持逐块透传）。
//
// 只做三件事：校验请求体、强制覆盖 model、注入供应商凭据。messages/tools/
// stream/temperature 等字段全部原样透传。
func (c *Client) ProxyChatCompletion(ctx context.Context, body []byte) (*http.Response, error) {
	if c == nil {
		return nil, ErrNotInitialized
	}
	if c.opts.APIKey == "" {
		return nil, ErrNotConfigured
	}
	p, ok := c.provider.(*openAICompat)
	if !ok {
		return nil, errors.New("llm: provider does not support proxying")
	}

	var payload map[string]json.RawMessage
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("llm: invalid request body: %w", err)
	}
	if _, ok := payload["messages"]; !ok {
		return nil, errors.New("llm: messages is required")
	}
	modelJSON, err := json.Marshal(c.opts.Model)
	if err != nil {
		return nil, fmt.Errorf("llm: encode model: %w", err)
	}
	payload["model"] = modelJSON
	// 流式请求强制带 stream_options.include_usage=true：上游才会在最后一个
	// SSE chunk 返回 usage，代理层据此记账 token；客户端已有 stream_options
	// 时只合并 include_usage，其余字段原样保留。
	stream := isTrueJSON(payload["stream"])
	if stream {
		payload["stream_options"] = withIncludeUsage(payload["stream_options"])
	}
	rewritten, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("llm: encode request: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.baseURL+"/chat/completions", bytes.NewReader(rewritten))
	if err != nil {
		return nil, fmt.Errorf("llm: build upstream request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+p.apiKey)
	if stream {
		req.Header.Set("Accept", "text/event-stream")
	}

	resp, err := proxyHTTPClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("llm: upstream request failed: %w", err)
	}
	return resp, nil
}

// isTrueJSON 判断 JSON 原始值是否为布尔 true（容忍空白）。
func isTrueJSON(raw json.RawMessage) bool {
	return bytes.Equal(bytes.TrimSpace(raw), []byte("true"))
}

// withIncludeUsage 在流式请求的 stream_options 上强制置 include_usage=true，
// 保留客户端已传的其他 stream_options 字段；原值不是 JSON 对象时直接替换。
func withIncludeUsage(raw json.RawMessage) json.RawMessage {
	opts := map[string]json.RawMessage{}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &opts); err != nil || opts == nil {
			// 原值不是对象或为 null 时整体替换，确保后续赋值不会写 nil map。
			opts = map[string]json.RawMessage{}
		}
	}
	opts["include_usage"] = json.RawMessage("true")
	b, err := json.Marshal(opts)
	if err != nil {
		return json.RawMessage(`{"include_usage":true}`)
	}
	return b
}
