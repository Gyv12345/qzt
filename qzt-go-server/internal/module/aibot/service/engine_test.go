package service

// engine_test.go 纯函数单测:意向定级/联系方式抽取/画像解析合并/三连问推进。
// 需要数据库/LLM 的链路走集成验证(生产 E2E),不在本文件。

import (
	"strings"
	"testing"

	aibotmodel "qzt-go-server/internal/model/aibot"
)

func TestGrade(t *testing.T) {
	cases := []struct {
		name string
		in   GradeInput
		want string
	}{
		{"同行调研=D", GradeInput{Profile: aibotmodel.Profile{NeedType: "同行"}}, aibotmodel.IntentNotFit},
		{"竞品词=D", GradeInput{Profile: aibotmodel.Profile{NeedType: "竞品调研"}}, aibotmodel.IntentNotFit},
		{"闲聊=D", GradeInput{Profile: aibotmodel.Profile{NeedType: "闲聊"}}, aibotmodel.IntentNotFit},
		{"红旗白嫖=C", GradeInput{Profile: aibotmodel.Profile{NeedType: "自用选型", RedFlag: "只要免费方案"}}, aibotmodel.IntentCool},
		{"纯学习=C", GradeInput{Profile: aibotmodel.Profile{NeedType: "学习了解"}}, aibotmodel.IntentCool},
		{"选型+预算明=A", GradeInput{Profile: aibotmodel.Profile{NeedType: "自用选型", Budget: "1万以内"}, AnsweredForm: true}, aibotmodel.IntentHot},
		{"定制+时间明=A", GradeInput{Profile: aibotmodel.Profile{NeedType: "定制开发", Timeline: "3个月内"}, AnsweredForm: true}, aibotmodel.IntentHot},
		{"需求明确缺预算时间=B", GradeInput{Profile: aibotmodel.Profile{NeedType: "自用选型"}, AnsweredForm: true}, aibotmodel.IntentWarm},
		{"需求未明=不定级", GradeInput{Profile: aibotmodel.Profile{Role: "老板"}}, ""},
		{"已答三问=热", GradeInput{Profile: aibotmodel.Profile{NeedType: "自用选型"}, AnsweredForm: true, AnsweredBudget: true, AnsweredTimeline: true}, aibotmodel.IntentHot},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, _ := Grade(tc.in)
			if got != tc.want {
				t.Fatalf("Grade() = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestExtractContact(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"我手机 15139960649,联系我", "15139960649"},
		{"邮箱是 shichenyang@devlovecode.com", "shichenyang@devlovecode.com"},
		{"加我微信 shichen_yang88 就行", "微信:shichen_yang88"},
		{"啥都不给", ""},
	}
	for _, tc := range cases {
		if got := ExtractContact(tc.in); got != tc.want {
			t.Errorf("ExtractContact(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestParseModelProfileJSON(t *testing.T) {
	for _, in := range []string{
		`{"role":"老板","need_type":"自用选型"}`,
		"```json\n{\"role\":\"销售\"}\n```",
		`好的:{"role":"IT"} 以上。`,
	} {
		p, err := parseModelProfileJSON(in)
		if err != nil || p.Role == "" {
			t.Errorf("parseModelProfileJSON(%q) err=%v role=%q", in, err, p.Role)
		}
	}
	if _, err := parseModelProfileJSON("不是JSON"); err == nil {
		t.Error("坏 JSON 应报错")
	}
}

func TestMergeProfile(t *testing.T) {
	old := aibotmodel.Profile{Role: "老板", Budget: "1万"}
	got := mergeProfile(old, aibotmodel.Profile{Budget: "2万", Industry: "制造"})
	if got.Role != "老板" {
		t.Errorf("role 被空值洗掉: %q", got.Role)
	}
	if got.Budget != "2万" || got.Industry != "制造" {
		t.Errorf("merge 不符: %+v", got)
	}
}

func TestMarkAnswers(t *testing.T) {
	qs := &aibotmodel.Qualify{}
	markAnswers(qs, aibotmodel.Profile{NeedDesc: "进销存", Budget: "1万"})
	if !qs.AnsweredForm || !qs.AnsweredBudget || qs.AnsweredTimeline {
		t.Errorf("markAnswers 状态不符: %+v", qs)
	}
}

func TestContainsHumanHandoff(t *testing.T) {
	yes := []string{"转人工", "转接人工", "帮我转人工", "人工客服呢", "人工"}
	no := []string{"人力资源", "行简多少钱", "你好"}
	for _, s := range yes {
		if !containsHumanHandoff(s) {
			t.Errorf("%q 应命中转人工", s)
		}
	}
	for _, s := range no {
		if containsHumanHandoff(s) {
			t.Errorf("%q 不应命中转人工", s)
		}
	}
}

func TestBuildSummary(t *testing.T) {
	s := buildSummary(aibotmodel.Profile{NeedType: "自用选型", NeedDesc: "管客户", Budget: "1万"})
	if s == "" || !strings.Contains(s, "预算") {
		t.Errorf("buildSummary = %q", s)
	}
}

func TestLeadTopicName(t *testing.T) {
	cases := []struct {
		name      string
		p         aibotmodel.Profile
		want      string
		wantEmpty bool
	}{
		{"topic优先", aibotmodel.Profile{Topic: "华为云部署OA", NeedDesc: "部署免费版"}, "咨询华为云部署OA", false},
		{"无topic退需求描述", aibotmodel.Profile{NeedDesc: "部署免费版，运行稳定，数据不能丢失"}, "咨询部署免费版，运行稳定", false},
		{"再退需求类型", aibotmodel.Profile{NeedType: "自用选型"}, "咨询自用选型", false},
		{"全空返回空串", aibotmodel.Profile{}, "", true},
	}
	for _, tc := range cases {
		got := leadTopicName(tc.p)
		if tc.wantEmpty && got != "" {
			t.Errorf("%s: leadTopicName = %q, 应为空", tc.name, got)
		}
		if !tc.wantEmpty && got != tc.want {
			t.Errorf("%s: leadTopicName = %q, want %q", tc.name, got, tc.want)
		}
	}
}
