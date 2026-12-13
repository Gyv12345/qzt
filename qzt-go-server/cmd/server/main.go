package main

import (
	"context"
	"flag"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"qzt-go-server/config"
	"qzt-go-server/internal/app"
	"qzt-go-server/internal/llmboot"
	mcpmod "qzt-go-server/internal/mcp"
	aibotmod "qzt-go-server/internal/module/aibot"
	apimod "qzt-go-server/internal/module/api"
	apprmod "qzt-go-server/internal/module/approval"
	apprsvc "qzt-go-server/internal/module/approval/service"
	cloudmod "qzt-go-server/internal/module/cloud"
	"qzt-go-server/internal/module/cms"
	crmmod "qzt-go-server/internal/module/crm"
	crmsvc "qzt-go-server/internal/module/crm/service"
	deploymod "qzt-go-server/internal/module/deploy"
	entmod "qzt-go-server/internal/module/enterprise"
	entsvc "qzt-go-server/internal/module/enterprise/service"
	finmod "qzt-go-server/internal/module/finance"
	geomod "qzt-go-server/internal/module/geo"
	hrmmod "qzt-go-server/internal/module/hrm"
	immod "qzt-go-server/internal/module/im"
	kbmod "qzt-go-server/internal/module/kb"
	mallmod "qzt-go-server/internal/module/mall"
	mktmod "qzt-go-server/internal/module/marketing"
	mpmod "qzt-go-server/internal/module/mp"
	oamod "qzt-go-server/internal/module/oa"
	oasvc "qzt-go-server/internal/module/oa/service"
	openmod "qzt-go-server/internal/module/open"
	projmod "qzt-go-server/internal/module/project"
	psimod "qzt-go-server/internal/module/psi"
	scrmmod "qzt-go-server/internal/module/scrm"
	"qzt-go-server/internal/module/system"
	wfmod "qzt-go-server/internal/module/workflow"
	wfsvc "qzt-go-server/internal/module/workflow/service"
	"qzt-go-server/internal/pkg/ipregion"
	"qzt-go-server/internal/pkg/setting"
	"qzt-go-server/internal/server"
	"qzt-go-server/internal/version"
	"qzt-go-server/pkg/xcolor"

	_ "qzt-go-server/cmd/server/docs" // swagger 生成文档(注册 swaggerFiles)
)

