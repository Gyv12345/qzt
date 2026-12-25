package ai

import (
	"qzt-go-server/internal/model/base"
)

// agent.go P-A1 Agent 统一注册层模型:ai_agent 场景注册 + ai_skill 可复用提示词段。
// 配套运行时见 internal/pkg/aiagent;管理页 /ai/agents(admin)。

// Agent AI 场景注册。runtime=native 走统一运行时(提示词配置化生效),
// legacy 为存量场景元数据登记(内部实现暂不切换)。
type Agent struct {
	ID          uint    `json:"id" gorm:"primaryKey"`
	// 场景标识(唯一)
	Scenario    string  `json:"scenario" gorm:"size:64;not null;uniqueIndex:uk_ai_agent_scenario;comment:场景标识"`
	// 显示名
	Name        string  `json:"name" gorm:"size:64;not null;comment:显示名"`
	// 描述
	Description string  `json:"description" gorm:"size:255;comment:描述"`
	// 系统提示词
	SystemPrompt string `json:"system_prompt" gorm:"type:text;not null;comment:系统提示词"`
	// 挂载技能ID列表(逗号分隔,按序拼入系统提示词)
	SkillIDs    string  `json:"skill_ids" gorm:"size:255;comment:挂载技能ID列表"`
	// 绑定模型(空=网关默认)
	Model       *string `json:"model" gorm:"size:64;comment:绑定模型"`
	// 温度(空=供应商默认)
	Temperature *float64 `json:"temperature" gorm:"type:decimal(3,2);comment:温度"`
	// 输出上限(空=供应商默认)
	MaxTokens   *int    `json:"max_tokens" gorm:"comment:输出上限"`
	// LLM 记账 feature
	Feature     string  `json:"feature" gorm:"size:64;not null;comment:LLM记账feature"`
	// 每分钟限次(0=不限,仅试运行接口执行)
	RateLimit   int     `json:"rate_limit" gorm:"not null;default:0;comment:每分钟限次"`
	// 工具循环(第一期仅预留)
	ToolsEnabled int8   `json:"tools_enabled" gorm:"not null;default:0;comment:工具循环(0关1开)"`
	// 开关(0停用1启用)
	Enabled     int8    `json:"enabled" gorm:"not null;default:1;comment:开关"`
	// native=统一运行时 / legacy=存量登记待迁移
	Runtime     string  `json:"runtime" gorm:"size:16;not null;default:native;comment:native=统一运行时/legacy=存量登记"`
	// 内置场景(1=禁删)
	Builtin     int8    `json:"builtin" gorm:"not null;default:0;comment:内置场景(1=禁删)"`
	// 排序号
	Sort        int     `json:"sort" gorm:"not null;default:0;comment:排序号"`
	// 备注
	Remark      string  `json:"remark" gorm:"size:255;comment:备注"`
	base.BaseModel
}

func (Agent) TableName() string { return "ai_agent" }

// Skill 可复用提示词段({{var}} 占位符,运行时按 vars 填充)。
type Skill struct {
	ID          uint   `json:"id" gorm:"primaryKey"`
	// 技能名
	Name        string `json:"name" gorm:"size:64;not null;comment:技能名"`
	// 提示词段内容
	Content     string `json:"content" gorm:"type:text;not null;comment:提示词段内容"`
	// 描述
	Description string `json:"description" gorm:"size:255;comment:描述"`
	// 开关(0停用1启用,停用后挂载它的场景拼入时跳过)
	Enabled     int8   `json:"enabled" gorm:"not null;default:1;comment:开关"`
	// 排序号
	Sort        int    `json:"sort" gorm:"not null;default:0;comment:排序号"`
	base.BaseModel
}

func (Skill) TableName() string { return "ai_skill" }
