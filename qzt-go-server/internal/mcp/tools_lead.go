package mcp

import (
	"context"
	"fmt"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"

	crmsvc "qzt-go-server/internal/module/crm/service"
)

// tools_lead.go CRM 线索相关 MCP tools。

func newLeadService() *crmsvc.LeadService {
	return crmsvc.NewLeadService()
}

func registerLeadTools(s *server.MCPServer) {
	// crm_lead_list — 查询线索列表
	s.AddTool(
		mcp.NewTool("crm_lead_list",
			mcp.WithDescription("查询CRM线索列表(支持分页、关键词和条件筛选)"),
			mcp.WithString("keyword", mcp.Description("线索名称或编号关键词(编号如 XS2026120800001,名称与编号任一命中)")),
			mcp.WithString("level", mcp.Description("级别(A/B/C)")),
			mcp.WithString("source", mcp.Description("来源")),
			mcp.WithString("status", mcp.Description("状态(1新建/2跟进中/3已转化/4无效)")),
			mcp.WithString("industry", mcp.Description("行业")),
			mcp.WithNumber("page", mcp.Description("页码(默认1)")),
			mcp.WithNumber("page_size", mcp.Description("每页条数(默认20)")),
		),
		handleLeadList,
	)

	// crm_lead_get — 查询线索详情
	s.AddTool(
		mcp.NewTool("crm_lead_get",
			mcp.WithDescription("查询CRM线索详情(id 与 no 至少传一个;按编号查传 no)"),
			mcp.WithNumber("id", mcp.Description("线索ID(数字主键)")),
			mcp.WithString("no", mcp.Description("线索编号(如 XS2026120800001);同时传入时优先按 no 查")),
		),
		handleLeadGet,
	)

	// crm_lead_create — 创建线索
	s.AddTool(
		mcp.NewTool("crm_lead_create",
			mcp.WithDescription("创建CRM线索"),
			mcp.WithString("name", mcp.Required(), mcp.Description("线索名称")),
			mcp.WithString("contact_name", mcp.Description("联系人姓名")),
			mcp.WithString("phone", mcp.Description("电话")),
			mcp.WithString("email", mcp.Description("邮箱")),
			mcp.WithString("company", mcp.Description("公司")),
			mcp.WithString("level", mcp.Description("级别(A/B/C)")),
			mcp.WithString("source", mcp.Description("来源")),
			mcp.WithString("industry", mcp.Description("行业")),
		),
		handleLeadCreate,
	)

	// crm_lead_update — 更新线索
	s.AddTool(
		mcp.NewTool("crm_lead_update",
			mcp.WithDescription("更新CRM线索信息(仅传入的字段被修改,未传字段保留原值;id 与业务编号 no 至少传一个,按编号直接传 no)"),
			mcp.WithNumber("id", mcp.Description("线索ID(数字主键)")),
			mcp.WithString("no", mcp.Description("线索编号(如 XS2026120800001);同时传入时优先按 no")),
			mcp.WithString("name", mcp.Description("线索名称")),
			mcp.WithString("contact_name", mcp.Description("联系人姓名")),
			mcp.WithString("phone", mcp.Description("电话")),
			mcp.WithString("email", mcp.Description("邮箱")),
			mcp.WithString("company", mcp.Description("公司")),
			mcp.WithString("level", mcp.Description("级别(A/B/C)")),
			mcp.WithString("source", mcp.Description("来源")),
			mcp.WithString("industry", mcp.Description("行业")),
			mcp.WithString("status", mcp.Description("状态(1新建/2跟进中/3已转化/4无效)")),
			mcp.WithString("remark", mcp.Description("备注")),
		),
		handleLeadUpdate,
	)

	// crm_lead_convert — 线索转化为客户
	s.AddTool(
		mcp.NewTool("crm_lead_convert",
			mcp.WithDescription("将CRM线索转化为客户"),
			mcp.WithNumber("id", mcp.Required(), mcp.Description("线索ID")),
		),
		handleLeadConvert,
	)
}

// ── handlers ──

func handleLeadList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newLeadService()
	keyword := req.GetString("keyword", "")
	level := req.GetString("level", "")
	source := req.GetString("source", "")
	status := req.GetString("status", "")
	industry := req.GetString("industry", "")
	page := int(req.GetFloat("page", 1))
	pageSize := int(req.GetFloat("page_size", 20))
	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 || pageSize > 100 {
		pageSize = 20
	}

	list, total, err := svc.List(ctx, page, pageSize, keyword, level, source, status, industry, "", "", 0)
	if err != nil {
		return resultError(fmt.Sprintf("查询线索列表失败: %v", err))
	}
	return resultText(map[string]any{
		"list":  list,
		"total": total,
		"page":  page,
		"size":  pageSize,
	})
}

