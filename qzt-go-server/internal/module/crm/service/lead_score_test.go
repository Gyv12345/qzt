package service

// lead_score_test.go P-F9 线索评分纯函数单测:规则匹配/求和截断/等级映射/事实构造。

import (
	"testing"
	"time"

	crmmodel "qzt-go-server/internal/model/crm"
	crrepo "qzt-go-server/internal/repository/crm"
	"qzt-go-server/pkg/xtime"
)

func TestMatchScoreRule(t *testing.T) {
	facts := LeadScoreFacts{
		Source: "官网留言", Industry: "制造业",
		HasPhone: true, InPool: false,
		FollowTotal: 6, Follow7d: 2, Follow30d: 4,
		IdleDays: 35, AgeDays: 40,
	}
	cases := []struct {
		name string
		rule LeadScoreRule
		want bool
	}{
		{"来源 eq 命中", LeadScoreRule{Dimension: "source", Op: "eq", Value: "官网留言"}, true},
		{"来源 eq 未命中", LeadScoreRule{Dimension: "source", Op: "eq", Value: "抖音广告"}, false},
		{"来源 in 命中", LeadScoreRule{Dimension: "source", Op: "in", Value: "抖音广告, 官网留言"}, true},
		{"行业 ne 命中", LeadScoreRule{Dimension: "industry", Op: "ne", Value: "互联网"}, true},
		{"有电话 eq 1 命中", LeadScoreRule{Dimension: "has_phone", Op: "eq", Value: "1"}, true},
		{"有电话 eq 0 未命中", LeadScoreRule{Dimension: "has_phone", Op: "eq", Value: "0"}, false},
		{"公海 eq 1 未命中(私海)", LeadScoreRule{Dimension: "in_pool", Op: "eq", Value: "1"}, false},
		{"跟进总数 gte 命中", LeadScoreRule{Dimension: "follow_total", Op: "gte", Value: "5"}, true},
		{"近7天跟进 lt 未命中", LeadScoreRule{Dimension: "follow_7d", Op: "lt", Value: "2"}, false},
		{"闲置天数 gt 命中", LeadScoreRule{Dimension: "idle_days", Op: "gt", Value: "30"}, true},
		{"年龄天数 lte 未命中", LeadScoreRule{Dimension: "age_days", Op: "lte", Value: "39"}, false},
		{"数值值非法不命中", LeadScoreRule{Dimension: "idle_days", Op: "gt", Value: "abc"}, false},
		{"未知维度不命中", LeadScoreRule{Dimension: "page_view", Op: "eq", Value: "1"}, false},
		{"布尔维度用数值运算不命中", LeadScoreRule{Dimension: "has_phone", Op: "gte", Value: "1"}, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := matchScoreRule(facts, c.rule); got != c.want {
				t.Fatalf("matchScoreRule(%+v) = %v, want %v", c.rule, got, c.want)
			}
		})
	}
}

func TestEvaluateLeadScore(t *testing.T) {
	facts := LeadScoreFacts{Source: "官网留言", HasPhone: true, IdleDays: 40}
	rules := []LeadScoreRule{
		{Name: "官网留言", Dimension: "source", Op: "eq", Value: "官网留言", Score: 15, Enabled: true},
		{Name: "有电话", Dimension: "has_phone", Op: "eq", Value: "1", Score: 5, Enabled: true},
		{Name: "闲置衰减", Dimension: "idle_days", Op: "gt", Value: "30", Score: -10, Enabled: true},
		{Name: "停用规则不计", Dimension: "source", Op: "eq", Value: "官网留言", Score: 100, Enabled: false},
	}
	// 15 + 5 - 10 = 10
	if got := EvaluateLeadScore(facts, rules); got != 10 {
		t.Fatalf("EvaluateLeadScore = %d, want 10", got)
	}
	// 下限截断:全部负分 → 0
	neg := []LeadScoreRule{{Dimension: "idle_days", Op: "gt", Value: "0", Score: -50, Enabled: true}}
	if got := EvaluateLeadScore(facts, neg); got != 0 {
		t.Fatalf("负分应截断到 0, got %d", got)
	}
	// 上限截断:>100 → 100
	high := []LeadScoreRule{{Dimension: "has_phone", Op: "eq", Value: "1", Score: 150, Enabled: true}}
	if got := EvaluateLeadScore(facts, high); got != 100 {
		t.Fatalf("超百分应截断到 100, got %d", got)
	}
	// 空规则 → 0
	if got := EvaluateLeadScore(facts, nil); got != 0 {
		t.Fatalf("空规则应为 0, got %d", got)
	}
}

