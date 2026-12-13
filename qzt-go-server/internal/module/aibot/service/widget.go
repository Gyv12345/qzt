package service

// widget.go 挂件脚本 serve(go:embed,Cache-Control 1h;客户官网贴 script 标签即接入)。

import (
	_ "embed"
	"net/http"

	"github.com/gin-gonic/gin"
)

//go:embed widget.js
var widgetJS string

// handleWidgetJS 挂件脚本端点(GET /aibot/public/widget.js)。
func handleWidgetJS(c *gin.Context) {
	c.Header("Content-Type", "application/javascript; charset=utf-8")
	c.Header("Cache-Control", "public, max-age=3600")
	c.String(http.StatusOK, "%s", widgetJS)
}
