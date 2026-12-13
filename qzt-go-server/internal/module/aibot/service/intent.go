package service

// intent.go 意向定级纯函数(代码规则判级,模型只填画像;表驱动可单测)。自 leadbot 迁入。

import (
	"strings"

	aibotmodel "qzt-go-server/internal/model/aibot"
)

// GradeInput 定级输入:画像+三连问回答情况。
type GradeInput struct {
	Profile          aibotmodel.Profile
	AnsweredForm     bool // 已答「做什么形态」
	AnsweredBudget   bool // 已答预算
	AnsweredTimeline bool // 已答上线时间
}

// Grade 代码规则定级。优先级:D(非目标) > C(红旗或纯了解) > B > A;"" = 需求未明不定级。
func Grade(in GradeInput) (level, reason string) {
	p := in.Profile
	need := strings.ToLower(strings.TrimSpace(p.NeedType))

	// D:同行调研 / 纯闲聊
	if strings.Contains(need, "同行") || strings.Contains(need, "竞品") || strings.Contains(need, "调研") {
		return aibotmodel.IntentNotFit, "同行/竞品调研"
	}
	if strings.Contains(need, "闲聊") {
		return aibotmodel.IntentNotFit, "闲聊"
	}

	// C:红旗
	if rf := strings.TrimSpace(p.RedFlag); rf != "" {
		return aibotmodel.IntentCool, "红旗: " + rf
	}
	// C:纯学习了解
	if strings.Contains(need, "学习") || strings.Contains(need, "了解") {
		return aibotmodel.IntentCool, "仅了解/学习"
	}

	hasNeed := strings.Contains(need, "选型") || strings.Contains(need, "定制") || strings.Contains(need, "自用") ||
		in.AnsweredForm // 说清了要做什么形态,也算明确需求
	budgetClear := in.AnsweredBudget || strings.TrimSpace(p.Budget) != ""
	timelineClear := in.AnsweredTimeline || strings.TrimSpace(p.Timeline) != ""

	if !hasNeed {
		return "", "需求未明" // 未定级:继续聊
	}
	if budgetClear || timelineClear {
		return aibotmodel.IntentHot, "需求明确+预算或时间已明"
	}
	return aibotmodel.IntentWarm, "需求明确,预算与时间未明"
}

// IsHotOrWarm 是否值得建线索并推送。
func IsHotOrWarm(level string) bool {
	return level == aibotmodel.IntentHot || level == aibotmodel.IntentWarm
}

// levelRank 等级排序(A 最高,只升不降的依据)。
func levelRank(l string) int {
	switch l {
	case aibotmodel.IntentHot:
		return 4
	case aibotmodel.IntentWarm:
		return 3
	case aibotmodel.IntentCool:
		return 2
	case aibotmodel.IntentNotFit:
		return 1
	}
	return 0
}

// IntentName 意向等级中文名(admin 展示/通知文案用)。
func IntentName(level string) string {
	switch level {
	case aibotmodel.IntentHot:
		return "高意向"
	case aibotmodel.IntentWarm:
		return "培育"
	case aibotmodel.IntentCool:
		return "低意向"
	case aibotmodel.IntentNotFit:
		return "非目标"
	}
	return "-"
}
