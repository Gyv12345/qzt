package mcp

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
	"github.com/shopspring/decimal"

	apisvc "qzt-go-server/internal/module/api/service"
	crmsvc "qzt-go-server/internal/module/crm/service"
)

// tools_other.go CRM 业务 tools(商机/合同/产品/联系人/回款/跟进/仪表盘)。

// oppStageNames 商机阶段中文对照(字典 OPPORTUNITY_STAGE)。
var oppStageNames = map[string]string{
	"PROSPECTING": "初步接触",
	"ANALYSIS":    "需求分析",
	"PROPOSAL":    "方案报价",
	"NEGOTIATION": "谈判",
	"WON":         "已成交",
	"LOST":        "已丢失",
}

// oppStageCN 阶段码 → 「中文(码)」;未知码原样返回。
func oppStageCN(stage string) string {
	if cn, ok := oppStageNames[stage]; ok {
		return cn + "(" + stage + ")"
	}
	return stage
}

func registerOpportunityTools(s *server.MCPServer) {
	// crm_opportunity_list — 商机列表
	s.AddTool(
		mcp.NewTool("crm_opportunity_list",
			mcp.WithDescription("查询CRM商机列表(支持关键词/阶段筛选;返回的 stage_name 为阶段中文名)"),
			mcp.WithString("keyword", mcp.Description("商机名称关键词")),
			mcp.WithString("stage", mcp.Description("阶段:PROSPECTING初步接触/ANALYSIS需求分析/PROPOSAL方案报价/NEGOTIATION谈判/WON已成交/LOST已丢失")),
			mcp.WithNumber("page", mcp.Description("页码(默认1)")),
			mcp.WithNumber("page_size", mcp.Description("每页条数(默认20)")),
		),
		handleOpportunityList,
	)

	// crm_contact_get — 联系人详情(编号检索闭环)
	s.AddTool(
		mcp.NewTool("crm_contact_get",
			mcp.WithDescription("查询联系人详情(id 与业务编号 no 至少传一个,按编号查传 no)"),
			mcp.WithNumber("id", mcp.Description("联系人ID(数字主键)")),
			mcp.WithString("no", mcp.Description("联系人编号(如 LXR20261211001);同时传入时优先按 no")),
		),
		handleContactGet,
	)

	// crm_opportunity_get — 商机详情
	s.AddTool(
		mcp.NewTool("crm_opportunity_get",
			mcp.WithDescription("查询商机详情(id 与业务编号 no 至少传一个,按编号查传 no)"),
			mcp.WithNumber("id", mcp.Description("商机ID(数字主键)")),
			mcp.WithString("no", mcp.Description("商机编号;同时传入时优先按 no")),
		),
		handleOpportunityGet,
	)
}

func handleContactGet(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := crmsvc.NewContactService()
	id, err := resolveEntityID(ctx, req, "联系人", func(ctx context.Context, no string) (uint, error) {
		c, err := svc.GetByNo(ctx, no)
		if err != nil {
			return 0, err
		}
		return c.ID, nil
	})
	if err != nil {
		return resultError(err.Error())
	}
	c, err := svc.GetByID(ctx, id)
	if err != nil {
		return resultError(fmt.Sprintf("查询联系人失败: %v", err))
	}
	return resultText(c)
}

func handleOpportunityList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newOpportunityService()
	keyword := req.GetString("keyword", "")
	stage := req.GetString("stage", "")
	page := int(req.GetFloat("page", 1))
	pageSize := int(req.GetFloat("page_size", 20))
	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 || pageSize > 100 {
		pageSize = 20
	}
	list, total, err := svc.List(ctx, page, pageSize, keyword, stage)
	if err != nil {
		return resultError(fmt.Sprintf("查询商机列表失败: %v", err))
	}
	return resultText(map[string]any{"list": oppInjectStageName(list), "total": total, "page": page, "size": pageSize})
}

