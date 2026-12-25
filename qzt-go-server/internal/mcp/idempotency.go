package mcp

// idempotency.go B3:MCP 写工具防重窗口(2026-12-22)。
//
// DSH 插件等 MCP 客户端按 callId 在会话内去重,但跨会话/网络重发仍可能重复执行写操作
// (行简写接口暂无 Idempotency-Key 支持)。这里在 MCP 层给写工具加 60 秒防重窗口:
// 同一用户 + 同一工具 + 相同参数的写调用,窗口内第二次直接拒绝,防止双击/重试造成重复写入。
// 语义是「防重窗口」而非严格幂等(不重放缓存结果):用户看到明确报错即知是重复调用。
// Redis 不可用时降级放行(防重是增益不是门槛,不能反过来挡住正常写)。

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"time"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"

	"qzt-go-server/internal/app"
)

// mcpIdempotencyWindow 写工具防重窗口时长。
const mcpIdempotencyWindow = 60

// mcpIdempotencyMiddleware 写工具防重中间件。
// 挂载顺序:buildServer() 里排在 mcpPermissionMiddleware() 之后注册(链上更内层)——
// 无权调用先被 perm 层拒绝,不消耗防重键。
func mcpIdempotencyMiddleware() server.ToolHandlerMiddleware {
	return func(next server.ToolHandlerFunc) server.ToolHandlerFunc {
		return func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
			toolName := req.Params.Name
			if !IsWriteToolName(toolName) {
				return next(ctx, req) // 只读/未收录(未收录在 perm 层已拒)不设防
			}
			userID, _ := ctx.Value(mcpUserIDKey).(uint)
			if userID == 0 || app.Redis == nil {
				return next(ctx, req) // 无身份或 Redis 缺位时降级放行
			}
			key, err := idempotencyKey(userID, toolName, req)
			if err == nil {
				ok, err := app.Redis.SetNX(ctx, key, 1, mcpIdempotencyWindow*time.Second).Result()
				if err == nil && !ok {
					return mcp.NewToolResultError(fmt.Sprintf(
						"相同参数的写操作 %s 刚执行过(%d 秒防重窗口内),已拒绝本次重复调用;若确需重复执行,请修改参数后重试或稍后再试",
						toolName, mcpIdempotencyWindow)), nil
				}
			}
			return next(ctx, req)
		}
	}
}

// idempotencyKey 防重键:sha256(userID|tool|canonicalArgs)。
// Go 的 json.Marshal 对 map key 排序输出,天然 canonical。
func idempotencyKey(userID uint, toolName string, req mcp.CallToolRequest) (string, error) {
	argsJSON, err := json.Marshal(req.GetArguments())
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256([]byte(fmt.Sprintf("%d|%s|%s", userID, toolName, argsJSON)))
	return "mcp:idem:" + hex.EncodeToString(sum[:]), nil
}
