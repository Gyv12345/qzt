package middleware

// api_key_scope.go API Key 的 REST 访问范围约束(安全审计 X-02)。
//
// sys_api_key.toolsets 原本只在 MCP 层按工具名前缀过滤工具列表;但同一把
// qzt_ Key 经 Auth 中间件也能直接调 REST API——不约束的话,管理员给外部
// AI 工具签的「仅 crm」受限 Key 仍能调全站 REST,工具集作用域形同虚设。
//
// 这里把工具集(key)映射到 REST 模块路径前缀:
//   - toolsets 为空(不限制)→ 行为完全不变(全量放行);
//   - toolsets 非空 → 仅允许命中映射前缀的 REST 路径;
//   - 模型代理 /open/v1/ai/* 对所有有效 Key 放行(DSH 工作台等用同一把
//     Key 既调 MCP 又走模型路由,且成本闸门相同)。
//
// 映射键与 internal/mcp/toolsets.go 的 toolsetCatalog 对齐(两侧都改了要同步);
// 另保留已退役模块 marketing 的历史键以兼容存量 Key。

import "strings"

// toolsetRESTPrefixes 工具集 key → REST 路径前缀(模块挂载前缀)。
var toolsetRESTPrefixes = map[string][]string{
	"crm":        {"/crm"},
	"aibot":      {"/aibot"},
	"oa":         {"/oa"},
	"hrm":        {"/hrm"},
	"psi":        {"/psi"},
	"finance":    {"/finance"},
	"approval":   {"/approval"},
	"project":    {"/project"},
	"kb":         {"/kb"},
	"cloud":      {"/cloud"},
	"cms":        {"/cms"},
	"dashboard":  {"/api/dashboard"},
	"system":     {"/system"},
	"enterprise": {"/enterprise"},
	"common":     {"/api/attachments", "/api/file", "/api/calendar", "/api/upload"},
	// 存量 Key(toolsets 里有已退役模块的历史值)兼容。
	"marketing": {"/marketing"},
}

// parseToolsetKeys 逗号分隔值 → 去空白/去重的 key 列表。
func parseToolsetKeys(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	seen := make(map[string]bool)
	out := make([]string, 0, 4)
	for _, p := range strings.Split(raw, ",") {
		p = strings.TrimSpace(p)
		if p != "" && !seen[p] {
			seen[p] = true
			out = append(out, p)
		}
	}
	return out
}

// apiKeyAllowRESTPath 判断持该 API Key(按 toolsets 存储值)的请求路径是否被允许。
// 空 toolsets=不限(全放行);非空=仅命中映射前缀 + 模型代理 /open/v1/ai。
func apiKeyAllowRESTPath(toolsets, path string) bool {
	sets := parseToolsetKeys(toolsets)
	if len(sets) == 0 {
		return true
	}
	// 模型代理:所有有效 Key 可用(与 DSH 工作台等同一把 Key 的双用途对齐)。
	if path == "/open/v1/ai" || strings.HasPrefix(path, "/open/v1/ai/") {
		return true
	}
	for _, k := range sets {
		for _, prefix := range toolsetRESTPrefixes[k] {
			if path == prefix || strings.HasPrefix(path, prefix+"/") {
				return true
			}
		}
	}
	return false
}
