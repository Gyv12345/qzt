// Package llmboot LLM 网关装配(启动初始化 + 后台热切换)。
// P30 AI 模型控制台:ai_model 表单条 is_default=1 生效(语义同 sys_storage_config),
// InitLLM 启动时优先读生效档案;表为空从 config.LLM(yaml+.env 的 LLM_API_KEY)播种
// 「初始配置(env 播种)」;无生效行/DB 异常回落 env 配置并告警,不阻断启动。
//
// 不放 internal/app 的原因:internal/pkg/llm 引用 internal/repository(记账),
// 而 repository 反向依赖 app(取全局 DB)——app→llm 会成环。本包是接线层
// (同 internal/mcp 模式),允许同时引用 app/llm/repository 而无环。
package llmboot

import (
	"context"
	"errors"
	"os"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/pkg/llm"
	"qzt-go-server/internal/pkg/setting"
	"qzt-go-server/internal/repository"
)

// seedAIModelID env 播种行的固定主键(与 docs/sql/ai_agent.sql 建表配套,
// 表为空时才插入,ON DUPLICATE 幂等;后台后续管理的档案不受影响)。
const seedAIModelID = 1

// repo AI 模型档案 repository(包级单例,无状态)。
var repo = repository.NewAIModelRepo()

// InitLLM 初始化统一 LLM 网关(main.go 启动时调用一次,需在 InitDatabase 之后)。
// 顺序:读 ai_model 生效档案 → 表为空则从 env 播种一行 → llm.Init 装配。
// 任何 DB 异常/档案异常一律回落 env 配置(Chat 未配置时返回 ErrNotConfigured,
// 业务侧走降级文案),不阻断启动。
func InitLLM() {
	ctx := context.Background()
	profile, name, err := loadDefaultAIModel(ctx)
	switch {
	case err == nil:
		// DB 档案出网校验失败按未生效处理,回落 env(档案被手改坏的情形)。
		if verr := llm.ValidatePublicBaseURL(profile.BaseURL); verr != nil {
			app.Log.Warnf("AI 模型生效档案 base_url 校验失败(%v),本次回落 env 配置", verr)
			initLLMFromEnv()
			return
		}
		llm.Init(BuildLLMOptionsFromProfile(profile))
		app.Log.Infof("LLM 网关已初始化: source=db:%s model=%s", name, profile.Model)
	case errors.Is(err, gorm.ErrRecordNotFound):
		total, cntErr := repo.CountAll(ctx)
		if cntErr != nil {
			app.Log.Warnf("count ai_model failed(%v),LLM 回落 env 配置", cntErr)
			initLLMFromEnv()
			return
		}
		if total == 0 {
			seeded, seedErr := seedFromEnv(ctx)
			if seedErr != nil {
				app.Log.Warnf("seed ai_model from env failed(%v),LLM 回落 env 配置", seedErr)
				initLLMFromEnv()
				return
			}
			llm.Init(BuildLLMOptionsFromProfile(seeded))
			app.Log.Infof("LLM 网关已初始化: source=env-seed model=%s", seeded.Model)
			return
		}
		// 有档案但无生效行:属后台数据异常,不静默改数据,回落 env 并告警。
		app.Log.Warnf("ai_model 存在 %d 条档案但无生效行(is_default=1),本次回落 env 配置;请在后台「AI 模型」启用一条", total)
		initLLMFromEnv()
	default:
		app.Log.Warnf("load default ai_model failed(%v),LLM 回落 env 配置", err)
		initLLMFromEnv()
	}
}

// loadDefaultAIModel 读当前生效档案(is_default=1,软删除自动过滤)。
func loadDefaultAIModel(ctx context.Context) (*model.AIModel, string, error) {
	row, err := repo.GetDefault(ctx)
	if err != nil {
		return nil, "", err
	}
	return row, row.Name, nil
}

