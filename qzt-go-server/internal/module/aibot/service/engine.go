package service

// engine.go 对话引擎主链:每条用户消息 → 去重 → 访客定位 → 人工接管检查 →
// 历史加载 → kb RAG 检索 → llm.Chat(qzt 网关,Feature=aibot.chat) → 落库
// → (异步)画像分析 → 定级 → 线索落 P3 池 → 通知。
//
// 降级契约(自 leadbot 迁入):LLM 未配置/失败/超预算/ctx 超时一律返回模板回复,
// 主链路不阻断;画像/定级失败仅日志,不影响下一轮。
// 返回语义:reply=给用户的回复文本(渠道负责发送);handled=false=消息被跳过
// (重复推送/人工接管/总开关关闭),渠道按各自口径静默。

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"

	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/pkg/llm"
	aibotrepo "qzt-go-server/internal/repository/aibot"
)

// engineReplies 固定文案。
const (
	templateReply = "您好!我是本公司的咨询助手~ 您想了解哪方面?比如:能做什么、怎么合作、要花多少钱。" +
		"\n也可以直接联系我们(见官网底部联系方式),或留言后我们 1 个工作日内回复。"
	partialReplySuffix = "\n(刚才网络有点卡,上面的话可能不完整,欢迎继续问~)"
	fallbackReply      = "您好!我这里出了点小状况,请稍后再试~ 也可以直接联系我们(见官网底部联系方式)。"
)

// Inbound 渠道进来的用户消息。
type Inbound struct {
	Channel    string // web / mp_sub / mp_svc / wecom_kf
	ChannelUID string // 渠道内访客唯一标识
	MsgID      string // 幂等键(渠道消息 ID;web 可用随机串)
	Text       string
}

// Handle 处理一条用户消息,返回 (回复文本, 是否处理, 错误)。
func Handle(ctx context.Context, in Inbound) (string, bool, error) {
	cfg := NewConfigService()

	// 总开关关闭:静默跳过
	if !cfg.Enabled(ctx) {
		return "", false, nil
	}

	// 幂等:微信会重试 3 次
	seen, err := aibotrepo.NewDedupRepo().SeenBefore(ctx, in.MsgID)
	if err != nil {
		return "", false, fmt.Errorf("aibot: dedup: %w", err)
	}
	if seen {
		return "", false, nil
	}

	vRepo := aibotrepo.NewVisitorRepo()
	v, err := vRepo.UpsertVisitor(ctx, in.Channel, in.ChannelUID)
	if err != nil {
		return "", false, fmt.Errorf("aibot: visitor: %w", err)
	}

	// 人工接管中:不自动回复(消息仍落库供查看)
	if taken, _ := aibotrepo.NewTakeoverRepo().IsTakenOver(ctx, v.ID); taken {
		_ = aibotrepo.NewMessageRepo().Create(ctx, &aibotmodel.Message{
			VisitorID: v.ID, Role: "user", Content: in.Text, Channel: in.Channel,
		})
		return "", false, nil
	}

	// RAG 检索先行(结果既拼进提示词,也产出 rag_missed 信号供未知问题挖掘)
	ragBlocks := searchKB(ctx, in.Text)

	// LLM 未配置或预算超限:模板兜底(unknown=1 信号)
	if !llm.Enabled() || cfg.BudgetExceeded(ctx) {
		reply := templateReply
		_ = appendMessagePairFlagged(ctx, v.ID, in.Channel, in.Text, reply, true, len(ragBlocks) == 0)
		return reply, true, nil
	}

	// 组装上下文并生成(历史不含本轮——本轮消息此时还没落库,避免重复)
	msgs, err := buildChatMessages(ctx, cfg, v, in.Text, ragBlocks)
	if err != nil {
		log.Printf("[aibot] build messages visitor=%d: %v", v.ID, err)
		reply := fallbackReply
		_ = appendMessagePairFlagged(ctx, v.ID, in.Channel, in.Text, reply, true, true)
		return reply, true, nil
	}

	temp := 0.3 // 收紧发散,降低编造概率
	resp, chatErr := llm.Chat(ctx, llm.ChatRequest{
		Messages:    msgs,
		Temperature: &temp,
		MaxTokens:   500,
		UserID:      0, // 公开访客无系统用户,记账归系统
		Feature:     "aibot.chat",
	})
	reply := resp.Content
	if chatErr != nil {
		log.Printf("[aibot] chat failed visitor=%d: %v", v.ID, chatErr)
		reply = fallbackReply
	}
	// unknown=LLM 失败走了兜底(没真正答上);rag_missed=知识库无命中(缺口信号)
	unknown := chatErr != nil || len(ragBlocks) == 0
	// 消息对落库(用户+助手一起;失败仅日志不阻断回复)
	if err := appendMessagePairFlagged(ctx, v.ID, in.Channel, in.Text, reply, unknown, len(ragBlocks) == 0); err != nil {
		log.Printf("[aibot] save messages: %v", err)
	}

	// 异步画像分析+定级+线索(不占渠道时间窗)
	go postProcess(context.Background(), v.ID)

	return reply, true, nil
}

// appendMessagePairFlagged user+assistant 消息成对落库(用户行带 unknown/rag_missed 信号,供未知问题挖掘)。
func appendMessagePairFlagged(ctx context.Context, visitorID uint, channel, userText, assistantText string, unknown, ragMissed bool) error {
	repo := aibotrepo.NewMessageRepo()
	if err := repo.Create(ctx, &aibotmodel.Message{
		VisitorID: visitorID, Role: "user", Content: userText, Channel: channel,
		Unknown: unknown, RagMissed: ragMissed,
	}); err != nil {
		return err
	}
	return repo.Create(ctx, &aibotmodel.Message{
		VisitorID: visitorID, Role: "assistant", Content: assistantText, Channel: channel,
	})
}

