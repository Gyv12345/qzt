package marketing

import (
	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/marketing/handler"
)

// Module 营销模块。实现 server.Module 接口,注册在 /marketing 下。
// 当前能力:P5 AI 测评(自测/报告/留资直入公海)。
// 智能外呼(阿里云 OutboundBot)已于 2026-09-14 因合规(电话营销监管)整体下线。
// P3 表单渠道/线索池已于 2026-12-14 退役(官网留言/AI 球/aibot/测评四入口
// 全部直入公海,中转池无增益;详见 docs/sql/marketing_pool_retire.sql)。
// 巨量引擎渠道账号/飞鱼线索同步已于 2026-12-14 退役(账号+同步日志+拉取 job 下线,
// marketing_account/marketing_lead_log 表软退役保留数据)。
type Module struct{}

func New() *Module {
	return &Module{}
}

func (m *Module) Name() string {
	return "marketing"
}

func (m *Module) RegisterRoutes(rg *gin.RouterGroup) {
	assessmentHandler := handler.NewAssessmentHandler()

	// 公开路由(免鉴权):P5 AI 测评(自测/报告/留资,IP 频控)。
	rg.POST("/public/assessment", assessmentHandler.Submit)
	rg.GET("/public/assessment/:id", assessmentHandler.Get)
	rg.POST("/public/assessment/:id/contact", assessmentHandler.Contact)

	// OperationLog 位于 auth 与 RBAC 之间,使权限拒绝(403)也被审计。
	auth := rg.Group("", middleware.Auth(app.JwtManager), middleware.OperationLog(), middleware.CasbinRBAC())
	{
		_ = auth // 测评接口全部公开;鉴权组保留备用
	}
}
