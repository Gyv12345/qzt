package service

// ai_ws_conversation.go — AI Workspace 会话/消息服务(P2a,docs/sql/ai_ws_conversation.sql)。
// Cowork 桌面端会话服务端持久化:会话 CRUD(仅本人归属)+ chat 轮次自动落库。
// 落库失败仅记日志,不影响对话主链路(可用性优先,完整性靠重试前置校验)。

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/model/ai"
	"qzt-go-server/pkg/xlogger"
)

// wsSourceWeb / wsSourceDesktop 会话来源。
const (
	wsSourceDesktop = "desktop"
	wsSourceWeb     = "web"
)

// WSCreateConversationReq 创建会话请求。
type WSCreateConversationReq struct {
	Title string `json:"title"`
	// Source 由前端显式传(desktop/web),空回落 desktop(当前唯一消费方)。
	Source string `json:"source"`
}

// WSConversationItem 会话列表项。
type WSConversationItem struct {
	ID           uint      `json:"id"`
	Title        string    `json:"title"`
	Source       string    `json:"source"`
	MessageCount int       `json:"message_count"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// WSMessageItem 会话消息项。
type WSMessageItem struct {
	ID        uint             `json:"id"`
	Seq       int              `json:"seq"`
	Role      string           `json:"role"`
	Content   string           `json:"content"`
	Sources   *json.RawMessage `json:"sources"`
	ToolTrace *json.RawMessage `json:"tool_trace"`
	Reasoning *string          `json:"reasoning"`
	Proposals *json.RawMessage `json:"proposals"`
	Error     *string          `json:"error"`
	CreatedAt time.Time        `json:"created_at"`
}

// WSCreateConversation 创建会话(归属当前用户)。
func WSCreateConversation(ctx context.Context, userID uint, req WSCreateConversationReq) (*WSConversationItem, error) {
	source := req.Source
	if source != wsSourceWeb {
		source = wsSourceDesktop
	}
	title := req.Title
	if len([]rune(title)) > 60 {
		title = string([]rune(title)[:60]) + "…"
	}
	conv := ai.WSConversation{
		UserID: userID,
		Title:  title,
		Source: source,
		Status: "active",
	}
	if err := app.DB.WithContext(ctx).Create(&conv).Error; err != nil {
		return nil, fmt.Errorf("%w", err)
	}
	return wsConversationItem(&conv), nil
}

// WSListConversations 当前用户会话列表(按最近更新倒序)。
func WSListConversations(ctx context.Context, userID uint, limit int) ([]WSConversationItem, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	var convs []ai.WSConversation
	if err := app.DB.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("updated_at DESC").
		Limit(limit).
		Find(&convs).Error; err != nil {
		return nil, fmt.Errorf("%w", err)
	}
	items := make([]WSConversationItem, 0, len(convs))
	for i := range convs {
		items = append(items, *wsConversationItem(&convs[i]))
	}
	return items, nil
}

// WSListMessages 会话消息(归属校验,seq 升序)。
func WSListMessages(ctx context.Context, userID, conversationID uint) ([]WSMessageItem, error) {
	if err := wsEnsureOwner(ctx, userID, conversationID); err != nil {
		return nil, err
	}
	var msgs []ai.WSMessage
	if err := app.DB.WithContext(ctx).
		Where("conversation_id = ?", conversationID).
		Order("seq ASC").
		Find(&msgs).Error; err != nil {
		return nil, fmt.Errorf("%w", err)
	}
	items := make([]WSMessageItem, 0, len(msgs))
	for i := range msgs {
		m := &msgs[i]
		items = append(items, WSMessageItem{
			ID:        m.ID,
			Seq:       m.Seq,
			Role:      m.Role,
			Content:   m.Content,
			Sources:   rawJSON(m.SourcesJSON),
			ToolTrace: rawJSON(m.ToolTraceJSON),
			Reasoning: m.Reasoning,
			Proposals: rawJSON(m.ProposalsJSON),
			Error:     m.Error,
			CreatedAt: m.CreatedAt,
		})
	}
	return items, nil
}

// WSDeleteConversation 软删会话(消息随 conversation_id 保留但不再可达)。
func WSDeleteConversation(ctx context.Context, userID, conversationID uint) error {
	res := app.DB.WithContext(ctx).
		Where("id = ? AND user_id = ?", conversationID, userID).
		Delete(&ai.WSConversation{})
	if res.Error != nil {
		return fmt.Errorf("%w", res.Error)
	}
	if res.RowsAffected == 0 {
		return errors.New("会话不存在或无权操作")
	}
	return nil
}

// SaveExchange chat 轮次自动落库:user 最后一条消息 + assistant 回复成对写入。
// conversationID<=0 直接跳过;任何失败仅日志(对话主链路不受影响)。
func SaveExchange(ctx context.Context, userID, conversationID uint, reqMessages []ChatMessage, resp AIChatResponse, chatErr error) {
	if conversationID == 0 {
		return
	}
	defer func() {
		// 落库属旁路,任何 panic 不能反噬对话主链路。
		if r := recover(); r != nil {
			xlogger.ErrorfCtx(ctx, "ai_ws SaveExchange panic: %v", r)
		}
	}()
	// 最后一条 user 消息即本轮提问。
	userText := ""
	for i := len(reqMessages) - 1; i >= 0; i-- {
		if reqMessages[i].Role == "user" {
			userText = reqMessages[i].Content
			break
		}
	}
	if err := wsEnsureOwner(ctx, userID, conversationID); err != nil {
		xlogger.ErrorfCtx(ctx, "ai_ws SaveExchange skip(归属校验失败): conv=%d user=%d err=%v", conversationID, userID, err)
		return
	}
	var seq int
	if err := app.DB.WithContext(ctx).Model(&ai.WSMessage{}).
		Where("conversation_id = ?", conversationID).
		Select("COALESCE(MAX(seq),0)").Scan(&seq).Error; err != nil {
		xlogger.ErrorfCtx(ctx, "ai_ws SaveExchange 查 seq 失败: conv=%d err=%v", conversationID, err)
		return
	}
	msgs := []ai.WSMessage{
		{ConversationID: conversationID, Seq: seq + 1, Role: "user", Content: userText},
	}
	asst := ai.WSMessage{ConversationID: conversationID, Seq: seq + 2, Role: "assistant", Content: resp.Reply}
	if chatErr != nil {
		e := truncateErr(chatErr.Error())
		asst.Error = &e
	} else {
		asst.SourcesJSON = marshalNullable(resp.Sources)
		asst.ToolTraceJSON = marshalNullable(resp.ToolTrace)
		asst.Reasoning = strPtr(resp.Reasoning)
		asst.ProposalsJSON = marshalNullable(resp.Proposals)
	}
	msgs = append(msgs, asst)
	if err := app.DB.WithContext(ctx).Create(&msgs).Error; err != nil {
		xlogger.ErrorfCtx(ctx, "ai_ws SaveExchange 落库失败: conv=%d err=%v", conversationID, err)
		return
	}
	// 冗余计数与标题(首条 user 消息截断)。
	updates := map[string]interface{}{"message_count": seq + 2}
	if userText != "" {
		var conv ai.WSConversation
		if err := app.DB.WithContext(ctx).Where("id = ?", conversationID).First(&conv).Error; err == nil && conv.Title == "" {
			t := userText
			if len([]rune(t)) > 60 {
				t = string([]rune(t)[:60]) + "…"
			}
			updates["title"] = t
		}
	}
	if err := app.DB.WithContext(ctx).Model(&ai.WSConversation{}).
		Where("id = ?", conversationID).Updates(updates).Error; err != nil {
		xlogger.ErrorfCtx(ctx, "ai_ws SaveExchange 更新计数失败: conv=%d err=%v", conversationID, err)
	}
}

// wsEnsureOwner 会话归属校验(软删视为不存在)。
func wsEnsureOwner(ctx context.Context, userID, conversationID uint) error {
	var count int64
	if err := app.DB.WithContext(ctx).Model(&ai.WSConversation{}).
		Where("id = ? AND user_id = ?", conversationID, userID).
		Count(&count).Error; err != nil {
		return fmt.Errorf("%w", err)
	}
	if count == 0 {
		return errors.New("会话不存在或无权操作")
	}
	return nil
}

func wsConversationItem(c *ai.WSConversation) *WSConversationItem {
	return &WSConversationItem{
		ID:           c.ID,
		Title:        c.Title,
		Source:       c.Source,
		MessageCount: c.MessageCount,
		CreatedAt:    c.CreatedAt,
		UpdatedAt:    c.UpdatedAt,
	}
}

// rawJSON 把库里的 JSON 文本列转成 RawMessage(nil 安全)。
func rawJSON(s *string) *json.RawMessage {
	if s == nil || *s == "" {
		return nil
	}
	v := json.RawMessage(*s)
	return &v
}

func marshalNullable(v interface{}) *string {
	if v == nil {
		return nil
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	s := string(b)
	return &s
}

func strPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func truncateErr(s string) string {
	if len(s) > 250 {
		// 按 rune 截断避免切出半截 UTF-8。
		return string([]rune(s)[:250])
	}
	return s
}
