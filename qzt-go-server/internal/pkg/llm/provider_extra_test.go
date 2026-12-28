package llm

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// provider_extra_test.go Extra 扩展字段透传：合并保护名单、线上格式、tools 混用冲突。

func TestMergeExtraProtectedKeys(t *testing.T) {
	payload := []byte(`{"model":"m","messages":[{"role":"user","content":"hi"}],"temperature":0.5}`)
	out, err := mergeExtra(payload, map[string]json.RawMessage{
		"model":              json.RawMessage(`"hacked"`),        // 保护名单内,应忽略
		"messages":           json.RawMessage(`[]`),              // 同上
		"web_search_options": json.RawMessage(`{"enable":true}`), // 私有扩展,应合并
	})
	require.NoError(t, err)
	var m map[string]json.RawMessage
	require.NoError(t, json.Unmarshal(out, &m))
	assert.JSONEq(t, `"m"`, string(m["model"]))
	assert.JSONEq(t, `[{"role":"user","content":"hi"}]`, string(m["messages"]), "保护名单内 messages 不可被覆盖")
	assert.JSONEq(t, `{"enable":true}`, string(m["web_search_options"]))
	assert.JSONEq(t, `0.5`, string(m["temperature"]))
}

func TestMergeExtraEmpty(t *testing.T) {
	payload := []byte(`{"model":"m"}`)
	out, err := mergeExtra(payload, nil)
	require.NoError(t, err)
	assert.JSONEq(t, `{"model":"m"}`, string(out))
}

// TestChatExtraFieldsOnWire Extra 字段原样出现在请求线格式顶层（监测口径依赖）。
func TestChatExtraFieldsOnWire(t *testing.T) {
	var raw map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(b, &raw)
		_, _ = w.Write([]byte(openAIOK("ok", 1, 1)))
	}))
	defer srv.Close()

	c := NewClient(Options{BaseURL: srv.URL, APIKey: "k", Timeout: 5 * time.Second, Recorder: &sliceRecorder{}})
	req := testRequest()
	req.Extra = map[string]json.RawMessage{
		"web_search_options": json.RawMessage(`{}`),
	}
	_, err := c.Chat(context.Background(), req)
	require.NoError(t, err)
	assert.Contains(t, raw, "web_search_options")
	assert.Contains(t, raw, "model")
	assert.Contains(t, raw, "messages")
}

// TestChatExtraToolsConflict function tools 与 Extra["tools"] 混用必须显式拒绝。
func TestChatExtraToolsConflict(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(openAIOK("ok", 1, 1)))
	}))
	defer srv.Close()

	c := NewClient(Options{BaseURL: srv.URL, APIKey: "k", Timeout: 5 * time.Second, Recorder: &sliceRecorder{}})
	req := testRequest()
	req.Tools = []ToolDef{{Name: "f"}}
	req.Extra = map[string]json.RawMessage{"tools": json.RawMessage(`[]`)}
	_, err := c.Chat(context.Background(), req)
	require.Error(t, err)
	assert.ErrorIs(t, err, errToolsConflict)
}

// TestChatExtraSkipsCache 带 Extra 的请求不读写响应缓存（口径参数不在 cacheKey，防错命中）。
func TestChatExtraSkipsCache(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		_, _ = w.Write([]byte(openAIOK("ok", 1, 1)))
	}))
	defer srv.Close()

	mem := memCache{}
	c := NewClient(Options{BaseURL: srv.URL, APIKey: "k", Timeout: 5 * time.Second, Recorder: &sliceRecorder{}, CacheTTL: time.Minute, Cache: mem})
	req := testRequest()
	req.Extra = map[string]json.RawMessage{"web_search_options": json.RawMessage(`{}`)}
	for range 2 {
		_, err := c.Chat(context.Background(), req)
		require.NoError(t, err)
	}
	assert.Equal(t, 2, calls, "带 Extra 的请求不应命中缓存")
}

// memCache 内存 CacheStore（测试用）。
type memCache struct {
	m map[string]string
}

func (c memCache) Get(key string) (string, bool) { v, ok := c.m[key]; return v, ok }

func (c memCache) Set(key, value string, _ time.Duration) {
	if c.m == nil {
		c.m = map[string]string{}
	}
	c.m[key] = value
}
