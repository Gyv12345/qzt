package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/module/crm/service"
	"qzt-go-server/internal/module/system/errcode"
	response "qzt-go-server/pkg/xresponse"
)

// CustomerValueHandler P-F12 客户价值分析(RFM)。
type CustomerValueHandler struct {
	svc *service.CustomerValueService
}

func NewCustomerValueHandler() *CustomerValueHandler {
	return &CustomerValueHandler{svc: service.NewCustomerValueService()}
}

// List 客户价值分页(物化表直查;segment 空=全部)
// @Summary  客户价值分页
// @Description 按八象限分层/客户名筛选,金额降序;数据为最近一次刷新的物化结果
// @Tags     客户价值分析
// @Produce  json
// @Param    page query int false "页码,默认1"
// @Param    page_size query int false "每页条数,默认20"
// @Param    segment query string false "八象限分层,如 重要价值客户"
// @Param    keyword query string false "客户名模糊"
// @Success  200  {object}  xresponse.Response
// @Router   /crm/customer-values [get]
func (h *CustomerValueHandler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	list, total, err := h.svc.List(c.Request.Context(), page, pageSize, c.Query("segment"), c.Query("keyword"))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

// Distribution 八象限分布
// @Summary  客户价值八象限分布
// @Description 各分层客户数(全量计数)
// @Tags     客户价值分析
// @Produce  json
// @Success  200  {object}  xresponse.Response
// @Router   /crm/customer-values/distribution [get]
func (h *CustomerValueHandler) Distribution(c *gin.Context) {
	dist, err := h.svc.Distribution(c.Request.Context())
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, dist)
}

// Refresh 手动全量重算
// @Summary  客户价值手动重算
// @Description 聚合全部客户三指标并重建物化表,返回物化客户数
// @Tags     客户价值分析
// @Produce  json
// @Success  200  {object}  xresponse.Response
// @Router   /crm/customer-values/refresh [post]
func (h *CustomerValueHandler) Refresh(c *gin.Context) {
	n, err := h.svc.RefreshAll(c.Request.Context())
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"computed": n})
}
