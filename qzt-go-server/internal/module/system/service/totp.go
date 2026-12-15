package service

// totp.go 2FA 双因素认证(pquerna/otp,标准 TOTP,30s 窗口 ±1 容差)。
//
// 用户级自助:个人中心「双重验证」Tab 绑定验证器 App(Google Authenticator/
// 企微令牌等)→ 绑定后账密登录需二次输入 6 位动态码;扫码登录跳过(强凭证
// 已在第三方侧认证)。绑定/解绑/管理员重置均 TokenVersion++ 踢下线。
//
// secret 存 sys_user.totp_secret(绑定流程一次性展示,API 永不回传已绑定密钥);
// 开启/关闭由 sys_user.totp_enabled 控制。临时票据 ticket 存 Redis 5 分钟,
// 值为 userID——仅用于登录两段式,不承担其它语义。

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/pquerna/otp"
	"github.com/pquerna/otp/totp"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/model"
	"qzt-go-server/pkg/xlogger"
)

// login2FATicketTTL 登录两段式票据有效期;login2FATicketPrefix Redis 键前缀。
const (
	login2FATicketTTL    = 5 * time.Minute
	login2FATicketPrefix = "auth:2fa:ticket:"
	// totpIssuer 验证器 App 中展示的 issuer 名。
	totpIssuer = "行简"

	// TrustDeviceTTL 信任设备有效期(30 天内同设备登录免动态码);
	// TrustDeviceCookieName 下发给浏览器的 HttpOnly Cookie 名;
	// trustDevicePrefix Redis 键前缀(值=userID)。
	TrustDeviceTTL        = 30 * 24 * time.Hour
	TrustDeviceCookieName = "qzt_2fa_trust"
	trustDevicePrefix     = "auth:2fa:trust:"
)

// TrustDeviceCookieMaxAge Cookie Max-Age 秒数(30 天)。
const TrustDeviceCookieMaxAge = 30 * 24 * 3600

// NewTrustDevice 为用户签发一台信任设备凭证(Redis 30 天,值=userID)。
func NewTrustDevice(userID uint) (string, error) {
	raw := make([]byte, 16)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	token := hex.EncodeToString(raw)
	if err := app.Redis.Set(context.Background(), trustDevicePrefix+token,
		fmt.Sprintf("%d", userID), TrustDeviceTTL).Err(); err != nil {
		return "", err
	}
	return token, nil
}

// IsTrustedDevice 校验信任设备 Cookie 是否属于该用户(键不存在/不属于/过期=否)。
func IsTrustedDevice(ctx context.Context, cookieToken string, userID uint) bool {
	if cookieToken == "" || userID == 0 {
		return false
	}
	val, err := app.Redis.Get(ctx, trustDevicePrefix+cookieToken).Result()
	if err != nil {
		return false
	}
	var uid uint
	if _, err := fmt.Sscanf(val, "%d", &uid); err != nil {
		return false
	}
	return uid == userID
}

// RevokeTrustDevices 撤销该用户的全部信任设备(关闭 2FA/管理员重置时调用,
// 防止旧 Cookie 在重新开启 2FA 后继续绕过动态码)。
func RevokeTrustDevices(ctx context.Context, userID uint) {
	iter := app.Redis.Scan(ctx, 0, trustDevicePrefix+"*", 100).Iterator()
	removed := 0
	for iter.Next(ctx) {
		key := iter.Val()
		if val, err := app.Redis.Get(ctx, key).Result(); err == nil {
			var uid uint
			if _, err := fmt.Sscanf(val, "%d", &uid); err == nil && uid == userID {
				app.Redis.Del(ctx, key)
				removed++
			}
		}
	}
	if removed > 0 {
		xlogger.InfofCtx(ctx, "2fa: revoked %d trusted device(s) for user %d", removed, userID)
	}
}

// ErrTOTPCode 动态码错误统一文案(不区分密钥缺失/码错,防枚举)。
var ErrTOTPCode = errors.New("动态码错误或已过期")

// GenTOTPSetup 生成本次绑定密钥与 otpauth URL(未绑定状态才可调用)。
func GenTOTPSetup(user *model.SysUser) (secret, url string, err error) {
	key, err := totp.Generate(totp.GenerateOpts{
		Issuer:      totpIssuer,
		AccountName: user.Username,
		Period:      30,
		Digits:      otp.DigitsSix,
		Algorithm:   otp.AlgorithmSHA1, // 主流验证器 App 最大兼容
	})
	if err != nil {
		return "", "", fmt.Errorf("生成 TOTP 密钥失败: %w", err)
	}
	return key.Secret(), key.URL(), nil
}

// VerifyTOTPCode 以给定密钥校验 6 位动态码(±1 窗口容差,应对时钟漂移)。
func VerifyTOTPCode(secret, code string) bool {
	if secret == "" || len(code) != 6 {
		return false
	}
	ok, err := totp.ValidateCustom(code, secret, time.Now(),
		totp.ValidateOpts{Period: 30, Skew: 1, Digits: otp.DigitsSix, Algorithm: otp.AlgorithmSHA1})
	if err != nil {
		xlogger.ErrorfCtx(context.Background(), "totp validate error: %v", err)
		return false
	}
	return ok
}

// newLogin2FATicket 生成登录两段式票据(Redis 5 分钟,值=userID)。
func newLogin2FATicket(userID uint) (string, error) {
	raw := make([]byte, 16)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	ticket := hex.EncodeToString(raw)
	if err := app.Redis.Set(context.Background(), login2FATicketPrefix+ticket,
		fmt.Sprintf("%d", userID), login2FATicketTTL).Err(); err != nil {
		return "", err
	}
	return ticket, nil
}

// consumeLogin2FATicket 消费票据:校验并立即删除(一次性),返回 userID。
func consumeLogin2FATicket(ctx context.Context, ticket string) (uint, error) {
	if ticket == "" {
		return 0, errors.New("登录票据无效,请重新登录")
	}
	key := login2FATicketPrefix + ticket
	val, err := app.Redis.Get(ctx, key).Result()
	if err != nil {
		return 0, errors.New("登录票据已过期,请重新登录")
	}
	app.Redis.Del(ctx, key) // 一次性消费
	var uid uint
	if _, err := fmt.Sscanf(val, "%d", &uid); err != nil || uid == 0 {
		return 0, errors.New("登录票据无效,请重新登录")
	}
	return uid, nil
}
