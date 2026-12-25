package service

// auth.go 桌面设备配对(Device Authorization Grant 简化版,对标 RFC 8628):
// 桌面发起事务 → 员工在已登录浏览器确认 → 桌面轮询换取 JWT。
// 安全契约(docs/sql/desktop.sql 头注释):15 分钟过期 / authorized 后换发一次性
// (consumed 防 device_code 重放)/ refresh 轮换 / 撤销即时生效(Redis ds_ 撤销键,
// JWTAuth 对 session_id 前缀 ds_ 的 token 额外校验)。
// 命名区隔:provider 侧全部 desktop_* 前缀,不碰 sys_oauth_config(client 侧)。

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strconv"
	"time"

	"gorm.io/gorm"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/model/desktop"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xlogger"
)

const (
	// txnTTL 配对事务有效期。
	txnTTL = 15 * time.Minute

	// ErrPending / ErrDenied / ErrExpired 轮询三种非成功态(以 data.status 表达,非错误)。
	ErrPending = "authorization_pending"
)

// PairingCreated 发起配对的返回。
type PairingCreated struct {
	DeviceCode   string `json:"device_code"`
	UserCode     string `json:"user_code"`
	VerifyPath   string `json:"verify_path"` // 浏览器授权页路径(/desktop/authorize?code=...)
	IntervalSec  int    `json:"interval_sec"`
	ExpiresInSec int    `json:"expires_in_sec"`
}

// PollResult 轮询结果(status: authorization_pending/denied/expired/success)。
type PollResult struct {
	Status       string `json:"status"`
	AccessToken  string `json:"access_token,omitempty"`
	RefreshToken string `json:"refresh_token,omitempty"`
	// AccessExpireSec access 有效期秒数(客户端安排刷新)
	AccessExpireSec int    `json:"access_expire_sec,omitempty"`
	Nickname        string `json:"nickname,omitempty"`
	DeviceName      string `json:"device_name,omitempty"`
}

// TxnView 授权页事务详情。
type TxnView struct {
	UserCode      string `json:"user_code"`
	DeviceName    string `json:"device_name"`
	Platform      string `json:"platform"`
	ClientVersion string `json:"client_version"`
	Status        string `json:"status"`
	ExpiresAt     string `json:"expires_at"`
}

// deviceTokenPair 内部:一轮签发的双 token + 会话标识。
type deviceTokenPair struct {
	AccessToken  string
	RefreshToken string
	SessionID    string // "ds_<sessionID>"
}

// CreatePairing 桌面发起配对(免登):生成事务,返回 user_code 与轮询参数。
func CreatePairing(ctx context.Context, deviceName, platform, clientVersion, ip string) (*PairingCreated, error) {
	deviceCode, err := randomHex(32)
	if err != nil {
		return nil, err
	}
	userCode, err := newUserCode()
	if err != nil {
		return nil, err
	}
	txn := &desktop.AuthTxn{
		DeviceCode:    deviceCode,
		UserCode:      userCode,
		DeviceName:    truncateStr(deviceName, 64),
		Platform:      truncateStr(platform, 32),
		ClientVersion: truncateStr(clientVersion, 32),
		Status:        desktop.TxnStatusPending,
		IP:            truncateStr(ip, 64),
		ExpiresAt:     time.Now().Add(txnTTL),
	}
	if err := app.DB.WithContext(ctx).Create(txn).Error; err != nil {
		return nil, fmt.Errorf("创建配对事务失败: %w", err)
	}
	return &PairingCreated{
		DeviceCode:   deviceCode,
		UserCode:     userCode,
		VerifyPath:   "/desktop/authorize?code=" + userCode,
		IntervalSec:  2,
		ExpiresInSec: int(txnTTL.Seconds()),
	}, nil
}