// oppInjectStageName 商机列表注入 stage_name(中文阶段)——MCP 返回给人看,不回裸英文码。
// 用 JSON 往返转 map 后补字段,避免改 model。
func oppInjectStageName(list any) any {
	raw, err := json.Marshal(list)
	if err != nil {
		return list
	}
	var out []map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		return list
	}
	for i := range out {
		if st, ok := out[i]["stage"].(string); ok {
			out[i]["stage_name"] = oppStageCN(st)
		}
	}
	return out
}

func handleOpportunityGet(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newOpportunityService()
	id, err := resolveEntityID(ctx, req, "商机", func(ctx context.Context, no string) (uint, error) {
		o, err := svc.GetByNo(ctx, no)
		if err != nil {
			return 0, err
		}
		return o.ID, nil
	})
	if err != nil {
		return resultError(err.Error())
	}
	o, err := svc.GetByID(ctx, id)
	if err != nil {
		return resultError(fmt.Sprintf("查询商机失败: %v", err))
	}
	return resultText(oppInjectStageName([]any{*o}))
}

// ── Contract ──

func registerContractTools(s *server.MCPServer) {
	s.AddTool(
		mcp.NewTool("crm_contract_list",
			mcp.WithDescription("查询CRM合同列表(支持关键词/阶段筛选)"),
			mcp.WithString("keyword", mcp.Description("合同名称关键词")),
			mcp.WithString("stage", mcp.Description("阶段:DRAFT/EXECUTING/COMPLETED/TERMINATED")),
			mcp.WithNumber("page", mcp.Description("页码(默认1)")),
			mcp.WithNumber("page_size", mcp.Description("每页条数(默认20)")),
		),
		handleContractList,
	)

	s.AddTool(
		mcp.NewTool("crm_contract_get",
			mcp.WithDescription("查询合同详情(id 与业务编号 no 至少传一个,按编号查传 no)"),
			mcp.WithNumber("id", mcp.Description("合同ID(数字主键)")),
			mcp.WithString("no", mcp.Description("合同编号(如 HT20261210001);同时传入时优先按 no")),
		),
		handleContractGet,
	)

	s.AddTool(
		mcp.NewTool("crm_contract_payment_summary",
			mcp.WithDescription("查询合同回款汇总(总额/已回款/回款计划列表)"),
			mcp.WithNumber("contract_id", mcp.Required(), mcp.Description("合同ID")),
		),
		handleContractPaymentSummary,
	)
}

func handleContractList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newContractService()
	keyword := req.GetString("keyword", "")
	stage := req.GetString("stage", "")
	page := int(req.GetFloat("page", 1))
	pageSize := int(req.GetFloat("page_size", 20))
	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 || pageSize > 100 {
		pageSize = 20
	}
	list, total, err := svc.List(ctx, page, pageSize, keyword, stage)
	if err != nil {
		return resultError(fmt.Sprintf("查询合同列表失败: %v", err))
	}
	return resultText(map[string]any{"list": list, "total": total, "page": page, "size": pageSize})
}

func handleContractGet(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newContractService()
	id, err := resolveEntityID(ctx, req, "合同", func(ctx context.Context, no string) (uint, error) {
		c, err := svc.GetByNo(ctx, no)
		if err != nil {
			return 0, err
		}
		return c.ID, nil
	})
	if err != nil {
		return resultError(err.Error())
	}
	c, err := svc.GetByID(ctx, id)
	if err != nil {
		return resultError(fmt.Sprintf("查询合同失败: %v", err))
	}
	return resultText(c)
}

func handleContractPaymentSummary(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newPaymentService()
	contractID := uint(req.GetFloat("contract_id", 0))
	if contractID == 0 {
		return resultError("合同ID(contract_id)必填")
	}
	summary, err := svc.ContractSummary(ctx, contractID)
	if err != nil {
		return resultError(fmt.Sprintf("查询回款汇总失败: %v", err))
	}
	return resultText(summary)
}

// ── Product ──

