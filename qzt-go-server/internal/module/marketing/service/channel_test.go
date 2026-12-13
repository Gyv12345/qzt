package service

// channel_test.go P3 表单提交校验纯函数单测。

import "testing"

func TestValidateSubmission(t *testing.T) {
	valid := func() *FormSubmission {
		return &FormSubmission{Name: "张三", Phone: "13800000000", Message: "想了解产品"}
	}
	cases := []struct {
		name    string
		mutate  func(s *FormSubmission)
		wantErr bool
	}{
		{"合法提交", func(s *FormSubmission) {}, false},
		{"姓名空", func(s *FormSubmission) { s.Name = " " }, true},
		{"电话空", func(s *FormSubmission) { s.Phone = "" }, true},
		{"姓名超64字", func(s *FormSubmission) { s.Name = string(make([]rune, 65)) }, true},
		{"姓名恰64字", func(s *FormSubmission) { s.Name = string(make([]rune, 64)) }, false},
		{"电话超30", func(s *FormSubmission) { s.Phone = string(make([]byte, 31)) }, true},
		{"留言超1000字", func(s *FormSubmission) { s.Message = string(make([]rune, 1001)) }, true},
		{"邮箱超100", func(s *FormSubmission) { s.Email = string(make([]byte, 101)) }, true},
		{"公司超255字", func(s *FormSubmission) { s.Company = string(make([]rune, 256)) }, true},
		{"来源URL超255", func(s *FormSubmission) { s.SourceURL = string(make([]byte, 256)) }, true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			s := valid()
			c.mutate(s)
			err := validateSubmission(s)
			if (err != nil) != c.wantErr {
				t.Fatalf("validateSubmission err=%v, wantErr=%v", err, c.wantErr)
			}
		})
	}
	// 字段修剪
	s := valid()
	s.Name = "  张三 "
	s.Phone = " 13800000000 "
	if err := validateSubmission(s); err != nil {
		t.Fatalf("修剪后应通过: %v", err)
	}
	if s.Name != "张三" || s.Phone != "13800000000" {
		t.Fatalf("字段未修剪: %q / %q", s.Name, s.Phone)
	}
}
