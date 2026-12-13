package storage

import (
	"strings"
	"testing"
)

// TestValidObjectKey 公共对象 key 校验(与前端 TS 实现同语义,改动须双端同步)。
func TestValidObjectKey(t *testing.T) {
	cases := []struct {
		key  string
		want bool
	}{
		{"2026/12/02/abc123.png", true},
		{"product/cover/x.jpg", true},
		{"a.png", true},
		{"", false},
		{"../etc/passwd", false},
		{"a/../b.png", false},
		{"/abs/path.png", false},
		{"a//b.png", false},
		{"a/./b.png", false},
		{".hidden.png", false},
		{"a?b.png", false},
		{"a b.png", false},
		{strings.Repeat("a", 501), false},
	}
	for _, c := range cases {
		if got := ValidObjectKey(c.key); got != c.want {
			t.Errorf("ValidObjectKey(%q) = %v, want %v", c.key, got, c.want)
		}
	}
}

// TestPublicEntryURL 应用稳定入口 URL 拼接。
func TestPublicEntryURL(t *testing.T) {
	got := PublicEntryURL("https://app.example.com", "2026/12/02/a.png")
	want := "https://app.example.com/api/file/pub?k=2026%2F12%2F02%2Fa.png"
	if got != want {
		t.Errorf("PublicEntryURL with base = %q, want %q", got, want)
	}
	rel := PublicEntryURL("", "a.png")
	if !strings.HasPrefix(rel, "/api/file/pub?k=") {
		t.Errorf("PublicEntryURL without base should be relative, got %q", rel)
	}
}

// TestResolveResourceRef 资源引用解析:仅 res:// 标识改写,其余原样放行(存量兼容)。
func TestResolveResourceRef(t *testing.T) {
	pub := func(key string) string { return "https://cdn.example.com/" + key }
	cases := []struct {
		ref  string
		want string
	}{
		{"res://2026/12/02/a.png", "https://cdn.example.com/2026/12/02/a.png"},
		{"  res://a.png  ", "https://cdn.example.com/a.png"},
		{"res://../evil.png", "res://../evil.png"},          // 非法 key 原样
		{"res://", "res://"},                                // 空 key 原样
		{"https://cdn.old.com/a.png", "https://cdn.old.com/a.png"}, // 存量绝对地址原样
		{"/uploads/a.png", "/uploads/a.png"},                // 相对路径原样
		{"", ""},
	}
	for _, c := range cases {
		if got := ResolveResourceRef(c.ref, pub); got != c.want {
			t.Errorf("ResolveResourceRef(%q) = %q, want %q", c.ref, got, c.want)
		}
	}
	// publicURL 为 nil 时原样返回
	if got := ResolveResourceRef("res://a.png", nil); got != "res://a.png" {
		t.Errorf("ResolveResourceRef with nil pub = %q, want original", got)
	}
}

// TestStripResScheme 标识前缀剥离。
func TestStripResScheme(t *testing.T) {
	if got := StripResScheme("res://2026/01/01/a.png"); got != "2026/01/01/a.png" {
		t.Errorf("StripResScheme valid = %q", got)
	}
	if got := StripResScheme("https://cdn.example.com/a.png"); got != "" {
		t.Errorf("StripResScheme non-res should be empty, got %q", got)
	}
	if got := StripResScheme("res://a/../b.png"); got != "" {
		t.Errorf("StripResScheme invalid key should be empty, got %q", got)
	}
}
