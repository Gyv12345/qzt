package llm

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// TestProxyChatCompletion 验证代理的三条硬约束：模型被强制覆盖、供应商凭据
// 由服务端注入、上游响应原样返回（流式片段不丢）。
func TestProxyChatCompletion(t *testing.T) {
	var gotAuth, gotModel string
	var gotStreamOptions map[string]any
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/chat/completions" {
			t.Errorf("unexpected path %q", r.URL.Path)
		}
		gotAuth = r.Header.Get("Authorization")
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("decode upstream body: %v", err)
		}
		gotModel, _ = body["model"].(string)
		gotStreamOptions, _ = body["stream_options"].(map[string]any)
		w.Header().Set("Content-Type", "text/event-stream")
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, "data: {\"choices\":[{\"delta\":{\"content\":\"hi\"}}]}\n\n")
		_, _ = io.WriteString(w, "data: [DONE]\n\n")
	}))
	defer upstream.Close()

	client := NewClient(Options{BaseURL: upstream.URL, APIKey: "sk-secret", Model: "qzt-model"})
	resp, err := client.ProxyChatCompletion(context.Background(), []byte(`{"model":"caller-model","messages":[{"role":"user","content":"hello"}],"stream":true,"stream_options":{"x_keep":"yes"}}`))
	if err != nil {
		t.Fatalf("ProxyChatCompletion: %v", err)
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(resp.Body)

	if gotAuth != "Bearer sk-secret" {
		t.Errorf("upstream Authorization = %q, want server-side key", gotAuth)
	}
	if gotModel != "qzt-model" {
		t.Errorf("upstream model = %q, want configured model", gotModel)
	}
	if gotStreamOptions["include_usage"] != true {
		t.Errorf("stream_options.include_usage = %v, want true", gotStreamOptions["include_usage"])
	}
	if gotStreamOptions["x_keep"] != "yes" {
		t.Errorf("existing stream_options fields lost: %v", gotStreamOptions)
	}
	if !strings.Contains(string(out), "[DONE]") {
		t.Errorf("stream passthrough lost data: %q", out)
	}
	if strings.Contains(string(out), "sk-secret") {
		t.Error("upstream key leaked into the response")
	}
}

// TestWithIncludeUsage 验证 stream_options 缺失/null/非对象/已有字段时都能安全合并 include_usage。
func TestWithIncludeUsage(t *testing.T) {
	for _, raw := range []string{"", "null", "[]", `"x"`, `{"x_keep":"yes"}`} {
		got := withIncludeUsage(json.RawMessage(raw))
		var opts map[string]any
		if err := json.Unmarshal(got, &opts); err != nil {
			t.Errorf("raw %q: invalid output %s: %v", raw, got, err)
			continue
		}
		if opts["include_usage"] != true {
			t.Errorf("raw %q: include_usage = %v, want true", raw, opts["include_usage"])
		}
	}
}

// TestProxyNonStreamDoesNotInjectStreamOptions 非流式请求不注入 stream_options。
func TestProxyNonStreamDoesNotInjectStreamOptions(t *testing.T) {
	var body map[string]any
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&body)
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"choices":[{"message":{"content":"ok"}}]}`)
	}))
	defer upstream.Close()

	client := NewClient(Options{BaseURL: upstream.URL, APIKey: "sk-secret", Model: "qzt-model"})
	resp, err := client.ProxyChatCompletion(context.Background(), []byte(`{"messages":[{"role":"user","content":"hi"}]}`))
	if err != nil {
		t.Fatalf("ProxyChatCompletion: %v", err)
	}
	defer resp.Body.Close()
	_, _ = io.ReadAll(resp.Body)
	if _, ok := body["stream_options"]; ok {
		t.Errorf("non-stream request should not carry stream_options: %v", body["stream_options"])
	}
}

// TestProxyChatCompletionRejects 验证无效请求体与未配置凭据时不会发出上游请求。
func TestProxyChatCompletionRejects(t *testing.T) {
	client := NewClient(Options{BaseURL: "http://127.0.0.1:1", APIKey: "sk-secret", Model: "m"})
	if _, err := client.ProxyChatCompletion(context.Background(), []byte(`not-json`)); err == nil {
		t.Error("want error for invalid JSON body")
	}
	if _, err := client.ProxyChatCompletion(context.Background(), []byte(`{"stream":true}`)); err == nil {
		t.Error("want error for missing messages")
	}
	unconfigured := NewClient(Options{BaseURL: "http://127.0.0.1:1", Model: "m"})
	if _, err := unconfigured.ProxyChatCompletion(context.Background(), []byte(`{"messages":[]}`)); !errors.Is(err, ErrNotConfigured) {
		t.Errorf("err = %v, want ErrNotConfigured", err)
	}
}
