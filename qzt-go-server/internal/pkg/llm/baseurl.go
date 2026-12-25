package llm

import (
	"fmt"
	"net"
	"net/url"
	"strings"

	"qzt-go-server/internal/pkg/xnet"
)

// baseurl.go OpenAI 兼容端点的出网安全校验(纯函数,档案保存/激活时调用)。
// 约束:服务端 LLM 出网仅允许 http/https,且 host 必须是公网地址——
// 拒绝环回/内网/链路本地/保留地址,防止把含业务数据的提示词引到内网端点(SSRF)。
// 不内置进 NewClient(单测用 httptest 环回地址起 mock 服务器),由档案入口侧强制。

// ValidatePublicBaseURL 校验 base_url 是否可作为 LLM 出网端点:
// 1) 仅接受 http/https;2) host 可解析出 IP 时必须是公网单播地址;
// 3) 信任主机名(公网域名)放行——真实出网时的解析结果由部署环境网络策略兜底。
// 返回 nil 表示通过;非 nil 带明确中文原因。
func ValidatePublicBaseURL(raw string) error {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return fmt.Errorf("base_url 不能为空")
	}
	u, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("base_url 不是合法 URL: %v", err)
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return fmt.Errorf("base_url 仅支持 http/https 协议,当前为 %q", u.Scheme)
	}
	host := u.Hostname()
	if host == "" {
		return fmt.Errorf("base_url 缺少主机名")
	}
	// IP 直填:逐字面量判内网/环回/保留段;域名:交给解析,解析出私网段同样拒绝。
	if ip := net.ParseIP(host); ip != nil {
		return validatePublicIP(ip)
	}
	// 域名形态:全数字(host 但非 IP)或含端口歧义已由 Hostname 剥离;此处再拦
	// 常见本地后缀与单段主机名(如 "localhost"、"llm.local"——无公网解析语义)。
	lower := strings.ToLower(host)
	if lower == "localhost" || strings.HasSuffix(lower, ".localhost") || strings.HasSuffix(lower, ".local") || strings.HasSuffix(lower, ".internal") {
		return fmt.Errorf("base_url 不允许指向本地/内部主机名: %s", host)
	}
	// 尝试解析:解析结果若全为私网/保留地址同样拒绝(覆盖手填内网域名的场景)。
	ips, lookupErr := net.LookupIP(host)
	if lookupErr == nil && len(ips) > 0 {
		for _, ip := range ips {
			if err := validatePublicIP(ip); err != nil {
				return err
			}
		}
	}
	// 解析失败(离线环境)放行:出网时按连接失败报错,不在保存环节误伤。
	return nil
}

// validatePublicIP 单个 IP 的公网性校验:仅放行公网单播地址。
// 规则已抽到公共包 xnet.IsPublicIP(安全审计 X-04:Webhook/GEO/公众号抓图共用)。
func validatePublicIP(ip net.IP) error {
	if !xnet.IsPublicIP(ip) {
		return fmt.Errorf("base_url 不允许指向内网/环回/保留地址: %s", ip)
	}
	return nil
}
