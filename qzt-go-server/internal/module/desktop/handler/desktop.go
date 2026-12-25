package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/module/desktop/service"
	"qzt-go-server/internal/module/system/errcode"
	response "qzt-go-server/pkg/xresponse"
)

// DesktopHandler 桌面设备配对接口(AI Workspace P1)。
type DesktopHandler struct{}

func NewDesktopHandler() *DesktopHandler { return &DesktopHandler{} }

// CreatePairing 桌面发起配对
// @Summary  发起设备配对(免登)
// @Tags     桌面设备
// @Accept   json
// @Produce  json
// @Param    body  body  object  true  "{device_name,platform,client_version}"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/auth/device/code [post]
func (h *DesktopHandler) CreatePairing(c *gin.Context) {
	var body struct {
		DeviceName    string `json:"device_name"`
		Platform      string `json:"platform"`
		ClientVersion string `json:"client_version"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.Fail(c, errcode.ErrParam, "参数格式错误")
		return
	}
	out, err := service.CreatePairing(c.Request.Context(), body.DeviceName, body.Platform, body.ClientVersion, c.ClientIP())
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, out)
}

// PollToken 桌面轮询
// @Summary  轮询换取令牌(免登)
// @Tags     桌面设备
// @Accept   json
// @Produce  json
// @Param    body  body  object  true  "{device_code}"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/auth/device/token [post]
func (h *DesktopHandler) PollToken(c *gin.Context) {
	var body struct {
		DeviceCode string `json:"device_code"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.DeviceCode == "" {
		response.Fail(c, errcode.ErrParam, "缺少 device_code")
		return
	}
	out, err := service.PollToken(c.Request.Context(), body.DeviceCode)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, out)
}

// Refresh 桌面刷新令牌
// @Summary  桌面刷新令牌(免登)
// @Tags     桌面设备
// @Accept   json
// @Produce  json
// @Param    body  body  object  true  "{refresh_token}"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/auth/refresh [post]
func (h *DesktopHandler) Refresh(c *gin.Context) {
	var body struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.RefreshToken == "" {
		response.Fail(c, errcode.ErrParam, "缺少 refresh_token")
		return
	}
	out, err := service.RefreshDeviceToken(c.Request.Context(), body.RefreshToken)
	if err != nil {
		response.Fail(c, errcode.ErrUnauthorized, err.Error())
		return
	}
	response.OK(c, out)
}

// TxnDetail 授权页事务详情
// @Summary  授权事务详情(登录)
// @Tags     桌面设备
// @Produce  json
// @Security BearerAuth
// @Param    userCode  path  string  true  "配对码"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/auth/device/txn/{userCode} [get]
func (h *DesktopHandler) TxnDetail(c *gin.Context) {
	out, err := service.TxnDetail(c.Request.Context(), c.Param("userCode"))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, out)
}

// AuthorizeTxn 确认授权
// @Summary  确认授权(登录)
// @Tags     桌面设备
// @Produce  json
// @Security BearerAuth
// @Param    userCode  path  string  true  "配对码"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/auth/device/txn/{userCode}/authorize [post]
func (h *DesktopHandler) AuthorizeTxn(c *gin.Context) {
	userID := middleware.GetUserID(c)
	if err := service.AuthorizeTxn(c.Request.Context(), c.Param("userCode"), userID); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// DenyTxn 拒绝授权
// @Summary  拒绝授权(登录)
// @Tags     桌面设备
// @Produce  json
// @Security BearerAuth
// @Param    userCode  path  string  true  "配对码"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/auth/device/txn/{userCode}/deny [post]
func (h *DesktopHandler) DenyTxn(c *gin.Context) {
	userID := middleware.GetUserID(c)
	if err := service.DenyTxn(c.Request.Context(), c.Param("userCode"), userID); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// ListDevices 设备列表
// @Summary  我的设备列表(登录)
// @Tags     桌面设备
// @Produce  json
// @Security BearerAuth
// @Param    mine  query  string  false  "仅本人设备(1=强制本人,个人中心「设备管理」页签用;缺省超管看全量)"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/devices [get]
func (h *DesktopHandler) ListDevices(c *gin.Context) {
	userID := middleware.GetUserID(c)
	super := false
	// mine=1:强制只看本人设备(个人中心「设备管理」页签用,超管也不例外)
	if c.Query("mine") != "1" {
		for _, role := range middleware.GetRoleCodes(c) {
			if role == model.SuperAdminRoleCode {
				super = true
				break
			}
		}
	}
	rows, err := service.ListDevices(c.Request.Context(), userID, super)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, rows)
}

// RevokeDevice 撤销设备
// @Summary  撤销设备(登录;本人或超管)
// @Tags     桌面设备
// @Produce  json
// @Security BearerAuth
// @Param    id  path  int  true  "设备ID"
// @Success  200  {object}  xresponse.Response
// @Router   /desktop/devices/{id} [delete]
func (h *DesktopHandler) RevokeDevice(c *gin.Context) {
	userID := middleware.GetUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		response.Fail(c, errcode.ErrParam, "设备ID无效")
		return
	}
	super := false
	for _, role := range middleware.GetRoleCodes(c) {
		if role == model.SuperAdminRoleCode {
			super = true
			break
		}
	}
	if err := service.RevokeDevice(c.Request.Context(), userID, uint(id), super); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}