// PollToken 桌面轮询(免登):pending 时返回等待态;authorized 时一次性换发并 consumed(CAS 防并发双取)。
func PollToken(ctx context.Context, deviceCode string) (*PollResult, error) {
	var txn desktop.AuthTxn
	err := app.DB.WithContext(ctx).Where("device_code = ?", deviceCode).First(&txn).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return &PollResult{Status: desktop.TxnStatusExpired}, nil
	}
	if err != nil {
		return nil, err
	}
	// 过期兜底(状态未翻转的过期事务)
	if txn.Status == desktop.TxnStatusPending && time.Now().After(txn.ExpiresAt) {
		_ = app.DB.WithContext(ctx).Model(&txn).Update("status", desktop.TxnStatusExpired).Error
		return &PollResult{Status: desktop.TxnStatusExpired}, nil
	}
	switch txn.Status {
	case desktop.TxnStatusPending:
		return &PollResult{Status: ErrPending}, nil
	case desktop.TxnStatusDenied:
		return &PollResult{Status: desktop.TxnStatusDenied}, nil
	case desktop.TxnStatusExpired, desktop.TxnStatusConsumed:
		return &PollResult{Status: desktop.TxnStatusExpired}, nil
	}

	// authorized:CAS 占用换发权(第一笔 UPDATE 胜出,其余回到 expired 态)
	res := app.DB.WithContext(ctx).Model(&desktop.AuthTxn{}).
		Where("id = ? AND status = ?", txn.ID, desktop.TxnStatusAuthorized).
		Updates(map[string]any{"status": desktop.TxnStatusConsumed, "consumed_at": time.Now()})
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return &PollResult{Status: desktop.TxnStatusExpired}, nil
	}
	if txn.UserID == nil || txn.DeviceID == nil {
		return nil, errors.New("事务数据异常(缺绑定)")
	}

	pair, nickname, devName, err := issueDeviceTokens(ctx, *txn.UserID, *txn.DeviceID)
	if err != nil {
		return nil, err
	}
	return &PollResult{
		Status:          "success",
		AccessToken:     pair.AccessToken,
		RefreshToken:    pair.RefreshToken,
		AccessExpireSec: 7200,
		Nickname:        nickname,
		DeviceName:      devName,
	}, nil
}

// TxnDetail 授权页详情(登录态)。
func TxnDetail(ctx context.Context, userCode string) (*TxnView, error) {
	var txn desktop.AuthTxn
	err := app.DB.WithContext(ctx).Where("user_code = ?", userCode).First(&txn).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, errors.New("配对码不存在或已过期")
	}
	if err != nil {
		return nil, err
	}
	return &TxnView{
		UserCode:      txn.UserCode,
		DeviceName:    txn.DeviceName,
		Platform:      txn.Platform,
		ClientVersion: txn.ClientVersion,
		Status:        txn.Status,
		ExpiresAt:     txn.ExpiresAt.Format("2006-01-02 15:04:05"),
	}, nil
}

// AuthorizeTxn 浏览器确认授权(登录态):pending → authorized(CAS),创建设备档案。
// 会话与 token 在桌面轮询换发时生成。
func AuthorizeTxn(ctx context.Context, userCode string, userID uint) error {
	var txn desktop.AuthTxn
	err := app.DB.WithContext(ctx).Where("user_code = ?", userCode).First(&txn).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return errors.New("配对码不存在或已过期")
	}
	if err != nil {
		return err
	}
	if txn.Status != desktop.TxnStatusPending {
		return errors.New("该配对请求已处理或已过期")
	}
	if time.Now().After(txn.ExpiresAt) {
		_ = app.DB.WithContext(ctx).Model(&txn).Update("status", desktop.TxnStatusExpired).Error
		return errors.New("配对码已过期,请在桌面端重新发起")
	}
	dev := &desktop.Device{
		UserID:        userID,
		Name:          txn.DeviceName,
		Platform:      txn.Platform,
		ClientVersion: txn.ClientVersion,
		Status:        desktop.DeviceStatusActive,
	}
	if err := app.DB.WithContext(ctx).Create(dev).Error; err != nil {
		return fmt.Errorf("创建设备档案失败: %w", err)
	}
	now := time.Now()
	res := app.DB.WithContext(ctx).Model(&desktop.AuthTxn{}).
		Where("id = ? AND status = ?", txn.ID, desktop.TxnStatusPending).
		Updates(map[string]any{
			"status":        desktop.TxnStatusAuthorized,
			"user_id":       userID,
			"device_id":     dev.ID,
			"authorized_at": now,
		})
	if res.Error != nil {
		// 回滚孤儿设备行
		_ = app.DB.WithContext(ctx).Delete(dev).Error
		return res.Error
	}
	if res.RowsAffected == 0 {
		_ = app.DB.WithContext(ctx).Delete(dev).Error
		return errors.New("该配对请求已处理或已过期")
	}
	xlogger.InfofCtx(ctx, "桌面设备授权成功 user=%d device=%d name=%s", userID, dev.ID, dev.Name)
	return nil
}

