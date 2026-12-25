package service

// agent.go P-A1 Agent 管理服务:场景/技能 CRUD + 试运行。
// 权限口径:挂 RBAC 组且仅登记超管 role_menu,Casbin 超管内存短路放行,
// 普通角色无策略天然不可达(deploy 同款模式)。

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"qzt-go-server/internal/app"
	aimodel "qzt-go-server/internal/model/ai"
	"qzt-go-server/internal/pkg/aiagent"
	"qzt-go-server/internal/repository"
)

// AgentService Agent 管理服务。
type AgentService struct{}

func NewAgentService() *AgentService { return &AgentService{} }

// ── 校验 ──

var validRuntimes = map[string]bool{"native": true, "legacy": true}

// validateScenario 新建/修改场景的公共校验。
func validateScenario(scenario, systemPrompt, feature, runtime string) error {
	if strings.TrimSpace(scenario) == "" {
		return errors.New("场景标识不能为空")
	}
	if strings.ContainsAny(scenario, " \t/") {
		return errors.New("场景标识不能含空格或斜杠")
	}
	if strings.TrimSpace(systemPrompt) == "" {
		return errors.New("系统提示词不能为空")
	}
	if strings.TrimSpace(feature) == "" {
		return errors.New("记账 feature 不能为空")
	}
	if runtime != "" && !validRuntimes[runtime] {
		return errors.New("runtime 只能是 native 或 legacy")
	}
	return nil
}

// ── 场景 CRUD ──

// ListAgents 场景列表(关键词匹配 scenario/name,enabled 筛选空=全部)。
func (s *AgentService) ListAgents(ctx context.Context, keyword, enabled string) ([]aimodel.Agent, error) {
	q := app.DB.WithContext(ctx).Model(&aimodel.Agent{})
	if kw := strings.TrimSpace(keyword); kw != "" {
		q = q.Where("scenario LIKE ? OR name LIKE ?", "%"+kw+"%", "%"+kw+"%")
	}
	if enabled == "1" || enabled == "0" {
		q = q.Where("enabled = ?", enabled)
	}
	var list []aimodel.Agent
	err := q.Order("sort ASC, id ASC").Find(&list).Error
	return list, err
}

// CreateAgentRequest 新建场景请求。
type CreateAgentRequest struct {
	Scenario     string   `json:"scenario" binding:"required"`
	Name         string   `json:"name" binding:"required"`
	Description  string   `json:"description"`
	SystemPrompt string   `json:"system_prompt" binding:"required"`
	SkillIDs     string   `json:"skill_ids"`
	Model        *string  `json:"model"`
	Temperature  *float64 `json:"temperature"`
	MaxTokens    *int     `json:"max_tokens"`
	Feature      string   `json:"feature" binding:"required"`
	RateLimit    int      `json:"rate_limit"`
	Enabled      *int8    `json:"enabled"`
	Runtime      string   `json:"runtime"`
	Remark       string   `json:"remark"`
}

// CreateAgent 新建场景;scenario 冲突报明确错误。
func (s *AgentService) CreateAgent(ctx context.Context, req *CreateAgentRequest) (*aimodel.Agent, error) {
	if err := validateScenario(req.Scenario, req.SystemPrompt, req.Feature, req.Runtime); err != nil {
		return nil, err
	}
	if n := countAgentByScenario(ctx, req.Scenario, 0); n > 0 {
		return nil, fmt.Errorf("场景标识 %s 已存在", req.Scenario)
	}
	runtime := req.Runtime
	if runtime == "" {
		runtime = "native"
	}
	enabled := int8(1)
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	ag := &aimodel.Agent{
		Scenario: strings.TrimSpace(req.Scenario), Name: req.Name, Description: req.Description,
		SystemPrompt: req.SystemPrompt, SkillIDs: strings.TrimSpace(req.SkillIDs),
		Model: req.Model, Temperature: req.Temperature, MaxTokens: req.MaxTokens,
		Feature: strings.TrimSpace(req.Feature), RateLimit: req.RateLimit,
		Enabled: enabled, Runtime: runtime, Builtin: 0, Remark: req.Remark,
	}
	if err := app.DB.WithContext(ctx).Create(ag).Error; err != nil {
		return nil, err
	}
	return ag, nil
}

