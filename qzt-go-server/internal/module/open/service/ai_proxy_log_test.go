package service

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

func TestParseProxyRequest(t *testing.T) {
	body := []byte(`{
		"model":"caller",
		"stream":true,
		"messages":[
			{"role":"system","content":"你是助手"},
			{"role":"user","content":[{"type":"text","text":"查客户"},{"type":"image_url","image_url":{"url":"http://x"}}]},
			{"role":"assistant","content":"","tool_calls":[{"id":"c1","type":"function","function":{"name":"get_customers","arguments":"{\"limit\":10}"}}]},
			{"role":"tool","tool_call_id":"c1","content":"[]"}
		]
	}`)
	info := ParseProxyRequest(body)
	if !info.Stream {
		t.Fatal("stream = false, want true")
	}
	var msgs []ProxyPromptMessage
	if err := json.Unmarshal([]byte(info.PromptJSON), &msgs); err != nil {
		t.Fatalf("prompt json invalid: %v (%s)", err, info.PromptJSON)
	}
	if len(msgs) != 4 {
		t.Fatalf("len(msgs) = %d, want 4", len(msgs))
	}
	if msgs[0].Role != "system" || msgs[0].Content != "你是助手" {
		t.Errorf("msg[0] = %+v", msgs[0])
	}
	if msgs[1].Content != "查客户" {
		t.Errorf("array content = %q, want 查客户", msgs[1].Content)
	}
	if len(msgs[2].ToolCalls) != 1 || msgs[2].ToolCalls[0].Name != "get_customers" {
		t.Errorf("tool_calls = %+v", msgs[2].ToolCalls)
	}
	if msgs[3].ToolCallID != "c1" {
		t.Errorf("tool_call_id = %q", msgs[3].ToolCallID)
	}

	// 非流式 / 非法 body
	if info := ParseProxyRequest([]byte(`{"messages":[]}`)); info.Stream {
		t.Error("stream should be false")
	}
	if info := ParseProxyRequest([]byte(`not-json`)); info.PromptJSON != "" || info.Stream {
		t.Errorf("invalid body info = %+v, want zero", info)
	}
}

func TestParseProxyRequestTruncatesLongPrompt(t *testing.T) {
	long := strings.Repeat("中", 10000)
	body, _ := json.Marshal(map[string]any{
		"messages": []map[string]any{{"role": "user", "content": long}},
	})
	info := ParseProxyRequest(body)
	var msgs []ProxyPromptMessage
	if err := json.Unmarshal([]byte(info.PromptJSON), &msgs); err != nil {
		t.Fatalf("prompt json invalid: %v", err)
	}
	if len(msgs) != 1 || !msgs[0].Truncated {
		t.Fatalf("msgs = %+v, want one truncated message", msgs)
	}
	if len(msgs[0].Content) > 10<<10 {
		t.Errorf("content not truncated: %d bytes", len(msgs[0].Content))
	}
	if !utf8.ValidString(msgs[0].Content) {
		t.Error("truncated content is not valid UTF-8")
	}

	// 消息非常多时总长度仍需有界
	msgsRaw := make([]map[string]any, 0, 300)
	for i := 0; i < 300; i++ {
		msgsRaw = append(msgsRaw, map[string]any{"role": "user", "content": long})
	}
	huge, _ := json.Marshal(map[string]any{"messages": msgsRaw})
	info2 := ParseProxyRequest(huge)
	if len(info2.PromptJSON) > maxPromptTotalBytes+3 {
		t.Errorf("prompt json too large: %d bytes", len(info2.PromptJSON))
	}
}

func TestParseProxyJSONResponse(t *testing.T) {
	body := []byte(`{
		"choices":[{"message":{"content":"好的","reasoning_content":"先想想","tool_calls":[
			{"id":"t1","type":"function","function":{"name":"crm_search","arguments":"{\"q\":\"a\"}"}}
		]}}],
		"usage":{"prompt_tokens":12,"completion_tokens":8,"total_tokens":20}
	}`)
	cap := ParseProxyJSONResponse(body)
	if cap.PromptTokens != 12 || cap.CompletionTokens != 8 || cap.TotalTokens != 20 {
		t.Errorf("usage = %+v", cap)
	}
	if !strings.Contains(cap.ResponseText, "好的") ||
		!strings.Contains(cap.ResponseText, "先想想") ||
		!strings.Contains(cap.ResponseText, "[tool_call] crm_search") {
		t.Errorf("response text = %q", cap.ResponseText)
	}
	if cap.ErrMsg != "" {
		t.Errorf("errMsg = %q", cap.ErrMsg)
	}

	errCap := ParseProxyJSONResponse([]byte(`{"error":{"message":"quota exceeded"}}`))
	if errCap.ErrMsg != "quota exceeded" {
		t.Errorf("errMsg = %q", errCap.ErrMsg)
	}
}

