package aiagent

// aiagent.go P-A1 Agent 统一运行时:按场景标识加载 ai_agent 配置 → 拼接
// 挂载的 ai_skill 提示词段({{var}} 占位) → 走统一 LLM 网关出活。
//
// 两条使用路径:
//   1. Run():新场景零代码入口(module/agent 试运行接口即走这里)。
//   2. Load():存量场景配置化(native 场景读表配置,读不到回落代码内硬编码
//      默认,行为不变——rule-optimize / follow-structure 即此模式)。
//
// 约束:工具循环(tools_enabled)第一期仅预留字段,运行时未实现,legacy 场景
// 的多轮/RAG/工具机制仍在其自身代码内。

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"

	aimodel "qzt-go-server/internal/model/ai"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/pkg/llm"

	"gorm.io/gorm"
)

// ErrAgentNotFound 场景不存在或未启用。
var ErrAgentNotFound = errors.New("AI 场景不存在或未启用")

// Agent AI 场景(model/ai.Agent 别名,运行时消费侧统一从本包引用)。
type Agent = aimodel.Agent

// runInput 试运行/新场景调用输入。
type RunInput struct {
	Scenario string            // 场景标识
	UserID   uint              // 发起用户(记账)
	Content  string            // 用户输入
	Vars     map[string]string // Skill {{var}} 填充
}

// RunOutput 运行结果。
type RunOutput struct {
	Scenario    string `json:"scenario"`
	Output      string `json:"output"`
	Model       string `json:"model"`
	TotalTokens int    `json:"total_tokens"`
}

// Load 按场景标识加载启用中的 Agent 配置;未找到返回 (nil, nil) 由调用方回落默认。
func Load(ctx context.Context, db *gorm.DB, scenario string) (*Agent, error) {
	if db == nil {
		return nil, errors.New("aiagent: db 未注入")
	}
	var ag Agent
	err := db.WithContext(ctx).Where("scenario = ? AND enabled = 1", scenario).First(&ag).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &ag, nil
}

// AssemblePrompt 组装最终系统提示词:system_prompt + 挂载 Skill 段({{var}} 按 vars 填充)。
// Skill 停用/不存在则跳过;变量未提供保留占位原样(便于调试发现缺参)。
func AssemblePrompt(ctx context.Context, db *gorm.DB, ag *Agent, vars map[string]string) string {
	prompt := strings.TrimSpace(ag.SystemPrompt)
	ids := parseIDList(ag.SkillIDs)
	if len(ids) == 0 {
		return prompt
	}
	var skills []aimodel.Skill
	if err := db.WithContext(ctx).
		Where("id IN ? AND enabled = 1 AND deleted_at IS NULL", ids).
		Order("sort ASC, id ASC").
		Find(&skills).Error; err != nil || len(skills) == 0 {
		return prompt
	}
	byID := make(map[uint]aimodel.Skill, len(skills))
	for _, s := range skills {
		byID[s.ID] = s
	}
	var b strings.Builder
	b.WriteString(prompt)
	for _, id := range ids {
		s, ok := byID[id]
		if !ok {
			continue
		}
		b.WriteString("\n\n" + fillVars(s.Content, vars))
	}
	return b.String()
}

// SystemPrompt 读场景配置的系统提示词;未配置/查询出错回落 fallback。
// 存量场景配置化的标准用法:sysPrompt := aiagent.SystemPrompt(ctx, db, "xxx", legacyPrompt)
func SystemPrompt(ctx context.Context, db *gorm.DB, scenario, fallback string) string {
	ag, err := Load(ctx, db, scenario)
	if err != nil || ag == nil {
		return fallback
	}
	return ag.SystemPrompt
}

// Run 统一运行时:加载场景 → 组装提示词 → llm 网关 → 输出。
func Run(ctx context.Context, db *gorm.DB, in *RunInput) (*RunOutput, error) {
	ag, err := Load(ctx, db, in.Scenario)
	if err != nil {
		return nil, err
	}
	if ag == nil {
		return nil, ErrAgentNotFound
	}
	if ag.RateLimit > 0 && rateLimited(in.UserID, in.Scenario, ag.RateLimit) {
		return nil, fmt.Errorf("调用过于频繁,每分钟最多 %d 次,请稍后再试", ag.RateLimit)
	}

	req := llm.ChatRequest{
		Messages: []llm.Message{
			{Role: "system", Content: AssemblePrompt(ctx, db, ag, in.Vars)},
			{Role: "user", Content: strings.TrimSpace(in.Content)},
		},
		Model:   derefStr(ag.Model),
		UserID:  in.UserID,
		Feature: ag.Feature,
	}
	if ag.Temperature != nil {
		req.Temperature = ag.Temperature
	}
	if ag.MaxTokens != nil {
		req.MaxTokens = *ag.MaxTokens
	}

	resp, err := llm.Chat(ctx, req)
	if err != nil {
		return nil, err
	}
	out := strings.TrimSpace(resp.Content)
	if out == "" {
		return nil, errors.New("AI 未生成结果,请重试")
	}
	return &RunOutput{
		Scenario:    ag.Scenario,
		Output:      out,
		Model:       resp.Model,
		TotalTokens: resp.TotalTokens,
	}, nil
}

// ── 内部小工具 ──

// parseIDList 解析逗号分隔 ID 列表(容错空段/非数字)。
func parseIDList(raw string) []uint {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	var ids []uint
	for _, p := range strings.Split(raw, ",") {
		if n, err := strconv.Atoi(strings.TrimSpace(p)); err == nil && n > 0 {
			ids = append(ids, uint(n))
		}
	}
	return ids
}

// varPattern {{var}} 占位符(非贪婪,支持中文名)。
var varPattern = regexp.MustCompile(`\{\{([^{}]+)\}\}`)

// fillVars 按 vars 填充 {{var}};未提供的保留原样。
func fillVars(content string, vars map[string]string) string {
	return varPattern.ReplaceAllStringFunc(content, func(m string) string {
		key := strings.TrimSpace(m[2 : len(m)-2])
		if v, ok := vars[key]; ok {
			return v
		}
		return m
	})
}

// derefStr 空指针安全取字符串。
func derefStr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// rateLimited 每人每场景限次(缓存故障放行;窗口 1 分钟)。
func rateLimited(userID uint, scenario string, limit int) bool {
	key := fmt.Sprintf("ai:agent:rate:%s:%d", scenario, userID)
	count, err := cache.GetStore().Incr(key)
	if err != nil {
		return false
	}
	if count == 1 {
		_ = cache.GetStore().Expire(key, time.Minute)
	}
	return count > int64(limit)
}
