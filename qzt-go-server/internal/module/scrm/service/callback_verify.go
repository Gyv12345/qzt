package service

// callback_verify.go 话单回调验签(安全审计 X-05)。
//
// 此前 /scrm/public/callout/callback 对外免鉴权且无签名校验:任意外部请求
// 可构造匹配 call_no 的 JSON 篡改通话状态/时长/录音链接,并触发自动写入
// CRM 跟进记录。修复:供应商回调须带 HMAC-SHA256 签名,secret 配置在
// sys_config scrm.callout.callback_secret(未配置时 fail-closed 拒绝)。

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/url"
	"strconv"
	"strings"
	"time"

	"qzt-go-server/internal/pkg/setting"
)

const (
	scrmCallbackSecretKey = "scrm.callout.callback_secret"
	scrmRecordDomainsKey  = "scrm.callout.record_domains"
	scrmCallbackMaxSkew   = 5 * time.Minute
)

// VerifyProviderCallbackSignature 读取配置并校验回调签名(handler 入口调用)。
// 签名规范:X-Scrm-Timestamp=Unix 秒,X-Scrm-Signature=hex(HMAC-SHA256(secret, timestamp+"."+rawBody))。
func VerifyProviderCallbackSignature(ctx context.Context, rawBody []byte, timestamp, signature string) error {
	secret := strings.TrimSpace(setting.Get(ctx, scrmCallbackSecretKey))
	if secret == "" {
		return errors.New("话单回调验签未配置:请在 sys_config 设置 scrm.callout.callback_secret")
	}
	return verifyCallbackSignature(secret, rawBody, timestamp, signature, time.Now())
}

// verifyCallbackSignature 纯函数(可单测):±5 分钟时间窗 + HMAC-SHA256 常量时间比较。
func verifyCallbackSignature(secret string, rawBody []byte, timestamp, signature string, now time.Time) error {
	if strings.TrimSpace(timestamp) == "" || strings.TrimSpace(signature) == "" {
		return errors.New("回调缺少签名头 X-Scrm-Timestamp / X-Scrm-Signature")
	}
	ts, err := strconv.ParseInt(strings.TrimSpace(timestamp), 10, 64)
	if err != nil {
		return errors.New("回调时间戳非法")
	}
	skew := now.Sub(time.Unix(ts, 0))
	if skew > scrmCallbackMaxSkew || skew < -scrmCallbackMaxSkew {
		return errors.New("回调时间戳超出有效窗口")
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(strings.TrimSpace(timestamp)))
	mac.Write([]byte("."))
	mac.Write(rawBody)
	want := hex.EncodeToString(mac.Sum(nil))
	got := strings.ToLower(strings.TrimSpace(signature))
	if !hmac.Equal([]byte(want), []byte(got)) {
		return errors.New("回调签名校验失败")
	}
	return nil
}

// ValidateRecordURL 录音地址白名单校验(读 sys_config scrm.callout.record_domains)。
func ValidateRecordURL(rawURL string) error {
	domains := strings.TrimSpace(setting.Get(context.Background(), scrmRecordDomainsKey))
	return validateRecordURLWithDomains(rawURL, domains)
}

// validateRecordURLWithDomains 纯函数(可单测):
//   - 仅接受 http/https;
//   - 配置了域名白名单(逗号分隔,支持子域后缀匹配)时 host 必须命中;
//     未配置时仅做 scheme 校验。
func validateRecordURLWithDomains(rawURL, domains string) error {
	rawURL = strings.TrimSpace(rawURL)
	if rawURL == "" {
		return nil
	}
	u, err := url.Parse(rawURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return errors.New("录音地址不是合法的 http/https URL")
	}
	domains = strings.TrimSpace(domains)
	if domains == "" {
		return nil
	}
	host := strings.ToLower(u.Hostname())
	for _, d := range strings.Split(domains, ",") {
		d = strings.ToLower(strings.TrimSpace(d))
		if d == "" {
			continue
		}
		if host == d || strings.HasSuffix(host, "."+d) {
			return nil
		}
	}
	return errors.New("录音地址域名不在白名单内: " + host)
}
