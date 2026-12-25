// ai_proxy_log.go 模型代理调用日志：请求/响应采集（纯函数 + SSE 增量解析）
// 与落库封装。handler 负责边透传边喂数据，格式解析与截断集中在本文件，便于单测。
package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"qzt-go-server/internal/model"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xlogger"
	"qzt-go-server/pkg/xtime"
)

const (
	// maxPromptTotalBytes prompt_json 落库上限（超长裁剪）。
	maxPromptTotalBytes = 64 << 10
	// maxResponseTextBytes response_text 落库上限。
	maxResponseTextBytes = 64 << 10
	// maxCapturedResponseBytes 非流式响应/错误体在内存中的捕获上限。
	maxCapturedResponseBytes = 2 << 20
	// maxErrMsgBytes err_msg 列上限（VARCHAR(255)）。
	maxErrMsgBytes = 250
)

// ProxyPromptMessage 落库的输入消息（截断后）。
type ProxyPromptMessage struct {
	Role       string                `json:"role"`
	Name       string                `json:"name,omitempty"`
	Content    string                `json:"content,omitempty"`
	ToolCallID string                `json:"tool_call_id,omitempty"`
	ToolCalls  []ProxyPromptToolCall `json:"tool_calls,omitempty"`
	Truncated  bool                  `json:"truncated,omitempty"`
}

// ProxyPromptToolCall 落库的工具调用摘要。
type ProxyPromptToolCall struct {
	ID        string `json:"id,omitempty"`
	Name      string `json:"name,omitempty"`
	Arguments string `json:"arguments,omitempty"`
}

// ProxyRequestInfo 从代理请求体提取的记账信息。
type ProxyRequestInfo struct {
	PromptJSON string
	Stream     bool
}

