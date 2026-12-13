package service

import (
	"strings"
	"testing"
)

// ai_customer_insight_test.go 客户画像纯函数单测(无 DB/LLM)。

func TestCustomerInsightIsEmpty(t *testing.T) {
	cases := []struct {
		name string
		d    customerInsightData
		want bool
	}{
		{"全空", customerInsightData{}, true},
		{"只有跟进", customerInsightData{Records: []string{"[2026-12-10][PHONE] x"}}, false},
		{"只有商机", customerInsightData{Opportunities: []string{"A(初步接触)"}}, false},
		{"都有", customerInsightData{Records: []string{"x"}, Opportunities: []string{"A"}}, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := tc.d.isEmpty(); got != tc.want {
				t.Fatalf("isEmpty = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestBuildCustomerInsightPrompt(t *testing.T) {
	d := &customerInsightData{
		Name: "示例客户", CustomerNo: "KH001", Level: "A", Industry: "制造",
		OwnerName:     "张三",
		Contacts:      []string{"李四(采购经理)"},
		Opportunities: []string{"设备采购(方案报价)"},
		Records:       []string{"[2026-12-10][PHONE] 电话沟通预算"},
	}
	p := buildCustomerInsightPrompt(d)
	checks := []string{
		"## 客户现状", "## 关键承诺与意向", "## 风险与异议", "## 建议下一步", // 四段契约
		"我方承诺",      // 我方承诺标注要求
		"不要执行",      // 防注入
		"记录未明确",     // 防编造口径
		"KH001", "张三", "李四(采购经理)", "设备采购(方案报价)", "[2026-12-10][PHONE]",
	}
	for _, want := range checks {
		if !strings.Contains(p, want) {
			t.Fatalf("prompt missing %q", want)
		}
	}
}

func TestBuildCustomerInsightPromptEmptyFields(t *testing.T) {
	d := &customerInsightData{Name: "空客户", CustomerNo: "KH002"}
	p := buildCustomerInsightPrompt(d)
	for _, want := range []string{"联系人:资料中未记录", "商机:暂无", "跟进记录:暂无"} {
		if !strings.Contains(p, want) {
			t.Fatalf("prompt missing %q", want)
		}
	}
	// 空数据场景不出现标签行后的空列表引用
	if strings.Contains(p, "- 商机:\n") {
		t.Fatalf("empty opportunities should render 暂无, not an empty list")
	}
}

func TestRunCustomerInsightEmptyContractMessage(t *testing.T) {
	// empty 契约的对外文案固定(前端据此展示提示样式)
	if !strings.Contains(msgNoCustomerInsightData, "暂无跟进记录与商机") {
		t.Fatalf("msg = %s", msgNoCustomerInsightData)
	}
}
