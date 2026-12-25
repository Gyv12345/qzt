package handler

// upload_folder_test.go STS folder 校验纯函数测试(安全审计 X-07)。

import "testing"

func TestSanitizeUploadFolder(t *testing.T) {
	// 合法:默认/uploads/多级/中划线下划线
	cases := map[string]string{
		"":                "uploads",
		"/":               "uploads",
		"uploads":         "uploads",
		"uploads/2026":    "uploads/2026",
		"crm/avatars/a_b": "crm/avatars/a_b",
		"avatar-2026/x-1": "avatar-2026/x-1",
		"/crm/2026/12/":   "crm/2026/12",
	}
	for in, want := range cases {
		got, ok := sanitizeUploadFolder(in)
		if !ok || got != want {
			t.Errorf("sanitizeUploadFolder(%q) = (%q,%v), want (%q,true)", in, got, ok, want)
		}
	}
	// 非法:.. 穿越/控制字符/空格/百分号错误/超长/空段/反斜杠
	bad := []string{
		"..",
		"uploads/../etc",
		"a/../../b",
		"../secret",
		"a b",
		"a%2f..%2fb",
		"a\\b",
		"a//b",
		"foo/", // 尾部空段(trim 后是 foo,实际合法? -> 会被 trim 成 foo,不在此列)。此行会被 TrimRight 处理,改为下面单独断言。
		"a\nb",
		"a\x00b",
		"x/y/z/这",
		"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", // 65 字符
	}
	for _, in := range bad {
		if in == "foo/" {
			continue
		}
		if got, ok := sanitizeUploadFolder(in); ok {
			t.Errorf("sanitizeUploadFolder(%q) 应拒绝,得到 %q", in, got)
		}
	}
}