func TestSSEProxyCollector(t *testing.T) {
	stream := "data: {\"choices\":[{\"delta\":{\"content\":\"你好\"}}]}\n\n" +
		"data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"思考\"}}]}\n\n" +
		"data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"c1\",\"function\":{\"name\":\"get_customers\",\"arguments\":\"{\\\"lim\"}}]}}]}\n\n" +
		"data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"it\\\":5}\"}}]}}]}\n\n" +
		"data: {\"choices\":[],\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":4,\"total_tokens\":14}}\n\n" +
		"data: [DONE]\n\n"

	// 按 7 字节切片喂入，验证跨 chunk 断行处理。
	c := NewSSEProxyCollector()
	for i := 0; i < len(stream); i += 7 {
		end := i + 7
		if end > len(stream) {
			end = len(stream)
		}
		c.Write([]byte(stream[i:end]))
	}
	cap := c.Finish()
	if cap.PromptTokens != 10 || cap.CompletionTokens != 4 || cap.TotalTokens != 14 {
		t.Errorf("usage = %+v", cap)
	}
	if !strings.Contains(cap.ResponseText, "你好") || !strings.Contains(cap.ResponseText, "思考") {
		t.Errorf("response text = %q", cap.ResponseText)
	}
	if !strings.Contains(cap.ResponseText, "get_customers") || !strings.Contains(cap.ResponseText, `{"limit":5}`) {
		t.Errorf("tool call not reassembled: %q", cap.ResponseText)
	}
	if cap.ErrMsg != "" {
		t.Errorf("errMsg = %q", cap.ErrMsg)
	}

	// 末行没有换行时 Finish 也要冲刷
	c2 := NewSSEProxyCollector()
	c2.Write([]byte(`data: {"choices":[{"delta":{"content":"尾行"}}]}`))
	cap2 := c2.Finish()
	if !strings.Contains(cap2.ResponseText, "尾行") {
		t.Errorf("last line without newline lost: %q", cap2.ResponseText)
	}

	// 流内 error 事件
	c3 := NewSSEProxyCollector()
	c3.Write([]byte("data: {\"error\":{\"message\":\"rate limit\"}}\n\n"))
	if cap3 := c3.Finish(); cap3.ErrMsg != "rate limit" {
		t.Errorf("errMsg = %q, want rate limit", cap3.ErrMsg)
	}
}

func TestExtractProxyErrorMessage(t *testing.T) {
	if got := ExtractProxyErrorMessage([]byte(`{"error":{"message":"bad key"}}`)); got != "bad key" {
		t.Errorf("json error = %q", got)
	}
	if got := ExtractProxyErrorMessage([]byte("plain failure")); got != "plain failure" {
		t.Errorf("plain error = %q", got)
	}
	if got := ExtractProxyErrorMessage(nil); got == "" {
		t.Error("empty body should still return fallback message")
	}
}

func TestTruncateUTF8(t *testing.T) {
	s := strings.Repeat("中", 10)
	out, cut := truncateUTF8(s, 7)
	if !cut {
		t.Error("want cut")
	}
	if !utf8.ValidString(out) || len(out) > 7 {
		t.Errorf("invalid truncation: len=%d valid=%v", len(out), utf8.ValidString(out))
	}
	if out2, cut2 := truncateUTF8("abc", 7); cut2 || out2 != "abc" {
		t.Errorf("short string changed: %q %v", out2, cut2)
	}
}

func TestProxyCallRecordToModel(t *testing.T) {
	meta := ProxyCallMeta{UserID: 7, Username: "zhangsan", APIKeyID: 3, APIKeyName: "DSH", AuthMethod: "api_key", ClientIP: "1.2.3.4"}
	rec := NewProxyCallRecord(meta, []byte(`{"stream":true,"messages":[{"role":"user","content":"hi"}]}`))
	rec.Model = "deepseek-chat"
	rec.ApplyResponseCapture(200, ProxyResponseCapture{
		ResponseText: "hello", PromptTokens: 5, CompletionTokens: 2, TotalTokens: 7,
	})
	rec.StartedAt = time.Now().Add(-50 * time.Millisecond)
	m := rec.toModel()
	if m.UserID != 7 || m.Username != "zhangsan" || m.APIKeyID != 3 || m.APIKeyName != "DSH" || m.AuthMethod != "api_key" || m.ClientIP != "1.2.3.4" {
		t.Errorf("meta not mapped: %+v", m)
	}
	if m.Model != "deepseek-chat" || !m.Stream || m.Status != "ok" || m.TotalTokens != 7 || m.ResponseText != "hello" {
		t.Errorf("record not mapped: %+v", m)
	}
	if m.PromptJSON == "" || m.RequestBytes == 0 || m.LatencyMs < 0 {
		t.Errorf("prompt/request/latency missing: %+v", m)
	}

	rec.MarkError(502, strings.Repeat("e", 500))
	rec2 := rec.toModel()
	if rec2.Status != "error" || len(rec2.ErrMsg) > maxErrMsgBytes+20 {
		t.Errorf("error fields: status=%s len(err)=%d", rec2.Status, len(rec2.ErrMsg))
	}
}
