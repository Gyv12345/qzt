package service

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"testing"
	"time"
)

// callback_verify_test.go 话单回调验签纯函数测试(安全审计 X-05)。

func signCallback(secret string, body []byte, ts int64) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(strconv.FormatInt(ts, 10)))
	mac.Write([]byte("."))
	mac.Write(body)
	return hex.EncodeToString(mac.Sum(nil))
}

func TestVerifyCallbackSignature(t *testing.T) {
	secret := "test-callback-secret"
	body := []byte(`{"call_id":"c1","status":"finished","duration":60}`)
	now := time.Unix(1_800_000_000, 0)
	ts := now.Unix()
	sig := signCallback(secret, body, ts)

	// 正例:窗口内 + 签名匹配
	if err := verifyCallbackSignature(secret, body, strconv.FormatInt(ts, 10), sig, now); err != nil {
		t.Fatalf("合法签名应通过: %v", err)
	}
	// 大写 hex 也接受
	if err := verifyCallbackSignature(secret, body, strconv.FormatInt(ts, 10), hexUpper(sig), now); err != nil {
		t.Fatalf("大写 hex 应通过: %v", err)
	}
	// 缺签名头
	if err := verifyCallbackSignature(secret, body, "", sig, now); err == nil {
		t.Fatal("缺时间戳应拒绝")
	}
	if err := verifyCallbackSignature(secret, body, strconv.FormatInt(ts, 10), "", now); err == nil {
		t.Fatal("缺签名应拒绝")
	}
	// 时间戳超窗(>5 分钟)
	if err := verifyCallbackSignature(secret, body, strconv.FormatInt(ts, 10), sig, now.Add(6*time.Minute)); err == nil {
		t.Fatal("时间戳超窗应拒绝")
	}
	if err := verifyCallbackSignature(secret, body, strconv.FormatInt(ts, 10), sig, now.Add(-6*time.Minute)); err == nil {
		t.Fatal("时间戳超前超窗应拒绝")
	}
	// 篡改 body(签名对不上)
	if err := verifyCallbackSignature(secret, []byte(`{"call_id":"c1","status":"finished","duration":9999}`), strconv.FormatInt(ts, 10), sig, now); err == nil {
		t.Fatal("篡改 body 应拒绝")
	}
	// 换 secret
	if err := verifyCallbackSignature("other-secret", body, strconv.FormatInt(ts, 10), sig, now); err == nil {
		t.Fatal("错误 secret 应拒绝")
	}
	// 非法时间戳
	if err := verifyCallbackSignature(secret, body, "abc", sig, now); err == nil {
		t.Fatal("非法时间戳应拒绝")
	}
}

func hexUpper(s string) string {
	out := make([]byte, len(s))
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c >= 'a' && c <= 'f' {
			c = c - 'a' + 'A'
		}
		out[i] = c
	}
	return string(out)
}

func TestValidateRecordURL(t *testing.T) {
	// 未配置域名白名单:只校验 http/https
	if err := validateRecordURLWithDomains("", ""); err != nil {
		t.Fatalf("空地址应放行: %v", err)
	}
	if err := validateRecordURLWithDomains("https://oss.example.com/rec/1.mp3", ""); err != nil {
		t.Fatalf("合法 https 应放行: %v", err)
	}
	if err := validateRecordURLWithDomains("javascript:alert(1)", ""); err == nil {
		t.Fatal("非 http/https 应拒绝")
	}
	if err := validateRecordURLWithDomains("not a url", ""); err == nil {
		t.Fatal("非法 URL 应拒绝")
	}
	// 配置了域名白名单:必须命中(支持子域后缀)
	if err := validateRecordURLWithDomains("https://oss-cn-hangzhou.aliyuncs.com/rec/1.mp3", "aliyuncs.com, example.com"); err != nil {
		t.Fatalf("白名单子域应放行: %v", err)
	}
	if err := validateRecordURLWithDomains("https://evil.com/rec.mp3", "aliyuncs.com"); err == nil {
		t.Fatal("不在白名单的域名应拒绝")
	}
	if err := validateRecordURLWithDomains("https://notaliyuncs.com/rec.mp3", "aliyuncs.com"); err == nil {
		t.Fatal("后缀≠子域边界应拒绝(notaliyuncs.com 不是 aliyuncs.com 的子域)")
	}
}