// DenyTxn 浏览器拒绝授权(登录态):pending → denied。
func DenyTxn(ctx context.Context, userCode string, userID uint) error {
	res := app.DB.WithContext(ctx).Model(&desktop.AuthTxn{}).
		Where("user_code = ? AND status = ?", userCode, desktop.TxnStatusPending).
		Updates(map[string]any{"status": desktop.TxnStatusDenied, "user_id": userID})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return errors.New("该配对请求已处理或已过期")
	}
	return nil
}

// RefreshDeviceToken 桌面刷新(免登,自带 refresh token):校验 JWT+会话表 hash+设备状态+token_version,
// 轮换签发新对并更新 hash(旧 refresh 立即失效)。
func RefreshDeviceToken(ctx context.Context, refreshToken string) (*PollResult, error) {
	claims, err := app.JwtManager.ParseToken(refreshToken)
	if err != nil || !claims.IsRefreshToken() {
		return nil, errors.New("refresh token 无效")
	}
	hash := hashToken(refreshToken)
	var session desktop.DeviceSession
	err = app.DB.WithContext(ctx).Where("refresh_token_hash = ? AND status = ?", hash, desktop.SessionStatusActive).First(&session).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, errors.New("会话已失效,请重新配对")
	}
	if err != nil {
		return nil, err
	}
	var dev desktop.Device
	if err := app.DB.WithContext(ctx).First(&dev, session.DeviceID).Error; err != nil || dev.Status != desktop.DeviceStatusActive {
		return nil, errors.New("设备授权已撤销,请重新配对")
	}
	userRepo := repository.NewUserRepo()
	user, err := userRepo.GetByID(ctx, uint(claims.UserId))
	if err != nil || user.TokenVersion != claims.TokenVersion {
		return nil, errors.New("登录状态已失效,请重新配对")
	}
	if user.Status != 1 {
		return nil, errors.New("账号已被禁用")
	}

	pair, err := signDeviceTokens(user)
	if err != nil {
		return nil, err
	}
	// 轮换同时补签新 access(session_id 绑定会话,撤销键生效范围正确)
	sessionID := desktop.SessionIDPrefix + strconv.FormatUint(uint64(session.ID), 10)
	access, _, err := app.JwtManager.GenerateAccessToken(int32(user.ID), user.Username, sessionID, user.TokenVersion)
	if err != nil {
		return nil, err
	}
	pair.AccessToken = access
	// 轮换:更新 hash(旧 refresh 立即失效)+last_seen
	now := time.Now()
	if err := app.DB.WithContext(ctx).Model(&session).Updates(map[string]any{
		"refresh_token_hash": hashToken(pair.RefreshToken),
		"last_refresh_at":    now,
	}).Error; err != nil {
		return nil, err
	}
	_ = app.DB.WithContext(ctx).Model(&dev).Update("last_seen_at", now).Error
	return &PollResult{
		Status:          "success",
		AccessToken:     pair.AccessToken,
		RefreshToken:    pair.RefreshToken,
		AccessExpireSec: 7200,
		Nickname:        user.Nickname,
		DeviceName:      dev.Name,
	}, nil
}

// ListDevices 设备列表:本人默认;超管可查全部(设备管理页,菜单 2441 仅超管)。
func ListDevices(ctx context.Context, userID uint, scopeAll bool) ([]desktop.Device, error) {
	rows := make([]desktop.Device, 0, 8)
	q := app.DB.WithContext(ctx).Order("id DESC").Limit(200)
	if !scopeAll {
		q = q.Where("user_id = ?", userID)
	}
	err := q.Find(&rows).Error
	return rows, err
}