// @title           企业级业务管理平台 API
// @version         1.0
// @description     基于 Go 的模块化单体后端(基础平台 + RBAC + 系统管理)。第一阶段地基。
// @description     统一响应信封 {code,msg,data,timestamp};登录返回 JWT access/refresh 双令牌。
// @host            localhost:9000
// @BasePath        /
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
// @description 输入 "Bearer {access_token}"
func main() {
	// -config 指向配置文件目录（默认 ./config）；-log 指向日志目录（默认 ./logs）
	cfgPath := flag.String("config", "./config", "config directory path")
	logPath := flag.String("log", "./logs", "log directory path")
	showVersion := flag.Bool("version", false, "打印版本信息后退出")
	flag.Parse()

	// 打印版本信息后直接退出（部署核验用：./qzt-server -version）
	if *showVersion {
		vi := version.Get()
		fmt.Printf("%s (commit %s, built %s, go %s)\n", vi.Version, vi.GitCommit, vi.BuildTime, vi.GoVersion)
		return
	}

	// 1. 初始化全局资源（配置/时区/日志/存储/DB/Redis/Casbin/JWT）
	if err := app.Init(*cfgPath, *logPath); err != nil {
		fmt.Fprintf(os.Stderr, "[startup] init app failed: %v\n", err)
		os.Exit(1)
	}

	// 2. 预热运行时配置缓存（失败不阻断启动）
	// 数据库表结构和种子数据请通过 docs/sql/ 下的 SQL 脚本手动执行。
	setting.Warm(context.Background())

	// 2.5 初始化统一 LLM 网关(internal/pkg/llm):所有 AI 功能唯一的模型调用入口。
	// 优先用 ai_model 生效档案;表为空播种 env 档案;DB 异常/无生效行回落 env 配置。
	// API key 走 .env 的 LLM_API_KEY;未配置时 Chat 返回 ErrNotConfigured,不阻断启动。
	llmboot.InitLLM()
	// 2.6 初始化向量嵌入客户端(P17 知识库 RAG):llm.embedding 配置节,API key 走
	// .env 的 KB_EMBEDDING_API_KEY;未配置时 Embeddings 返回 ErrNotConfigured,RAG 走降级路径。
	// 嵌入客户端:优先 ai_model kind=embedding 生效档案(后台可配可热切换),回落 yaml+env 兜底
	llmboot.InitEmbedding()
	// 2.7 初始化决策模型客户端(AI 审批节点):systemone 专用协议,优先 ai_model kind=decision
	// 生效档案(后台可配可热切换,api_key 空回落 chat 档案);未配置时 AI 审批节点走降级策略。
	llmboot.InitDecision()

	// 3. 加载离线 IP 归属地库(登录日志展示 IP 大概地址;缺失仅记日志,不阻断)
	if err := ipregion.Init("data/ip2region.xdb"); err != nil {
		app.Log.Warnf("IP 归属地库加载失败(登录日志将不显示地址): %v", err)
	}

	// 4. 组装路由（注册 20 个业务模块:system/api/cms/crm/enterprise/approval/hrm/psi/finance/oa/im/kb/cloud/project/marketing/mall/geo/open/workflow/deploy）
	router := server.NewRouter(
		system.New(),
		apimod.New(),
		cms.New(),
		crmmod.New(),
		entmod.New(),
		apprmod.New(),
		hrmmod.New(),
		psimod.New(),
		finmod.New(),
		oamod.New(),
		immod.New(),
		kbmod.New(),
		cloudmod.New(),
		projmod.New(),
		mktmod.New(),
		aibotmod.New(),
		mallmod.New(),
		geomod.New(),
		openmod.New(),
		wfmod.New(),
		mpmod.New(),
		deploymod.New(),
		scrmmod.New(),
	)

	// 4.45 注册 MCP Server(挂载 /mcp 到 gin engine,API Key 认证)
	mcpmod.StartMCP(router)

	// 4.5 审批引擎:注入站内信客户端 + 注册事件监听器(审批任务分配/完成 → 站内信 + 业务回调)
	apprsvc.SetMessageClient(oasvc.NewMessageService())
	apprsvc.RegisterEventListeners(context.Background())

	// 4.5.0 CRM:注入站内信客户端(合同到期提醒等定时通知落 oa_message)
	crmsvc.SetMessageClient(oasvc.NewMessageService())

	// 4.5.1 CRM 回款→财务凭证联动(回款创建后自动生成收入凭证)
	crmsvc.RegisterPaymentListener(context.Background())

	// 4.5.2 工作流引擎:事件订阅 + 定时调度(casbin 需重启;调度随启停实时重载)
	// 启动即清理上次进程遗留的 RUNNING 僵尸记录(重启中断的执行不可能再恢复)
	if err := wfsvc.CleanupOrphanRuns(context.Background()); err != nil {
		app.Log.Warnf("工作流僵尸 RUNNING 清理失败(不阻断): %v", err)
	}
	wfsvc.RegisterEventSubscribers(context.Background())
	wfsvc.StartWorkflowScheduler(context.Background())

	// 4.6 启动定时任务调度器(从 DB 加载已启用的任务)
	scheduler := entsvc.NewJobScheduler()
	if err := scheduler.Start(context.Background()); err != nil {
		app.Log.Warnf("定时任务调度器启动失败(不阻断): %v", err)
	}

	// 5. 启动 HTTP 服务（带超时与请求头大小限制）
	cfg := config.Get()
	addr := fmt.Sprintf("%s:%d", cfg.Application.Server.Addr, cfg.Application.Server.Port)
	srv := &http.Server{
		Addr:           addr,
		Handler:        router,
		ReadTimeout:    cfg.Application.Server.ReadTimeout,
		WriteTimeout:   cfg.Application.Server.WriteTimeout,
		MaxHeaderBytes: int(cfg.Application.Server.MaxHeaderMB) << 20,
	}

	go func() {
		printBanner(cfg.Application.Server.Name, version.Get().Version, addr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			app.Log.Fatalf("server run failed: %v", err)
		}
	}()

	// 6. 等待退出信号，优雅关停
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	app.Log.Info("正在关闭服务...")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		app.Log.Errorf("server forced to shutdown: %v", err)
	}
	scheduler.Stop()
	app.Close()
	app.Log.Info("服务已停止")
}

// printBanner 启动横幅。仅在非生产环境打印，避免生产日志噪音。
func printBanner(name, version, addr string) {
	banner := fmt.Sprintf(`
 %s  %s  %s
 %s  %s
`,
		xcolor.GreenFont("➜"), xcolor.GreenFont(name+":"+version),
		xcolor.YellowFont("listening "+addr),
		xcolor.YellowFont("[logger]"), "日志已就绪，业务代码请使用 xlogger.InfofCtx/ErrorfCtx 带上 trace_id",
	)
	fmt.Print(banner)
}
