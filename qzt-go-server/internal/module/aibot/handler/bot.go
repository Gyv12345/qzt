package handler

// bot.go AI 助手管理端 handler:访客分页/详情、配置读写、渠道凭证 Get/Save/Enable。
// 鉴权:Auth+OperationLog+CasbinRBAC(路由组挂);凭证脱敏照 tianyancha 模式(****+尾4)。

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"strings"

	"qzt-go-server/internal/model"
	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/module/aibot/service"
	"qzt-go-server/internal/module/system/errcode"
	aibotrepo "qzt-go-server/internal/repository/aibot"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xresponse"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// VisitorHandler 访客管理。
type VisitorHandler struct{}

func NewVisitorHandler() *VisitorHandler { return &VisitorHandler{} }

// Page 访客分页(GET /aibot/visitors?channel=&intent=&keyword=&page=&page_size=)。
func (h *VisitorHandler) Page(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	list, total, err := aibotrepo.NewVisitorRepo().PageByFilter(c.Request.Context(),
		page, pageSize, c.Query("channel"), c.Query("intent"), c.Query("keyword"))
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, gin.H{"list": list, "total": total})
}

// Detail 访客详情(GET /aibot/visitors/:id → 访客+消息+三连问+接管状态)。
func (h *VisitorHandler) Detail(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	ctx := c.Request.Context()
	v, err := aibotrepo.NewVisitorRepo().GetByID(ctx, uint(id))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			xresponse.NotFound(c, "访客不存在")
			return
		}
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	msgs, _ := aibotrepo.NewMessageRepo().Recent(ctx, int64(v.ID), 200)
	qs, _ := aibotrepo.NewQualifyRepo().GetByVisitor(ctx, v.ID)
	taken, _ := aibotrepo.NewTakeoverRepo().IsTakenOver(ctx, v.ID)
	xresponse.OK(c, gin.H{
		"visitor":  v,
		"profile":  parseProfile(v.ProfileJSON),
		"messages": msgs,
		"qualify":  qs,
		"takeover": taken,
	})
}

// parseProfile 画像 JSON 解析(handler 层视图)。
func parseProfile(s string) aibotmodel.Profile {
	var p aibotmodel.Profile
	_ = json.Unmarshal([]byte(s), &p)
	return p
}

// ConfigHandler 配置读写(aibot_config 表)。
type ConfigHandler struct{}

func NewConfigHandler() *ConfigHandler { return &ConfigHandler{} }

var configKeyWhitelist = map[string]bool{
	service.ConfigKeyEnabled:        true,
	service.ConfigKeyPrompt:         true,
	service.ConfigKeyRedlines:       true,
	service.ConfigKeyContactInfo:    true,
	service.ConfigKeyDailyBudget:    true,
	service.ConfigKeySiteKey:        true,
	service.ConfigKeyAllowedOrigins: true,
	// AI 球自动弹开与留资(官网挂件+admin 演示球共用)
	service.ConfigKeyAutoOpenEnabled: true,
	service.ConfigKeyAutoOpenSeconds: true,
	service.ConfigKeyGreetSite:       true,
	service.ConfigKeyGreetAdmin:      true,
}

// Get 全部配置(GET /aibot/config → key/value map)。
func (h *ConfigHandler) Get(c *gin.Context) {
	cfg := service.NewConfigService()
	xresponse.OK(c, cfg.GetAll(c.Request.Context()))
}

// Save 批量保存(POST /aibot/config,body 为 key/value map;键白名单外拒绝)。
func (h *ConfigHandler) Save(c *gin.Context) {
	var body map[string]string
	if err := c.ShouldBindJSON(&body); err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	for k, v := range body {
		if !configKeyWhitelist[k] {
			xresponse.Fail(c, errcode.ErrParam, "不支持的配置键: "+k)
			return
		}
		if err := service.NewConfigService().Set(c.Request.Context(), k, strings.TrimSpace(v)); err != nil {
			xresponse.Fail(c, errcode.ErrServer, err.Error())
			return
		}
	}
	xresponse.OK(c, nil)
}

// ── 渠道凭证(sys_oauth_config 三 provider,脱敏) ──

// ChannelHandler 渠道凭证管理。
type ChannelHandler struct{}

func NewChannelHandler() *ChannelHandler { return &ChannelHandler{} }

// credView 凭证对外视图(secret 脱敏)。
type credView struct {
	Provider string `json:"provider"`
	Enabled  bool   `json:"enabled"`
	AppID    string `json:"app_id"`
	Secret   string `json:"secret"` // ****+尾4;空=未配置
	Token    string `json:"token"`
	AESKey   string `json:"aes_key"` // 同 secret 脱敏
	OpenKfIDs []string `json:"open_kf_ids"`
}

