package handler

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"qzt-go-server/internal/module/system/errcode"
	"qzt-go-server/internal/module/system/service"
	response "qzt-go-server/pkg/xresponse"
)

// AIProxyLogHandler 模型代理日志（后台只读：明细、详情、按员工统计）。
type AIProxyLogHandler struct {
	svc *service.AIProxyLogService
}

func NewAIProxyLogHandler() *AIProxyLogHandler {
	return &AIProxyLogHandler{svc: service.NewAIProxyLogService()}
}

// List 调用明细列表
// @Summary      模型代理调用日志列表
// @Description  分页查询 /open/v1/ai/chat/completions 调用明细（不含提示词正文，详情接口取）;支持员工/状态/时间范围筛选
// @Tags         模型代理
// @Produce      json
// @Security     BearerAuth
// @Param        page        query  int     false  "页码(默认1)"
// @Param        page_size   query  int     false  "每页条数(默认10,最大100)"
// @Param        user_id     query  int     false  "员工用户ID"
// @Param        username    query  string  false  "用户名(模糊)"
// @Param        status      query  string  false  "状态(ok/error)"
// @Param        start_time  query  string  false  "开始时间"
// @Param        end_time    query  string  false  "结束时间"
// @Success      200  {object}  xresponse.Response
// @Router       /system/ai/proxy-logs [get]
func (h *AIProxyLogHandler) List(c *gin.Context) {
	p := service.GetPagination(c)
	var userID uint
	if s := c.Query("user_id"); s != "" {
		if id, err := strconv.ParseUint(s, 10, 64); err == nil {
			userID = uint(id)
		}
	}
	list, total, err := h.svc.List(c.Request.Context(), p.Page, p.PageSize, service.ListAIProxyLogRequest{
		UserID:    userID,
		Username:  c.Query("username"),
		Status:    c.Query("status"),
		StartTime: c.Query("start_time"),
		EndTime:   c.Query("end_time"),
	})
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{
		"list":  list,
		"total": total,
		"page":  p.Page,
		"size":  p.PageSize,
	})
}

// GetByID 调用日志详情
// @Summary      模型代理调用日志详情
// @Description  单条调用日志详情（含输入消息 prompt_json、模型回复 response_text 与错误信息）
// @Tags         模型代理
// @Produce      json
// @Security     BearerAuth
// @Param        id   path      int  true  "日志ID"
// @Success      200  {object}  xresponse.Response{data=model.SysAIProxyLog}
// @Router       /system/ai/proxy-logs/{id} [get]
func (h *AIProxyLogHandler) GetByID(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	log, err := h.svc.GetByID(c.Request.Context(), uint(id))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.Fail(c, errcode.ErrNotFound, "日志不存在")
			return
		}
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, log)
}

// Stats 用量统计
// @Summary      模型代理用量统计
// @Description  时间范围内汇总(调用次数/活跃员工/失败数/token)、按员工聚合、按日趋势与按模型分布
// @Tags         模型代理
// @Produce      json
// @Security     BearerAuth
// @Param        start_time  query  string  false  "开始时间(YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss)"
// @Param        end_time    query  string  false  "结束时间(YYYY-MM-DD 按当天 23:59:59 处理)"
// @Success      200  {object}  xresponse.Response{data=service.AIProxyStats}
// @Router       /system/ai/proxy-stats [get]
func (h *AIProxyLogHandler) Stats(c *gin.Context) {
	stats, err := h.svc.Stats(c.Request.Context(), c.Query("start_time"), c.Query("end_time"))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, stats)
}
