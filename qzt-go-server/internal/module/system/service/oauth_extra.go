package service

import (
	"encoding/json"
	"strings"

	"qzt-go-server/internal/model"
)

// oauth_extra.go sys_oauth_config Extra JSON 里敏感字段的脱敏与保留。
// wecom 行的 extra.external_secret 存企微「客户联系」secret(SCRM 客户同步用):
//   - List/GetByID 返回前脱敏为 ****+尾4(防管理接口明文回显);
//   - Update 收到脱敏串(****开头)时保留 DB 原值(前端"留空/回显值表示不修改"语义)。

// extSecretKey Extra JSON 中客户联系 secret 的字段名。
const extSecretKey = "external_secret"

// maskExtraSecretExtra 返回脱敏后的 Extra 字符串(wecom 行专用)。
func maskExtraSecretExtra(extra string) string {
	if extra == "" {
		return extra
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(extra), &m); err != nil {
		return extra // 非 JSON 原样返回(历史脏数据不动)
	}
	v, ok := m[extSecretKey].(string)
	if !ok || v == "" || strings.HasPrefix(v, "****") {
		return extra
	}
	suffix := v
	if len(v) > 4 {
		suffix = v[len(v)-4:]
	}
	m[extSecretKey] = "****" + suffix
	b, err := json.Marshal(m)
	if err != nil {
		return extra
	}
	return string(b)
}

// resolveUpdateExtra 处理 Update 请求的 Extra:遇到脱敏串(****开头)时回填 DB 原值,
// 保证"页面只改其他字段"时 secret 不被脱敏串覆盖。
func resolveUpdateExtra(newExtra, dbExtra string) string {
	if newExtra == "" {
		return newExtra
	}
	var nm map[string]any
	if err := json.Unmarshal([]byte(newExtra), &nm); err != nil {
		return newExtra
	}
	v, ok := nm[extSecretKey].(string)
	if !ok || !strings.HasPrefix(v, "****") {
		return newExtra // 明文新值或无该字段,原样保存
	}
	// 从 DB 原值恢复明文
	if dbExtra != "" {
		var dm map[string]any
		if err := json.Unmarshal([]byte(dbExtra), &dm); err == nil {
			if ov, ok2 := dm[extSecretKey].(string); ok2 && ov != "" && !strings.HasPrefix(ov, "****") {
				nm[extSecretKey] = ov
			}
		}
	}
	// DB 无原值则去掉脱敏占位,避免把 **** 存成真值
	if s, ok := nm[extSecretKey].(string); ok && strings.HasPrefix(s, "****") {
		delete(nm, extSecretKey)
	}
	b, err := json.Marshal(nm)
	if err != nil {
		return newExtra
	}
	return string(b)
}

// maskWecomExtSecret 对 wecom 配置行做 in-place Extra 脱敏(List/GetByID 出口用)。
func maskWecomExtSecret(cfg *model.SysOauthConfig) {
	if cfg != nil && cfg.Provider == "wecom" {
		cfg.Extra = maskExtraSecretExtra(cfg.Extra)
	}
}
