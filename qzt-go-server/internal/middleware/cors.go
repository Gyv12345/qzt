package middleware

import (
	"net/http"
	"os"
	"slices"
	"strings"

	"github.com/gin-gonic/gin"
)

// Cors 处理跨域。
// 白名单(环境变量 CORS_ALLOW_ORIGINS,逗号分隔,如 https://admin.devlovecode.com)非空时
// 按白名单精确匹配(仅命中才回显 Origin 并允许凭证);为空时反射任意 Origin 但**不再**
// 返回 Access-Control-Allow-Credentials(安全审计 X-06:凭据反射 + 信任设备 Cookie 会
// 扩大跨站带 Cookie 攻击面;当前全站 Bearer Token 认证,同源/代理部署均不依赖跨源凭证)。
// 另:Origin: null(沙箱 iframe/data 页)一律不反射。
func Cors() gin.HandlerFunc {
	allowOrigins := parseCORSAllowOrigins(os.Getenv("CORS_ALLOW_ORIGINS"))
	return func(c *gin.Context) {
		method := c.Request.Method
		origin := c.Request.Header.Get("Origin")
		if origin == "" || origin == "null" {
			c.Next()
			return
		}

		whitelisted := len(allowOrigins) > 0
		if whitelisted && !slices.Contains(allowOrigins, origin) {
			c.AbortWithStatus(http.StatusForbidden)
			return
		}

		c.Header("Access-Control-Allow-Origin", origin)
		c.Header("Access-Control-Allow-Methods", "POST, GET, OPTIONS, DELETE, PUT, PATCH")
		c.Header("Access-Control-Allow-Headers", "Authorization, Content-Length, X-CSRF-Token, Token, Session, X-Trace-Id, X-Requested-With, Accept, Origin, Host, Connection, Accept-Encoding, Accept-Language, Content-Type, Pragma")
		c.Header("Access-Control-Expose-Headers", "Content-Length, Access-Control-Allow-Origin, Access-Control-Allow-Headers, Content-Type, X-Trace-Id")
		// 仅显式白名单命中的 Origin 才允许携带凭证(安全审计 X-06)。
		if whitelisted {
			c.Header("Access-Control-Allow-Credentials", "true")
		}

		if method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}

// parseCORSAllowOrigins 解析 CORS_ALLOW_ORIGINS 环境变量(逗号分隔,去空白)。
func parseCORSAllowOrigins(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	out := make([]string, 0, 4)
	for _, p := range strings.Split(raw, ",") {
		if p = strings.TrimSpace(strings.TrimRight(strings.TrimSpace(p), "/")); p != "" {
			out = append(out, p)
		}
	}
	return out
}
