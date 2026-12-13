package marketing

import (
	"qzt-go-server/internal/model/base"
	"qzt-go-server/pkg/xtime"
)

// assessment.go P5 AI 测评获客钩子:CRM 健康度自测。
// 官网 /assessment 问卷(6 题) → 规则算分 + LLM 个性化建议 → 评分报告页 →
// 留资(姓名/电话/公司)自动写入 P3 线索池(内置渠道「AI健康度测评」),admin 线索池直接管理。

// MarketingAssessment 测评记录(一份问卷一次测评;留资回填同记录)。
type MarketingAssessment struct {
	ID uint `json:"id" gorm:"primaryKey"`
	// 答案 JSON 数组(6 元素,每题选项下标 0-3)
	AnswersJSON string `json:"answers_json" gorm:"size:64;not null;comment:答案JSON数组"`
	// 总分(0-100,规则归一化)
	TotalScore int `json:"total_score" gorm:"default:0;comment:总分(0-100)"`
	// 分级(起步期/成长期/成熟期/标杆期)
	Level string `json:"level" gorm:"size:32;comment:分级"`
	// 维度得分 JSON 数组(6 元素,0-8)
	DimensionScoresJSON string `json:"dimension_scores_json" gorm:"size:64;comment:维度得分JSON数组"`
	// LLM 总评(降级时为模板文案)
	Summary string `json:"summary" gorm:"type:text;comment:总评"`
	// LLM 建议 JSON 数组(3 条)
	SuggestionsJSON string `json:"suggestions_json" gorm:"type:text;comment:建议JSON数组"`
	// 1=LLM 真实生成 0=降级模板
	LlmUsed int8 `json:"llm_used" gorm:"default:0;comment:1=LLM生成 0=降级模板"`
	// 留资姓名(提交留资后回填)
	Name string `json:"name" gorm:"size:64;comment:留资姓名"`
	// 留资电话
	Phone string `json:"phone" gorm:"size:30;comment:留资电话"`
	// 留资公司
	Company string `json:"company" gorm:"size:255;comment:留资公司"`
	// 留资时间
	ContactedAt xtime.NullDateTime `json:"contacted_at" gorm:"type:datetime;comment:留资时间"`
	// 写入线索池的池行ID
	PoolLeadID *uint `json:"pool_lead_id" gorm:"index;comment:写入线索池的池行ID"`
	base.BaseModel
}

func (MarketingAssessment) TableName() string { return "marketing_assessment" }