func registerProductTools(s *server.MCPServer) {
	s.AddTool(
		mcp.NewTool("crm_product_list",
			mcp.WithDescription("查询CRM产品列表"),
			mcp.WithString("keyword", mcp.Description("产品名称关键词")),
			mcp.WithString("category", mcp.Description("产品分类")),
			mcp.WithNumber("page", mcp.Description("页码(默认1)")),
			mcp.WithNumber("page_size", mcp.Description("每页条数(默认20)")),
		),
		handleProductList,
	)

	s.AddTool(
		mcp.NewTool("crm_product_get",
			mcp.WithDescription("查询产品详情"),
			mcp.WithNumber("id", mcp.Required(), mcp.Description("产品ID")),
		),
		handleProductGet,
	)

	s.AddTool(
		mcp.NewTool("crm_product_create",
			mcp.WithDescription("创建产品(默认状态=上架,编号留空自动生成)"),
			mcp.WithString("name", mcp.Required(), mcp.Description("产品名称")),
			mcp.WithString("product_no", mcp.Description("产品编号(留空自动生成)")),
			mcp.WithString("category", mcp.Description("分类")),
			mcp.WithString("unit", mcp.Description("单位")),
			mcp.WithNumber("standard_price", mcp.Description("标准价")),
			mcp.WithNumber("cost_price", mcp.Description("成本价")),
			mcp.WithString("image_url", mcp.Description("图片URL")),
			mcp.WithString("description", mcp.Description("描述")),
		),
		handleProductCreate,
	)

	s.AddTool(
		mcp.NewTool("crm_product_update",
			mcp.WithDescription("更新产品信息(半增量:只传要修改的字段,未传字段保持原值)"),
			mcp.WithNumber("id", mcp.Required(), mcp.Description("产品ID")),
			mcp.WithString("name", mcp.Required(), mcp.Description("产品名称")),
			mcp.WithString("product_no", mcp.Description("产品编号(传了才改)")),
			mcp.WithString("category", mcp.Description("分类(传了才改)")),
			mcp.WithString("unit", mcp.Description("单位(传了才改)")),
			mcp.WithNumber("standard_price", mcp.Description("标准价(传了才改)")),
			mcp.WithNumber("cost_price", mcp.Description("成本价(传了才改)")),
			mcp.WithNumber("status", mcp.Description("状态:1上架 2下架(传了才改)")),
			mcp.WithString("image_url", mcp.Description("图片URL(传了才改)")),
			mcp.WithString("description", mcp.Description("描述(传了才改)")),
		),
		handleProductUpdate,
	)
}

func handleProductList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newProductService()
	keyword := req.GetString("keyword", "")
	category := req.GetString("category", "")
	page := int(req.GetFloat("page", 1))
	pageSize := int(req.GetFloat("page_size", 20))
	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 || pageSize > 100 {
		pageSize = 20
	}
	list, total, err := svc.List(ctx, page, pageSize, keyword, category)
	if err != nil {
		return resultError(fmt.Sprintf("查询产品列表失败: %v", err))
	}
	return resultText(map[string]any{"list": list, "total": total, "page": page, "size": pageSize})
}

func handleProductGet(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newProductService()
	id := uint(req.GetFloat("id", 0))
	if id == 0 {
		return resultError("产品ID(id)必填")
	}
	p, err := svc.GetByID(ctx, id)
	if err != nil {
		return resultError(fmt.Sprintf("查询产品失败: %v", err))
	}
	return resultText(p)
}

func handleProductCreate(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := crmsvc.NewProductService()
	name := req.GetString("name", "")
	if name == "" {
		return resultError("产品名称(name)必填")
	}
	createReq := &crmsvc.CreateProductRequest{
		Name:          name,
		ProductNo:     req.GetString("product_no", ""),
		Category:      req.GetString("category", ""),
		Unit:          req.GetString("unit", ""),
		StandardPrice: decimal.NewFromFloat(req.GetFloat("standard_price", 0)),
		CostPrice:     decimal.NewFromFloat(req.GetFloat("cost_price", 0)),
		ImageURL:      req.GetString("image_url", ""),
		Description:   req.GetString("description", ""),
	}
	p, err := svc.Create(ctx, createReq)
	if err != nil {
		return resultError(fmt.Sprintf("创建产品失败: %v", err))
	}
	return resultText(p)
}

