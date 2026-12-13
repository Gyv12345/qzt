package marketing

import (
	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/marketing/handler"
)

// Module 营销模块。实现 server.Module 接口,注册在 /marketing 下。
// 当前能力:巨量引擎(抖音)渠道账号管理 + OAuth 授权 + 飞鱼线索自动入库;
// P3 全渠道线索中心:表单渠道(提交 URL+token)→ 统一线索池 → 查重 → 一键转 CRM 线索。
// 智能外呼(阿里云 OutboundBot)已于 2026-09-14 因合规(电话营销监管)整体下线。
type Module struct{}

func New() *Module {
	return &Module{}
}

func (m *Module) Name() string {
	return "marketing"
}

func (m *Module) RegisterRoutes(rg *gin.RouterGroup) {
	accountHandler := handler.NewAccountHandler()
	logHandler := handler.NewLogHandler()
	channelHandler := handler.NewChannelHandler()
	poolLeadHandler := handler.NewPoolLeadHandler()
	assessmentHandler := handler.NewAssessmentHandler()

	// 公开路由(免鉴权):巨量 OAuth 回调 + P3 表单渠道公开提交(渠道 token 识别+IP 频控)
	// + P5 AI 测评(自测/报告/留资,IP 频控)。
	rg.GET("/oauth/callback", accountHandler.OAuthCallback)
	rg.POST("/public/forms/:token", channelHandler.Submit)
	rg.POST("/public/assessment", assessmentHandler.Submit)
	rg.GET("/public/assessment/:id", assessmentHandler.Get)
	rg.POST("/public/assessment/:id/contact", assessmentHandler.Contact)

	// OperationLog 位于 auth 与 RBAC 之间,使权限拒绝(403)也被审计。
	auth := rg.Group("", middleware.Auth(app.JwtManager), middleware.OperationLog(), middleware.CasbinRBAC())
	{
		auth.GET("/accounts", accountHandler.List)
		auth.POST("/accounts", accountHandler.Create)
		auth.PUT("/accounts/:id", accountHandler.Update)
		auth.DELETE("/accounts/:id", accountHandler.Delete)
		auth.GET("/accounts/:id/authorize-url", accountHandler.AuthorizeURL)
		auth.POST("/accounts/:id/sync", accountHandler.Sync)

		auth.GET("/logs", logHandler.List)
		auth.GET("/logs/:id", logHandler.GetByID)

		// P3 全渠道线索中心(管理层口径,菜单只授超管)
		auth.GET("/channels", channelHandler.List)
		auth.POST("/channels", channelHandler.Create)
		auth.PUT("/channels/:id", channelHandler.Update)
		auth.DELETE("/channels/:id", channelHandler.Delete)

		auth.GET("/pool-leads", poolLeadHandler.Page)
		auth.POST("/pool-leads/:id/convert", poolLeadHandler.Convert)
		auth.POST("/pool-leads/:id/ignore", poolLeadHandler.Ignore)
	}
}
