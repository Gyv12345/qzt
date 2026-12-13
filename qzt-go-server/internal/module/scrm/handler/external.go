package handler

// external.go SCRM 企微外部联系人管理端 handler。
// 鉴权:Auth+OperationLog+CasbinRBAC(路由组挂);数据权限在 service 层(datascope)。

import (
	"errors"
	"strconv"

	"qzt-go-server/internal/module/scrm/service"
	"qzt-go-server/internal/module/system/errcode"
	"qzt-go-server/pkg/xresponse"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ExternalHandler 外部联系人管理。
type ExternalHandler struct{}

func NewExternalHandler() *ExternalHandler { return &ExternalHandler{} }

// Page 分页(GET /scrm/external-contacts?bind_status=&keyword=&page=&page_size=)。
//
//	@Summary		SCRM企微客户分页
//	@Description	企微外部联系人镜像分页(含绑定状态/关联客户名);数据权限按跟进员工
//	@Tags			scrm
//	@Produce		json
//	@Param			bind_status	query		int		false	"0未绑定 1自动 2手动;空=全部"
//	@Param			keyword		query		string	false	"关键词(昵称/备注/企业/手机号)"
//	@Param			customer_id	query		int		false	"按关联CRM客户过滤"
//	@Success		200			{object}	xresponse.Response
//	@Router			/scrm/external-contacts [get]
func (h *ExternalHandler) Page(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	var bindStatus *int8
	if v := c.Query("bind_status"); v != "" {
		b, err := strconv.ParseInt(v, 10, 8)
		if err != nil {
			xresponse.Fail(c, errcode.ErrParam, "bind_status 参数非法")
			return
		}
		sb := int8(b)
		bindStatus = &sb
	}
	customerID, _ := strconv.ParseUint(c.Query("customer_id"), 10, 64)
	list, total, err := service.NewSyncService().PageList(c.Request.Context(),
		page, pageSize, bindStatus, c.Query("keyword"), uint(customerID))
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, gin.H{"list": list, "total": total})
}

// Bind 手动绑定(POST /scrm/external-contacts/:id/bind {customer_id, contact_id?})。
//
//	@Summary		SCRM企微客户绑定
//	@Description	手动绑定企微外部联系人到 CRM 客户(+可选联系人)
//	@Tags			scrm
//	@Produce		json
//	@Param			id		path	int		true	"镜像行ID"
//	@Param			body	body	object	true	"{customer_id, contact_id?}"
//	@Success		200		{object}	xresponse.Response
//	@Router			/scrm/external-contacts/{id}/bind [post]
func (h *ExternalHandler) Bind(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var req struct {
		CustomerID uint  `json:"customer_id" binding:"required"`
		ContactID  *uint `json:"contact_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误: customer_id 必填")
		return
	}
	if err := service.NewSyncService().Bind(c.Request.Context(), uint(id), req.CustomerID, req.ContactID); err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, nil)
}

// Unbind 解绑(POST /scrm/external-contacts/:id/unbind)。
//
//	@Summary		SCRM企微客户解绑
//	@Description	解除绑定,回到待认领
//	@Tags			scrm
//	@Produce		json
//	@Param			id	path	int	true	"镜像行ID"
//	@Success		200	{object}	xresponse.Response
//	@Router			/scrm/external-contacts/{id}/unbind [post]
func (h *ExternalHandler) Unbind(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := service.NewSyncService().Unbind(c.Request.Context(), uint(id)); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			xresponse.NotFound(c, "记录不存在")
			return
		}
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, nil)
}

// Delete 人工删除(POST /scrm/external-contacts/:id/delete)。
//
//	@Summary		SCRM企微客户删除
//	@Description	软删镜像行并标记不再同步(后续同步不复活)
//	@Tags			scrm
//	@Produce		json
//	@Param			id	path	int	true	"镜像行ID"
//	@Success		200	{object}	xresponse.Response
//	@Router			/scrm/external-contacts/{id}/delete [post]
func (h *ExternalHandler) Delete(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := service.NewSyncService().Delete(c.Request.Context(), uint(id)); err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, nil)
}

// SyncNow 手动触发同步(POST /scrm/external-contacts/sync,同步进行中直接返回摘要)。
//
//	@Summary		SCRM同步手动触发
//	@Description	全量拉取企微外部联系人并自动绑定,返回同步摘要
//	@Tags			scrm
//	@Produce		json
//	@Success		200	{object}	xresponse.Response
//	@Router			/scrm/external-contacts/sync [post]
func (h *ExternalHandler) SyncNow(c *gin.Context) {
	res, err := service.NewSyncService().Sync(c.Request.Context())
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, res)
}