func handleProductUpdate(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := crmsvc.NewProductService()
	id := uint(req.GetFloat("id", 0))
	name := req.GetString("name", "")
	if id == 0 || name == "" {
		return resultError("产品ID(id)和名称(name)必填")
	}
	// 半增量:仅客户端显式传入的参数才覆盖,省略即保持原值
	updateReq := &crmsvc.UpdateProductRequest{Name: name}
	if args := req.GetArguments(); args != nil {
		if v, ok := args["product_no"].(string); ok {
			updateReq.ProductNo = &v
		}
		if v, ok := args["category"].(string); ok {
			updateReq.Category = &v
		}
		if v, ok := args["unit"].(string); ok {
			updateReq.Unit = &v
		}
		if v, ok := args["standard_price"].(float64); ok {
			sp := decimal.NewFromFloat(v)
			updateReq.StandardPrice = &sp
		}
		if v, ok := args["cost_price"].(float64); ok {
			cp := decimal.NewFromFloat(v)
			updateReq.CostPrice = &cp
		}
		if v, ok := args["status"].(float64); ok {
			st := int8(v)
			updateReq.Status = &st
		}
		if v, ok := args["image_url"].(string); ok {
			updateReq.ImageURL = &v
		}
		if v, ok := args["description"].(string); ok {
			updateReq.Description = &v
		}
	}
	if err := svc.Update(ctx, id, updateReq); err != nil {
		return resultError(fmt.Sprintf("更新产品失败: %v", err))
	}
	return resultText(map[string]any{"message": "产品已更新", "id": id})
}

// ── Contact ──

func registerContactTools(s *server.MCPServer) {
	s.AddTool(
		mcp.NewTool("crm_contact_list",
			mcp.WithDescription("查询某客户的全部联系人"),
			mcp.WithNumber("customer_id", mcp.Required(), mcp.Description("客户ID")),
		),
		handleContactList,
	)

	s.AddTool(
		mcp.NewTool("crm_contact_create",
			mcp.WithDescription("为客户新增联系人"),
			mcp.WithNumber("customer_id", mcp.Required(), mcp.Description("客户ID")),
			mcp.WithString("name", mcp.Required(), mcp.Description("联系人姓名")),
			mcp.WithString("phone", mcp.Description("电话")),
			mcp.WithString("email", mcp.Description("邮箱")),
			mcp.WithString("position", mcp.Description("职位")),
			mcp.WithString("department", mcp.Description("部门")),
			mcp.WithNumber("is_key_decision_maker", mcp.Description("是否关键决策人:0否 1是")),
			mcp.WithString("remark", mcp.Description("备注")),
		),
		handleContactCreate,
	)

	s.AddTool(
		mcp.NewTool("crm_contact_update",
			mcp.WithDescription("更新联系人信息(只传要修改的字段;id 与业务编号 no 至少传一个,按编号直接传 no)"),
			mcp.WithNumber("id", mcp.Description("联系人ID(数字主键)")),
			mcp.WithString("no", mcp.Description("联系人编号(如 LXR20261211001);同时传入时优先按 no")),
			mcp.WithString("name", mcp.Required(), mcp.Description("联系人姓名")),
			mcp.WithString("phone", mcp.Description("电话")),
			mcp.WithString("email", mcp.Description("邮箱")),
			mcp.WithString("position", mcp.Description("职位")),
			mcp.WithString("department", mcp.Description("部门")),
			mcp.WithNumber("is_key_decision_maker", mcp.Description("是否关键决策人:0否 1是")),
			mcp.WithNumber("status", mcp.Description("状态:1启用 2停用")),
			mcp.WithString("remark", mcp.Description("备注")),
		),
		handleContactUpdate,
	)

	s.AddTool(
		mcp.NewTool("crm_contact_delete",
			mcp.WithDescription("删除联系人"),
			mcp.WithNumber("id", mcp.Required(), mcp.Description("联系人ID")),
		),
		handleContactDelete,
	)
}

