package api

import (
	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/api/handler"
)

// Module 公共 API 模块，注册在 /api 下。提供健康检查、公共配置、文件上传、仪表盘等接口。
type Module struct{}

func New() *Module {
	return &Module{}
}

func (m *Module) Name() string {
	return "api"
}

func (m *Module) RegisterRoutes(rg *gin.RouterGroup) {
	healthHandler := handler.NewHealthHandler()
	configHandler := handler.NewConfigHandler()
	uploadHandler := handler.NewUploadHandler()
	attachmentHandler := handler.NewAttachmentHandler()
	dashboardHandler := handler.NewDashboardHandler()
	calendarHandler := handler.NewCalendarHandler()
	aiChatHandler := handler.NewAIChatHandler()
	aiAgentHandler := handler.NewAIAgentHandler()
	aiLeadHandler := handler.NewAILeadHandler()
	aiWSHandler := handler.NewAIWSHandler()

	// 公开路由(无需鉴权)
	rg.GET("/health", healthHandler.Health)
	rg.GET("/configs/public", configHandler.Public)
	// 公共文件应用稳定入口(P-S2):未配 CDN 域名时公共 URL 走此入口,免登录
	rg.GET("/file/pub", uploadHandler.Public)

	// 已认证路由(仅 JWT):文件上传 + 签名下载 + 附件 + 个人口径仪表盘
	authenticated := rg.Group("", middleware.Auth(app.JwtManager))
	{
		authenticated.POST("/upload", uploadHandler.Upload)
		authenticated.GET("/upload/sts", uploadHandler.STS)
		// 私有文件下载:sign 需登录签发 URL;dl 靠 token 鉴权(无需 Authorization header,以便 <img src> 直接用)
		authenticated.GET("/file/sign", uploadHandler.Sign)
		rg.GET("/file/dl", uploadHandler.Download)

		// 通用附件元数据(列表/创建/删除)。附件作为多态公共能力,挂 api 模块。
		authenticated.GET("/attachments", attachmentHandler.List)
		authenticated.POST("/attachments", attachmentHandler.Create)
		authenticated.DELETE("/attachments/:id", attachmentHandler.Delete)

		// 个人/数据权限口径仪表盘:overview 与 customer-distribution、
		// opportunity-funnel 在 service 层叠加了 datascope,仅登录即可。
		authenticated.GET("/dashboard/overview", dashboardHandler.Overview)
		authenticated.GET("/dashboard/customer-distribution", dashboardHandler.CustomerDistribution)
		authenticated.GET("/dashboard/opportunity-funnel", dashboardHandler.OpportunityFunnel)
		authenticated.GET("/dashboard/opportunity-insights", dashboardHandler.OpportunityInsights)
		// 工作台「今日跟进」:调用人自己的待办计划按到期窗口汇总(已逾期/今日到期)。
		authenticated.GET("/dashboard/follow-todos", dashboardHandler.FollowTodos)

		// 统一日历:聚合各业务模块带日期的待办(仅当前用户)
		authenticated.GET("/calendar", calendarHandler.Calendar)

		// AI 对话页(P26):仅 JWT 不进 RBAC 组——成本由 sys_config ai.chat_enabled
		// 开关控制(默认关),菜单可见性由 sys_menu 授权控制,防越权只守开关即可。
		authenticated.POST("/ai/chat", aiChatHandler.Chat)
		// 可用模型档案列表(P34 全局 AI 悬浮球):仅回开关状态与档案元数据,无敏感字段。
		authenticated.GET("/ai/models", aiChatHandler.Models)
		// 写操作提案执行/拒绝(「AI 提案→人批准→执行→审计」):仅提案本人可操作,
		// 执行时以发起人身份重走 CallChatTool 的 demo 角色/Casbin/数据权限链。
		authenticated.POST("/ai/proposals/:id/execute", aiChatHandler.ExecuteProposal)
		authenticated.POST("/ai/proposals/:id/reject", aiChatHandler.RejectProposal)
		// AI 球留资(演示访客留电话→线索池+企微推;登录态,频控 3 次/分):
		// 公开演示漏斗的真实获客通道,通知标题命中企微豁免名单。
		authenticated.POST("/ai/lead", aiLeadHandler.Lead)

		// AI Workspace 会话(P2a,Cowork 桌面端服务端持久化):同 /api/ai/chat 口径
		// (仅 JWT 不进 Casbin),归属校验在 service 层;轮次落库由 /ai/chat 的
		// conversation_id 触发,本组只做会话 CRUD。
		authenticated.POST("/ai/ws/conversations", aiWSHandler.Create)
		authenticated.GET("/ai/ws/conversations", aiWSHandler.List)
		authenticated.GET("/ai/ws/conversations/:id/messages", aiWSHandler.Messages)
		authenticated.DELETE("/ai/ws/conversations/:id", aiWSHandler.Delete)

		// AI 场景智能体(P30):同 ai/chat 口径(仅 JWT+开关),数据采集限调用人本人口径
		// 或全公司统计摘要,无越权面;记账 feature=ai.agent。
		// 页面入口分散在各业务页面(工作台/审批待办/工作日志/客户跟进),无独立场景页。
		// followup-draft 场景带客户/线索入参,权限(RBAC+数据范围)在 service 内校验。
		authenticated.POST("/ai/agents/:scenario/run", aiAgentHandler.Run)
		// 跟进草稿模板目录(scenario 固定传 followup-draft)。
		authenticated.GET("/ai/agents/:scenario/templates", aiAgentHandler.FollowupTemplates)
	}

	// 受保护路由(JWT + 操作日志 + Casbin):全公司经营口径的 BI 看板。
	// 这些接口不做数据权限过滤(全员业绩/财务总额等),仅登录即可看属于
	// 越权暴露,挪入 RBAC 组按角色授权(种子见 docs/sql/dashboard_rbac.sql)。
	auth := rg.Group("", middleware.Auth(app.JwtManager), middleware.OperationLog(), middleware.CasbinRBAC())
	{
		// BI:CRM(销售趋势/业绩排行/合同趋势/线索来源)
		auth.GET("/dashboard/sales-trend", dashboardHandler.SalesTrend)
		auth.GET("/dashboard/contract-trend", dashboardHandler.ContractTrend)
		auth.GET("/dashboard/sales-ranking", dashboardHandler.SalesRanking)
		auth.GET("/dashboard/lead-source-distribution", dashboardHandler.LeadSourceDistribution)
		// BI:HRM(人员分布/人数趋势/考勤汇总)
		auth.GET("/dashboard/employee-distribution", dashboardHandler.EmployeeDistribution)
		auth.GET("/dashboard/headcount-trend", dashboardHandler.HeadcountTrend)
		auth.GET("/dashboard/attendance-summary", dashboardHandler.AttendanceSummary)
		// BI:财务(财务汇总/收支趋势)
		auth.GET("/dashboard/finance-summary", dashboardHandler.FinanceSummary)
		auth.GET("/dashboard/finance-trend", dashboardHandler.FinanceTrend)
		// BI:进销存(库存货值/购销对比)
		auth.GET("/dashboard/stock-value-by-warehouse", dashboardHandler.StockValueByWarehouse)
		auth.GET("/dashboard/sales-vs-purchase", dashboardHandler.SalesVsPurchase)
	}
}
