package service

// contact.go 联系方式抽取正则(手机号/邮箱/微信号声明;双信号之「正则」路)。自 leadbot 迁入。

import (
	"regexp"
	"strings"
)

var (
	phoneRe    = regexp.MustCompile(`1[3-9]\d{9}`) // 中国大陆手机号(宽松)
	emailRe    = regexp.MustCompile(`[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}`)
	wechatIDRe = regexp.MustCompile(`[A-Za-z][A-Za-z0-9_\-]{5,19}`)
)

// ExtractContact 从文本抽取联系方式:手机号 / 邮箱 / 「微信 xxx」声明。无则空串。
func ExtractContact(text string) string {
	if m := phoneRe.FindString(text); m != "" {
		return m
	}
	if m := emailRe.FindString(text); m != "" {
		return m
	}
	for _, line := range strings.Split(text, "\n") {
		l := strings.TrimSpace(line)
		for _, kw := range []string{"微信", "vx", "wx", "VX"} {
			if i := strings.Index(l, kw); i >= 0 {
				rest := strings.TrimSpace(l[i+len(kw):])
				rest = strings.TrimPrefix(rest, ":")
				rest = strings.TrimPrefix(rest, "：")
				rest = strings.TrimSpace(rest)
				if id := wechatIDRe.FindString(rest); id != "" {
					return "微信:" + id
				}
			}
		}
	}
	return ""
}

// IsEmail 联系方式是否邮箱形态。
func IsEmail(s string) bool {
	return strings.Contains(s, "@") && strings.Contains(s, ".")
}
