package ai

// ws.go AI Workspace 会话/消息两表模型(P2a,docs/sql/ai_ws_conversation.sql)。
// Cowork 桌面端会话服务端持久化:跨设备续聊、留存策略(P4)与审计回溯的地基。
// 命名 ai_ws_(workspace)与 ai_agent/ai_skill 区分。

import "time"

// WSConversation 会话(仅归属人可见)。
type WSConversation struct {
	ID           uint       `gorm:"primaryKey;column:id" json:"id"`
	UserID       uint       `gorm:"column:user_id;index" json:"user_id"`
	Title        string     `gorm:"column:title" json:"title"`
	Source       string     `gorm:"column:source" json:"source"`
	Status       string     `gorm:"column:status" json:"status"`
	MessageCount int        `gorm:"column:message_count" json:"message_count"`
	CreatedAt    time.Time  `gorm:"column:created_at" json:"created_at"`
	UpdatedAt    time.Time  `gorm:"column:updated_at" json:"updated_at"`
	DeletedAt    *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

func (WSConversation) TableName() string { return "ai_ws_conversation" }

// WSMessage 消息(会话内 seq 从 1 递增,UNIQUE conversation_id+seq)。
type WSMessage struct {
	ID             uint       `gorm:"primaryKey;column:id" json:"id"`
	ConversationID uint       `gorm:"column:conversation_id;uniqueIndex:uk_ai_ws_msg_conv_seq" json:"conversation_id"`
	Seq            int        `gorm:"column:seq;uniqueIndex:uk_ai_ws_msg_conv_seq" json:"seq"`
	Role           string     `gorm:"column:role" json:"role"`
	Content        string     `gorm:"column:content" json:"content"`
	SourcesJSON    *string    `gorm:"column:sources_json" json:"sources_json"`
	ToolTraceJSON  *string    `gorm:"column:tool_trace_json" json:"tool_trace_json"`
	Reasoning      *string    `gorm:"column:reasoning" json:"reasoning"`
	ProposalsJSON  *string    `gorm:"column:proposals_json" json:"proposals_json"`
	Error          *string    `gorm:"column:error" json:"error"`
	CreatedAt      time.Time  `gorm:"column:created_at" json:"created_at"`
	UpdatedAt      time.Time  `gorm:"column:updated_at" json:"updated_at"`
	DeletedAt      *time.Time `gorm:"column:deleted_at" json:"deleted_at"`
}

func (WSMessage) TableName() string { return "ai_ws_message" }
