package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/marketing/service"
	"qzt-go-server/internal/module/system/errcode"
	response "qzt-go-server/pkg/xresponse"
)

// ChannelHandler P3 表单渠道管理。
type ChannelHandler struct {
	svc *service.FormChannelService
}

func NewChannelHandler() *ChannelHandler {
	return &ChannelHandler{svc: service.NewFormChannelService()}
}

// List 渠道列表
// @Summary  表单渠道列表
// @Tags     营销-线索中心
// @Produce  json
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/channels [get]
func (h *ChannelHandler) List(c *gin.Context) {
	list, err := h.svc.List(c.Request.Context())
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, list)
}

// Create 创建渠道
// @Summary  创建表单渠道
// @Tags     营销-线索中心
// @Accept   json
// @Produce  json
// @Param    body body service.FormChannelPayload true "渠道信息"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/channels [post]
func (h *ChannelHandler) Create(c *gin.Context) {
	var req service.FormChannelPayload
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	ch, err := h.svc.Create(c.Request.Context(), &req, middleware.GetUserID(c))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, ch)
}

// Update 编辑渠道
// @Summary  编辑表单渠道
// @Tags     营销-线索中心
// @Accept   json
// @Produce  json
// @Param    id path int true "渠道ID"
// @Param    body body service.FormChannelPayload true "渠道信息"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/channels/{id} [put]
func (h *ChannelHandler) Update(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	var req service.FormChannelPayload
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	if err := h.svc.Update(c.Request.Context(), uint(id), &req); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// Delete 删除渠道
// @Summary  删除表单渠道
// @Tags     营销-线索中心
// @Produce  json
// @Param    id path int true "渠道ID"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/channels/{id} [delete]
func (h *ChannelHandler) Delete(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	if err := h.svc.Delete(c.Request.Context(), uint(id)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// PoolLeadHandler P3 线索池。
type PoolLeadHandler struct {
	svc *service.PoolLeadService
}

func NewPoolLeadHandler() *PoolLeadHandler {
	return &PoolLeadHandler{svc: service.NewPoolLeadService()}
}

// Page 池分页(附带查重标记)
// @Summary  线索池分页
// @Tags     营销-线索中心
// @Produce  json
// @Param    page query int false "页码"
// @Param    page_size query int false "每页条数"
// @Param    channel_id query int false "渠道ID"
// @Param    status query int false "状态 0待处理 1已转 2已忽略"
// @Param    keyword query string false "电话/姓名/公司"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/pool-leads [get]
func (h *PoolLeadHandler) Page(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	channelID, _ := strconv.ParseUint(c.DefaultQuery("channel_id", "0"), 10, 64)
	var status *int8
	if raw := c.Query("status"); raw != "" {
		if v, err := strconv.ParseInt(raw, 10, 8); err == nil {
			sv := int8(v)
			status = &sv
		}
	}
	list, total, err := h.svc.Page(c.Request.Context(), page, pageSize, uint(channelID), status, c.Query("keyword"))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

// ConvertRequestBody 转化请求体。
type ConvertRequestBody struct {
	Force bool `json:"force"`
}

// Convert 一键转 CRM 线索
// @Summary  池线索转 CRM
// @Description 查重命中(同电话已有 CRM 线索)且未带 force 时拒绝并返回存量线索编号
// @Tags     营销-线索中心
// @Accept   json
// @Produce  json
// @Param    id path int true "池线索ID"
// @Param    body body ConvertRequestBody false "force=强制转化"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/pool-leads/{id}/convert [post]
func (h *PoolLeadHandler) Convert(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	var req ConvertRequestBody
	_ = c.ShouldBindJSON(&req) // body 可选,空 body 视为 force=false
	lead, dup, err := h.svc.Convert(c.Request.Context(), uint(id), &service.ConvertRequest{Force: req.Force})
	if err != nil {
		if dup != nil && dup.Dup {
			// 查重命中:拒绝并明示存量线索编号,前端二次确认后带 force 重试
			response.Fail(c, errcode.ErrParam, "该电话已存在于 CRM 线索(编号 "+dup.LeadNo+"),如确认为同一客户请勿重复录入;如需仍转新线索请勾选强制转化")
			return
		}
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"crm_lead_id": lead.ID, "lead_no": lead.LeadNo})
}

// Ignore 忽略池线索
// @Summary  忽略池线索
// @Tags     营销-线索中心
// @Produce  json
// @Param    id path int true "池线索ID"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/pool-leads/{id}/ignore [post]
func (h *PoolLeadHandler) Ignore(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	if err := h.svc.Ignore(c.Request.Context(), uint(id)); err != nil {
		response.Fail(c, errcode.ErrParam, err.Error())
		return
	}
	response.OK(c, nil)
}

// Submit 公开表单提交(免鉴权,渠道 token 识别)
// @Summary  表单渠道公开提交
// @Description 任意落地页/外部表单 POST JSON 即接入;IP 频控每分钟 3 次
// @Tags     公共接口
// @Accept   json
// @Produce  json
// @Param    token path string true "渠道提交凭证"
// @Param    body body service.FormSubmission true "线索信息"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/public/forms/{token} [post]
func (h *ChannelHandler) Submit(c *gin.Context) {
	var req service.FormSubmission
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "请填写姓名、电话和留言内容")
		return
	}
	_, lead, err := h.svc.Submit(c.Request.Context(), c.Param("token"), c.ClientIP(), &req)
	if err != nil {
		response.Fail(c, errcode.ErrParam, err.Error())
		return
	}
	response.OK(c, gin.H{"id": lead.ID})
}
