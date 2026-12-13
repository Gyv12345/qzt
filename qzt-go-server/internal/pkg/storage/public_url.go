package storage

import (
	"net/url"
	"regexp"
	"strings"
)

// public_url.go 公共资源对外地址的统一口径(P-S2:库内永不存厂商源站域名)。
//
// 回退链(由高到低,三驱动一致):
//  1. CDN/自定义域名 → 直链(最优,生产标配);
//  2. 应用稳定入口 PubEntryPath?k=<key> → 后端 302 到直链/源站(local 直接 serve),
//     域名恒为应用自身,存储后端可任意更换;
//  3. 厂商源站域名 → 最后兜底(仅部署方 CDN 域名与应用资源域名都未配置时;
//     保存存储配置时前端会提示补配置,正常部署不应走到这里)。

// PubEntryPath 公共文件应用入口路径(公开路由,挂 api 模块,经 /prod-api 前缀反代)。
const PubEntryPath = "/api/file/pub"

// objectKeyPattern 公共对象 key 合法形态:字母数字开头,仅含字母数字与 / _ - . ,
// 不允许 .. 段(防目录穿越)、不以 / 开头。上传产物形如 2026/12/02/<rand>.png。
var objectKeyPattern = regexp.MustCompile(`^[0-9A-Za-z][0-9A-Za-z/_\-.]{0,499}$`)

// ValidObjectKey 校验公共对象 key 是否合法(pub 入口与 resolve 场景共用)。
func ValidObjectKey(key string) bool {
	if !objectKeyPattern.MatchString(key) {
		return false
	}
	for _, seg := range strings.Split(key, "/") {
		if seg == "" || seg == "." || seg == ".." {
			return false
		}
	}
	return true
}

// PublicEntryURL 拼应用稳定入口 URL。entryBase 为空时返回相对路径
// (浏览器端经 /prod-api 反代自动命中自家后端;后端出口场景不应传空)。
func PublicEntryURL(entryBase, key string) string {
	q := PubEntryPath + "?k=" + url.QueryEscape(key)
	if entryBase == "" {
		return q
	}
	return strings.TrimRight(entryBase, "/") + q
}

// ResolveResourceRef 把库内资源引用解析为对外地址(P-S3 统一规则,Go 侧)。
//
//	1. res://<key> 标识        → PublicURL(key)(当前配置的直链/入口);
//	2. 其余原样返回(http(s) 绝对地址、相对路径、空串等存量形态一律不动)。
//
// 前端(TS)有一份等价实现,两份共用同一组测试用例语义;改动必须双端同步。
func ResolveResourceRef(ref string, publicURL func(key string) string) string {
	r := strings.TrimSpace(ref)
	if !strings.HasPrefix(r, ResScheme) {
		return r
	}
	key := strings.TrimPrefix(r, ResScheme)
	if !ValidObjectKey(key) {
		return r
	}
	if publicURL == nil {
		return r
	}
	return publicURL(key)
}

// ResScheme 正文内嵌资源的标识前缀(P-S3:Markdown 正文写 res://<key>,
// 渲染出口解析为对外地址;库里永不出现会变的域名)。
const ResScheme = "res://"

// StripResScheme 若 ref 是 res:// 标识则返回 objectKey,否则返回空串。
func StripResScheme(ref string) string {
	if !strings.HasPrefix(ref, ResScheme) {
		return ""
	}
	key := strings.TrimPrefix(ref, ResScheme)
	if !ValidObjectKey(key) {
		return ""
	}
	return key
}
