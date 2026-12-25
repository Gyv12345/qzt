package desktop

import (
	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/desktop/handler"
)

// Module 桌面设备配对模块(AI Workspace P1)。注册在 /desktop 下。
// 权限口径:授权/轮询/刷新三端点免登(设备尚未认证,凭 device_code 一次性
// 交换与 refresh hash 校验保证安全);其余 JWT。设备列表/撤销仅登录
// (本人数据,撤销他人需超管——service 层校验);sys_api 1040~1047 已登记。
// 菜单 2441「设备管理」仅超管(casbin 不写策略,deploy/agent 同款)。
type Module struct{}

func New() *Module { return &Module{} }

func (m *Module) Name() string { return "desktop" }

func (m *Module) RegisterRoutes(rg *gin.RouterGroup) {
	h := handler.NewDesktopHandler()

	// 免登三端点:设备尚未认证阶段的配对协议
	pub := rg.Group("/auth")
	{
		pub.POST("/device/code", h.CreatePairing)
		pub.POST("/device/token", h.PollToken)
		pub.POST("/refresh", h.Refresh)
	}

	auth := rg.Group("", middleware.Auth(app.JwtManager))
	{
		txn := auth.Group("/auth/device/txn")
		{
			txn.GET("/:userCode", h.TxnDetail)
			txn.POST("/:userCode/authorize", h.AuthorizeTxn)
			txn.POST("/:userCode/deny", h.DenyTxn)
		}
		auth.GET("/devices", h.ListDevices)
		auth.DELETE("/devices/:id", h.RevokeDevice)
	}
}
