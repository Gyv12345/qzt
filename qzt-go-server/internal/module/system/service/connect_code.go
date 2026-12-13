package service

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"qzt-go-server/internal/model"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xtime"
)

// connect_code.go MCP 连接授权码服务(WorkBuddy 等客户端 IDP 一键接入)。
// 流程:后台个人中心(JWT)生成授权码 → 用户把激活命令带进客户端 →
// 客户端脚本调公开 redeem 端点,以授权码属主身份签发全量 API Key。
// 授权码只存 SHA256;10 分钟有效;一次性;兑换复用 ApiKeyService.Create
// 的 demo 护栏,公开端点另加 IP 频控。

// 授权码有效期与兑换 IP 频控阈值。
const (
	connectCodeTTL      = 10 * time.Minute
	redeemIPWindow      = time.Hour
	redeemIPMaxAttempts = 10
)

// ConnectCodeService MCP 连接授权码服务。
type ConnectCodeService struct {
	repo      *repository.ConnectCodeRepo
	apiKeySvc *ApiKeyService
	siteSvc   *SiteConfigService
}

func NewConnectCodeService() *ConnectCodeService {
	return &ConnectCodeService{
		repo:      repository.NewConnectCodeRepo(),
		apiKeySvc: NewApiKeyService(),
		siteSvc:   NewSiteConfigService(),
	}
}

// CreateCodeResult 生成授权码结果(code 明文仅此一次返回)。
type CreateCodeResult struct {
	Code      string `json:"code"`
	ExpiresIn int    `json:"expires_in"` // 有效期秒数
	McpURL    string `json:"mcp_url"`    // 本实例 MCP 端点(激活命令展示用)
}

// RedeemRequest 兑换请求(公开端点,免 JWT)。
type RedeemRequest struct {
	Code string `json:"code" binding:"required"`
}

// RedeemResult 兑换结果(api_key 明文仅此一次返回)。
type RedeemResult struct {
	McpURL string `json:"mcp_url"`
	ApiKey string `json:"api_key"`
	Name   string `json:"name"`
}

// Create 为当前用户生成连接授权码。
// 演示模式下同样开放(用户拍板:演示环境也向所有登录用户提供 WorkBuddy 接入)。
func (s *ConnectCodeService) Create(ctx context.Context, userID uint) (*CreateCodeResult, error) {
	raw := make([]byte, 16)
	if _, err := rand.Read(raw); err != nil {
		return nil, fmt.Errorf("生成随机数失败: %w", err)
	}
	code := model.ConnectCodePrefix + hex.EncodeToString(raw)
	cc := &model.SysConnectCode{
		UserID:    userID,
		CodeHash:  repository.HashKey(code),
		ExpiresAt: xtime.NewNullDateTimeFromTime(time.Now().Add(connectCodeTTL)),
	}
	if err := s.repo.Create(ctx, cc); err != nil {
		return nil, err
	}
	mcpURL, _ := s.mcpURL(ctx)
	return &CreateCodeResult{
		Code:      code,
		ExpiresIn: int(connectCodeTTL.Seconds()),
		McpURL:    mcpURL,
	}, nil
}

// Redeem 校验授权码并以属主身份签发全量 API Key(公开端点,ip 用于频控与审计)。
func (s *ConnectCodeService) Redeem(ctx context.Context, req *RedeemRequest, ip string) (*RedeemResult, error) {
	if !redeemIPAllowed(ip) {
		return nil, errors.New("兑换尝试过于频繁，请稍后再试")
	}
	codeHash := repository.HashKey(strings.TrimSpace(req.Code))
	cc, err := s.repo.GetByHash(ctx, codeHash)
	if err != nil {
		return nil, errors.New("授权码无效")
	}
	if !time.Time(cc.RedeemedAt).IsZero() {
		return nil, errors.New("授权码已被使用，请在后台重新生成")
	}
	if expires := time.Time(cc.ExpiresAt); expires.IsZero() || time.Now().After(expires) {
		return nil, errors.New("授权码已过期，请在后台重新生成")
	}
	// 以授权码属主身份签发全量 Key(toolsets 空=不限制)。
	// 走 CreateInternal(无护栏):演示模式下该接入路径同样开放。
	key, err := s.apiKeySvc.CreateInternal(ctx, cc.UserID, &CreateKeyRequest{Name: "WorkBuddy"})
	if err != nil {
		return nil, err
	}
	if err := s.repo.MarkRedeemed(ctx, cc.ID, key.ID, ip); err != nil {
		return nil, err
	}
	s.repo.CleanExpired(ctx)
	mcpURL, _ := s.mcpURL(ctx)
	return &RedeemResult{McpURL: mcpURL, ApiKey: key.ApiKey, Name: key.Name}, nil
}

// mcpURL 本实例 MCP 端点(站点配置;读取失败返回空串,由前端 origin 兜底)。
func (s *ConnectCodeService) mcpURL(ctx context.Context) (string, error) {
	cfg, err := s.siteSvc.Get(ctx)
	if err != nil {
		return "", err
	}
	return cfg.McpURL, nil
}

// redeemIPAllowed 兑换 IP 频控:每 IP 每小时最多 10 次兑换尝试(含成功,防枚举滥用)。
func redeemIPAllowed(ip string) bool {
	if ip == "" {
		return true
	}
	n, _ := cache.GetStore().Incr("connect:redeem:" + ip)
	cache.GetStore().Expire("connect:redeem:"+ip, redeemIPWindow)
	return n <= redeemIPMaxAttempts
}
