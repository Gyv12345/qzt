package agent

import (
	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/agent/handler"
)

// Module P-A1 Agent 统一注册层管理模块。注册在 /agent 下。
// 权限口径:全部路由 JWT + 操作日志 + Casbin RBAC;sys_api 已登记
// (1023~1031),casbin 仅授超管(Casbin 超管内存短路放行,普通角色无策略
// 天然不可达,deploy 同款模式)。
type Module struct{}

func New() *Module { return &Module{} }

func (m *Module) Name() string { return "agent" }

func (m *Module) RegisterRoutes(rg *gin.RouterGroup) {
	h := handler.NewAgentHandler()

	auth := rg.Group("", middleware.Auth(app.JwtManager), middleware.OperationLog(), middleware.CasbinRBAC())
	{
		auth.GET("/agents", h.List)
		auth.POST("/agents", h.Create)
		auth.PUT("/agents/:id", h.Update)
		auth.DELETE("/agents/:id", h.Delete)
		auth.GET("/skills", h.ListSkills)
		auth.POST("/skills", h.CreateSkill)
		auth.PUT("/skills/:id", h.UpdateSkill)
		auth.DELETE("/skills/:id", h.DeleteSkill)
		auth.POST("/run", h.Run)
	}
}
