package service

// settings.go GEO 行为开关:存 sys_config(「参数配置」页可改),不再读配置文件。
// 原 config.geo 分节(2026-12-17 迁入);缺省值与迁移前 yaml 一致。

import (
	"context"

	"qzt-go-server/internal/pkg/setting"
)

const (
	// AutoPushKey 产稿后自动推送公众号草稿箱(群发仍在 mp 后台人工确认)。默认开。
	AutoPushKey = "geo.auto_push"
	// TopicAutoApproveKey AI 生成的选题是否免审批直接进产稿队列。默认关。
	TopicAutoApproveKey = "geo.topic_auto_approve"
)

// AutoPush 产稿后是否自动推送草稿箱。
func AutoPush(ctx context.Context) bool { return setting.Bool(ctx, AutoPushKey, true) }

// TopicAutoApprove AI 选题是否免审批。
func TopicAutoApprove(ctx context.Context) bool {
	return setting.Bool(ctx, TopicAutoApproveKey, false)
}
