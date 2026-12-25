package mcp

// tool_annotations_test.go B5 annotations 规则测试:与插件侧 capability-policy.js 对齐。

import "testing"

func TestAnnoIsReadOnly(t *testing.T) {
	readCases := []string{
		"crm_customer_list", "crm_customer_get", "dashboard_overview",
		"crm_contract_payment_summary", "crm_contract_template_variables",
		"oa_message_inbox", "oa_message_outbox", "oa_message_unread_count",
		"oa_notice_feed", "oa_notice_published", "hrm_attendance_summary",
		"hrm_department_tree", "kb_rag_search", "kb_document_versions",
		"system_role_get_apis", "calendar", "crm_dedup",
		"aibot_unknown_question_clusters", "aibot_visitor_stats",
		"psi_stock_movements", "finance_balance_sheet", "finance_income_statement",
		"cloud_usage", "file_sign", "file_upload_sts",
	}
	for _, raw := range readCases {
		if !annoIsReadOnly(raw) {
			t.Errorf("%s 应判定为只读", raw)
		}
	}
	writeCases := []string{
		"crm_customer_create", "crm_opportunity_change_stage",
		"crm_followup_record_create", "crm_lead_convert", "crm_customer_transfer",
		"oa_work_log_create", "hrm_leave_create", "approval_approve",
	}
	for _, raw := range writeCases {
		if annoIsReadOnly(raw) {
			t.Errorf("%s 不应判定为只读", raw)
		}
	}
}

func TestAnnoIsDestructive(t *testing.T) {
	highCases := []string{
		"approval_approve", "approval_flow_save_design", "finance_voucher_confirm",
		"psi_sales_order_stock_out", "system_role_assign_apis", "system_user_delete",
		"hrm_payroll_mark_paid", "hrm_employee_create", "oa_expense_mark_paid",
		"hrm_leave_approve", "hrm_performance_review", "site_config_update",
		"enterprise_job_create", "wecom_config_update", "hrm_department_create",
		"crm_customer_delete", "psi_purchase_order_stock_in", "finance_receivable_settle",
	}
	for _, raw := range highCases {
		if !annoIsDestructive(raw) {
			t.Errorf("%s 应判定为高风险(destructive)", raw)
		}
	}
	normalCases := []string{
		"crm_customer_create", "crm_opportunity_change_stage",
		"crm_followup_record_create", "crm_ticket_change_status",
		"oa_work_log_create", "hrm_leave_create", "cms_article_create",
	}
	for _, raw := range normalCases {
		if annoIsDestructive(raw) {
			t.Errorf("%s 不应判定为高风险(普通写)", raw)
		}
	}
	// 只读永不 destructive
	if annoIsDestructive("crm_customer_list") {
		t.Error("只读工具不应判定为 destructive")
	}
}