// UpdateAgentRequest 修改场景请求(全量覆盖核心字段,builtin 场景不允许改 scenario/runtime)。
type UpdateAgentRequest struct {
	Scenario     *string  `json:"scenario"`
	Name         *string  `json:"name"`
	Description  *string  `json:"description"`
	SystemPrompt *string  `json:"system_prompt"`
	SkillIDs     *string  `json:"skill_ids"`
	Model        **string `json:"model"`
	Temperature  *float64 `json:"temperature"`
	MaxTokens    *int     `json:"max_tokens"`
	Feature      *string  `json:"feature"`
	RateLimit    *int     `json:"rate_limit"`
	ToolsEnabled *int8    `json:"tools_enabled"`
	Enabled      *int8    `json:"enabled"`
	Runtime      *string  `json:"runtime"`
	Remark       *string  `json:"remark"`
}

// UpdateAgent 修改场景。
func (s *AgentService) UpdateAgent(ctx context.Context, id uint, req *UpdateAgentRequest) (*aimodel.Agent, error) {
	ag, err := getAgentByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if req.Scenario != nil && *req.Scenario != ag.Scenario {
		if ag.Builtin == 1 {
			return nil, errors.New("内置场景不允许修改场景标识")
		}
		if strings.TrimSpace(*req.Scenario) == "" {
			return nil, errors.New("场景标识不能为空")
		}
		if n := countAgentByScenario(ctx, *req.Scenario, id); n > 0 {
			return nil, fmt.Errorf("场景标识 %s 已存在", *req.Scenario)
		}
		ag.Scenario = strings.TrimSpace(*req.Scenario)
	}
	if req.Runtime != nil && *req.Runtime != ag.Runtime && ag.Builtin == 1 {
		return nil, errors.New("内置场景不允许修改 runtime 类型")
	}
	if req.Name != nil {
		ag.Name = *req.Name
	}
	if req.Description != nil {
		ag.Description = *req.Description
	}
	if req.SystemPrompt != nil {
		if strings.TrimSpace(*req.SystemPrompt) == "" {
			return nil, errors.New("系统提示词不能为空")
		}
		ag.SystemPrompt = *req.SystemPrompt
	}
	if req.SkillIDs != nil {
		ag.SkillIDs = strings.TrimSpace(*req.SkillIDs)
	}
	if req.Model != nil {
		ag.Model = *req.Model
	}
	if req.Temperature != nil {
		ag.Temperature = req.Temperature
	}
	if req.MaxTokens != nil {
		ag.MaxTokens = req.MaxTokens
	}
	if req.Feature != nil {
		if strings.TrimSpace(*req.Feature) == "" {
			return nil, errors.New("记账 feature 不能为空")
		}
		ag.Feature = strings.TrimSpace(*req.Feature)
	}
	if req.RateLimit != nil {
		ag.RateLimit = *req.RateLimit
	}
	if req.ToolsEnabled != nil {
		ag.ToolsEnabled = *req.ToolsEnabled
	}
	if req.Enabled != nil {
		ag.Enabled = *req.Enabled
	}
	if req.Runtime != nil {
		ag.Runtime = *req.Runtime
	}
	if req.Remark != nil {
		ag.Remark = *req.Remark
	}
	if err := app.DB.WithContext(ctx).Save(ag).Error; err != nil {
		return nil, err
	}
	return ag, nil
}

// DeleteAgent 删除场景(builtin 拒删;软删除)。
func (s *AgentService) DeleteAgent(ctx context.Context, id uint) error {
	ag, err := getAgentByID(ctx, id)
	if err != nil {
		return err
	}
	if ag.Builtin == 1 {
		return errors.New("内置场景不允许删除,可停用(enabled=0)")
	}
	return app.DB.WithContext(ctx).Delete(ag).Error
}

// ── 技能 CRUD ──

// ListSkills 技能列表。
func (s *AgentService) ListSkills(ctx context.Context, keyword string) ([]aimodel.Skill, error) {
	q := app.DB.WithContext(ctx).Model(&aimodel.Skill{})
	if kw := strings.TrimSpace(keyword); kw != "" {
		q = q.Where("name LIKE ?", "%"+kw+"%")
	}
	var list []aimodel.Skill
	err := q.Order("sort ASC, id ASC").Find(&list).Error
	return list, err
}

// CreateSkillRequest 新建技能请求。
type CreateSkillRequest struct {
	Name        string `json:"name" binding:"required"`
	Content     string `json:"content" binding:"required"`
	Description string `json:"description"`
	Sort        int    `json:"sort"`
}

