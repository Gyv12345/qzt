package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/system/service"
	"qzt-go-server/internal/pkg/setting"
	"qzt-go-server/pkg/xresponse"
)

// audit_log.go 行为审计与公开安全设置。

// 水印 sys_config 键(安全与水印页写入,public-settings 读取)。
const (
	WatermarkEnabledKey = "system.watermark.enabled"
	// WatermarkOpacityKey 水印字色透明度(0.01~0.30,缺省 0.08)。
	WatermarkOpacityKey = "system.watermark.opacity"
	// AIApprovalEnabledKey AI 审批节点全局开关(安全与水印页写入/展示)。
	AIApprovalEnabledKey = "approval.ai_enabled"
	// TwoFARequiredKey 强制双重验证全局开关(开启后未绑定用户被后端强拦至绑定页)。
	TwoFARequiredKey = "system.2fa.required"
	// AIChatEnabledKey AI 助手全局开关(控制悬浮球与 AI 场景可用,安全与水印页写入)。
	AIChatEnabledKey = "ai.chat_enabled"
)

type AuditLogHandler struct {
	svc *service.AuditLogService
}

func NewAuditLogHandler() *AuditLogHandler {
	return &AuditLogHandler{svc: service.NewAuditLogService()}
}

// getPublicSettings godoc
// @Summary      公开安全设置
// @Description  免鉴权读取水印/AI助手/2FA 等全局安全开关(admin 布局层渲染用,不暴露敏感配置)
// @Tags         系统配置
// @Produce      json
// @Success      200 {object} xresponse.Response
// @Router       /system/public-settings [get]
func (h *AuditLogHandler) GetPublicSettings(c *gin.Context) {
	opacity := 0.08
	if v := setting.Get(c.Request.Context(), WatermarkOpacityKey); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil && f >= 0.01 && f <= 0.30 {
			opacity = f
		}
	}
	xresponse.OK(c, gin.H{
		"watermark_enabled":   setting.Get(c.Request.Context(), WatermarkEnabledKey) == "1",
		"watermark_opacity":   opacity,
		"ai_approval_enabled": setting.Get(c.Request.Context(), AIApprovalEnabledKey) == "1",
		"twofa_required":      setting.Get(c.Request.Context(), TwoFARequiredKey) == "1",
		// AI 助手全局开关(悬浮球显隐,BasicLayout 免鉴权读取)
		"ai_chat_enabled": setting.Get(c.Request.Context(), AIChatEnabledKey) == "1",
		// 服务器时区(前端把无偏移时间字符串换算到用户时区用)
		"server_timezone": app.ServerTimezone(),
	})
}

type reportAuditRequest struct {
	Action string `json:"action" binding:"required"`
	Detail string `json:"detail"`
}

// report godoc
// @Summary      上报行为审计
// @Description  前端上报截图(PrintScreen)等行为;登录用户均可上报,仅 JWT 无 RBAC
// @Tags         系统配置
// @Accept       json
// @Produce      json
// @Param        body body reportAuditRequest true "行为类型与详情"
// @Success      200 {object} xresponse.Response
// @Router       /system/audit-logs [post]
func (h *AuditLogHandler) Report(c *gin.Context) {
	var req reportAuditRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		xresponse.Fail(c, 1, "参数错误: action 必填")
		return
	}
	userID, username := currentUserOf(c)
	h.svc.Record(c.Request.Context(), service.AuditEntry{
		UserID:    userID,
		Username:  username,
		Action:    req.Action,
		Detail:    req.Detail,
		IP:        c.ClientIP(),
		UserAgent: c.Request.UserAgent(),
	})
	xresponse.OK(c, nil)
}

// list godoc
// @Summary      行为审计列表
// @Description  分页查询截图/下载/上传审计记录(安全与水印页;权限 system:audit:list)
// @Tags         系统配置
// @Produce      json
// @Param        action query string false "行为类型(upload/download/screenshot)"
// @Param        username query string false "操作人"
// @Param        keyword query string false "详情关键词"
// @Param        start_time query string false "开始时间"
// @Param        end_time query string false "结束时间"
// @Param        page query int false "页码"
// @Param        page_size query int false "每页条数"
// @Success      200 {object} xresponse.Response
// @Router       /system/audit-logs [get]
func (h *AuditLogHandler) List(c *gin.Context) {
	page := c.GetInt("page")
	pageSize := c.GetInt("page_size")
	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 || pageSize > 100 {
		pageSize = 20
	}
	list, total, err := h.svc.List(c.Request.Context(), page, pageSize, &service.ListAuditLogRequest{
		Action:    c.Query("action"),
		Username:  c.Query("username"),
		Keyword:   c.Query("keyword"),
		StartTime: c.Query("start_time"),
		EndTime:   c.Query("end_time"),
	})
	if err != nil {
		xresponse.Fail(c, 1, "查询审计记录失败: "+err.Error())
		return
	}
	xresponse.OK(c, gin.H{"list": list, "total": total, "page": page, "page_size": pageSize})
}

// currentUserOf 从 JWT 中间件注入的 context 取当前用户(未登录为 nil)。
func currentUserOf(c *gin.Context) (*uint, string) {
	if v, ok := c.Get(middleware.CtxUserIDKey); ok {
		if uid, ok := v.(uint); ok && uid > 0 {
			username := ""
			if u, ok := c.Get(middleware.CtxUsernameKey); ok {
				username, _ = u.(string)
			}
			return &uid, username
		}
	}
	return nil, ""
}
