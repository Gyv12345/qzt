package service

// channel_web.go 官网挂件渠道:POST /aibot/public/chat(非流式 JSON,前端打字机动画)
// + GET /aibot/public/widget.js(挂件脚本,go:embed)。
//
// 安全:site_key(aibot_config)校验 + IP 频控 3 次/分(cache 手写,同 marketing 口径)
// + CORS(allowed_origins 配置,含 OPTIONS 预检应答;未配置时拒绝跨域)。
// 对话引擎 Handle 一次返回整段回复(handled=false 时 204 静默)。

import (
	crand "crypto/rand"
	"context"
	"net/http"
	"strings"
	"time"

	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/pkg/xresponse"

	"github.com/gin-gonic/gin"
)

// chatRatePerMinute 单 IP 每分钟对话次数上限。
const chatRatePerMinute = 6

// RegisterPublicWeb 挂 web 渠道公开路由。
func RegisterPublicWeb(rg *gin.RouterGroup) {
	rg.GET("/public/widget.js", handleWidgetJS)
	rg.GET("/public/widget-config", handleWidgetConfig)
	rg.POST("/public/chat", handleChat)
	rg.OPTIONS("/public/chat", handleChatPreflight)
}

// handleWidgetConfig 挂件公开配置(自动弹球开关/秒数/话术;aibot_config 读,
// admin「渠道与话术」页改完即存即生效)。免鉴权,不暴露任何敏感键。
func handleWidgetConfig(c *gin.Context) {
	cfg := NewConfigService()
	ctx := c.Request.Context()
	xresponse.OK(c, gin.H{
		"autoopen_enabled": cfg.Get(ctx, ConfigKeyAutoOpenEnabled) != "0",
		"autoopen_seconds": cfg.AutoOpenSeconds(ctx),
		"greet_site":       cfg.Get(ctx, ConfigKeyGreetSite),
		"greet_admin":      cfg.Get(ctx, ConfigKeyGreetAdmin),
	})
}

// chatRequest 对话请求体。vid=访客标识(挂件端 localStorage 生成并持久化;
// 跨域场景 cookie 不可靠,由前端带回)。服务端无则生成并随响应下发。
type chatRequest struct {
	Message string `json:"message"`
	Vid     string `json:"vid"`
}

// corsState 计算跨域应答状态:origin 是否允许、是否需要 CORS 头。
func corsState(c *gin.Context, cfg *ConfigService) (origin string, allowed bool) {
	origin = c.GetHeader("Origin")
	if origin == "" {
		return "", false // 同源请求无 Origin,不需要 CORS
	}
	for _, o := range cfg.AllowedOrigins(c.Request.Context()) {
		if o == origin {
			return origin, true
		}
	}
	return origin, false
}

// setCorsHeaders 回包 CORS 头。
func setCorsHeaders(c *gin.Context, origin string) {
	c.Header("Access-Control-Allow-Origin", origin)
	c.Header("Vary", "Origin")
}

// handleChatPreflight 预检应答。
func handleChatPreflight(c *gin.Context) {
	cfg := NewConfigService()
	origin, allowed := corsState(c, cfg)
	if origin != "" && allowed {
		setCorsHeaders(c, origin)
		c.Header("Access-Control-Allow-Methods", "POST, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, X-Site-Key")
		c.Header("Access-Control-Max-Age", "86400")
	}
	c.Status(http.StatusNoContent)
}

// handleChat 对话端点。
func handleChat(c *gin.Context) {
	cfg := NewConfigService()
	ctx := c.Request.Context()

	// CORS:配置了允许来源时校验 Origin
	origin, allowed := corsState(c, cfg)
	if origin != "" && len(cfg.AllowedOrigins(ctx)) > 0 && !allowed {
		xresponse.Fail(c, 10001, "origin not allowed")
		return
	}
	if origin != "" && allowed {
		setCorsHeaders(c, origin)
	}

	// site key(配置了才校验;挂件请求带 X-Site-Key)
	if key := cfg.SiteKey(ctx); key != "" && c.GetHeader("X-Site-Key") != key {
		xresponse.Forbidden(c, "forbidden")
		return
	}

	// 频控:单 IP 每分钟 chatRatePerMinute 次
	ip := c.ClientIP()
	rateKey := "aibot:chat:" + ip
	count, _ := cache.GetStore().Incr(rateKey)
	if count == 1 {
		cache.GetStore().Expire(rateKey, time.Minute)
	}
	if count > chatRatePerMinute {
		xresponse.TooManyRequests(c, "对话过于频繁,请稍后再试")
		return
	}

	var req chatRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Message) == "" {
		xresponse.Fail(c, 10001, "请输入对话内容")
		return
	}
	msg := strings.TrimSpace(req.Message)
	if len([]rune(msg)) > 2000 {
		msg = string([]rune(msg)[:2000])
	}
	// 访客标识:请求带 vid(hex)用之;无/非法生成新vid(hex32)随响应下发
	vid := strings.TrimSpace(req.Vid)
	if !isValidVid(vid) {
		vid = randomHex(16)
	}

	// 对话生成(超时 60s:非流式等待上限)
	genCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	reply, handled, err := Handle(genCtx, Inbound{
		Channel:    aibotmodel.ChannelWeb,
		ChannelUID: vid,
		MsgID:      "web:" + randomHex(8),
		Text:       msg,
	})
	if err != nil {
		xresponse.Fail(c, 10001, "服务开小差了,请稍后再试")
		return
	}
	if !handled {
		// 重复消息/人工接管/开关关闭:静默空回复
		c.JSON(http.StatusNoContent, nil)
		return
	}
	xresponse.OK(c, gin.H{"reply": reply, "vid": vid})
}

// isValidVid 访客标识合法性(32位hex;空串返回 false 触发新发)。
func isValidVid(s string) bool {
	if len(s) != 32 {
		return false
	}
	for _, r := range s {
		if !(r >= '0' && r <= '9') && !(r >= 'a' && r <= 'f') {
			return false
		}
	}
	return true
}

// randomHex 随机 hex(幂等键用)。
func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = crand.Read(b)
	const hexDigits = "0123456789abcdef"
	out := make([]byte, n*2)
	for i, v := range b {
		out[i*2] = hexDigits[v>>4]
		out[i*2+1] = hexDigits[v&0x0f]
	}
	return string(out)
}