// CreateSkill 新建技能。
func (s *AgentService) CreateSkill(ctx context.Context, req *CreateSkillRequest) (*aimodel.Skill, error) {
	if strings.TrimSpace(req.Content) == "" {
		return nil, errors.New("技能内容不能为空")
	}
	sk := &aimodel.Skill{
		Name: req.Name, Content: req.Content, Description: req.Description, Sort: req.Sort, Enabled: 1,
	}
	if err := app.DB.WithContext(ctx).Create(sk).Error; err != nil {
		return nil, err
	}
	return sk, nil
}

// UpdateSkillRequest 修改技能请求。
type UpdateSkillRequest struct {
	Name        *string `json:"name"`
	Content     *string `json:"content"`
	Description *string `json:"description"`
	Sort        *int    `json:"sort"`
	Enabled     *int8   `json:"enabled"`
}

// UpdateSkill 修改技能。
func (s *AgentService) UpdateSkill(ctx context.Context, id uint, req *UpdateSkillRequest) (*aimodel.Skill, error) {
	var sk aimodel.Skill
	if err := repository.NotFoundOr(app.DB.WithContext(ctx).First(&sk, id).Error, "技能不存在"); err != nil {
		return nil, err
	}
	if req.Name != nil {
		sk.Name = *req.Name
	}
	if req.Content != nil {
		if strings.TrimSpace(*req.Content) == "" {
			return nil, errors.New("技能内容不能为空")
		}
		sk.Content = *req.Content
	}
	if req.Description != nil {
		sk.Description = *req.Description
	}
	if req.Sort != nil {
		sk.Sort = *req.Sort
	}
	if req.Enabled != nil {
		sk.Enabled = *req.Enabled
	}
	if err := app.DB.WithContext(ctx).Save(&sk).Error; err != nil {
		return nil, err
	}
	return &sk, nil
}

// DeleteSkill 删除技能;仍被场景挂载时拒绝并报出场景清单。
func (s *AgentService) DeleteSkill(ctx context.Context, id uint) error {
	var agents []aimodel.Agent
	if err := app.DB.WithContext(ctx).
		Where("skill_ids LIKE ?", "%"+fmt.Sprint(id)+"%").Find(&agents).Error; err != nil {
		return err
	}
	var mounted []string
	for _, ag := range agents {
		for _, p := range strings.Split(ag.SkillIDs, ",") {
			if strings.TrimSpace(p) == fmt.Sprint(id) {
				mounted = append(mounted, ag.Scenario)
				break
			}
		}
	}
	if len(mounted) > 0 {
		return fmt.Errorf("技能仍被场景挂载:%s,请先卸载", strings.Join(mounted, ", "))
	}
	return app.DB.WithContext(ctx).Delete(&aimodel.Skill{}, id).Error
}

// ── 试运行 ──

// RunRequest 试运行请求。
type RunRequest struct {
	Scenario string            `json:"scenario" binding:"required"`
	Content  string            `json:"content" binding:"required"`
	Vars     map[string]string `json:"vars"`
}

// Run 试运行:走统一运行时(aiagent.Run),限次由场景 rate_limit 控制。
func (s *AgentService) Run(ctx context.Context, userID uint, req *RunRequest) (*aiagent.RunOutput, error) {
	if strings.TrimSpace(req.Content) == "" {
		return nil, errors.New("试运行内容不能为空")
	}
	return aiagent.Run(ctx, app.DB, &aiagent.RunInput{
		Scenario: strings.TrimSpace(req.Scenario),
		UserID:   userID,
		Content:  req.Content,
		Vars:     req.Vars,
	})
}

// ── 内部查询 ──

func getAgentByID(ctx context.Context, id uint) (*aimodel.Agent, error) {
	var ag aimodel.Agent
	if err := repository.NotFoundOr(app.DB.WithContext(ctx).First(&ag, id).Error, "场景不存在"); err != nil {
		return nil, err
	}
	return &ag, nil
}

// countAgentByScenario 场景标识占用计数(排除自身 id,含软删行防唯一索引冲突)。
func countAgentByScenario(ctx context.Context, scenario string, excludeID uint) int64 {
	var n int64
	q := app.DB.WithContext(ctx).Unscoped().Model(&aimodel.Agent{}).Where("scenario = ?", scenario)
	if excludeID > 0 {
		q = q.Where("id != ?", excludeID)
	}
	_ = q.Count(&n).Error
	return n
}
