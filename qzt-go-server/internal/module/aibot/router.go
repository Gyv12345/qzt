package aibot

// router.go AI 获客助手路由。模块前缀 /aibot。
// 公开路由:挂件/对话/微信三渠道回调(免鉴权,site_key+频控+验签自护);
// 管理路由:Auth+OperationLog+CasbinRBAC(访客/配置/凭证)。

import (
	"context"
	"fmt"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/module/aibot/handler"
	"qzt-go-server/internal/module/aibot/service"
	"qzt-go-server/internal/middleware"
)

// Module aibot 模块。
type Module struct{}

func New() *Module { return &Module{} }

// Name URL 前缀。
func (m *Module) Name() string { return "aibot" }

// RegisterRoutes 挂路由。
func (m *Module) RegisterRoutes(rg *gin.RouterGroup) {
	// 首启播种:默认配置落库(提示词/红线/联系方式;admin 页可改,改后即存即生效)
	if err := service.NewConfigService().EnsureSeeded(context.Background()); err != nil {
		fmt.Println("[aibot] seed config failed:", err)
	}
	vh := handler.NewVisitorHandler()
	ch := handler.NewConfigHandler()
	kh := handler.NewConnectorHandler()
	uh := handler.NewUnknownHandler()
	rth := handler.NewRetrievalTestHandler()

	// ── 公开路由(免鉴权;各端点自带 site_key/频控/验签) ──
	service.RegisterPublicWeb(rg)
	service.RegisterPublicMP(rg, aibotmodel.ChannelMpSub)
	service.RegisterPublicMP(rg, aibotmodel.ChannelMpSvc)
	service.RegisterPublicWecomKF(rg)

	// ── 管理路由(JWT+审计+RBAC) ──
	auth := rg.Group("", middleware.Auth(app.JwtManager), middleware.OperationLog(), middleware.CasbinRBAC())
	{
		auth.GET("/visitors", vh.Page)
		auth.GET("/visitors/:id", vh.Detail)
		auth.GET("/unknowns", uh.List)
		auth.GET("/unknowns/clusters", uh.Clusters)
		auth.POST("/unknowns/cluster", uh.Cluster)
		auth.POST("/retrieval-test", rth.Test)
		auth.GET("/config", ch.Get)
		auth.POST("/config", ch.Save)
		auth.GET("/connectors", kh.List)
		auth.POST("/connectors", kh.Create)
		auth.PUT("/connectors/:id", kh.Update)
		auth.POST("/connectors/:id/delete", kh.Delete)
	}
}