func handleContactList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newContactService()
	customerID := uint(req.GetFloat("customer_id", 0))
	if customerID == 0 {
		return resultError("客户ID(customer_id)必填")
	}
	list, err := svc.ListByCustomer(ctx, customerID)
	if err != nil {
		return resultError(fmt.Sprintf("查询联系人失败: %v", err))
	}
	return resultText(list)
}

func handleContactCreate(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := crmsvc.NewContactService()
	customerID := uint(req.GetFloat("customer_id", 0))
	name := req.GetString("name", "")
	if customerID == 0 || name == "" {
		return resultError("客户ID(customer_id)和联系人姓名(name)必填")
	}
	createReq := &crmsvc.CreateContactRequest{
		CustomerID: customerID,
		Name:       name,
		Phone:      req.GetString("phone", ""),
		Email:      req.GetString("email", ""),
		Position:   req.GetString("position", ""),
		Department: req.GetString("department", ""),
		Remark:     req.GetString("remark", ""),
	}
	if args := req.GetArguments(); args != nil {
		if _, ok := args["is_key_decision_maker"]; ok {
			kdm := int8(req.GetFloat("is_key_decision_maker", 0))
			createReq.IsKeyDecisionMaker = &kdm
		}
	}
	if err := svc.Create(ctx, createReq); err != nil {
		return resultError(fmt.Sprintf("创建联系人失败: %v", err))
	}
	return resultText(map[string]any{"message": "联系人已创建", "customer_id": customerID, "name": name})
}

func handleContactUpdate(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := crmsvc.NewContactService()
	id, err := resolveEntityID(ctx, req, "联系人", func(ctx context.Context, no string) (uint, error) {
		c, err := svc.GetByNo(ctx, no)
		if err != nil {
			return 0, err
		}
		return c.ID, nil
	})
	if err != nil {
		return resultError(err.Error())
	}
	name := req.GetString("name", "")
	if name == "" {
		return resultError("姓名(name)必填")
	}
	updateReq := &crmsvc.UpdateContactRequest{Name: name}
	for _, f := range []string{"phone", "email", "position", "department", "remark"} {
		if v, ok := req.GetArguments()[f].(string); ok {
			s := v
			switch f {
			case "phone":
				updateReq.Phone = &s
			case "email":
				updateReq.Email = &s
			case "position":
				updateReq.Position = &s
			case "department":
				updateReq.Department = &s
			case "remark":
				updateReq.Remark = &s
			}
		}
	}
	if args := req.GetArguments(); args != nil {
		if _, ok := args["is_key_decision_maker"]; ok {
			kdm := int8(req.GetFloat("is_key_decision_maker", 0))
			updateReq.IsKeyDecisionMaker = &kdm
		}
		if _, ok := args["status"]; ok {
			st := int8(req.GetFloat("status", 0))
			updateReq.Status = &st
		}
	}
	if err := svc.Update(ctx, id, updateReq); err != nil {
		return resultError(fmt.Sprintf("更新联系人失败: %v", err))
	}
	return resultText(map[string]any{"message": "联系人已更新", "id": id})
}

func handleContactDelete(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := crmsvc.NewContactService()
	id := uint(req.GetFloat("id", 0))
	if id == 0 {
		return resultError("联系人ID(id)必填")
	}
	if err := svc.Delete(ctx, id); err != nil {
		return resultError(fmt.Sprintf("删除联系人失败: %v", err))
	}
	return resultText(map[string]any{"message": "联系人已删除", "id": id})
}

// ── Payment ──

