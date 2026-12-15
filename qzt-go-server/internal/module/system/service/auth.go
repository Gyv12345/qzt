package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/pkg/demoguard"
	"qzt-go-server/internal/pkg/notify"
	"qzt-go-server/internal/pkg/setting"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xcryption"
	"qzt-go-server/pkg/xlogger"
)

// AuthService 认证服务：登录 / 登出 / 刷新令牌。
type AuthService struct {
	userRepo *repository.UserRepo
}

func NewAuthService() *AuthService {
	return &AuthService{userRepo: repository.NewUserRepo()}
}

// LoginRequest 登录请求(验证码开关开启时 captcha_id/captcha_code 必填)。
type LoginRequest struct {
	Username    string `json:"username" binding:"required"`
	Password    string `json:"password" binding:"required"`
	CaptchaID   string `json:"captcha_id"`
	CaptchaCode string `json:"captcha_code"`
}

// LoginResponse 登录成功响应，返回 access/refresh 令牌对与基础用户信息;
// 需二次验证时返回 need_2fa=true + ticket(两段式,先验动态码再签发)。
type LoginResponse struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	AccessExpire int64  `json:"access_expire"` // unix 秒
	UserID       uint   `json:"user_id"`
	Username     string `json:"username"`
	Nickname     string `json:"nickname"`
	// Need2FA 账密正确但已开启 2FA:本次不签发 token,携 ticket 调
	// /system/auth/login/2fa 完成二次验证。
	Need2FA bool   `json:"need_2fa,omitempty"`
	Ticket  string `json:"ticket,omitempty"`
	// Require2FASetup 强制双重验证开启且该用户未绑定:前端引导至绑定流程,
	// 完成绑定并重新登录后恢复;后端 JWT 中间件同步拦截非白名单接口。
	Require2FASetup bool `json:"require_2fa_setup,omitempty"`
	// TrustDeviceToken 信任设备凭证(勾选"30 天内免验证"时返回),handler 转
	// HttpOnly Cookie 下发;json:"-" 不进响应体。
	TrustDeviceToken string `json:"-"`
}

// Login 校验用户名密码并签发令牌。失败按 (username, ip) 维度计数限流;
// 验证码开关开启时在查库之前校验(防用户名枚举,错码不消耗失败计数);
// 已绑定 2FA 的用户:信任设备 Cookie 有效则直接签发,否则走两段式(need_2fa + ticket)。
func (s *AuthService) Login(ctx context.Context, req *LoginRequest, ip string, trustCookie string) (*LoginResponse, error) {
	// 演示模式护栏:锁定口径放宽——仅 (username, ip) 维度、阈值 20
	// (跳过 username 单维度与 IP 封禁维度),防共享出口 IP 的访客试错
	// 把 admin 用户名/公网 IP 锁死,导致所有演示访客与真超管都无法登录。
	demoMode := demoguard.Enabled(ctx)
	if demoMode {
		if cache.IsLoginLockedDemo(req.Username, ip) {
			return nil, errors.New("登录失败次数过多，请稍后重试")
		}
	} else if cache.IsLoginLocked(req.Username, ip) {
		ttl := cache.GetLoginLockTTL(req.Username, ip)
		minutes := int(ttl.Minutes()) + 1
		return nil, fmt.Errorf("登录失败次数过多，请 %d 分钟后重试", minutes)
	}

	// 图形验证码:开关开启时先于查库校验(错码不消耗登录失败计数,一次性消费)
	if CaptchaEnabled(ctx) {
		if err := VerifyCaptcha(req.CaptchaID, req.CaptchaCode); err != nil {
			return nil, err
		}
	}

	user, err := s.userRepo.GetByUsername(ctx, req.Username)
	if err != nil {
		cache.IncrLoginFail(req.Username, ip)
		s.alertLoginFail(ctx, req.Username, ip)
		return nil, errors.New("用户名或密码错误")
	}

	if user.Status != 1 {
		// 与"用户不存在/密码错误"统一措辞,不确认账号存在与否(防用户名枚举);
		// 真实原因记日志,管理员侧可查。
		xlogger.ErrorfCtx(ctx, "登录拒绝: 用户 %s 已被禁用", req.Username)
		return nil, errors.New("登录失败: 用户名、密码错误或账号已被禁用")
	}

	if !xcryption.CheckPassword(user.Password, req.Password) {
		count, _ := cache.IncrLoginFail(req.Username, ip)
		s.alertLoginFail(ctx, req.Username, ip)
		// 演示模式护栏:剩余次数提示与锁定阈值同口径(20)。
		limit := int64(loginFailMax)
		if demoMode {
			limit = cache.DemoLoginLimitMax
		}
		remaining := limit - count
		if remaining > 0 {
			return nil, fmt.Errorf("用户名或密码错误，还可尝试 %d 次", remaining)
		}
		return nil, errors.New("登录失败次数过多，账户已被临时锁定")
	}

	cache.ClearLoginFail(req.Username, ip)

	// 2FA 两段式:已绑定用户账密正确后不直接签发,发临时票据等二次验证;
	// 信任设备(用户二次验证时勾选"30 天内免验证")持有有效 Cookie 时跳过动态码;
	// 扫码登录路径不经过本函数(强凭证已在第三方侧认证,无需二次验证)。
	if user.TOTPEnabled == 1 && !IsTrustedDevice(ctx, trustCookie, user.ID) {
		ticket, err := newLogin2FATicket(user.ID)
		if err != nil {
			return nil, errors.New("生成二次验证票据失败,请稍后重试")
		}
		return &LoginResponse{Need2FA: true, Ticket: ticket, Username: user.Username}, nil
	}
	// 强制双重验证:全局开关开启且用户未绑定 → 照常签发受限会话(前端引导绑定,
	// 后端 JWT 中间件拦截非白名单接口),绑定完成后重新登录。
	if TwoFARequiredEnabled(ctx) && user.TOTPEnabled != 1 {
		resp, err := s.issueLoginTokens(ctx, user)
		if err != nil {
			return nil, err
		}
		resp.Require2FASetup = true
		return resp, nil
	}
	return s.issueLoginTokens(ctx, user)
}