// seedFromEnv 把 config.LLM(yaml+.env 的 LLM_API_KEY)播种为 ai_model 首条生效档案,
// 幂等:固定 ID + ON DUPLICATE DO NOTHING。仅表空时由 InitLLM 调用。
func seedFromEnv(ctx context.Context) (*model.AIModel, error) {
	seed := &model.AIModel{
		ID:        seedAIModelID,
		Name:      "初始配置(env 播种)",
		BaseURL:   envOr("LLM_BASE_URL", "https://api.deepseek.com"),
		APIKey:    os.Getenv("LLM_API_KEY"),
		Model:     envOr("LLM_MODEL", "deepseek-chat"),
		IsDefault: 1,
		Enabled:   1,
		Remark:    "首次启动由 LLM_API_KEY 环境配置自动播种,可在后台修改",
	}
	if err := app.DB.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "id"}},
		DoUpdates: clause.Assignments(map[string]any{"id": gorm.Expr("id")}),
	}).Create(seed).Error; err != nil {
		return nil, err
	}
	return seed, nil
}

// initLLMFromEnv 按 .env 配置装配(启动兜底路径)。
func initLLMFromEnv() {
	o := chatRuntimeOptions()
	o.BaseURL = envOr("LLM_BASE_URL", "https://api.deepseek.com")
	o.APIKey = os.Getenv("LLM_API_KEY")
	o.Model = envOr("LLM_MODEL", "deepseek-chat")
	llm.Init(o)
	app.Log.Infof("LLM 网关已初始化: source=env model=%s", o.Model)
}

// BuildLLMOptionsFromProfile 按 ai_model 档案行装配 llm.Options。
// 超时/重试/限流/缓存读 sys_config(llm.*),档案只负责供应商三元组。
func BuildLLMOptionsFromProfile(p *model.AIModel) llm.Options {
	o := chatRuntimeOptions()
	o.BaseURL, o.APIKey, o.Model = p.BaseURL, p.APIKey, p.Model
	return o
}

// chatRuntimeOptions 聊天网关运行参数(sys_config,迁移自 config.llm,缺省值与迁移前一致)。
func chatRuntimeOptions() llm.Options {
	ctx := context.Background()
	return llm.Options{
		Timeout:    setting.Duration(ctx, "llm.timeout", 60*time.Second),
		MaxRetries: setting.Int(ctx, "llm.max_retries", 2),
		RPM:        setting.Int(ctx, "llm.rpm", 120),
		CacheTTL:   setting.Duration(ctx, "llm.cache_ttl", 0),
	}
}

// embeddingRuntimeOptions 嵌入客户端运行参数(sys_config)。
func embeddingRuntimeOptions() llm.EmbeddingOptions {
	ctx := context.Background()
	return llm.EmbeddingOptions{
		Timeout:    setting.Duration(ctx, "llm.embedding.timeout", 30*time.Second),
		MaxRetries: setting.Int(ctx, "llm.embedding.max_retries", 2),
	}
}

// envOr 环境变量优先,缺失用默认值。
func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// InitEmbedding 初始化嵌入客户端(启动时调用):优先 ai_model kind=embedding 生效档案,
// 无生效档案回落 config.LLM.Embedding(yaml+KB_EMBEDDING_API_KEY 现状兜底,零破坏)。
// 与 InitLLM 同套路;DB 异常/档案 base_url 非法一律回落并告警,不阻断启动。
func InitEmbedding() {
	ctx := context.Background()
	p, err := repo.GetDefaultByKind(ctx, "embedding")
	switch {
	case err == nil:
		if p.Enabled != 1 {
			app.Log.Warnf("嵌入模型生效档案(id=%d)已停用,回落 env 配置", p.ID)
			initEmbeddingFromEnv()
			return
		}
		if verr := llm.ValidatePublicBaseURL(p.BaseURL); verr != nil {
			app.Log.Warnf("嵌入模型生效档案 base_url 校验失败(%v),回落 env 配置", verr)
			initEmbeddingFromEnv()
			return
		}
		ReloadEmbedding(p)
		app.Log.Infof("嵌入客户端已初始化: source=db:%s model=%s", p.Name, p.Model)
	default:
		// 无生效档案(NotFound 或 DB 异常):回落 env 配置(与存量行为一致)
		initEmbeddingFromEnv()
	}
}

// ReloadEmbedding 热切换嵌入客户端(后台启用 kind=embedding 档案且事务提交成功后调用)。
// llm.InitEmbedding 包级单例重赋值,与 InitEmbedding 同互斥口径,并发安全。
func ReloadEmbedding(p *model.AIModel) {
	llm.InitEmbedding(BuildEmbeddingOptionsFromProfile(p))
	app.Log.Infof("嵌入客户端已热切换: %s(model=%s)", p.Name, p.Model)
}

