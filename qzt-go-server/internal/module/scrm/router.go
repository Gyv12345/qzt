package scrm

// router.go SCRM 模块(企微外部联系人同步)。模块前缀 /scrm。
// 管理路由:Auth+OperationLog+CasbinRBAC;数据权限在 service 层(datascope 按跟进员工)。

import (
	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/scrm/handler"
)

// Module scrm 模块。
type Module struct{}

func New() *Module { return &Module{} }

// Name URL 前缀。
func (m *Module) Name() string { return "scrm" }

// RegisterRoutes 挂路由。
func (m *Module) RegisterRoutes(rg *gin.RouterGroup) {
	eh := handler.NewExternalHandler()
	ch := handler.NewCallHandler()
	auth := rg.Group("", middleware.Auth(app.JwtManager), middleware.OperationLog(), middleware.CasbinRBAC())
	{
		auth.GET("/external-contacts", eh.Page)
		auth.POST("/external-contacts/sync", eh.SyncNow)
		auth.POST("/external-contacts/:id/bind", eh.Bind)
		auth.POST("/external-contacts/:id/unbind", eh.Unbind)
		auth.POST("/external-contacts/:id/delete", eh.Delete)
		auth.POST("/calls/dial", ch.Dial)
		auth.GET("/calls", ch.Page)
		auth.POST("/calls/:id/mock-finish", ch.MockFinish)
	}
	// 供应商话单回调(免鉴权;通话结果推送,骨架期 mock 不走此端点)
	rg.POST("/public/callout/callback", ch.ProviderCallback)
}