// Login2FARequest 登录二次验证请求(两段式票据 + 验证器动态码;可勾选信任设备)。
type Login2FARequest struct {
	Ticket string `json:"ticket" binding:"required"`
	Code   string `json:"code" binding:"required"`
	// TrustDevice 勾选"这台设备 30 天内不再验证":成功后经 Set-Cookie 下发信任凭证
	TrustDevice bool `json:"trust_device"`
}

// Login2FA 登录二次验证:消费票据 → 校验 TOTP → 签发令牌。
// 票据一次性消费(验码失败后需重新走账密登录获取新票据,防止对单票据做码穷举);
// 勾选信任设备时响应携带 TrustDeviceToken(handler 转 Set-Cookie)。
func (s *AuthService) Login2FA(ctx context.Context, req *Login2FARequest) (*LoginResponse, error) {
	userID, err := consumeLogin2FATicket(ctx, req.Ticket)
	if err != nil {
		return nil, err
	}
	user, err := s.userRepo.GetByID(ctx, userID)
	if err != nil || user.Status != 1 {
		return nil, errors.New("登录状态已失效,请重新登录")
	}
	if user.TOTPEnabled != 1 || !VerifyTOTPCode(user.TOTPSecret, req.Code) {
		return nil, ErrTOTPCode
	}
	resp, err := s.issueLoginTokens(ctx, user)
	if err != nil {
		return nil, err
	}
	if req.TrustDevice {
		if token, terr := NewTrustDevice(user.ID); terr == nil {
			resp.TrustDeviceToken = token
		} else {
			xlogger.ErrorfCtx(ctx, "2fa: new trust device failed user=%d: %v", user.ID, terr)
		}
	}
	return resp, nil
}

// issueLoginTokens 签发 access+refresh 令牌对并组装登录响应(登录两段式与普通登录共用)。
func (s *AuthService) issueLoginTokens(ctx context.Context, user *model.SysUser) (*LoginResponse, error) {
	tokens, err := app.JwtManager.GenerateTokens(int32(user.ID), user.Username, user.TokenVersion)
	if err != nil {
		return nil, errors.New("生成 Token 失败")
	}
	return &LoginResponse{
		AccessToken:  tokens.AccessToken,
		RefreshToken: tokens.RefreshToken,
		AccessExpire: tokens.AccessExpire.Unix(),
		UserID:       user.ID,
		Username:     user.Username,
		Nickname:     user.Nickname,
	}, nil
}

// alertLoginFail 持续登录失败告警:账号维度计数达到锁定阈值或 IP 已被封禁时
// 触发,窗口内同一主体去重后,向超管(uid=1)发送站内信+企业微信。
func (s *AuthService) alertLoginFail(ctx context.Context, username, ip string) {
	ucount := cache.GetLoginUserFailCount(username)
	banned := cache.IsIpBanned(ip)
	if ucount < cache.LoginUserLimitMax && !banned {
		return
	}
	if !cache.MarkLoginAlertSent(username, 15*time.Minute) {
		return
	}
	xlogger.ErrorfCtx(ctx, "登录失败告警: username=%s ip=%s ucount=%d banned=%v", username, ip, ucount, banned)
	msg := fmt.Sprintf("账号 %s（来源 IP %s）15 分钟内累计 %d 次登录失败，疑似暴力破解，请关注登录日志", username, ip, ucount)
	if banned {
		msg = fmt.Sprintf("来源 IP %s 短窗口内对多个账号连续登录失败，已临时封禁 30 分钟（涉及 %s 等），请关注登录日志", ip, username)
	}
	notify.Dispatch(ctx, 1, "【安全告警】登录失败集中告警", msg, "/system/login-logs")
}