// RevokeDevice 撤销设备(本人或超管):会话置 revoked + Redis 撤销键(access 立即失效)。
func RevokeDevice(ctx context.Context, userID, deviceID uint, isSuperAdmin bool) error {
	var dev desktop.Device
	if err := app.DB.WithContext(ctx).First(&dev, deviceID).Error; err != nil {
		return errors.New("设备不存在")
	}
	if !isSuperAdmin && dev.UserID != userID {
		return errors.New("无权操作他人设备")
	}
	if dev.Status == desktop.DeviceStatusRevoked {
		return nil // 幂等
	}
	var session desktop.DeviceSession
	hasSession := app.DB.WithContext(ctx).Where("device_id = ?", dev.ID).First(&session).Error == nil
	now := time.Now()
	if err := app.DB.WithContext(ctx).Model(&dev).Updates(map[string]any{
		"status": desktop.DeviceStatusRevoked, "revoked_at": now,
	}).Error; err != nil {
		return err
	}
	if hasSession {
		_ = app.DB.WithContext(ctx).Model(&session).Update("status", desktop.SessionStatusRevoked).Error
		if err := cache.RevokeDesktopSession(desktop.SessionIDPrefix + strconv.FormatUint(uint64(session.ID), 10)); err != nil {
			xlogger.ErrorfCtx(ctx, "写设备撤销缓存失败 device=%d session=%d: %v", dev.ID, session.ID, err)
		}
	}
	xlogger.InfofCtx(ctx, "桌面设备撤销 user=%d device=%d", userID, dev.ID)
	return nil
}

// ── 内部工具 ──

// issueDeviceTokens 授权换发:upsert 会话 + 签发双 token。
func issueDeviceTokens(ctx context.Context, userID, deviceID uint) (*deviceTokenPair, string, string, error) {
	userRepo := repository.NewUserRepo()
	user, err := userRepo.GetByID(ctx, userID)
	if err != nil || user.Status != 1 {
		return nil, "", "", errors.New("账号不可用")
	}
	var dev desktop.Device
	if err := app.DB.WithContext(ctx).First(&dev, deviceID).Error; err != nil {
		return nil, "", "", err
	}
	pair, err := signDeviceTokens(user)
	if err != nil {
		return nil, "", "", err
	}
	// upsert 会话(UNIQUE device_id)
	var session desktop.DeviceSession
	if err := app.DB.WithContext(ctx).Where("device_id = ?", deviceID).First(&session).Error; err != nil {
		session = desktop.DeviceSession{DeviceID: deviceID, RefreshTokenHash: hashToken(pair.RefreshToken), Status: desktop.SessionStatusActive}
		if err := app.DB.WithContext(ctx).Create(&session).Error; err != nil {
			return nil, "", "", err
		}
	} else {
		if err := app.DB.WithContext(ctx).Model(&session).Updates(map[string]any{
			"refresh_token_hash": hashToken(pair.RefreshToken),
			"status":             desktop.SessionStatusActive,
			"last_refresh_at":    time.Now(),
		}).Error; err != nil {
			return nil, "", "", err
		}
	}
	// access 的 session_id 绑定真实会话 ID(撤销检查键)
	pair.SessionID = desktop.SessionIDPrefix + strconv.FormatUint(uint64(session.ID), 10)
	access, exp, err := app.JwtManager.GenerateAccessToken(int32(user.ID), user.Username, pair.SessionID, user.TokenVersion)
	if err != nil {
		return nil, "", "", err
	}
	pair.AccessToken = access
	_ = exp
	return pair, user.Nickname, dev.Name, nil
}

// signDeviceTokens 签发 refresh(tokenVersion 进 claims);access 由调用方按会话 ID 补签。
func signDeviceTokens(user *model.SysUser) (*deviceTokenPair, error) {
	refresh, _, _, err := app.JwtManager.GenerateRefreshToken(int32(user.ID), user.Username, user.TokenVersion)
	if err != nil {
		return nil, err
	}
	return &deviceTokenPair{RefreshToken: refresh}, nil
}

// hashToken refresh token 的 sha256 hex(会话表只存 hash,不存原文)。
func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// randomHex n 字节随机 hex。
func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// newUserCode 8 位确认码(4-4 分组;去易混淆字符 0/O/1/I)。
func newUserCode() (string, error) {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	for i := range b {
		b[i] = alphabet[int(b[i])%len(alphabet)]
	}
	return string(b[:4]) + "-" + string(b[4:]), nil
}

// truncateStr 截断到 max rune。
func truncateStr(s string, max int) string {
	r := []rune(s)
	if len(r) > max {
		return string(r[:max])
	}
	return s
}