// ParseProxyRequest 解析请求体里的 messages（结构化、截断）与 stream 标记。
// 请求体非法时返回空 prompt 与 stream=false，由上游校验报错。
func ParseProxyRequest(body []byte) ProxyRequestInfo {
	var payload struct {
		Messages []json.RawMessage `json:"messages"`
		Stream   json.RawMessage   `json:"stream"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return ProxyRequestInfo{}
	}
	stream := false
	if len(payload.Stream) > 0 {
		_ = json.Unmarshal(payload.Stream, &stream)
		if !stream {
			var s string
			if json.Unmarshal(payload.Stream, &s) == nil {
				stream = s == "true"
			}
		}
	}
	return ProxyRequestInfo{PromptJSON: buildPromptJSON(payload.Messages), Stream: stream}
}

type rawProxyMessage struct {
	Role       string             `json:"role"`
	Name       string             `json:"name"`
	Content    json.RawMessage    `json:"content"`
	ToolCallID string             `json:"tool_call_id"`
	ToolCalls  []rawProxyToolCall `json:"tool_calls"`
}

type rawProxyToolCall struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
	Function  struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

func buildPromptJSON(raws []json.RawMessage) string {
	if len(raws) == 0 {
		return ""
	}
	msgs := make([]rawProxyMessage, 0, len(raws))
	for _, raw := range raws {
		var m rawProxyMessage
		if err := json.Unmarshal(raw, &m); err != nil {
			continue
		}
		msgs = append(msgs, m)
	}
	if len(msgs) == 0 {
		return ""
	}

	// 先按常规上限逐级收缩，绝大多数会话第一档就能装下。
	caps := []int{8 << 10, 4 << 10, 2 << 10, 1 << 10, 512, 256}
	var trimmed []ProxyPromptMessage
	var marshaled []byte
	for _, capBytes := range caps {
		trimmed = buildProxyPromptMessages(msgs, capBytes)
		marshaled, _ = json.Marshal(trimmed)
		if len(marshaled) <= maxPromptTotalBytes {
			return string(marshaled)
		}
	}
	// 消息数极多仍超限：保留首条（通常为 system 指令）与尽可能多的最新消息。
	keptRev := make([]ProxyPromptMessage, 0, len(trimmed))
	size := 0
	for i := len(trimmed) - 1; i >= 1; i-- {
		b, _ := json.Marshal(trimmed[i])
		if size+len(b)+1 > maxPromptTotalBytes-512 {
			break
		}
		keptRev = append(keptRev, trimmed[i])
		size += len(b) + 1
	}
	out := make([]ProxyPromptMessage, 0, len(keptRev)+2)
	out = append(out, trimmed[0])
	out = append(out, ProxyPromptMessage{Role: "system", Content: "…（更早的消息因超长已省略）", Truncated: true})
	for i := len(keptRev) - 1; i >= 0; i-- {
		out = append(out, keptRev[i])
	}
	b, _ := json.Marshal(out)
	if len(b) > maxPromptTotalBytes {
		return string(b[:maxPromptTotalBytes])
	}
	return string(b)
}

func buildProxyPromptMessages(msgs []rawProxyMessage, contentCap int) []ProxyPromptMessage {
	out := make([]ProxyPromptMessage, 0, len(msgs))
	argsCap := contentCap / 2
	if argsCap < 128 {
		argsCap = 128
	}
	for _, m := range msgs {
		pm := ProxyPromptMessage{Role: m.Role, Name: m.Name, ToolCallID: m.ToolCallID}
		content := messageContentToString(m.Content)
		content, cut := truncateUTF8(content, contentCap)
		pm.Content = content
		pm.Truncated = cut
		for _, tc := range m.ToolCalls {
			name := tc.Function.Name
			if name == "" {
				name = tc.Name
			}
			args := tc.Function.Arguments
			if args == "" {
				args = tc.Arguments
			}
			trimmedArgs, cutArgs := truncateUTF8(args, argsCap)
			if cutArgs {
				pm.Truncated = true
			}
			pm.ToolCalls = append(pm.ToolCalls, ProxyPromptToolCall{ID: tc.ID, Name: name, Arguments: trimmedArgs})
		}
		out = append(out, pm)
	}
	return out
}

// messageContentToString 处理 OpenAI messages.content 的两种形态：字符串或分段数组。
func messageContentToString(raw json.RawMessage) string {
	if len(raw) == 0 || bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		return ""
	}
	var s string
	if err := json.Unmarshal(raw, &s); err == nil {
		return s
	}
	var parts []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	if err := json.Unmarshal(raw, &parts); err == nil {
		var b strings.Builder
		for _, p := range parts {
			if p.Text != "" {
				if b.Len() > 0 {
					b.WriteString("\n")
				}
				b.WriteString(p.Text)
			}
		}
		if b.Len() > 0 {
			return b.String()
		}
	}
	return string(raw)
}

// ComposeProxyResponseText 把模型回复（content/思考/工具调用）拼成可读文本。
func ComposeProxyResponseText(content, reasoning string, calls []ProxyPromptToolCall) string {
	var sections []string
	if content != "" {
		sections = append(sections, content)
	}
	if reasoning != "" {
		sections = append(sections, "[思考过程]\n"+reasoning)
	}
	if len(calls) > 0 {
		lines := make([]string, 0, len(calls))
		for _, tc := range calls {
			name := tc.Name
			if name == "" {
				name = "tool"
			}
			args := tc.Arguments
			if args == "" {
				args = "{}"
			}
			lines = append(lines, fmt.Sprintf("[tool_call] %s %s", name, args))
		}
		sections = append(sections, strings.Join(lines, "\n"))
	}
	return strings.Join(sections, "\n\n")
}

// ProxyResponseCapture 一次响应的解析结果。
type ProxyResponseCapture struct {
	ResponseText     string
	PromptTokens     int
	CompletionTokens int
	TotalTokens      int
	ErrMsg           string
}

// ParseProxyJSONResponse 解析非流式 OpenAI chat completions 响应体。
func ParseProxyJSONResponse(body []byte) ProxyResponseCapture {
	var r struct {
		Choices []struct {
			Message struct {
				Content          string `json:"content"`
				ReasoningContent string `json:"reasoning_content"`
				ToolCalls        []struct {
					ID       string `json:"id"`
					Function struct {
						Name      string `json:"name"`
						Arguments string `json:"arguments"`
					} `json:"function"`
				} `json:"tool_calls"`
			} `json:"message"`
		} `json:"choices"`
		Usage *struct {
			PromptTokens     int `json:"prompt_tokens"`
			CompletionTokens int `json:"completion_tokens"`
			TotalTokens      int `json:"total_tokens"`
		} `json:"usage"`
		Error *struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &r); err != nil {
		return ProxyResponseCapture{ResponseText: truncateText(string(body), maxResponseTextBytes)}
	}
	out := ProxyResponseCapture{}
	if r.Error != nil && r.Error.Message != "" {
		out.ErrMsg = truncateText(r.Error.Message, maxErrMsgBytes)
	}
	if r.Usage != nil {
		out.PromptTokens = r.Usage.PromptTokens
		out.CompletionTokens = r.Usage.CompletionTokens
		out.TotalTokens = r.Usage.TotalTokens
	}
	if len(r.Choices) > 0 {
		msg := r.Choices[0].Message
		calls := make([]ProxyPromptToolCall, 0, len(msg.ToolCalls))
		for _, tc := range msg.ToolCalls {
			calls = append(calls, ProxyPromptToolCall{ID: tc.ID, Name: tc.Function.Name, Arguments: tc.Function.Arguments})
		}
		out.ResponseText = truncateText(ComposeProxyResponseText(msg.Content, msg.ReasoningContent, calls), maxResponseTextBytes)
	}
	return out
}

// ParseProxyErrorResponse 解析上游非 2xx 响应体：error.message 入 err，
// 原始错误体（截断）入 response_text 便于后台查看。
func ParseProxyErrorResponse(body []byte) ProxyResponseCapture {
	return ProxyResponseCapture{
		ResponseText: truncateText(strings.TrimSpace(string(body)), maxResponseTextBytes),
		ErrMsg:       ExtractProxyErrorMessage(body),
	}
}

// ExtractProxyErrorMessage 从上游错误体提取 error.message；非 JSON 时回退原始文本。
func ExtractProxyErrorMessage(body []byte) string {
	var r struct {
		Error *struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if json.Unmarshal(body, &r) == nil && r.Error != nil && r.Error.Message != "" {
		return truncateText(r.Error.Message, maxErrMsgBytes)
	}
	text := strings.TrimSpace(string(body))
	if text == "" {
		text = "上游返回错误"
	}
	return truncateText(text, maxErrMsgBytes)
}

type sseToolCall struct {
	id   string
	name string
	args strings.Builder
}

// SSEProxyCollector 流式响应增量收集器：逐块吃上游 SSE 字节，提取末尾 usage
// chunk 与 delta content/tool_calls，不改变转发的字节流。
type SSEProxyCollector struct {
	lineBuf          []byte
	content          strings.Builder
	reasoning        strings.Builder
	toolCalls        map[int]*sseToolCall
	promptTokens     int
	completionTokens int
	totalTokens      int
	errMsg           string
	contentBytes     int
}

func NewSSEProxyCollector() *SSEProxyCollector {
	return &SSEProxyCollector{toolCalls: map[int]*sseToolCall{}}
}

// Write 喂入上游 SSE 原始字节（可任意分片）。
func (c *SSEProxyCollector) Write(p []byte) {
	c.lineBuf = append(c.lineBuf, p...)
	for {
		idx := bytes.IndexByte(c.lineBuf, '\n')
		if idx < 0 {
			return
		}
		line := string(c.lineBuf[:idx])
		c.lineBuf = c.lineBuf[idx+1:]
		c.processLine(strings.TrimRight(line, "\r"))
	}
}

func (c *SSEProxyCollector) processLine(line string) {
	trimmed := strings.TrimSpace(line)
	if !strings.HasPrefix(trimmed, "data:") {
		return
	}
	data := strings.TrimSpace(strings.TrimPrefix(trimmed, "data:"))
	if data == "" || data == "[DONE]" {
		return
	}
	var chunk struct {
		Choices []struct {
			Delta struct {
				Content          string `json:"content"`
				ReasoningContent string `json:"reasoning_content"`
				ToolCalls        []struct {
					Index    int    `json:"index"`
					ID       string `json:"id"`
					Function struct {
						Name      string `json:"name"`
						Arguments string `json:"arguments"`
					} `json:"function"`
				} `json:"tool_calls"`
			} `json:"delta"`
		} `json:"choices"`
		Usage *struct {
			PromptTokens     int `json:"prompt_tokens"`
			CompletionTokens int `json:"completion_tokens"`
			TotalTokens      int `json:"total_tokens"`
		} `json:"usage"`
		Error *struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal([]byte(data), &chunk); err != nil {
		return
	}
	if chunk.Error != nil && chunk.Error.Message != "" {
		c.errMsg = truncateText(chunk.Error.Message, maxErrMsgBytes)
	}
	if chunk.Usage != nil {
		c.promptTokens = chunk.Usage.PromptTokens
		c.completionTokens = chunk.Usage.CompletionTokens
		c.totalTokens = chunk.Usage.TotalTokens
	}
	for _, ch := range chunk.Choices {
		if ch.Delta.Content != "" {
			c.appendContent(&c.content, ch.Delta.Content)
		}
		if ch.Delta.ReasoningContent != "" {
			c.appendContent(&c.reasoning, ch.Delta.ReasoningContent)
		}
		for _, tc := range ch.Delta.ToolCalls {
			item, ok := c.toolCalls[tc.Index]
			if !ok {
				item = &sseToolCall{}
				c.toolCalls[tc.Index] = item
			}
			if tc.ID != "" && item.id == "" {
				item.id = tc.ID
			}
			if tc.Function.Name != "" && item.name == "" {
				item.name = tc.Function.Name
			}
			if tc.Function.Arguments != "" && item.args.Len() < maxResponseTextBytes {
				item.args.WriteString(tc.Function.Arguments)
			}
		}
	}
}

func (c *SSEProxyCollector) appendContent(b *strings.Builder, s string) {
	if c.contentBytes >= maxResponseTextBytes {
		return
	}
	remain := maxResponseTextBytes - c.contentBytes
	if len(s) > remain {
		s = truncateText(s, remain)
	}
	b.WriteString(s)
	c.contentBytes += len(s)
}

// Finish 结束收集：冲刷最后一行未换行的缓冲，汇总为解析结果。
func (c *SSEProxyCollector) Finish() ProxyResponseCapture {
	if len(c.lineBuf) > 0 {
		c.processLine(strings.TrimRight(string(c.lineBuf), "\r"))
		c.lineBuf = nil
	}
	indexes := make([]int, 0, len(c.toolCalls))
	for idx := range c.toolCalls {
		indexes = append(indexes, idx)
	}
	sort.Ints(indexes)
	calls := make([]ProxyPromptToolCall, 0, len(indexes))
	for _, idx := range indexes {
		tc := c.toolCalls[idx]
		calls = append(calls, ProxyPromptToolCall{ID: tc.id, Name: tc.name, Arguments: tc.args.String()})
	}
	return ProxyResponseCapture{
		ResponseText:     truncateText(ComposeProxyResponseText(c.content.String(), c.reasoning.String(), calls), maxResponseTextBytes),
		PromptTokens:     c.promptTokens,
		CompletionTokens: c.completionTokens,
		TotalTokens:      c.totalTokens,
		ErrMsg:           c.errMsg,
	}
}

// ProxyCallMeta 调用方身份（来自认证上下文）。
type ProxyCallMeta struct {
	UserID     uint
	Username   string
	APIKeyID   uint
	APIKeyName string
	AuthMethod string
	ClientIP   string
}

// ProxyCallRecord 一次代理调用的记账草稿。
type ProxyCallRecord struct {
	Meta             ProxyCallMeta
	Model            string
	Stream           bool
	PromptJSON       string
	RequestBytes     int
	StartedAt        time.Time
	HTTPStatus       int
	Status           string
	ErrMsg           string
	PromptTokens     int
	CompletionTokens int
	TotalTokens      int
	ResponseText     string
}

// NewProxyCallRecord 构造记账草稿（解析请求提示词与流式标记）。
func NewProxyCallRecord(meta ProxyCallMeta, body []byte) *ProxyCallRecord {
	info := ParseProxyRequest(body)
	return &ProxyCallRecord{
		Meta:         meta,
		Stream:       info.Stream,
		PromptJSON:   info.PromptJSON,
		RequestBytes: len(body),
		StartedAt:    time.Now(),
		Status:       "ok",
	}
}

// MarkError 标记本次调用失败。
func (r *ProxyCallRecord) MarkError(httpStatus int, msg string) {
	r.HTTPStatus = httpStatus
	r.Status = "error"
	r.ErrMsg = truncateText(msg, maxErrMsgBytes)
}

// ApplyResponseCapture 应用响应解析结果；errMsg 非空时记为 error。
func (r *ProxyCallRecord) ApplyResponseCapture(httpStatus int, cap ProxyResponseCapture) {
	r.HTTPStatus = httpStatus
	r.PromptTokens = cap.PromptTokens
	r.CompletionTokens = cap.CompletionTokens
	r.TotalTokens = cap.TotalTokens
	r.ResponseText = truncateText(cap.ResponseText, maxResponseTextBytes)
	if cap.ErrMsg != "" {
		r.Status = "error"
		r.ErrMsg = truncateText(cap.ErrMsg, maxErrMsgBytes)
	}
	if httpStatus >= 400 {
		r.Status = "error"
	}
}

func (r *ProxyCallRecord) toModel() *model.SysAIProxyLog {
	now := time.Now()
	latency := now.Sub(r.StartedAt).Milliseconds()
	if latency < 0 {
		latency = 0
	}
	return &model.SysAIProxyLog{
		UserID:           r.Meta.UserID,
		Username:         r.Meta.Username,
		APIKeyID:         r.Meta.APIKeyID,
		APIKeyName:       r.Meta.APIKeyName,
		AuthMethod:       r.Meta.AuthMethod,
		ClientIP:         r.Meta.ClientIP,
		Model:            r.Model,
		Stream:           r.Stream,
		RequestBytes:     r.RequestBytes,
		PromptTokens:     r.PromptTokens,
		CompletionTokens: r.CompletionTokens,
		TotalTokens:      r.TotalTokens,
		LatencyMs:        latency,
		HTTPStatus:       r.HTTPStatus,
		Status:           r.Status,
		ErrMsg:           r.ErrMsg,
		PromptJSON:       r.PromptJSON,
		ResponseText:     r.ResponseText,
		CreatedAt:        xtime.NewDateTime(now),
	}
}

// RecordProxyCall 把一次代理调用日志落库（失败只记错误日志，不影响响应）。
func (s *AIProxyService) RecordProxyCall(rec *ProxyCallRecord) {
	if rec == nil {
		return
	}
	if rec.Status == "" {
		rec.Status = "ok"
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := repository.NewAIProxyLogRepo().Create(ctx, rec.toModel()); err != nil {
		xlogger.ErrorfCtx(ctx, "ai proxy log: save failed user=%d: %v", rec.Meta.UserID, err)
	}
}

// truncateUTF8 按字节上限截断且不切坏 UTF-8 字符（返回是否发生截断）。
func truncateUTF8(s string, maxBytes int) (string, bool) {
	if maxBytes <= 0 || len(s) <= maxBytes {
		return s, false
	}
	b := []byte(s)[:maxBytes]
	for len(b) > 0 && !utf8.Valid(b) {
		b = b[:len(b)-1]
	}
	return string(b), true
}

func truncateText(s string, maxBytes int) string {
	out, cut := truncateUTF8(s, maxBytes)
	if cut {
		return out + "…(已截断)"
	}
	return out
}
