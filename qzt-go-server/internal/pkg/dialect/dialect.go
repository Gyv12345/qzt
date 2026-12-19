// Package dialect 数据库方言助手:repository 层的原生 SQL 片段通过这里生成,
// 同一套业务代码同时支持 MySQL 与 PostgreSQL。
//
// 用法:启动时 app.InitDatabase 调 Set(按配置 driver),业务代码只调函数:
//
//	Where(dialect.DateFormat("created_at", "%Y-%m") + " = ?", month)
package dialect

import (
	"strings"
	"sync/atomic"
)

// Kind 数据库方言类型。
type Kind string

const (
	MySQL    Kind = "mysql"
	Postgres Kind = "postgres"
)

var current atomic.Value // Kind

// Set 设置当前方言(进程启动时一次)。
func Set(k Kind) { current.Store(k) }

// Current 当前方言(未设置时按 MySQL)。
func Current() Kind {
	if v, ok := current.Load().(Kind); ok && v != "" {
		return v
	}
	return MySQL
}

// IsPostgres 是否 PostgreSQL。
func IsPostgres() bool { return Current() == Postgres }

// Now 当前时间 SQL 表达式。
func Now() string {
	if IsPostgres() {
		return "now()"
	}
	return "NOW()"
}

// Date 取时间列日期部分。
func Date(column string) string {
	if IsPostgres() {
		return "(" + column + ")::date"
	}
	return "DATE(" + column + ")"
}

// DateFormat 按格式分组/展示时间列。format 传 MySQL 风格(如 "%Y-%m"、"%%Y-%%m" 无需转义),
// Postgres 下自动换成 to_char 的模板。
func DateFormat(column, format string) string {
	if IsPostgres() {
		return "to_char(" + column + ", '" + pgDateFormat(format) + "')"
	}
	return "DATE_FORMAT(" + column + ", '" + format + "')"
}

// pgDateFormat MySQL 日期格式 → Postgres to_char 模板(覆盖项目实际用到的片段)。
func pgDateFormat(f string) string {
	r := strings.NewReplacer(
		"%Y", "YYYY",
		"%y", "YY",
		"%m", "MM",
		"%d", "DD",
		"%H", "HH24",
		"%i", "MI",
		"%s", "SS",
	)
	return r.Replace(f)
}

// FindInSet 逗号分隔字符串是否包含某值(占位符 ? 传入值)。
func FindInSet(placeholder, column string) string {
	if IsPostgres() {
		return placeholder + " = ANY(string_to_array(" + column + ", ','))"
	}
	return "FIND_IN_SET(" + placeholder + ", " + column + ")"
}

// InsertIgnore 生成「冲突即跳过」的插入:MySQL 用 INSERT IGNORE,Postgres 用 ON CONFLICT DO NOTHING。
// into 形如 `INTO t (a, b) VALUES (?, ?)`。
func InsertIgnore(into string) string {
	if IsPostgres() {
		return "INSERT INTO " + into + " ON CONFLICT DO NOTHING"
	}
	return "INSERT IGNORE " + into
}

// Quote 标识符引用(MySQL 反引号 / Postgres 双引号)。
func Quote(ident string) string {
	if IsPostgres() {
		return `"` + ident + `"`
	}
	return "`" + ident + "`"
}

// IntervalDays 时间列往前推 N 天(占位符 ? 传天数)。
func IntervalDays(column, placeholder string) string {
	if IsPostgres() {
		return column + " - (" + placeholder + " || ' days')::interval"
	}
	return column + " - INTERVAL " + placeholder + " DAY"
}
