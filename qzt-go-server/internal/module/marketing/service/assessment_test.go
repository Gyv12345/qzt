package service

// assessment_test.go P5 测评纯函数单测:校验/算分归一化/分级/LLM JSON 容错解析。

import "testing"

func TestValidateAssessmentAnswers(t *testing.T) {
	if err := validateAssessmentAnswers([]int{0, 1, 2, 3, 0, 3}); err != nil {
		t.Fatalf("合法答案不应报错: %v", err)
	}
	if err := validateAssessmentAnswers([]int{0, 1, 2, 3, 0}); err == nil {
		t.Fatal("5 元素应报错")
	}
	if err := validateAssessmentAnswers([]int{0, 1, 2, 3, 0, 4}); err == nil {
		t.Fatal("选项下标 4 应报错")
	}
	if err := validateAssessmentAnswers([]int{0, 1, 2, 3, 0, -1}); err == nil {
		t.Fatal("负数应报错")
	}
}

func TestComputeAssessmentScore(t *testing.T) {
	// 全 0 → 0 分/起步期
	total, level, dims := computeAssessmentScore([]int{0, 0, 0, 0, 0, 0})
	if total != 0 || level != AssessLevelStart {
		t.Fatalf("全 0: total=%d level=%s, want 0/起步期", total, level)
	}
	if len(dims) != 6 || dims[0] != 0 {
		t.Fatalf("维度分异常: %v", dims)
	}
	// 全 3 → 48/48 = 100 分/标杆期
	total, level, _ = computeAssessmentScore([]int{3, 3, 3, 3, 3, 3})
	if total != 100 || level != AssessLevelModel {
		t.Fatalf("全满: total=%d level=%s, want 100/标杆期", total, level)
	}
	// 6×5=30 → 30/48=62.5 → 63(四舍五入) → 成熟期
	total, level, _ = computeAssessmentScore([]int{2, 2, 2, 2, 2, 2})
	if total != 63 || level != AssessLevelMature {
		t.Fatalf("6×5: total=%d level=%s, want 63/成熟期", total, level)
	}
	// 6×2=12 → 12/48=25 → 起步期
	total, _, _ = computeAssessmentScore([]int{1, 1, 1, 1, 1, 1})
	if total != 25 {
		t.Fatalf("6×2: total=%d, want 25", total)
	}
	// 40 边界:3×8=24/48=50 → 成长期
	total, level, _ = computeAssessmentScore([]int{3, 3, 3, 0, 0, 0})
	if total != 50 || level != AssessLevelGrowing {
		t.Fatalf("24/48: total=%d level=%s, want 50/成长期", total, level)
	}
}

func TestParseAssessmentLLMJSON(t *testing.T) {
	ok := `前置说明 {"summary":"总评内容","suggestions":["a","b","c"]} 后置`
	summary, sugs, err := parseAssessmentLLMJSON(ok)
	if err != nil || summary != "总评内容" || len(sugs) != 3 {
		t.Fatalf("正常解析失败: %v %q %v", err, summary, sugs)
	}
	fenced := "```json\n{\"summary\":\"s\",\"suggestions\":[\"x\"]}\n```"
	if _, _, err = parseAssessmentLLMJSON(fenced); err != nil {
		t.Fatalf("围栏容错失败: %v", err)
	}
	if _, _, err = parseAssessmentLLMJSON("没有 JSON"); err == nil {
		t.Fatal("无 JSON 应报错")
	}
	if _, _, err = parseAssessmentLLMJSON(`{"suggestions":["a"]}`); err == nil {
		t.Fatal("缺 summary 应报错")
	}
}
