package service

// prompt.go 系统提示词组装:aibot_config.prompt(角色/边界/引导) + kb RAG 资料 +
// 官方联系方式 + 红线 + 画像 + 三连问进度 + 日期。自 leadbot 迁入,RAG 换 kb 向量检索。

import (
	"context"
	"fmt"
	"strings"
	"time"

	aibotmodel "qzt-go-server/internal/model/aibot"
	kbsvc "qzt-go-server/internal/module/kb/service"
)

// ragMinScore / ragTopK 检索参数(与 api/ai_chat 同口径)。
const (
	ragMinScore = 0.3
	ragTopK     = 5
)

// buildSystemPrompt 拼装系统提示词。ragBlocks 由 Handle 先行检索传入(检索结果同时
// 用于 unknown/rag_missed 信号记录,避免二次检索)。
func buildSystemPrompt(ctx context.Context, cfg *ConfigService, v *aibotmodel.Visitor, ragBlocks []string) string {
	var b strings.Builder
	b.WriteString(cfg.Get(ctx, ConfigKeyPrompt))

	// kb RAG 资料(未启用/无命中静默跳过)
	if len(ragBlocks) > 0 {
		b.WriteString("\n\n【参考资料】(回答产品/业务问题只依据以下资料;资料里没有的功能或信息一律「目前没有,在规划中」或「需确认后答复」,禁止编造)\n")
		b.WriteString(strings.Join(ragBlocks, "\n\n---\n\n"))
	}

	// 官方联系方式(对方索要时逐项给全;不依赖检索命中)
	if contact := strings.TrimSpace(cfg.Get(ctx, ConfigKeyContactInfo)); contact != "" {
		b.WriteString("\n\n【官方联系方式】(对方索要联系方式时逐项给全,不要反问对方)\n" + contact)
	}

	// 口径红线
	if rl := strings.TrimSpace(cfg.Get(ctx, ConfigKeyRedlines)); rl != "" {
		b.WriteString("\n\n【口径红线】(禁止违反)\n" + rl)
	}

	// 当前画像(供自然跟进,禁止复述给用户)
	p := parseProfileJSON(v.ProfileJSON)
	if pj := profileSummaryLine(p); pj != "" {
		b.WriteString("\n\n【当前访客画像】(供你自然跟进,禁止复述给用户)\n" + pj)
	}

	// 三连问进度提示(可自然追问,本轮最多问一个,问过别再问)
	if qs, _ := aibotQualifyRepo().GetByVisitor(ctx, v.ID); qs != nil {
		var missing []string
		if !qs.AnsweredForm {
			missing = append(missing, "想做什么形态(网站/小程序/App/内部系统)")
		}
		if !qs.AnsweredBudget {
			missing = append(missing, "预算范围")
		}
		if !qs.AnsweredTimeline {
			missing = append(missing, "期望上线时间")
		}
		if len(missing) > 0 {
			b.WriteString("\n\n【待了解】(可自然追问,本轮最多问一个,问过就别再问)\n- " + strings.Join(missing, "\n- "))
		}
	}

	// 今日日期(防相对日期幻觉)
	b.WriteString(fmt.Sprintf("\n\n今天是 %s(%s)。", time.Now().Format("2006-01-02"), weekdayCN(time.Now())))
	return b.String()
}

// searchKB kb 向量检索,返回拼好的资料块(无命中返回 nil)。
func searchKB(ctx context.Context, query string) []string {
	if strings.TrimSpace(query) == "" {
		return nil
	}
	hits, err := kbsvc.NewRAGService().Search(ctx, query, ragTopK)
	if err != nil || len(hits) == 0 {
		return nil // 检索失败/未启用/无命中:静默跳过(同 ai_chat 降级契约)
	}
	var blocks []string
	for _, h := range hits {
		if h.Score < ragMinScore {
			continue
		}
		blocks = append(blocks, fmt.Sprintf("【%s】\n%s", h.DocTitle, h.Content))
	}
	return blocks
}

// profileSummaryLine 画像一行摘要(空画像返回空串)。
func profileSummaryLine(p aibotmodel.Profile) string {
	var parts []string
	if p.Role != "" {
		parts = append(parts, "角色="+p.Role)
	}
	if p.Industry != "" {
		parts = append(parts, "行业="+p.Industry)
	}
	if p.Scale != "" {
		parts = append(parts, "规模="+p.Scale)
	}
	if p.NeedType != "" {
		parts = append(parts, "需求类型="+p.NeedType)
	}
	if p.NeedDesc != "" {
		parts = append(parts, "需求="+p.NeedDesc)
	}
	if p.Budget != "" {
		parts = append(parts, "预算="+p.Budget)
	}
	if p.Timeline != "" {
		parts = append(parts, "上线时间="+p.Timeline)
	}
	if len(parts) == 0 {
		return ""
	}
	return strings.Join(parts, " ")
}

func weekdayCN(t time.Time) string {
	names := []string{"日", "一", "二", "三", "四", "五", "六"}
	return "星期" + names[t.Weekday()]
}
