package xnet

import (
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestIsPublicIP(t *testing.T) {
	public := []string{"8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"}
	for _, s := range public {
		if !IsPublicIP(net.ParseIP(s)) {
			t.Errorf("应判定为公网: %s", s)
		}
	}
	private := []string{
		"127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1",
		"169.254.169.254", "0.0.0.0", "100.64.0.1", "192.0.2.1",
		"198.18.0.1", "198.51.100.1", "203.0.113.9", "240.0.0.1", "255.255.255.255",
		"::1", "fd00::1", "fe80::1", "2001:db8::1",
	}
	for _, s := range private {
		if IsPublicIP(net.ParseIP(s)) {
			t.Errorf("应判定为非公网: %s", s)
		}
	}
	if IsPublicIP(nil) {
		t.Error("nil 应判定为非公网")
	}
}

func TestValidatePublicURL(t *testing.T) {
	accept := []string{"https://api.deepseek.com", "http://api.deepseek.com/v1"}
	for _, u := range accept {
		if err := ValidatePublicURL(u); err != nil {
			t.Fatalf("应放行 %s,得到: %v", u, err)
		}
	}
	reject := []string{
		"", "ftp://api.example.com", "file:///etc/passwd", "not a url", "https://",
		"http://127.0.0.1:8000", "http://localhost", "http://llm.local", "http://gw.internal",
		"http://10.0.0.5", "http://172.16.0.9", "http://192.168.1.1",
		"http://169.254.169.254", "http://0.0.0.0", "http://100.64.0.1",
		"http://[::1]:9000", "http://[fd00::1]", "http://[fe80::1]",
	}
	for _, u := range reject {
		if err := ValidatePublicURL(u); err == nil {
			t.Fatalf("应拒绝 %s", u)
		}
	}
}

// 安全客户端必须拒绝回环目标(httptest 服务器即 127.0.0.1)。
func TestSafeHTTPClientRejectsLoopback(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(200)
	}))
	defer srv.Close()
	client := NewSafeHTTPClient(2 * time.Second)
	if _, err := client.Get(srv.URL); err == nil {
		t.Fatal("安全客户端不应允许连接回环地址")
	}
	// 回环 IP 字面量与 localhost 主机名都应被拒
	if _, err := client.Get("http://localhost:1/"); err == nil {
		t.Fatal("安全客户端不应允许连接 localhost")
	}
}

// 重定向到内网必须被 CheckRedirect 拒绝。
func TestSafeHTTPClientRedirectGuard(t *testing.T) {
	client := NewSafeHTTPClient(2 * time.Second)
	req, _ := http.NewRequest(http.MethodGet, "http://169.254.169.254/latest/meta-data/", nil)
	via := []*http.Request{req, req, req}
	if err := client.CheckRedirect(req, via); err == nil {
		t.Fatal("超过 3 次重定向应被拒绝")
	}
	req2, _ := http.NewRequest(http.MethodGet, "http://10.0.0.1/", nil)
	if err := client.CheckRedirect(req2, []*http.Request{req}); err == nil {
		t.Fatal("重定向到内网地址应被拒绝")
	}
}
