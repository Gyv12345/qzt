package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"qzt-go-server/internal/llmboot"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/pkg/llm"
	"qzt-go-server/internal/repository"
)

// ai_model.go AI 模型档案服务(系统管理-AI 助手「AI 模型」页,P30)。
// ai_model:多条档案并存,单条 is_default=1 生效(语义同 sys_storage_config);
// 「启用」= 事务内清全表 is_default → 置该行 → 出网校验通过才提交,
// 提交后 llmboot.ReloadLLM 热切换,下一次 llm.Chat 即刻走新供应商。
// api_key 列表脱敏只回 ****+尾4 位;保存收到脱敏值(****开头)保留原值不覆盖。
// 安全:保存/激活前对 base_url 做出网校验(llm.ValidatePublicBaseURL)——
// 仅 http/https 且 host 非环回/内网/保留地址,防止把含业务数据的提示词引到内网端点。
// 写操作(保存/删除/启用)在演示模式下被 DemoSystemWriteGuard 冻结(路由层已挂):
// 模型切换绝不能被演示访客操作。

// 模型类型(chat/embedding/decision;同类型内单条 is_default 生效,互不干扰)。
const (
	AIModelKindChat      = "chat"
	AIModelKindEmbedding = "embedding"
	// AIModelKindDecision 决策模型(百炼 decision-model,systemone 协议,AI 审批节点用)。
	AIModelKindDecision = "decision"
)

// AIModelService AI 模型档案服务。
type AIModelService struct {
	repo *repository.AIModelRepo
}

func NewAIModelService() *AIModelService {
	return &AIModelService{repo: repository.NewAIModelRepo()}
}