// buildChatMessages 组装消息数组:system(提示词组装)+历史+本轮。
// ragBlocks 由 Handle 先行检索传入(同时用于 rag_missed 信号),提示词内不再二次检索。
func buildChatMessages(ctx context.Context, cfg *ConfigService, v *aibotmodel.Visitor, userText string, ragBlocks []string) ([]llm.Message, error) {
	sys := buildSystemPrompt(ctx, cfg, v, ragBlocks)
	msgs := []llm.Message{{Role: "system", Content: sys}}
	history, err := aibotrepo.NewMessageRepo().Recent(ctx, int64(v.ID), 24) // 最近 12 轮
	if err != nil {
		return nil, err
	}
	for _, m := range history {
		msgs = append(msgs, llm.Message{Role: m.Role, Content: m.Content})
	}
	msgs = append(msgs, llm.Message{Role: "user", Content: userText})
	return msgs, nil
}

// postProcess 回复返回后的异步环节:画像 → 联系方式抽取 → 三连问推进 → 定级 → 线索落池。
func postProcess(ctx context.Context, visitorID uint) {
	defer func() {
		if p := recover(); p != nil {
			log.Printf("[aibot] postProcess panic: %v", p)
		}
	}()
	vRepo := aibotrepo.NewVisitorRepo()
	v, err := vRepo.GetByID(ctx, visitorID)
	if err != nil {
		return
	}
	msgs, err := aibotrepo.NewMessageRepo().Recent(ctx, int64(visitorID), 12)
	if err != nil || len(msgs) == 0 {
		return
	}

	// 画像分析(失败返回旧画像,不中断)
	profile, err := analyzeProfile(ctx, v, msgs)
	if err != nil {
		log.Printf("[aibot] analyze visitor=%d: %v", visitorID, err)
		profile = parseProfileJSON(v.ProfileJSON)
	} else {
		if pj, err := json.Marshal(profile); err == nil {
			v.ProfileJSON = string(pj)
			_ = vRepo.Update(ctx, v)
		}
	}

	// 联系方式:正则从用户消息抽(画像缺联系方式时落库)
	if v.Contact == "" {
		for _, m := range msgs {
			if m.Role != "user" {
				continue
			}
			if c := ExtractContact(m.Content); c != "" {
				v.Contact = c
				_ = vRepo.Update(ctx, v)
				break
			}
		}
	}

	// 三连问推进:画像回答情况 → 已答状态
	qRepo := aibotrepo.NewQualifyRepo()
	qs, _ := qRepo.GetByVisitor(ctx, visitorID)
	markAnswers(qs, profile)
	_ = qRepo.Save(ctx, qs)

	// 定级(代码规则,只升不降);需求未明不更新意向,但手机号兜底建线索仍要执行
	level, reason := Grade(GradeInput{
		Profile:          profile,
		AnsweredForm:     qs.AnsweredForm,
		AnsweredBudget:   qs.AnsweredBudget,
		AnsweredTimeline: qs.AnsweredTimeline,
	})
	if level != "" {
		downgraded := v.Intent != "" && levelRank(level) < levelRank(v.Intent) && level != aibotmodel.IntentNotFit
		unchanged := v.Intent == level && v.IntentReason == reason
		if !downgraded && !unchanged {
			v.Intent, v.IntentReason, v.RedFlag = level, reason, profile.RedFlag
			if err := vRepo.Update(ctx, v); err != nil {
				log.Printf("[aibot] update intent: %v", err)
			}
		}
	}

	// A/B 级:线索落公海 + 通知
	if IsHotOrWarm(level) {
		pushLeadToPool(ctx, v, profile, level)
	}

	// 手机号兜底:只要对话里出现过手机号就建线索,不再要求 A/B 定级
	// (口径:有手机号即可反向联系;A/B 主路径已建的按手机号查重自动跳过)
	ensurePhoneLead(ctx, v, profile, level)
}

// markAnswers 由画像推断三连问回答状态(模型提取到内容 → 视为已答)。
func markAnswers(qs *aibotmodel.Qualify, p aibotmodel.Profile) {
	if p.NeedDesc != "" || p.NeedType != "" {
		qs.AnsweredForm = true
	}
	if p.Budget != "" {
		qs.AnsweredBudget = true
	}
	if p.Timeline != "" {
		qs.AnsweredTimeline = true
	}
}

// buildSummary 由画像生成线索摘要(一行人话)。
func buildSummary(p aibotmodel.Profile) string {
	parts := []string{}
	if p.NeedType != "" {
		parts = append(parts, p.NeedType)
	}
	if p.NeedDesc != "" {
		parts = append(parts, p.NeedDesc)
	}
	if p.Budget != "" {
		parts = append(parts, "预算: "+p.Budget)
	}
	if p.Timeline != "" {
		parts = append(parts, "上线: "+p.Timeline)
	}
	if p.Industry != "" {
		parts = append(parts, "行业: "+p.Industry)
	}
	if len(parts) == 0 {
		return "(画像不足)"
	}
	return strings.Join(parts, ";")
}

// truncateRunes 按 rune 截断。
func truncateRunes(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

// parseProfileJSON 解析画像 JSON(空/坏 JSON 返回零值)。
func parseProfileJSON(s string) aibotmodel.Profile {
	var p aibotmodel.Profile
	_ = json.Unmarshal([]byte(s), &p)
	return p
}