func TestLevelFromScore(t *testing.T) {
	cases := []struct {
		score       int
		want        string
	}{
		{95, "A"}, {80, "A"}, {79, "B"}, {60, "B"}, {59, "C"}, {0, "C"},
	}
	for _, c := range cases {
		if got := LevelFromScore(c.score, 80, 60); got != c.want {
			t.Fatalf("LevelFromScore(%d) = %s, want %s", c.score, got, c.want)
		}
	}
	// 自定义阈值
	if got := LevelFromScore(35, 90, 30); got != "B" {
		t.Fatalf("自定义阈值 LevelFromScore(35,90,30) = %s, want B", got)
	}
}

func TestBuildLeadScoreFacts(t *testing.T) {
	now := time.Date(2026, 12, 2, 10, 0, 0, 0, time.Local)
	follow := time.Date(2026, 11, 1, 9, 0, 0, 0, time.Local)   // 31 天前
	collect := time.Date(2026, 10, 1, 9, 0, 0, 0, time.Local)  // 62 天前
	created := time.Date(2026, 9, 1, 9, 0, 0, 0, time.Local)   // 92 天前

	// 有跟进时间 → 以 follow_time 为互动基准
	lead := &crmmodel.CrmLead{
		Source: "官网留言", Phone: "13800000000", InPool: crmmodel.InPoolPrivate,
		FollowTime: xtime.NewNullDateTimeFromTime(follow),
	}
	lead.CreatedAt = xtime.NewDateTime(created)
	facts := buildLeadScoreFacts(lead, crrepo.LeadFollowStat{Total: 3, D7: 1, D30: 2}, now)
	if facts.IdleDays != 31 || facts.AgeDays != 92 {
		t.Fatalf("idle=%d age=%d, want 31/92", facts.IdleDays, facts.AgeDays)
	}
	if !facts.HasPhone || facts.InPool || facts.FollowTotal != 3 || facts.Follow7d != 1 || facts.Follow30d != 2 {
		t.Fatalf("facts 不符: %+v", facts)
	}

	// 从未跟进 → 回退领取时间
	lead2 := &crmmodel.CrmLead{
		InPool:         crmmodel.InPoolPublic,
		CollectionTime: xtime.NewNullDateTimeFromTime(collect),
	}
	lead2.CreatedAt = xtime.NewDateTime(created)
	facts2 := buildLeadScoreFacts(lead2, crrepo.LeadFollowStat{}, now)
	if facts2.IdleDays != 62 {
		t.Fatalf("回退领取时间 idle=%d, want 62", facts2.IdleDays)
	}
	if !facts2.InPool || facts2.HasPhone {
		t.Fatalf("公海/无电话判定不符: %+v", facts2)
	}

	// 全空 → 回退创建时间,idle = age
	lead3 := &crmmodel.CrmLead{}
	lead3.CreatedAt = xtime.NewDateTime(created)
	facts3 := buildLeadScoreFacts(lead3, crrepo.LeadFollowStat{}, now)
	if facts3.IdleDays != 92 || facts3.AgeDays != 92 {
		t.Fatalf("回退创建时间 idle=%d age=%d, want 92/92", facts3.IdleDays, facts3.AgeDays)
	}
}
