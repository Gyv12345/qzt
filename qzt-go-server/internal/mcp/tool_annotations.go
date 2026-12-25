package mcp

// tool_annotations.go B5:MCP tool annotations 统一注入(2026-12-22)。
//
// 340+ 工具散在 40+ 文件里逐个声明 annotations 不现实,这里在 buildServer()
// 注册完成后按工具名规则统一推导 readOnlyHint/destructiveHint 并覆盖回注册表。
// 规则与 dsh-xingjian-crm 插件侧 capability-policy.js 同款对齐——客户端(如 DSH
// 工作台插件)可据此自动完成只读/写/高风险分级,不必依赖名称启发式。
// 注:annotations 只是 hint,真正的权限闸门仍是 perm_map+Casbin(perm_check.go)。

import (
	"strings"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

// 明确只读的精确名(与插件 READ_ONLY_EXACT 同款)。
var annoReadOnlyExact = map[string]bool{
	"calendar": true,
	"crm_dedup": true,
	"aibot_unknown_question_clusters": true,
	"file_sign":                       true,
	"file_upload_sts":                 true,
}

// 读取类词段(与插件 READ_WORDS 同款)。
var annoReadWords = map[string]bool{
	"list": true, "get": true, "search": true, "tree": true,
	"versions": true, "variables": true, "published": true,
	"inbox": true, "outbox": true, "feed": true,
}

// 读取类后缀(与插件 READ_ENDINGS 同款)。
var annoReadEndings = []string{
	"_summary", "_stats", "_count", "_distribution", "_funnel", "_trend",
	"_ranking", "_balance_sheet", "_income_statement", "_usage", "_movements",
}

// 高风险前缀(与插件 HIGH_RISK_PREFIX 同款)。
var annoHighRiskPrefix = []string{
	"approval_", "finance_", "psi_", "system_", "wecom_config_",
	"enterprise_job_", "hrm_payroll_", "hrm_employee_", "hrm_department_",
	"hrm_position_",
}

// 高风险模式(与插件 HIGH_RISK_PATTERNS 同款)。
var annoHighRiskPatterns = []string{
	"delete", "remove", "approve", "reject", "revoke", "push",
	"mark_paid", "mark_repaid", "stock_in", "stock_out",
	"voucher_confirm", "receivable_settle", "hrm_performance_review",
	"site_config_update",
}

// annoIsReadOnly 判断工具 raw 名是否只读(不含 mcp__xingjian__ 前缀)。
func annoIsReadOnly(raw string) bool {
	if annoReadOnlyExact[raw] {
		return true
	}
	if strings.HasPrefix(raw, "dashboard_") {
		return true
	}
	for _, part := range strings.Split(raw, "_") {
		if annoReadWords[part] {
			return true
		}
	}
	for _, ending := range annoReadEndings {
		if strings.HasSuffix(raw, ending) {
			return true
		}
	}
	return false
}

// annoIsDestructive 判断是否高风险写(在已排除只读之后调用;与插件同款)。
func annoIsDestructive(raw string) bool {
	for _, prefix := range annoHighRiskPrefix {
		if strings.HasPrefix(raw, prefix) {
			return true
		}
	}
	for _, pattern := range annoHighRiskPatterns {
		if raw == pattern || strings.Contains(raw, "_"+pattern+"_") ||
			strings.HasPrefix(raw, pattern+"_") || strings.HasSuffix(raw, "_"+pattern) {
			return true
		}
	}
	return false
}

// annotateAllTools 按名称规则给全部已注册工具补 annotations(同名覆盖注册)。
// 在 buildServer() 所有 registerXxxTools 之后调用一次。
func annotateAllTools(s *server.MCPServer) {
	const prefix = "mcp__xingjian__"
	for name, st := range s.ListTools() {
		if st == nil {
			continue
		}
		tool := st.Tool
		if tool.Annotations.ReadOnlyHint != nil {
			continue // 工具显式声明过的不覆盖
		}
		raw := strings.TrimPrefix(name, prefix)
		readOnly := annoIsReadOnly(raw)
		tool.Annotations = mcp.ToolAnnotation{
			ReadOnlyHint:   boolPtr(readOnly),
			DestructiveHint: boolPtr(!readOnly && annoIsDestructive(raw)),
		}
		s.AddTool(tool, st.Handler)
	}
}

func boolPtr(v bool) *bool { return &v }