func registerPaymentTools(s *server.MCPServer) {
	s.AddTool(
		mcp.NewTool("crm_payment_plan_list",
			mcp.WithDescription("查询合同回款计划列表"),
			mcp.WithNumber("contract_id", mcp.Required(), mcp.Description("合同ID")),
		),
		handlePaymentPlanList,
	)

	s.AddTool(
		mcp.NewTool("crm_payment_record_list",
			mcp.WithDescription("查询合同回款记录列表"),
			mcp.WithNumber("contract_id", mcp.Required(), mcp.Description("合同ID")),
		),
		handlePaymentRecordList,
	)
}

func handlePaymentPlanList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newPaymentService()
	contractID := uint(req.GetFloat("contract_id", 0))
	if contractID == 0 {
		return resultError("合同ID(contract_id)必填")
	}
	list, err := svc.ListPlansByContract(ctx, contractID)
	if err != nil {
		return resultError(fmt.Sprintf("查询回款计划失败: %v", err))
	}
	return resultText(list)
}

func handlePaymentRecordList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newPaymentService()
	contractID := uint(req.GetFloat("contract_id", 0))
	if contractID == 0 {
		return resultError("合同ID(contract_id)必填")
	}
	list, err := svc.ListRecordsByContract(ctx, contractID)
	if err != nil {
		return resultError(fmt.Sprintf("查询回款记录失败: %v", err))
	}
	return resultText(list)
}

// ── Followup ──

func registerFollowupTools(s *server.MCPServer) {
	s.AddTool(
		mcp.NewTool("crm_followup_list",
			mcp.WithDescription("查询跟进记录时间线(按客户/商机/合同/联系人)"),
			mcp.WithString("field", mcp.Required(), mcp.Description("关联字段:customer_id/opportunity_id/contract_id/contact_id")),
			mcp.WithNumber("value", mcp.Required(), mcp.Description("关联ID")),
		),
		handleFollowupList,
	)
}

func handleFollowupList(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := newFollowupService()
	field := req.GetString("field", "")
	value := uint(req.GetFloat("value", 0))
	if field == "" || value == 0 {
		return resultError("field 和 value 必填")
	}
	list, err := svc.Timeline(ctx, field, value)
	if err != nil {
		return resultError(fmt.Sprintf("查询跟进记录失败: %v", err))
	}
	return resultText(list)
}

// ── Dashboard ──

func registerDashboardTools(s *server.MCPServer) {
	s.AddTool(
		mcp.NewTool("dashboard_overview",
			mcp.WithDescription("查询工作台核心指标(客户/商机/合同/回款/待审批等汇总数据)"),
		),
		handleDashboardOverview,
	)

	s.AddTool(
		mcp.NewTool("dashboard_opportunity_funnel",
			mcp.WithDescription("查询商机漏斗(各阶段数量与金额)"),
		),
		handleDashboardFunnel,
	)

	s.AddTool(
		mcp.NewTool("dashboard_sales_trend",
			mcp.WithDescription("查询近N天回款趋势"),
			mcp.WithNumber("days", mcp.Description("天数(默认30)")),
		),
		handleDashboardTrend,
	)
}

func handleDashboardOverview(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := apisvc.NewDashboardService()
	userID := userIDFromContext(ctx)
	data, err := svc.Overview(ctx, userID)
	if err != nil {
		return resultError(fmt.Sprintf("查询概览失败: %v", err))
	}
	return resultText(data)
}

func handleDashboardFunnel(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := apisvc.NewDashboardService()
	data, err := svc.OpportunityFunnel(ctx)
	if err != nil {
		return resultError(fmt.Sprintf("查询漏斗失败: %v", err))
	}
	return resultText(data)
}

func handleDashboardTrend(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	svc := apisvc.NewDashboardService()
	days := int(req.GetFloat("days", 30))
	if days <= 0 {
		days = 30
	}
	data, err := svc.SalesTrend(ctx, days)
	if err != nil {
		return resultError(fmt.Sprintf("查询趋势失败: %v", err))
	}
	return resultText(data)
}
