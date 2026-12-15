package service

// captcha.go 登录图形验证码(dchest/captcha,数字 4 位,内存 store)。
//
// 全局开关 sys_config system.login.captcha.enabled(默认关):关闭时登录接口
// 跳过校验,验证码端点仍可调(前端开关关闭不展示)。验证码一次性消费——
// VerifyString 校验即清除,错码/过期需重新获取。
//
// 单实例部署内存 store 足够;多实例/重启场景表现为旧图失效重新获取,可接受。

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"fmt"

	"github.com/dchest/captcha"

	"qzt-go-server/internal/pkg/setting"
)

// CaptchaCaptchaEnabledKey 登录验证码全局开关键(安全与水印页/配置中心可改)。
const CaptchaEnabledKey = "system.login.captcha.enabled"

// captchaDigits 验证码位数;captchaWidth/captchaHeight 图片像素尺寸。
const (
	captchaDigits = 4
	captchaWidth  = 120
	captchaHeight = 42
)

// CaptchaEnabled 登录验证码开关(sys_config,缺省按关)。
func CaptchaEnabled(ctx context.Context) bool {
	return setting.Get(ctx, CaptchaEnabledKey) == "1"
}

// CaptchaResult 验证码生成结果(image 为 base64 PNG,前端直接 img src)。
type CaptchaResult struct {
	ID    string `json:"captcha_id"`
	Image string `json:"image"`
}

// GenCaptcha 生成一张数字验证码(未启用开关时仍可生成——前端开关关闭不展示,保持端点幂等)。
func GenCaptcha() (*CaptchaResult, error) {
	id := captcha.NewLen(captchaDigits)
	var buf bytes.Buffer
	if err := captcha.WriteImage(&buf, id, captchaWidth, captchaHeight); err != nil {
		return nil, fmt.Errorf("生成验证码图片失败: %w", err)
	}
	return &CaptchaResult{
		ID:    id,
		Image: "data:image/png;base64," + base64.StdEncoding.EncodeToString(buf.Bytes()),
	}, nil
}

// VerifyCaptcha 校验并一次性消费;id 为空/不存在/码不符均返回错误。
func VerifyCaptcha(id, code string) error {
	if id == "" || code == "" {
		return errors.New("请输入验证码")
	}
	if !captcha.VerifyString(id, code) {
		return errors.New("验证码错误")
	}
	return nil
}