func handleLeadGet(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newLeadService()
	id := uint(req.GetFloat("id", 0))
	no := req.GetString("no", "")
	// no 优先:编号是用户对话里的自然引用形态(XS 前缀),数字 id 一般由 AI 从列表结果间接获得。
	if no != "" {
		lead, fields, err := svc.GetByNo(ctx, no)
		if err != nil {
			return resultError(fmt.Sprintf("查询线索失败: %v", err))
		}
		return resultText(map[string]any{"lead": lead, "fields": fields})
	}
	if id == 0 {
		return resultError("线索ID(id)与编号(no)至少传一个")
	}
	lead, fields, err := svc.GetByID(ctx, id)
	if err != nil {
		return resultError(fmt.Sprintf("查询线索失败: %v", err))
	}
	return resultText(map[string]any{"lead": lead, "fields": fields})
}

func handleLeadCreate(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newLeadService()
	leadReq := &crmsvc.CreateLeadRequest{
		Name:        req.GetString("name", ""),
		ContactName: req.GetString("contact_name", ""),
		Phone:       req.GetString("phone", ""),
		Email:       req.GetString("email", ""),
		Company:     req.GetString("company", ""),
		Level:       req.GetString("level", ""),
		Source:      req.GetString("source", ""),
		Industry:    req.GetString("industry", ""),
	}
	if leadReq.Name == "" {
		return resultError("线索名称(name)必填")
	}
	userID := getUserIDFromCtx(ctx)
	lead, err := svc.Create(ctx, leadReq, userID)
	if err != nil {
		return resultError(fmt.Sprintf("创建线索失败: %v", err))
	}
	return resultText(map[string]any{
		"message": "线索创建成功",
		"id":      lead.ID,
		"lead_no": lead.LeadNo,
	})
}

func handleLeadUpdate(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newLeadService()
	id, err := resolveEntityID(ctx, req, "线索", func(ctx context.Context, no string) (uint, error) {
		lead, _, err := svc.GetByNo(ctx, no)
		if err != nil {
			return 0, err
		}
		return lead.ID, nil
	})
	if err != nil {
		return resultError(err.Error())
	}
	statusStr := req.GetString("status", "")
	var statusPtr *int8
	if statusStr != "" {
		var s int8
		fmt.Sscanf(statusStr, "%d", &s)
		statusPtr = &s
	}
	// name 未传时回填现有线索名,避免局部更新把名称清空
	name := req.GetString("name", "")
	if name == "" {
		existing, _, err := svc.GetByID(ctx, id)
		if err != nil {
			return resultError(fmt.Sprintf("线索不存在: %v", err))
		}
		name = existing.Name
	}
	leadReq := &crmsvc.UpdateLeadRequest{
		Name:     name,
		Status:   statusPtr,
	}
	if argPresent(req, "contact_name") {
		v := req.GetString("contact_name", "")
		leadReq.ContactName = &v
	}
	if argPresent(req, "phone") {
		v := req.GetString("phone", "")
		leadReq.Phone = &v
	}
	if argPresent(req, "email") {
		v := req.GetString("email", "")
		leadReq.Email = &v
	}
	if argPresent(req, "company") {
		v := req.GetString("company", "")
		leadReq.Company = &v
	}
	if argPresent(req, "level") {
		v := req.GetString("level", "")
		leadReq.Level = &v
	}
	if argPresent(req, "source") {
		v := req.GetString("source", "")
		leadReq.Source = &v
	}
	if argPresent(req, "industry") {
		v := req.GetString("industry", "")
		leadReq.Industry = &v
	}
	if argPresent(req, "remark") {
		v := req.GetString("remark", "")
		leadReq.Remark = &v
	}
	userID := getUserIDFromCtx(ctx)
	if err := svc.Update(ctx, id, leadReq, userID); err != nil {
		return resultError(fmt.Sprintf("更新线索失败: %v", err))
	}
	return resultText(map[string]any{"message": "线索更新成功"})
}

func handleLeadConvert(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newLeadService()
	id := uint(req.GetFloat("id", 0))
	if id == 0 {
		return resultError("线索ID(id)必填")
	}
	userID := getUserIDFromCtx(ctx)
	customer, err := svc.Convert(ctx, id, userID)
	if err != nil {
		return resultError(fmt.Sprintf("线索转化失败: %v", err))
	}
	return resultText(map[string]any{
		"message":       "线索已转化为客户",
		"customer_id":   customer.ID,
		"customer_name": customer.Name,
	})
}

// getUserIDFromCtx 从 MCP 上下文获取操作人ID(复用 system 工具的 helper)。
// getUserIDFromCtx 从 request context 取 API Key 绑定用户ID(mcpAuthMiddleware 注入)。
func getUserIDFromCtx(ctx context.Context) uint {
	if v, ok := ctx.Value(mcpUserIDKey).(uint); ok {
		return v
	}
	return 0
}
