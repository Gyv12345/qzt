package service

// customer_value_test.go P-F12 客户价值纯函数单测:维度定档 + 八象限映射。

import "testing"

func TestRFMLevel(t *testing.T) {
	r90 := 90
	r91 := 91
	cases := []struct {
		name                string
		rDays               *int
		fCount              int
		mAmount             float64
		wantR, wantF, wantM bool
	}{
		{"R 恰好等于阈值为高", &r90, 2, 10000, true, true, true},
		{"R 超一天为低", &r91, 2, 10000, false, true, true},
		{"从未回款恒为低", nil, 2, 10000, false, true, true},
		{"F 低于阈值", &r90, 1, 10000, true, false, true},
		{"M 低于阈值", &r90, 2, 9999.99, true, true, false},
		{"全低", nil, 0, 0, false, false, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			r, f, m := rfmLevel(c.rDays, 90, c.fCount, 2, c.mAmount, 10000)
			if r != c.wantR || f != c.wantF || m != c.wantM {
				t.Fatalf("rfmLevel(%v,%d,%v) = %v/%v/%v, want %v/%v/%v",
					c.rDays, c.fCount, c.mAmount, r, f, m, c.wantR, c.wantF, c.wantM)
			}
		})
	}
}

func TestSegmentFromLevels(t *testing.T) {
	cases := []struct {
		r, f, m bool
		want    string
	}{
		{true, true, true, "重要价值客户"},
		{false, true, true, "重要保持客户"},
		{true, false, true, "重要发展客户"},
		{false, false, true, "重要挽留客户"},
		{true, true, false, "一般价值客户"},
		{false, true, false, "一般保持客户"},
		{true, false, false, "一般发展客户"},
		{false, false, false, "一般挽留客户"},
	}
	for _, c := range cases {
		if got := SegmentFromLevels(c.r, c.f, c.m); got != c.want {
			t.Fatalf("SegmentFromLevels(%v,%v,%v) = %s, want %s", c.r, c.f, c.m, got, c.want)
		}
	}
}