// Logout 将 token 加入 Redis 黑名单（按剩余有效期过期），实现登出即时失效。
func (s *AuthService) Logout(ctx context.Context, token string) error {
	claims, err := app.JwtManager.ParseToken(token)
	if err != nil {
		return nil // 无效/已过期的 token 无需拉黑
	}
	ttl := time.Until(claims.ExpiresAt.Time)
	if ttl <= 0 {
		return nil
	}
	return cache.BlacklistToken(token, ttl)
}

// RefreshRequest 刷新令牌请求。
type RefreshRequest struct {
	RefreshToken string `json:"refresh_token" binding:"required"`
}

// Refresh 用 refresh token 换取新的令牌对。若用户 token_version 已变更则拒绝。
func (s *AuthService) Refresh(ctx context.Context, req *RefreshRequest) (*LoginResponse, error) {
	claims, err := app.JwtManager.ParseToken(req.RefreshToken)
	if err != nil {
		return nil, errors.New("refresh token 无效或已过期")
	}
	if !claims.IsRefreshToken() {
		return nil, errors.New("refresh token 无效或已过期")
	}
	// 校验 token_version 仍有效（改密/禁用后旧 refresh 也不可用）
	version, err := s.userRepo.GetTokenVersion(ctx, uint(claims.UserId))
	if err != nil || version != claims.TokenVersion {
		return nil, errors.New("登录状态已失效，请重新登录")
	}
	tokens, err := app.JwtManager.RefreshTokens(req.RefreshToken)
	if err != nil {
		return nil, errors.New("刷新令牌失败")
	}
	// 轮换失效:新令牌对签发后立即拉黑旧 refresh token(按其剩余存活期),
	// 泄露的旧 refresh 无法在剩余有效期内继续换新,而不是自然用到过期。
	if exp := claims.ExpiresAt; exp != nil {
		if ttl := time.Until(exp.Time); ttl > 0 {
			_ = cache.BlacklistToken(req.RefreshToken, ttl)
		}
	}
	user, err := s.userRepo.GetByID(ctx, uint(claims.UserId))
	if err != nil {
		return nil, errors.New("用户不存在")
	}
	return &LoginResponse{
		AccessToken:  tokens.AccessToken,
		RefreshToken: tokens.RefreshToken,
		AccessExpire: tokens.AccessExpire.Unix(),
		UserID:       user.ID,
		Username:     user.Username,
		Nickname:     user.Nickname,
	}, nil
}

// loginFailMax 与 cache.loginLimitMax 对齐（5 次）。
const loginFailMax = 5

// TwoFARequiredKey 强制双重验证全局开关键(sys_config);TwoFARequiredEnabled 判断开关。
const TwoFARequiredKey = "system.2fa.required"

func TwoFARequiredEnabled(ctx context.Context) bool {
	return setting.Get(ctx, TwoFARequiredKey) == "1"
}

// ── 个人资料修改 ──

// UpdateProfileRequest 修改个人信息请求(仅允许昵称/头像/邮箱/手机)。
type UpdateProfileRequest struct {
	Nickname string `json:"nickname"`
	Avatar   string `json:"avatar"`
	Email    string `json:"email"`
	Phone    string `json:"phone"`
}

// UpdateProfile 当前用户修改自己的个人资料(不允许改 username/密码/角色/状态)。
func (s *AuthService) UpdateProfile(ctx context.Context, userID uint, req *UpdateProfileRequest) (*model.SysUser, error) {
	user, err := s.userRepo.GetByID(ctx, userID)
	if err != nil {
		return nil, errors.New("用户不存在")
	}
	if req.Nickname != "" {
		user.Nickname = req.Nickname
	}
	if req.Avatar != "" {
		user.Avatar = req.Avatar
	}
	if req.Email != "" {
		user.Email = req.Email
	}
	if req.Phone != "" {
		user.Phone = req.Phone
	}
	if err := s.userRepo.Update(ctx, user); err != nil {
		return nil, err
	}
	return user, nil
}

// ── 修改密码 ──

// ChangePasswordRequest 修改密码请求。
type ChangePasswordRequest struct {
	OldPassword string `json:"old_password" binding:"required"`
	NewPassword string `json:"new_password" binding:"required"`
}

