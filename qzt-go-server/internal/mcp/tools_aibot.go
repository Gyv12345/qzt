package mcp

// tools_aibot.go AI 助手(aibot) MCP 只读工具:连接器状态/访客与线索统计/未知问题聚类。
// 仅只读——aibot 的配置(话术/凭证启停)与对话引擎不暴露给 MCP(AI 客户端不可改渠道凭证,
// 更不可在对话引擎挂业务工具:aibot 是匿名公开访客,无权限兜底,防诱导泄露)。
// 工具名前缀 aibot_ → toolset 过滤;perm_map.go 必须登记映射,否则非超管默认拒绝。

import (
	"context"
	"fmt"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"

	aibotsvc "qzt-go-server/internal/module/aibot/service"
	aibotrepo "qzt-go-server/internal/repository/aibot"
)

func registerAibotTools(s *server.MCPServer) {
	s.AddTool(
		mcp.NewTool("aibot_connector_list",
			mcp.WithDescription("获取 AI 助手渠道连接器列表(官网挂件/公众号/企微客服实例,凭证脱敏;含启用状态与最近收发时间)"),
			mcp.WithString("type", mcp.Description("按类型过滤:mp_sub订阅号/mp_svc服务号/wecom_kf企微客服;空=全部")),
		),
		handleAibotConnectorList,
	)

	s.AddTool(
		mcp.NewTool("aibot_visitor_stats",
			mcp.WithDescription("AI 助手访客统计:总量/各意向等级(A高意向/B培育/C低意向/D非目标)分布/留资数"),
		),
		handleAibotVisitorStats,
	)

	s.AddTool(
		mcp.NewTool("aibot_unknown_question_clusters",
			mcp.WithDescription("AI 助手未知问题聚类结果:机器人没答上的问题按主题归并(补文档/已有资料需优化/产品缺口),用于发现知识库缺口"),
		),
		handleAibotUnknownClusters,
	)
}

func handleAibotConnectorList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	list, err := aibotrepo.NewConnectorRepo().ListByType(ctx, req.GetString("type", ""))
	if err != nil {
		return resultError(fmt.Sprintf("查询连接器失败: %v", err))
	}
	out := make([]map[string]any, 0, len(list))
	for i := range list {
		c := &list[i]
		status := "not_configured"
		if c.Secret == "" {
			status = "not_configured"
		} else if c.Enabled != 1 {
			status = "disabled"
		} else if c.LastOKAt > 0 {
			status = "running"
		} else {
			status = "enabled"
		}
		out = append(out, map[string]any{
			"id": c.ID, "type": c.Type, "name": c.Name, "app_id": c.AppID,
			"enabled": c.Enabled == 1, "status": status,
			"last_ok_at": c.LastOKAt, "remark": c.Remark,
		})
	}
	return resultText(map[string]any{"list": out, "total": len(out)})
}

func handleAibotVisitorStats(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	repo := aibotrepo.NewVisitorRepo()
	list, total, err := repo.PageByFilter(ctx, 1, 1000, "", "", "")
	if err != nil {
		return resultError(fmt.Sprintf("查询访客失败: %v", err))
	}
	byIntent := map[string]int{}
	withContact := 0
	for _, v := range list {
		if v.Intent != "" {
			byIntent[v.Intent]++
		}
		if v.Contact != "" {
			withContact++
		}
	}
	return resultText(map[string]any{
		"total": total, "by_intent": byIntent, "with_contact": withContact,
	})
}

func handleAibotUnknownClusters(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	out, err := aibotsvc.NewUnknownService().GetClusters(ctx)
	if err != nil {
		return resultError(fmt.Sprintf("读取聚类失败: %v", err))
	}
	if out == nil {
		return resultText("尚未聚类(请在管理台触发一次聚类)")
	}
	return resultText(out)
}
