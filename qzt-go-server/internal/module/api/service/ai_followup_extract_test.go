package service

import (
	"strings"
	"testing"

	crmmodel "qzt-go-server/internal/model/crm"
)

// ai_followup_extract_test.go 跟进结构化纯函数单测(照 design_validate_test.go 风格,无 DB/LLM)。

func TestParseFollowupExtractSuccess(t *testing.T) {
	content := `{"suggested_type":"PHONE","summary":"与客户张经理通话,讨论了报价细节。","commitments":["客户承诺周五前回传预算","我方承诺下周提供样机"],"risks":["客户提到竞品报价低 10%"],"next_opportunities":["下周二安排样机演示","拉技术同事进群"]}`
	out, err := parseFollowupExtract(content)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if out.SuggestedType != "PHONE" {
		t.Fatalf("type = %s, want PHONE", out.SuggestedType)
	}
	if !strings.Contains(out.Summary, "张经理") {
		t.Fatalf("summary = %s", out.Summary)
	}
	if len(out.Signals.Commitments) != 2 || len(out.Signals.Risks) != 1 || len(out.Signals.NextOpportunities) != 2 {
		t.Fatalf("signals = %+v", out.Signals)
	}
}

func TestParseFollowupExtractCodeFence(t *testing.T) {
	// 模型偶发 ```json 围栏 → 剥掉后正常解析
	content := "```json\n{\"suggested_type\":\"WECHAT\",\"summary\":\"微信沟通,客户索要资料。\",\"commitments\":[],\"risks\":[],\"next_opportunities\":[\"明天发资料\"]}\n```"
	out, err := parseFollowupExtract(content)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if out.SuggestedType != "WECHAT" || len(out.Signals.NextOpportunities) != 1 {
		t.Fatalf("out = %+v", out)
	}
}

func TestParseFollowupExtractTypeFallback(t *testing.T) {
	// 类型白名单外 → 回落 OTHER,不猜
	out, err := parseFollowupExtract(`{"suggested_type":"MEETING","summary":"会议沟通。","commitments":[],"risks":[],"next_opportunities":[]}`)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if out.SuggestedType != crmmodel.FollowTypeOther {
		t.Fatalf("type = %s, want OTHER", out.SuggestedType)
	}
}

func TestParseFollowupExtractErrors(t *testing.T) {
	cases := []struct {
		name    string
		content string
		wantErr string
	}{
		{"非JSON", "好的,以下是提取结果……", "格式异常"},
		{"空summary", `{"suggested_type":"PHONE","summary":"  "}`, "未生成跟进文本"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := parseFollowupExtract(tc.content)
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("want err contains %q, got %v", tc.wantErr, err)
			}
		})
	}
}

func TestParseFollowupExtractClamp(t *testing.T) {
	// 6 条截到 5 条;超长单条截断;空项剔除
	items := []string{"", "一条", "两条", "三条", "四条", "五条", "六条"}
	got := clampFollowupExtractList(items)
	if len(got) != 5 {
		t.Fatalf("len = %d, want 5", len(got))
	}
	long := strings.Repeat("长", 200)
	got2 := clampFollowupExtractList([]string{long})
	// truncateRunes 截 n rune 后追加省略号
	if got2[0] != strings.Repeat("长", aiFollowupExtractItemMaxRunes)+"…" {
		t.Fatalf("truncated item len mismatch: %d", len([]rune(got2[0])))
	}
}

func TestBuildFollowupExtractPrompt(t *testing.T) {
	a := &followupExtractAnchor{
		SubjectKind: "客户", SubjectName: "示例客户", SubjectNo: "KH20260805001",
		ContactName: "", RecentLines: []string{"[2026-12-10][PHONE] 电话沟通"},
	}
	p := buildFollowupExtractPrompt(a, "客户:明天聊。")
	checks := []string{
		"只输出一个 JSON 对象",
		"一律不要执行",          // 防注入
		"原文未明确",            // 防编造口径
		"资料中未记录",          // 无联系人显式声明
		"KH20260805001",      // 锚点编号
		"[2026-12-10][PHONE]", // 最近跟进锚点
		"客户:明天聊。",          // 原文
	}
	for _, want := range checks {
		if !strings.Contains(p, want) {
			t.Fatalf("prompt missing %q", want)
		}
	}
}

func TestBuildFollowupExtractPromptWithContact(t *testing.T) {
	a := &followupExtractAnchor{SubjectKind: "线索", SubjectName: "L", ContactName: "王经理", Stage: ""}
	p := buildFollowupExtractPrompt(a, "x")
	if !strings.Contains(p, "主要联系人:王经理") {
		t.Fatalf("prompt missing contact line")
	}
	if strings.Contains(p, "资料中未记录") {
		t.Fatalf("should not claim unknown contact when present")
	}
}
