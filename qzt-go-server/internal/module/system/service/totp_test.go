package service

import (
	neturl "net/url"
	"strings"
	"testing"
	"time"

	"qzt-go-server/internal/model"

	"github.com/pquerna/otp/totp"
)

// totp_test.go TOTP 纯函数单测(真实时间窗校验,无 DB/Redis)。
// 登录两段式票据(Redis)依赖真实 Redis,由生产 E2E 覆盖,不在单测范围。

func TestVerifyTOTPCodeValid(t *testing.T) {
	secret := "JBSWY3DPEHPK3PXP" // 经典测试密钥(base32)
	code, err := totp.GenerateCode(secret, time.Now())
	if err != nil {
		t.Fatalf("generate code: %v", err)
	}
	if !VerifyTOTPCode(secret, code) {
		t.Fatalf("valid code rejected: %s", code)
	}
}

func TestVerifyTOTPCodeSkewWindow(t *testing.T) {
	// ±1 窗口容差:上一个窗口(30s 前)的码也应通过
	secret := "JBSWY3DPEHPK3PXP"
	prev, err := totp.GenerateCode(secret, time.Now().Add(-30*time.Second))
	if err != nil {
		t.Fatalf("gen prev code: %v", err)
	}
	if !VerifyTOTPCode(secret, prev) {
		t.Fatalf("prev-window code rejected: %s", prev)
	}
}

func TestVerifyTOTPCodeInvalid(t *testing.T) {
	secret := "JBSWY3DPEHPK3PXP"
	cases := []struct {
		name string
		code string
	}{
		{"空码", ""},
		{"5位", "12345"},
		{"7位", "1234567"},
		{"非数字", "abcdef"},
		{"错误6位", "000000"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if VerifyTOTPCode(secret, tc.code) {
				t.Fatalf("code %q should be invalid", tc.code)
			}
		})
	}
	// 空密钥一律拒绝
	if VerifyTOTPCode("", "123456") {
		t.Fatalf("empty secret should always fail")
	}
}

func TestGenTOTPSetup(t *testing.T) {
	user := &model.SysUser{Username: "alice"}
	secret, url, err := GenTOTPSetup(user)
	if err != nil {
		t.Fatalf("setup: %v", err)
	}
	if len(secret) < 16 {
		t.Fatalf("secret too short: %s", secret)
	}
	// otpauth URL 要素:totp 协议 + issuer 行简(中文按 URL 编码)+ 账号名 + 密钥参数
	issuerEsc := neturl.QueryEscape("行简")
	for _, want := range []string{"otpauth://totp/", issuerEsc, user.Username, "secret=" + secret} {
		if !strings.Contains(url, want) {
			t.Fatalf("url missing %q: %s", want, url)
		}
	}
	// 生成的密钥立即能用:用它生成码并验证通过
	code, err := totp.GenerateCode(secret, time.Now())
	if err != nil {
		t.Fatalf("gen code: %v", err)
	}
	if !VerifyTOTPCode(secret, code) {
		t.Fatalf("fresh secret code rejected")
	}
}