// BuildEmbeddingOptionsFromProfile 按 ai_model 嵌入档案行装配 EmbeddingOptions。
// 超时/重试读 sys_config,档案只负责供应商三元组。
func BuildEmbeddingOptionsFromProfile(p *model.AIModel) llm.EmbeddingOptions {
	o := embeddingRuntimeOptions()
	o.BaseURL, o.APIKey, o.Model = p.BaseURL, p.APIKey, p.Model
	return o
}

// initEmbeddingFromEnv 按 .env 配置装配嵌入客户端(存量兜底路径)。
func initEmbeddingFromEnv() {
	o := embeddingRuntimeOptions()
	o.BaseURL = envOr("KB_EMBEDDING_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1")
	o.APIKey = os.Getenv("KB_EMBEDDING_API_KEY")
	o.Model = envOr("KB_EMBEDDING_MODEL", "text-embedding-v3")
	llm.InitEmbedding(o)
	app.Log.Infof("嵌入客户端已初始化: source=env model=%s", o.Model)
}

// InitDecision 初始化决策模型客户端(启动时调用):读 ai_model kind=decision 生效档案。
// 与 InitLLM/InitEmbedding 的差异:**无 env 兜底**——无生效档案/停用/校验失败一律不装配,
// 业务侧(llm.DecisionEnabled)按未启用走审批降级路径。决策档案的 api_key 允许为空,
// 空时回落 chat 生效档案的 key(DashScope 同账号同 key,决策档案只负责端点与模型)。
func InitDecision() {
	ctx := context.Background()
	p, err := repo.GetDefaultByKind(ctx, "decision")
	if err != nil {
		app.Log.Info("决策模型未配置生效档案(kind=decision),AI 审批节点走降级策略")
		return
	}
	if p.Enabled != 1 {
		app.Log.Warnf("决策模型生效档案(id=%d)已停用,AI 审批节点走降级策略", p.ID)
		return
	}
	if verr := llm.ValidatePublicBaseURL(p.BaseURL); verr != nil {
		app.Log.Warnf("决策模型生效档案 base_url 校验失败(%v),AI 审批节点走降级策略", verr)
		return
	}
	if p.APIKey == "" {
		// 回落 chat 生效档案的 key(同 DashScope 账号);chat 也为空则保持空,Decide 返回 ErrNotConfigured。
		if chat, cerr := repo.GetDefault(ctx); cerr == nil && chat.APIKey != "" {
			p.APIKey = chat.APIKey
		}
	}
	ReloadDecision(p)
	app.Log.Infof("决策客户端已初始化: source=db:%s model=%s", p.Name, p.Model)
}

// ReloadDecision 热切换决策客户端(后台启用 kind=decision 档案且事务提交成功后调用)。
func ReloadDecision(p *model.AIModel) {
	llm.InitDecision(BuildDecisionOptionsFromProfile(p))
	app.Log.Infof("决策客户端已热切换: %s(model=%s)", p.Name, p.Model)
}

// BuildDecisionOptionsFromProfile 按 ai_model 决策档案行装配 DecisionOptions。
// 档案只负责供应商三元组(base_url 存 workspace apiHost);超时/重试沿用 config.LLM 全局值。
func BuildDecisionOptionsFromProfile(p *model.AIModel) llm.DecisionOptions {
	ctx := context.Background()
	return llm.DecisionOptions{
		BaseURL:    p.BaseURL,
		APIKey:     p.APIKey,
		Model:      p.Model,
		Timeout:    setting.Duration(ctx, "llm.timeout", 60*time.Second),
		MaxRetries: setting.Int(ctx, "llm.max_retries", 2),
	}
}

// ReloadLLM 热切换全局 LLM 客户端(后台「启用」新档案且 DB 事务提交成功后调用)。
// llm.Init 为包级单例且自带互斥(Init 持锁整体替换 gw,Default 走读锁),并发安全;
// 调用方需先校验 base_url(llm.ValidatePublicBaseURL),此处不再重复校验。
func ReloadLLM(p *model.AIModel) {
	llm.Init(BuildLLMOptionsFromProfile(p))
	app.Log.Infof("LLM 网关已热切换,新档案即时生效: %s(model=%s)", p.Name, p.Model)
}
