package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/module/system/errcode"
	"qzt-go-server/internal/module/system/service"
	response "qzt-go-server/pkg/xresponse"
)

type CurrencyHandler struct {
	svc *service.CurrencyService
}

func NewCurrencyHandler() *CurrencyHandler {
	return &CurrencyHandler{svc: service.NewCurrencyService()}
}

// List 币种列表
// @Summary      币种列表
// @Tags         币种与汇率
// @Produce      json
// @Security     BearerAuth
// @Param        page       query  int     false  "页码(默认1)"
// @Param        page_size  query  int     false  "每页条数(默认10,最大100)"
// @Success      200  {object}  xresponse.Response
// @Router       /system/currencies [get]
func (h *CurrencyHandler) List(c *gin.Context) {
	p := service.GetPagination(c)
	list, total, err := h.svc.List(c.Request.Context(), p.Page, p.PageSize)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

// ListEnabled 启用币种(不分页,供下拉与换算)
// @Summary      启用币种
// @Description  返回全部启用币种,供显示币种下拉与金额换算
// @Tags         币种与汇率
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response{data=[]model.SysCurrency}
// @Router       /system/currencies/enabled [get]
func (h *CurrencyHandler) ListEnabled(c *gin.Context) {
	list, err := h.svc.ListEnabled(c.Request.Context())
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, list)
}

// Create 新增币种
// @Summary      新增币种
// @Tags         币种与汇率
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        body  body      service.SaveCurrencyRequest  true  "币种请求"
// @Success      200   {object}  xresponse.Response
// @Router       /system/currencies [post]
func (h *CurrencyHandler) Create(c *gin.Context) {
	var req service.SaveCurrencyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	if err := h.svc.Create(c.Request.Context(), &req); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// Update 更新币种
// @Summary      更新币种
// @Tags         币种与汇率
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id    path      int                         true  "币种ID"
// @Param        body  body      service.SaveCurrencyRequest  true  "币种请求"
// @Success      200   {object}  xresponse.Response
// @Router       /system/currencies/{id} [put]
func (h *CurrencyHandler) Update(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	var req service.SaveCurrencyRequest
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

// Delete 删除币种
// @Summary      删除币种
// @Tags         币种与汇率
// @Produce      json
// @Security     BearerAuth
// @Param        id   path      int  true  "币种ID"
// @Success      200  {object}  xresponse.Response
// @Router       /system/currencies/{id} [delete]
func (h *CurrencyHandler) Delete(c *gin.Context) {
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