// AIModelItem 列表行(api_key 脱敏)。
type AIModelItem struct {
	ID        uint      `json:"id"`
	Name      string    `json:"name"`
	BaseURL   string    `json:"base_url"`
	APIKey    string    `json:"api_key"` // 脱敏:****abcd
	Model     string    `json:"model"`
	Kind      string    `json:"kind"` // chat聊天 / embedding嵌入
	IsDefault int8      `json:"is_default"`
	Enabled   int8      `json:"enabled"`
	Remark    string    `json:"remark"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// SaveAIModelRequest 保存(新建/更新)请求。api_key 传脱敏值(****开头)→ 保留原值。
type SaveAIModelRequest struct {
	Name    string `json:"name" binding:"required"`
	BaseURL string `json:"base_url" binding:"required"`
	APIKey  string `json:"api_key"`
	Model   string `json:"model" binding:"required"`
	Kind    string `json:"kind"` // chat/embedding;空=chat(兼容旧前端);创建后不可改
	Enabled *int8  `json:"enabled"`
	Remark  string `json:"remark"`
}

// toModelItem 档案行 → 脱敏列表项。
func toModelItem(p *model.AIModel) *AIModelItem {
	return &AIModelItem{
		ID:        p.ID,
		Name:      p.Name,
		BaseURL:   p.BaseURL,
		APIKey:    MaskSecret(p.APIKey),
		Model:     p.Model,
		Kind:      normalizeKind(p.Kind),
		IsDefault: p.IsDefault,
		Enabled:   p.Enabled,
		Remark:    p.Remark,
		CreatedAt: p.CreatedAt.Time(),
		UpdatedAt: p.UpdatedAt.Time(),
	}
}

// CurrentAIModel 当前生效档案(含来源 db/env)。env 来源回传 config.LLM 三元组(key 脱敏)。
type CurrentAIModel struct {
	Source  string `json:"source"` // db / env
	ID      uint   `json:"id"`     // db 来源的档案 ID;env 来源为 0
	Name    string `json:"name"`
	BaseURL string `json:"base_url"`
	APIKey  string `json:"api_key"` // 脱敏:****abcd
	Model   string `json:"model"`
	Kind    string `json:"kind"` // chat / embedding
}

// List 档案列表(生效行置顶,api_key 脱敏;kind 空=全部类型)。
func (s *AIModelService) List(ctx context.Context, kind string) ([]*AIModelItem, error) {
	opts := &repository.QueryOptions{Order: []string{"is_default DESC", "id ASC"}}
	if kind != "" {
		opts.Where = map[string]any{"kind": normalizeKind(kind)}
	}
	list, err := s.repo.List(ctx, opts)
	if err != nil {
		return nil, err
	}
	out := make([]*AIModelItem, 0, len(list))
	for i := range list {
		out = append(out, toModelItem(&list[i]))
	}
	return out, nil
}

// Create 新建档案(不自动激活,由「启用」显式切换)。api_key 必填(无原值可保留);
// 新建时传脱敏值(****开头)无原值可回填,显式拒绝,防止把掩码串存进库。
func (s *AIModelService) Create(ctx context.Context, req *SaveAIModelRequest) (*AIModelItem, error) {
	if err := validateAIModelRequest(req, true); err != nil {
		return nil, err
	}
	if isMaskedSecret(req.APIKey) {
		return nil, errors.New("新建档案请输入明文 api_key(脱敏值仅更新时用于保留原值)")
	}
	enabled := int8(1)
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	p := &model.AIModel{
		Name:      strings.TrimSpace(req.Name),
		BaseURL:   strings.TrimSpace(req.BaseURL),
		APIKey:    req.APIKey,
		Model:     strings.TrimSpace(req.Model),
		Kind:      normalizeKind(req.Kind),
		IsDefault: 0,
		Enabled:   enabled,
		Remark:    req.Remark,
	}
	if err := s.repo.Create(ctx, p); err != nil {
		return nil, err
	}
	return toModelItem(p), nil
}

// Update 更新档案。api_key 传脱敏值(****开头)保留原值不覆盖;不改动 is_default。
func (s *AIModelService) Update(ctx context.Context, id uint, req *SaveAIModelRequest) error {
	if err := validateAIModelRequest(req, false); err != nil {
		return err
	}
	p, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "档案不存在")
	}
	p.Name = strings.TrimSpace(req.Name)
	p.BaseURL = strings.TrimSpace(req.BaseURL)
	p.Model = strings.TrimSpace(req.Model)
	p.Remark = req.Remark
	if req.Enabled != nil {
		p.Enabled = *req.Enabled
	}
	fields := []string{"Name", "BaseURL", "Model", "Remark", "Enabled"}
	// api_key:脱敏值(****开头)保留原值,明文值才覆盖(与存储配置密钥口径对齐)
	if !isMaskedSecret(req.APIKey) && req.APIKey != "" {
		p.APIKey = req.APIKey
		fields = append(fields, "APIKey")
	}
	return s.repo.Update(ctx, p, fields...)
}

// Delete 删除档案。当前生效(is_default=1)的档案拒绝删除——删除会使运行中的 LLM 失去档案来源。
func (s *AIModelService) Delete(ctx context.Context, id uint) error {
	p, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "档案不存在")
	}
	if p.IsDefault == 1 {
		return errors.New("当前生效的 AI 模型档案不允许删除,请先启用其他档案")
	}
	return s.repo.Delete(ctx, id)
}

// Activate 启用档案(热切换):事务内「清全表 is_default → 置该行」,
// 出网校验通过才提交(失败回滚生效标记并报错);提交成功后 ReloadLLM 即刻生效。
func (s *AIModelService) Activate(ctx context.Context, id uint) error {
	var profile *model.AIModel
	err := repository.Transaction(ctx, func(ctx context.Context) error {
		p, err := s.repo.GetByID(ctx, id)
		if err != nil {
			return repository.NotFoundOr(err, "档案不存在")
		}
		if p.Enabled != 1 {
			return errors.New("已停用的档案不可启用,请先修改启用状态")
		}
		if verr := llm.ValidatePublicBaseURL(p.BaseURL); verr != nil {
			return verr
		}
		profile = p
		// 同类型内清生效(chat/embedding/decision 各自单条生效,互不干扰)
		if err := s.repo.ClearDefaultByKind(ctx, normalizeKind(p.Kind)); err != nil {
			return err
		}
		return s.repo.SetDefault(ctx, id)
	})
	if err != nil {
		return err
	}
	// 嵌入档案激活走嵌入热切换,决策档案走决策热切换,聊天档案走聊天热切换
	switch normalizeKind(profile.Kind) {
	case AIModelKindEmbedding:
		llmboot.ReloadEmbedding(profile)
	case AIModelKindDecision:
		llmboot.ReloadDecision(profile)
	default:
		llmboot.ReloadLLM(profile)
	}
	return nil
}

// normalizeKind 模型类型归一(空=chat;非法值拒绝由校验层负责)。
func normalizeKind(k string) string {
	switch k {
	case AIModelKindEmbedding:
		return AIModelKindEmbedding
	case AIModelKindDecision:
		return AIModelKindDecision
	default:
		return AIModelKindChat
	}
}

// ValidAIModelKind 类型白名单校验(空视为 chat 合法)。
func ValidAIModelKind(k string) bool {
	return k == "" || k == AIModelKindChat || k == AIModelKindEmbedding || k == AIModelKindDecision
}

// Current 当前生效档案及来源(按类型;chat/embedding 各自独立):DB 有生效 → db;否则回落 env 配置。
func (s *AIModelService) Current(ctx context.Context, kind string) (*CurrentAIModel, error) {
	kind = normalizeKind(kind)
	p, err := s.repo.GetDefaultByKind(ctx, kind)
	switch {
	case err == nil:
		return &CurrentAIModel{
			Source:  "db",
			ID:      p.ID,
			Name:    p.Name,
			BaseURL: p.BaseURL,
			APIKey:  MaskSecret(p.APIKey),
			Model:   p.Model,
			Kind:    kind,
		}, nil
	case repository.IsNotFound(err):
		if kind == AIModelKindEmbedding {
			return envEmbeddingCurrent(), nil
		}
		if kind == AIModelKindDecision {
			// 决策模型无 env 兜底:未配置档案时返回未配置视图,AI 审批节点走降级策略
			return &CurrentAIModel{Source: "none", Name: "未配置决策模型", Kind: AIModelKindDecision}, nil
		}
		return envCurrent(), nil
	default:
		return nil, err
	}
}

// CurrentAIModel 增加 Kind 字段(嵌入兜底视图也回 Kind=embedding)。
func envEmbeddingCurrent() *CurrentAIModel {
	return &CurrentAIModel{
		Source:  "env",
		Name:    "环境配置(KB_EMBEDDING_API_KEY)",
		BaseURL: envOr("KB_EMBEDDING_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1"),
		APIKey:  MaskSecret(os.Getenv("KB_EMBEDDING_API_KEY")),
		Model:   envOr("KB_EMBEDDING_MODEL", "text-embedding-v3"),
		Kind:    AIModelKindEmbedding,
	}
}

// envOr 环境变量优先,缺失用默认值。
func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// envCurrent env 兜底档案视图(config.LLM,api_key 脱敏)。
func envCurrent() *CurrentAIModel {
	return &CurrentAIModel{
		Source:  "env",
		Name:    "环境配置(LLM_API_KEY)",
		BaseURL: envOr("LLM_BASE_URL", "https://api.deepseek.com"),
		APIKey:  MaskSecret(os.Getenv("LLM_API_KEY")),
		Model:   envOr("LLM_MODEL", "deepseek-chat"),
		Kind:    AIModelKindChat,
	}
}

// ── 校验纯函数 ──

// validateAIModelRequest 保存请求校验。requireKey=新建时 api_key 必填(无原值可保留);
// base_url 出网校验(llm.ValidatePublicBaseURL)两端点共用。
func validateAIModelRequest(req *SaveAIModelRequest, requireKey bool) error {
	if strings.TrimSpace(req.Name) == "" {
		return errors.New("档案名称不能为空")
	}
	if strings.TrimSpace(req.Model) == "" {
		return errors.New("模型标识不能为空")
	}
	if strings.TrimSpace(req.BaseURL) == "" {
		return errors.New("base_url 不能为空")
	}
	if !ValidAIModelKind(req.Kind) {
		return errors.New("模型类型只支持 chat/embedding/decision")
	}
	if err := llm.ValidatePublicBaseURL(req.BaseURL); err != nil {
		return err
	}
	// decision 档案 api_key 允许为空(运行时回落 chat 生效档案的 key,同 DashScope 账号)
	if requireKey && !isMaskedSecret(req.APIKey) && strings.TrimSpace(req.APIKey) == "" && normalizeKind(req.Kind) != AIModelKindDecision {
		return errors.New("api_key 不能为空")
	}
	return nil
}

// ── 远端模型列表拉取 ──

// RemoteModelsRequest 拉取供应商可用模型列表请求:
// id>0 时取已存档案的 key(base_url 可传新值覆盖,便于改端点后拉取);
// api_key 传明文则优先使用(新建场景,尚未入库)。
type RemoteModelsRequest struct {
	ID      uint   `json:"id"`
	BaseURL string `json:"base_url"`
	APIKey  string `json:"api_key"`
}

// ListRemoteModels 拉 OpenAI 兼容端点的可用模型列表(GET {base_url}/models)。
// API key 全程留在服务端,前端只拿模型 id 数组;base_url 走出网白名单校验(SSRF 防护)。
// 兼容两种响应:OpenAI 风格 {"data":[{"id":...}]} 与裸数组 [{"id":...}]。
func (s *AIModelService) ListRemoteModels(ctx context.Context, req *RemoteModelsRequest) ([]string, error) {
	if req.ID > 0 {
		if p, err := s.repo.GetByID(ctx, req.ID); err == nil && p != nil {
			if strings.TrimSpace(req.BaseURL) == "" {
				req.BaseURL = p.BaseURL
			}
			if strings.TrimSpace(req.APIKey) == "" || strings.HasPrefix(req.APIKey, "****") {
				req.APIKey = p.APIKey
			}
		}
	}
	req.BaseURL = strings.TrimRight(strings.TrimSpace(req.BaseURL), "/")
	if req.BaseURL == "" {
		return nil, errors.New("base_url 不能为空")
	}
	if req.APIKey == "" {
		return nil, errors.New("API Key 未配置:新建模型请先填写 API 密钥,编辑档案可直接拉取")
	}
	if err := llm.ValidatePublicBaseURL(req.BaseURL); err != nil {
		return nil, err
	}

	client := &http.Client{Timeout: 15 * time.Second}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, req.BaseURL+"/models", nil)
	if err != nil {
		return nil, fmt.Errorf("构建请求失败: %w", err)
	}
	httpReq.Header.Set("Authorization", "Bearer "+req.APIKey)
	httpResp, err := client.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("请求端点失败: %w", err)
	}
	defer httpResp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(httpResp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %w", err)
	}
	if httpResp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("端点返回 HTTP %d: %s", httpResp.StatusCode, truncateBody(body))
	}
	return parseModelIDs(body)
}

// parseModelIDs 解析模型 id 列表(OpenAI 风格 {"data":[{"id":...}]} 或裸数组)。
func parseModelIDs(body []byte) ([]string, error) {
	var wrapper struct {
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &wrapper); err == nil && len(wrapper.Data) > 0 {
		out := make([]string, 0, len(wrapper.Data))
		for _, m := range wrapper.Data {
			if m.ID != "" {
				out = append(out, m.ID)
			}
		}
		if len(out) == 0 {
			return nil, errors.New("端点未返回可用模型")
		}
		return out, nil
	}
	var arr []struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(body, &arr); err == nil && len(arr) > 0 {
		out := make([]string, 0, len(arr))
		for _, m := range arr {
			if m.ID != "" {
				out = append(out, m.ID)
			}
		}
		if len(out) == 0 {
			return nil, errors.New("端点未返回可用模型")
		}
		return out, nil
	}
	return nil, errors.New("端点响应不是 OpenAI 兼容的模型列表格式")
}

// truncateBody 错误响应摘要截断(不含 key)。
func truncateBody(b []byte) string {
	s := strings.TrimSpace(string(b))
	if len(s) > 200 {
		s = s[:200]
	}
	return s
}
