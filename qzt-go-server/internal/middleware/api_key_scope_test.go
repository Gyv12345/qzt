package middleware

// api_key_scope_test.go API Key 工具集 → REST 访问范围约束纯函数测试(审计 X-02)。

import "testing"

func TestAPIKeyAllowRESTPath(t *testing.T) {
	// 空 toolsets(不限制)→ 全放行,行为不变
	for _, p := range []string{"/crm/customers", "/system/users", "/api/ai/chat", "/open/v1/events"} {
		if !apiKeyAllowRESTPath("", p) {
			t.Errorf("空 toolsets 应放行 %s", p)
		}
		if !apiKeyAllowRESTPath("  ", p) {
			t.Errorf("空白 toolsets 应放行 %s", p)
		}
	}

	// crm 受限 Key:仅 /crm/*(含边界),其余模块拒绝
	for _, p := range []string{"/crm/customers", "/crm/customers/7", "/crm/leads"} {
		if !apiKeyAllowRESTPath("crm", p) {
			t.Errorf("crm 受限 Key 应放行 %s", p)
		}
	}
	for _, p := range []string{"/system/users", "/crmx/a", "/crm2/a", "/api/dashboard/overview", "/oa/notices"} {
		if apiKeyAllowRESTPath("crm", p) {
			t.Errorf("crm 受限 Key 不应放行 %s", p)
		}
	}

	// 模型代理对所有受限 Key 放行(DSH 工作台同 Key 双用途)
	for _, p := range []string{"/open/v1/ai/models", "/open/v1/ai/chat/completions", "/open/v1/ai"} {
		if !apiKeyAllowRESTPath("crm", p) {
			t.Errorf("受限 Key 应放行模型代理 %s", p)
		}
	}
	// 但 /open/v1 其它开放接口不受此豁免
	if apiKeyAllowRESTPath("crm", "/open/v1/events") {
		t.Error("受限 Key 不应放行 /open/v1/events")
	}

	// 多工具集并集
	for _, p := range []string{"/oa/notices", "/kb/documents/1", "/api/file/sign", "/api/dashboard/sales-trend", "/system/site-config"} {
		if !apiKeyAllowRESTPath("oa,kb,common,dashboard,system", p) {
			t.Errorf("多工具集并集应放行 %s", p)
		}
	}
	if apiKeyAllowRESTPath("oa,kb", "/finance/vouchers") {
		t.Error("oa,kb 不应放行 finance")
	}

	// 未知/历史工具集值:未知 key 不放行,但同 Key 里的有效 key 仍生效
	if apiKeyAllowRESTPath("workflow", "/crm/customers") {
		t.Error("仅含已退役/未知 key 的 toolsets 应全部拒绝")
	}
	if !apiKeyAllowRESTPath("marketing,crm", "/crm/customers") {
		t.Error("含有效 key 的存量 toolsets(marketing,crm)应放行 /crm")
	}
	if !apiKeyAllowRESTPath("marketing", "/marketing/pool") {
		t.Error("marketing 历史键应映射到 /marketing 前缀")
	}

	// 前缀边界:/api/file 只匹配 /api/file 与 /api/file/*,不匹配 /api/filed
	if apiKeyAllowRESTPath("common", "/api/filed") {
		t.Error("前缀匹配必须有路径边界")
	}
	if !apiKeyAllowRESTPath("common", "/api/upload/sts") {
		t.Error("common 应覆盖 /api/upload/*(STS)")
	}
}
