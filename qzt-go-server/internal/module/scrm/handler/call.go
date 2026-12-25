package handler

// call.go 云外呼回拨管理端 handler。
// 鉴权:Auth+OperationLog+CasbinRBAC(路由组挂);数据权限:客户归属校验+通话按发起人 datascope。

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"

	"qzt-go-server/internal/module/scrm/service"
	"qzt-go-server/internal/module/system/errcode"
	"qzt-go-server/internal/pkg/datascope"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xlogger"
	"qzt-go-server/pkg/xresponse"

	"github.com/gin-gonic/gin"
)

// CallHandler 通话记录。
type CallHandler struct{}

func NewCallHandler() *CallHandler { return &CallHandler{} }

// Dial 发起回拨(POST /scrm/calls/dial)。
//
//	@Summary		SCRM发起回拨
//	@Description	经外呼线路双呼销售与客户(供应商经 sys_config scrm.callout.provider 切换,默认 mock)
//	@Tags			scrm
//	@Produce		json
//	@Param			body	body	service.DialRequest	true	"{customer_id, contact_id?, customer_phone, sales_phone?}"
//	@Success		200		{object}	xresponse.Response
//	@Router			/scrm/calls/dial [post]
func (h *CallHandler) Dial(c *gin.Context) {
	var req service.DialRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误: customer_id/customer_phone 必填")
		return
	}
	userID := c.GetUint("user_id")
	row, err := service.NewCallService().Dial(c.Request.Context(), userID, callerPhone(c), &req)
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, row)
}

// Page 通话清单(GET /scrm/calls?customer_id=&status=&page=&page_size=)。
//
//	@Summary		SCRM通话清单
//	@Description	通话记录分页(datascope 按发起人)
//	@Tags			scrm
//	@Produce		json
//	@Param			customer_id	query		int		false	"按客户筛选"
//	@Param			status		query		int		false	"1呼叫中 2已接通 3已完成 4未接通"
//	@Success		200			{object}	xresponse.Response
//	@Router			/scrm/calls [get]
func (h *CallHandler) Page(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	customerID, _ := strconv.ParseUint(c.Query("customer_id"), 10, 64)
	var status *int8
	if v := c.Query("status"); v != "" {
		b, err := strconv.ParseInt(v, 10, 8)
		if err == nil {
			sb := int8(b)
			status = &sb
		}
	}
	var cond *repository.Cond
	if cond = datascope.BuildCond(c.Request.Context(), "owner_id"); cond == nil {
		cond = &repository.Cond{Query: "1=1"}
	}
	list, total, err := service.NewCallService().PageList(c.Request.Context(),
		page, pageSize, uint(customerID), status, cond)
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, gin.H{"list": list, "total": total})
}

// MockFinish 模拟完成(POST /scrm/calls/:id/mock-finish,仅 mock 供应商可用)。
//
//	@Summary		SCRM模拟通话完成
//	@Description	骨架验证用:将 mock 通话置为完成并自动写跟进
//	@Tags			scrm
//	@Produce		json
//	@Param			id	path	int	true	"通话记录ID"
//	@Success		200	{object}	xresponse.Response
//	@Router			/scrm/calls/{id}/mock-finish [post]
func (h *CallHandler) MockFinish(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	row, err := service.NewCallService().MockFinish(c.Request.Context(), uint(id))
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, row)
}

// ProviderCallback 供应商话单回调(POST /scrm/public/callout/callback,免登录)。
// 安全审计 X-05:必须通过 HMAC 签名校验(X-Scrm-Timestamp + X-Scrm-Signature),
// secret 来自 sys_config scrm.callout.callback_secret;验签失败返回 403。
func (h *CallHandler) ProviderCallback(c *gin.Context) {
	raw, err := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20))
	if err != nil {
		xresponse.OK(c, nil) // 回调端点对无效请求也回 200,避免供应商反复重试
		return
	}
	if err := service.VerifyProviderCallbackSignature(c.Request.Context(), raw,
		c.GetHeader("X-Scrm-Timestamp"), c.GetHeader("X-Scrm-Signature")); err != nil {
		xlogger.ErrorfCtx(c.Request.Context(), "SCRM 话单回调验签失败: %v", err)
		c.String(http.StatusForbidden, "回调验签失败")
		return
	}
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil || body == nil {
		xresponse.OK(c, nil)
		return
	}
	if err := service.NewCallService().HandleProviderCallback(c.Request.Context(), body); err != nil {
		xlogger.ErrorfCtx(c.Request.Context(), "SCRM 话单回调处理失败: %v", err)
	}
	xresponse.OK(c, nil)
}

// callerPhone 取当前登录用户的手机号(sys_user.phone,销售回拨的被叫)。
func callerPhone(c *gin.Context) string {
	userID := c.GetUint("user_id")
	if userID == 0 {
		return ""
	}
	var phone string
	if err := repository.DBFrom(c.Request.Context()).Table("sys_user").
		Select("phone").Where("id = ? AND deleted_at IS NULL", userID).
		Scan(&phone).Error; err != nil {
		xlogger.ErrorfCtx(c.Request.Context(), "读取销售手机号失败 user=%d: %v", userID, err)
		return ""
	}
	return phone
}