// List 三渠道凭证状态(GET /aibot/channels)。
func (h *ChannelHandler) List(c *gin.Context) {
	providers := []string{aibotmodel.ProviderMpSub, aibotmodel.ProviderMpSvc, aibotmodel.ProviderWecomKF}
	out := make([]credView, 0, len(providers))
	for _, p := range providers {
		out = append(out, h.view(c.Request.Context(), p))
	}
	xresponse.OK(c, out)
}

func (h *ChannelHandler) view(ctx context.Context, provider string) credView {
	row, err := repository.NewOauthConfigRepo().GetByProvider(ctx, provider)
	if err != nil || row == nil {
		return credView{Provider: provider}
	}
	v := credView{
		Provider: provider,
		Enabled:  row.Enabled == 1,
		AppID:    row.AppID,
		Secret:   maskSecret(row.AppSecret),
	}
	if row.Extra != "" {
		var extra struct {
			Token     string   `json:"token"`
			AESKey    string   `json:"aes_key"`
			OpenKfIDs []string `json:"open_kf_ids"`
		}
		if json.Unmarshal([]byte(row.Extra), &extra) == nil {
			v.Token = extra.Token
			v.AESKey = maskSecret(extra.AESKey)
			v.OpenKfIDs = extra.OpenKfIDs
		}
	}
	return v
}

// SaveBody 凭证保存体(secret/aes_key 传 **** 开头的脱敏值=保留原值)。
type SaveBody struct {
	AppID     string   `json:"app_id"`
	Secret    string   `json:"secret"`
	Token     string   `json:"token"`
	AESKey    string   `json:"aes_key"`
	OpenKfIDs []string `json:"open_kf_ids"`
	Enabled   *bool    `json:"enabled"`
}

// Save 渠道凭证保存(POST /aibot/channels/:provider/save;provider 白名单)。
func (h *ChannelHandler) Save(c *gin.Context) {
	provider := c.Param("provider")
	if provider != aibotmodel.ProviderMpSub && provider != aibotmodel.ProviderMpSvc && provider != aibotmodel.ProviderWecomKF {
		xresponse.Fail(c, errcode.ErrParam, "不支持的渠道")
		return
	}
	var body SaveBody
	if err := c.ShouldBindJSON(&body); err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	ctx := c.Request.Context()
	repo := repository.NewOauthConfigRepo()
	row, _ := repo.GetByProvider(ctx, provider)
	isNew := row == nil
	if isNew {
		row = &model.SysOauthConfig{Provider: provider}
	}
	row.AppID = strings.TrimSpace(body.AppID)
	if body.Secret != "" && !strings.HasPrefix(body.Secret, "****") {
		row.AppSecret = body.Secret
	}
	extra := map[string]any{}
	if row.Extra != "" {
		_ = json.Unmarshal([]byte(row.Extra), &extra)
	}
	if body.Token != "" {
		extra["token"] = strings.TrimSpace(body.Token)
	}
	if body.AESKey != "" && !strings.HasPrefix(body.AESKey, "****") {
		extra["aes_key"] = strings.TrimSpace(body.AESKey)
	}
	if body.OpenKfIDs != nil {
		extra["open_kf_ids"] = body.OpenKfIDs
	}
	if len(extra) > 0 {
		if b, err := json.Marshal(extra); err == nil {
			row.Extra = string(b)
		}
	}
	if body.Enabled != nil {
		if *body.Enabled {
			// 启用前置校验:app_id/secret 非空
			if row.AppID == "" || row.AppSecret == "" {
				xresponse.Fail(c, errcode.ErrParam, "启用前请先填写 AppID 与 Secret")
				return
			}
		}
		row.Enabled = boolToInt8(*body.Enabled)
	}
	if isNew {
		row.Name = "AI助手-" + provider
		if err := repo.Create(ctx, row); err != nil {
			xresponse.Fail(c, errcode.ErrServer, err.Error())
			return
		}
	} else if err := repo.Update(ctx, row); err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, h.view(ctx, provider))
}

// maskSecret 脱敏:****+尾4(空返回空)。
func maskSecret(s string) string {
	if s == "" {
		return ""
	}
	if len(s) <= 4 {
		return "****"
	}
	return "****" + s[len(s)-4:]
}

func boolToInt8(b bool) int8 {
	if b {
		return 1
	}
	return 0
}