// ChangePassword 当前用户修改密码。校验旧密码,TokenVersion+1 使旧会话失效。
func (s *AuthService) ChangePassword(ctx context.Context, userID uint, req *ChangePasswordRequest) error {
	if len(req.NewPassword) < 6 || len(req.NewPassword) > 72 {
		return errors.New("新密码长度需在 6-72 之间")
	}

	user, err := s.userRepo.GetByID(ctx, userID)
	if err != nil {
		return errors.New("用户不存在")
	}
	if !xcryption.CheckPassword(user.Password, req.OldPassword) {
		return errors.New("旧密码错误")
	}

	hashed, err := xcryption.HashPassword(req.NewPassword)
	if err != nil {
		return fmt.Errorf("密码加密失败: %w", err)
	}
	user.Password = hashed
	user.TokenVersion++ // 使所有旧 token 失效(前端需重新登录)
	return s.userRepo.Update(ctx, user)
}

// ── 2FA 双因素(用户级自助) ──

// Setup2FAResponse 绑定准备结果(secret 与 otpauth URL 仅本响应一次性展示)。
type Setup2FAResponse struct {
	Secret     string `json:"secret"`      // 验证器 App 可手输的密钥
	OtpauthURL string `json:"otpauth_url"` // 验证器扫码内容(前端渲染二维码)
}

// Setup2FA 生成绑定密钥(已开启的用户返回错误——解绑后才能重新绑定)。
// 密钥仅写入待确认状态?否——直接返回不入库,enable 校验通过时才落库,
// 避免未确认的半绑定状态泄露可用的 secret。
func (s *AuthService) Setup2FA(ctx context.Context, userID uint) (*Setup2FAResponse, error) {
	user, err := s.userRepo.GetByID(ctx, userID)
	if err != nil {
		return nil, errors.New("用户不存在")
	}
	if user.TOTPEnabled == 1 {
		return nil, errors.New("已开启双重验证,请先关闭再重新绑定")
	}
	secret, url, err := GenTOTPSetup(user)
	if err != nil {
		return nil, err
	}
	return &Setup2FAResponse{Secret: secret, OtpauthURL: url}, nil
}

// Enable2FARequest 确认开启 2FA 请求。
type Enable2FARequest struct {
	Secret string `json:"secret" binding:"required"`
	Code   string `json:"code" binding:"required"`
}

// Enable2FA 确认开启:校验 setup 下发的密钥生成的动态码 → 落库 → TokenVersion++
// 踢下线(下次登录走 2FA)。secret 来自 setup 响应(前端透传回),服务端不落未确认状态。
func (s *AuthService) Enable2FA(ctx context.Context, userID uint, req *Enable2FARequest) error {
	if !VerifyTOTPCode(req.Secret, req.Code) {
		return ErrTOTPCode
	}
	user, err := s.userRepo.GetByID(ctx, userID)
	if err != nil {
		return errors.New("用户不存在")
	}
	if user.TOTPEnabled == 1 {
		return errors.New("已开启双重验证")
	}
	user.TOTPSecret = req.Secret
	user.TOTPEnabled = 1
	user.TokenVersion++ // 踢下线:重新登录走 2FA
	return s.userRepo.Update(ctx, user)
}

// Disable2FARequest 关闭 2FA 请求(需密码确认)。
type Disable2FARequest struct {
	Password string `json:"password" binding:"required"`
}

// Disable2FA 关闭 2FA:验密码 → 清字段 → TokenVersion++ 踢下线 → 撤销全部信任设备
// (防止旧 Cookie 在重新开启 2FA 后继续绕过动态码)。
func (s *AuthService) Disable2FA(ctx context.Context, userID uint, req *Disable2FARequest) error {
	user, err := s.userRepo.GetByID(ctx, userID)
	if err != nil {
		return errors.New("用户不存在")
	}
	if user.TOTPEnabled != 1 {
		return errors.New("未开启双重验证")
	}
	if !xcryption.CheckPassword(user.Password, req.Password) {
		return errors.New("密码错误")
	}
	user.TOTPSecret = ""
	user.TOTPEnabled = 0
	user.TokenVersion++
	if err := s.userRepo.Update(ctx, user); err != nil {
		return err
	}
	RevokeTrustDevices(ctx, userID)
	return nil
}

// Reset2FA 管理员重置指定用户的 2FA(丢失验证器的兜底;清空字段,
// TokenVersion++ 使其旧会话失效,并撤销全部信任设备,下次账密登录即恢复普通流程)。
func (s *AuthService) Reset2FA(ctx context.Context, targetUserID uint) error {
	user, err := s.userRepo.GetByID(ctx, targetUserID)
	if err != nil {
		return errors.New("用户不存在")
	}
	if user.TOTPEnabled != 1 {
		return errors.New("该用户未开启双重验证")
	}
	user.TOTPSecret = ""
	user.TOTPEnabled = 0
	user.TokenVersion++
	if err := s.userRepo.Update(ctx, user); err != nil {
		return err
	}
	RevokeTrustDevices(ctx, targetUserID)
	return nil
}
