package xnet

// ssrf.go 出站 HTTP 的 SSRF 防护公共包(安全审计 X-04)。
//
// 此前只有 internal/pkg/llm/baseurl.go 做了公网校验(且只在保存配置时),
// Webhook 投递 / GEO 资源抓取 / 公众号外链抓图 三处出站用裸 http.Client:
// 可被配置或外部内容指向内网/回环/云元数据(169.254.169.254),且默认跟随
// 3xx 重定向扩大攻击面。本包提供:
//   - ValidatePublicURL:URL 静态校验(仅 http/https、公网主机名、解析出的 IP 须公网);
//   - NewSafeHTTPClient:带 DialContext 的客户端 —— 建立 TCP 连接前校验真实
//     解析 IP(防 DNS rebinding),重定向每次重新校验且限次数;
//   - IsPublicIP:IP 公网性判定(环回/内网/链路本地/多播/保留段全拒绝)。

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// IsPublicIP 判定 IP 是否为公网单播地址(排除环回/私网/链路本地/多播/未指定/保留段)。
func IsPublicIP(ip net.IP) bool {
	if ip == nil {
		return false
	}
	if ip.IsLoopback() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() || ip.IsMulticast() {
		return false
	}
	if ip.IsPrivate() {
		return false
	}
	if v4 := ip.To4(); v4 != nil {
		return !isReservedIPv4(v4)
	}
	return !isReservedIPv6(ip)
}

// isReservedIPv4 覆盖 IsPrivate/IsLoopback 之外的 IPv4 保留段。
func isReservedIPv4(v4 net.IP) bool {
	switch {
	case v4[0] == 100 && v4[1] >= 64 && v4[1] <= 127: // 100.64.0.0/10 CGNAT
		return true
	case v4[0] == 192 && v4[1] == 0: // 192.0.0.0/24 设备管理 / 192.0.2.0/24 TEST-NET-1
		return true
	case v4[0] == 198 && (v4[1] == 18 || v4[1] == 19): // 198.18.0.0/15 基准测试
		return true
	case v4[0] == 198 && v4[1] == 51 && v4[2] == 100: // 198.51.100.0/24 文档段
		return true
	case v4[0] == 203 && v4[1] == 0 && v4[2] == 113: // 203.0.113.0/24 文档段
		return true
	case v4[0] >= 240: // 240.0.0.0/4 保留与 255.255.255.255 广播
		return true
	case v4[0] == 0: // 0.0.0.0/8 本网络段
		return true
	}
	return false
}

// isReservedIPv6 覆盖 IsPrivate 之外的 IPv6 保留段(唯一本地/文档段)。
func isReservedIPv6(ip net.IP) bool {
	if len(ip) == 16 && ip[0]&0xFE == 0xFC { // fc00::/7 唯一本地
		return true
	}
	if len(ip) == 16 && ip[0] == 0x20 && ip[1] == 0x01 && ip[2] == 0x0d && ip[3] == 0xb8 { // 2001:db8::/32
		return true
	}
	return false
}

// ValidatePublicURL 校验出站 URL:
//  1. 仅 http/https 且有主机名;
//  2. 本地/内部主机名(localhost/.local/.internal)拒绝;
//  3. 解析出 IP(字面量或 DNS)必须全部为公网地址;解析失败放行(出网时报错)。
func ValidatePublicURL(raw string) error {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return fmt.Errorf("URL 不能为空")
	}
	u, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("URL 不合法: %v", err)
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return fmt.Errorf("仅支持 http/https 协议,当前为 %q", u.Scheme)
	}
	host := u.Hostname()
	if host == "" {
		return fmt.Errorf("URL 缺少主机名")
	}
	if ip := net.ParseIP(host); ip != nil {
		if !IsPublicIP(ip) {
			return fmt.Errorf("不允许指向内网/环回/保留地址: %s", ip)
		}
		return nil
	}
	lower := strings.ToLower(host)
	if lower == "localhost" || strings.HasSuffix(lower, ".localhost") || strings.HasSuffix(lower, ".local") || strings.HasSuffix(lower, ".internal") {
		return fmt.Errorf("不允许指向本地/内部主机名: %s", host)
	}
	ips, lookupErr := net.LookupIP(host)
	if lookupErr == nil {
		for _, ip := range ips {
			if !IsPublicIP(ip) {
				return fmt.Errorf("主机 %s 解析到非公网地址 %s,已拒绝", host, ip)
			}
		}
	}
	return nil
}

// NewSafeHTTPClient 返回带 SSRF 防护的 HTTP 客户端:
//   - 连接前按解析出的真实 IP 校验公网性,并直接连该 IP(防 DNS rebinding 二次解析);
//   - 3xx 重定向每次重新校验目标 URL,最多 3 次;
//   - timeout 为整体请求超时(<=0 不限,由调用方 ctx 控制)。
func NewSafeHTTPClient(timeout time.Duration) *http.Client {
	dialer := &net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second}
	transport := &http.Transport{
		Proxy: http.ProxyFromEnvironment,
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(addr)
			if err != nil {
				return nil, err
			}
			if ip := net.ParseIP(host); ip != nil {
				if !IsPublicIP(ip) {
					return nil, fmt.Errorf("出站目标 %s 为非公网地址,已拒绝", ip)
				}
				return dialer.DialContext(ctx, network, addr)
			}
			ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
			if err != nil {
				return nil, err
			}
			if len(ips) == 0 {
				return nil, fmt.Errorf("无法解析目标主机: %s", host)
			}
			for _, ipa := range ips {
				if !IsPublicIP(ipa.IP) {
					return nil, fmt.Errorf("出站目标 %s 解析到非公网地址 %s,已拒绝", host, ipa.IP)
				}
			}
			// 直连已校验的 IP,避免校验与连接之间的二次解析(DNS rebinding)。
			var lastErr error
			for _, ipa := range ips {
				conn, derr := dialer.DialContext(ctx, network, net.JoinHostPort(ipa.IP.String(), port))
				if derr == nil {
					return conn, nil
				}
				lastErr = derr
			}
			return nil, lastErr
		},
		TLSHandshakeTimeout:   10 * time.Second,
		ResponseHeaderTimeout: 30 * time.Second,
	}
	return &http.Client{
		Timeout:   timeout,
		Transport: transport,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 3 {
				return fmt.Errorf("重定向次数过多")
			}
			return ValidatePublicURL(req.URL.String())
		},
	}
}
