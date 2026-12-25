package handler

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/system/errcode"
	"qzt-go-server/internal/module/system/service"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/pkg/demoguard"
	"qzt-go-server/internal/repository"
	response "qzt-go-server/pkg/xresponse"
)

type AuthHandler struct {
	svc      *service.AuthService
	wecomSvc *service.WecomAuthService
}

func NewAuthHandler() *AuthHandler {
	return &AuthHandler{
		svc:      service.NewAuthService(),
		wecomSvc: service.NewWecomAuthService(),
	}
}

// Login 登录
// @Summary      登录
// @Description  用户名密码登录,返回 access/refresh 双令牌;失败按 (username,ip) 限流。验证码开关开启时需带 captcha_id/captcha_code;已绑定 2FA 的用户返回 need_2fa=true+ticket(两段式),携 ticket+动态码调 /system/auth/login/2fa 完成登录
// @Tags         认证
// @Accept       json
// @Produce      json
// @Param        body  body      service.LoginRequest   true  "登录请求"
// @Success      200   {object}  xresponse.Response{data=service.LoginResponse}
// @Failure      200   {object}  xresponse.Response  "code=20003 用户名或密码错误"
// @Router       /system/auth/login [post]
func (h *AuthHandler) Login(c *gin.Context) {
	var req service.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}

	// 信任设备 Cookie(用户首次 2FA 勾选"30 天内免验证"时下发;有效则本次免动态码)
	trustCookie, _ := c.Cookie(service.TrustDeviceCookieName)
	res, err := h.svc.Login(c.Request.Context(), &req, c.ClientIP(), trustCookie)
	if err != nil {
		// 审计失败登录：用尝试的用户名，userID 记 0
		middleware.RecordLogin(c, "登录", 0, req.Username, false, err.Error())
		response.Fail(c, errcode.ErrPasswordWrong, err.Error())
		return
	}

	if res.Need2FA {
		// 两段式第一段:账密验证通过,等待动态码;完成登录的审计与根账户提醒在 Login2FA
		middleware.RecordLogin(c, "登录", res.UserID, req.Username, true, "账密验证通过,等待 2FA 二次验证")
		response.OK(c, res)
		return
	}

	middleware.RecordLogin(c, "登录", res.UserID, req.Username, true, "")
	// 根账户(admin)登录成功即时提醒本人:带 IP 归属地的企微/SSE 推送,
	// 非本人登录时真超管能第一时间发现并改密。
	if res.UserID == service.RootAccountID {
		service.AlertRootAccountLogin(c.Request.Context(), c.ClientIP())
	}
	response.OK(c, res)
}

// GetCaptcha 登录图形验证码
// @Summary      获取登录验证码
// @Description  生成数字图形验证码(base64 PNG);开关 system.login.captcha.enabled 关闭时前端不展示,端点保持可用
// @Tags         认证
// @Produce      json
// @Success      200  {object}  xresponse.Response{data=service.CaptchaResult}
// @Router       /system/auth/captcha [get]
func (h *AuthHandler) GetCaptcha(c *gin.Context) {
	res, err := service.GenCaptcha()
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, res)
}

// Login2FA 登录二次验证
// @Summary      登录二次验证(2FA)
// @Description  携第一段返回的 ticket 与验证器动态码完成登录;票据一次性消费,验码失败需重新走账密登录
// @Tags         认证
// @Accept       json
// @Produce      json
// @Param        body  body      service.Login2FARequest  true  "二次验证请求"
// @Success      200   {object}  xresponse.Response{data=service.LoginResponse}
// @Failure      200   {object}  xresponse.Response  "code=20003 动态码错误或已过期"
// @Router       /system/auth/login/2fa [post]
func (h *AuthHandler) Login2FA(c *gin.Context) {
	var req service.Login2FARequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	res, err := h.svc.Login2FA(c.Request.Context(), &req)
	if err != nil {
		middleware.RecordLogin(c, "2FA登录", 0, "", false, err.Error())
		response.Fail(c, errcode.ErrPasswordWrong, err.Error())
		return
	}
	// 勾选"这台设备 30 天内不再验证":下发 HttpOnly + SameSite=Lax 信任 Cookie
	// (安全审计 X-06:显式 SameSite 防跨站请求携带;当前域全站路径)。
	if res.TrustDeviceToken != "" {
		c.SetSameSite(http.SameSiteLaxMode)
		c.SetCookie(service.TrustDeviceCookieName, res.TrustDeviceToken,
			service.TrustDeviceCookieMaxAge, "/", "", true, true)
	}
	middleware.RecordLogin(c, "登录", res.UserID, res.Username, true, "2FA 二次验证通过")
	if res.UserID == service.RootAccountID {
		service.AlertRootAccountLogin(c.Request.Context(), c.ClientIP())
	}
	response.OK(c, res)
}

// Refresh 刷新令牌
// @Summary      刷新令牌
// @Description  用 refresh token 换取新的 access/refresh 令牌对
// @Tags         认证
// @Accept       json
// @Produce      json
// @Param        body  body      service.RefreshRequest  true  "刷新请求"
// @Success      200   {object}  xresponse.Response{data=service.LoginResponse}
// @Router       /system/auth/refresh [post]
func (h *AuthHandler) Refresh(c *gin.Context) {
	var req service.RefreshRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	res, err := h.svc.Refresh(c.Request.Context(), &req)
	if err != nil {
		response.Fail(c, errcode.ErrTokenInvalid, err.Error())
		return
	}
	response.OK(c, res)
}

// Logout 登出
// @Summary      登出
// @Description  将当前 token 加入黑名单,使其立即失效
// @Tags         认证
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response
// @Router       /system/auth/logout [post]
func (h *AuthHandler) Logout(c *gin.Context) {
	authHeader := c.GetHeader("Authorization")
	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) == 2 {
		h.svc.Logout(c.Request.Context(), parts[1])
	}

	userID := middleware.GetUserID(c)
	cache.ClearUserPermissions(userID)

	middleware.RecordLogin(c, "登出", userID, middleware.GetUsername(c), true, "")
	response.OK(c, nil)
}

// GetProfile 当前用户信息
// @Summary      当前用户信息
// @Description  获取登录用户的个人资料(含角色)
// @Tags         认证
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response{data=model.SysUser}
// @Router       /system/auth/profile [get]
func (h *AuthHandler) GetProfile(c *gin.Context) {
	userID := middleware.GetUserID(c)
	userSvc := service.NewUserService()
	user, err := userSvc.GetProfile(c.Request.Context(), userID)
	if err != nil {
		response.Fail(c, errcode.ErrUserNotFound, err.Error())
		return
	}
	// 查关联员工信息(工号/姓名/部门/岗位/入职日期)
	type employeeBrief struct {
		EmpNo     string `json:"emp_no"`
		Name      string `json:"name"`
		DeptName  string `json:"dept_name"`
		PosName   string `json:"pos_name"`
		EntryDate string `json:"entry_date"`
		Status    int8   `json:"status"`
	}
	var emp *employeeBrief
	repository.DBFrom(c.Request.Context()).
		Table("hrm_employee e").
		Select("e.emp_no, e.name, d.name as dept_name, p.name as pos_name, e.entry_date, e.status").
		Joins("LEFT JOIN hrm_department d ON d.id = e.department_id AND d.deleted_at IS NULL").
		Joins("LEFT JOIN hrm_position p ON p.id = e.position_id AND p.deleted_at IS NULL").
		Where("e.user_id = ? AND e.deleted_at IS NULL", userID).
		Scan(&emp)

	response.OK(c, gin.H{
		"id":            user.ID,
		"username":      user.Username,
		"nickname":      user.Nickname,
		"avatar":        user.Avatar,
		"email":         user.Email,
		"phone":         user.Phone,
		"status":        user.Status,
		"wecom_user_id": user.WecomUserID,
		"dept_id":       user.DeptID,
		"leader_id":     user.LeaderID,
		"roles":         user.Roles,
		"created_at":    user.CreatedAt,
		"updated_at":    user.UpdatedAt,
		"employee":      emp,
	})
}

// UpdateProfile 修改个人信息
// @Summary      修改个人信息
// @Description  修改昵称/头像/邮箱/手机(不允许改用户名/密码/角色/状态)
// @Tags         认证
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        body  body      service.UpdateProfileRequest  true  "修改资料请求"
// @Success      200   {object}  xresponse.Response{data=model.SysUser}
// @Router       /system/auth/profile [put]
func (h *AuthHandler) UpdateProfile(c *gin.Context) {
	// 演示模式护栏:公开演示期间冻结个人资料修改(GET 放行),防访客涂改
	// 真实 admin 账户的昵称/头像/邮箱/手机。
	if demoguard.Enabled(c.Request.Context()) {
		response.Fail(c, errcode.ErrForbidden, "演示模式不可修改账号资料")
		return
	}
	var req service.UpdateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	userID := middleware.GetUserID(c)
	user, err := h.svc.UpdateProfile(c.Request.Context(), userID, &req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, user)
}

// ChangePassword 修改密码
// @Summary      修改密码
// @Description  校验旧密码后更新新密码,同时使所有旧会话失效(需重新登录)
// @Tags         认证
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        body  body      service.ChangePasswordRequest  true  "修改密码请求"
// @Success      200   {object}  xresponse.Response
// @Router       /system/auth/password [put]
func (h *AuthHandler) ChangePassword(c *gin.Context) {
	// 演示模式护栏:公开演示期间冻结改密(个人中心入口一并冻结),
	// 防访客改掉 admin 密码把所有演示访客与真超管一起锁死。
	if demoguard.Enabled(c.Request.Context()) {
		response.Fail(c, errcode.ErrForbidden, "演示模式不可修改账号密码")
		return
	}
	var req service.ChangePasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	userID := middleware.GetUserID(c)
	if err := h.svc.ChangePassword(c.Request.Context(), userID, &req); err != nil {
		response.Fail(c, errcode.ErrPasswordWrong, err.Error())
		return
	}
	response.OK(c, nil)
}

// ── 企业微信绑定/解绑 ──

// WecomBindQrcode 获取企微绑定扫码 URL
// @Summary      获取企微绑定扫码URL
// @Description  返回企业微信授权页 URL,扫码后用 code 调 bind 接口完成绑定
// @Tags         认证
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response
// @Router       /system/auth/wecom/bind-qrcode [get]
func (h *AuthHandler) WecomBindQrcode(c *gin.Context) {
	userID := middleware.GetUserID(c)
	url, state, err := h.wecomSvc.GetBindQrcodeURL(c.Request.Context(), userID)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"url": url, "state": state})
}

// WecomBind 绑定企业微信
// @Summary      绑定企业微信
// @Description  用企微扫码 code 绑定到当前用户。若该企微ID已绑定其他账号则拒绝。
// @Tags         认证
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        body  body  object  true  "绑定请求"  example({"code":"AUTH_CODE"})
// @Success      200   {object}  xresponse.Response
// @Router       /system/auth/wecom/bind [post]
func (h *AuthHandler) WecomBind(c *gin.Context) {
	// 演示模式护栏:冻结企微绑定,防访客把自己的企微绑到 admin 账户,
	// 截走真超管的安全告警与业务通知。
	if demoguard.Enabled(c.Request.Context()) {
		response.Fail(c, errcode.ErrForbidden, "演示模式不可修改账号绑定")
		return
	}
	var body struct {
		Code  string `json:"code" binding:"required"`
		State string `json:"state"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	userID := middleware.GetUserID(c)
	if err := h.wecomSvc.BindWecom(c.Request.Context(), userID, body.Code); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// WecomUnbind 解绑企业微信
// @Summary      解绑企业微信
// @Description  清空当前用户的企业微信绑定
// @Tags         认证
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response
// @Router       /system/auth/wecom/bind [delete]
func (h *AuthHandler) WecomUnbind(c *gin.Context) {
	// 演示模式护栏:冻结企微解绑(与绑定同口径,防解绑真超管的告警通道)。
	if demoguard.Enabled(c.Request.Context()) {
		response.Fail(c, errcode.ErrForbidden, "演示模式不可修改账号绑定")
		return
	}
	userID := middleware.GetUserID(c)
	if err := h.wecomSvc.UnbindWecom(c.Request.Context(), userID); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// WecomBindOauthURL 获取企业微信 OAuth 授权 URL(公开)。
// 手机端 wecom-bind.html 页面加载后调用此接口,拿到 OAuth URL 再 JS 跳转。
// 这样 OAuth 在企业微信浏览器内部触发,不会被扫码拦截。
func (h *AuthHandler) WecomBindOauthURL(c *gin.Context) {
	state := c.Query("state")
	if state == "" {
		response.Fail(c, errcode.ErrParam, "state 参数缺失")
		return
	}
	oauthURL, err := h.wecomSvc.GetQrcodeURL(c.Request.Context(), state)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"url": oauthURL})
}

// WecomBindRedirect 企业微信绑定回调(GET,公开)。
// 企业微信 OAuth 重定向到这里(302),后端直接完成绑定后跳转到前端结果页。
// 这样不依赖 SPA 在手机上加载——即使 SPA 缓存打不开,绑定也已完成。
// @Summary      企业微信绑定回调重定向(公开)
// @Description  企业微信扫码后重定向到此端点,后端完成绑定后 302 跳到前端结果页
// @Tags         认证
// @Produce      json
// @Param        code   query  string  true  "企业微信授权码"
// @Param        state  query  string  true  "CSRF state"
// @Success      302  {string}  string  "Redirect"
// @Router       /system/auth/wecom/bind-callback [get]
func (h *AuthHandler) WecomBindRedirect(c *gin.Context) {
	code := c.Query("code")
	state := c.Query("state")
	result := "success"
	msg := ""
	if code == "" || state == "" {
		result = "failed"
		msg = "回调参数缺失"
	} else if err := h.wecomSvc.BindByState(c.Request.Context(), code, state); err != nil {
		result = "failed"
		msg = err.Error()
	}
	// 302 跳到前端结果页
	target := "https://" + c.Request.Host + "/auth/wecom/bind?result=" + result
	if msg != "" {
		target += "&msg=" + url.QueryEscape(msg)
	}
	c.Redirect(302, target)
}

// WecomBindCallback 企业微信绑定回调(公开,无需JWT)
// @Summary      企业微信绑定回调(公开)
// @Description  跨设备扫码绑定的回调端点,用 state 关联用户,无需登录态
// @Tags         认证
// @Accept       json
// @Produce      json
// @Param        body  body  object  true  "回调参数"  example({"code":"AUTH_CODE","state":"bind_1_abc"})
// @Success      200   {object}  xresponse.Response
// @Router       /system/auth/wecom/bind-callback [post]
func (h *AuthHandler) WecomBindCallback(c *gin.Context) {
	var body struct {
		Code  string `json:"code" binding:"required"`
		State string `json:"state" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	if err := h.wecomSvc.BindByState(c.Request.Context(), body.Code, body.State); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// WecomBindStatus 查询当前用户的企业微信绑定状态(桌面端轮询用)
// @Summary      企业微信绑定状态
// @Description  返回当前用户是否已绑定企业微信,供桌面端轮询
// @Tags         认证
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response
// @Router       /system/auth/wecom/bind-status [get]
func (h *AuthHandler) WecomBindStatus(c *gin.Context) {
	userID := middleware.GetUserID(c)
	bound, wecomUserID := h.wecomSvc.GetBindStatus(c.Request.Context(), userID)
	response.OK(c, gin.H{"bound": bound, "wecom_user_id": wecomUserID})
}

// GetPermissions 当前用户权限
// @Summary      当前用户权限列表
// @Description  获取登录用户的权限标识列表(按钮级权限串)
// @Tags         认证
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response{data=[]string}
// @Router       /system/auth/permissions [get]
func (h *AuthHandler) GetPermissions(c *gin.Context) {
	userID := middleware.GetUserID(c)

	// Try cache first
	if perms, ok := cache.GetUserPermissions(userID); ok {
		response.OK(c, perms)
		return
	}

	menuSvc := service.NewMenuService()
	perms, err := menuSvc.GetUserPermissions(c.Request.Context(), userID)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}

	cache.SetUserPermissions(userID, perms)
	response.OK(c, perms)
}

// ── 企业微信扫码登录 ──

// WecomQrcode 获取企业微信扫码授权 URL
// @Summary      企业微信扫码授权URL
// @Description  返回企业微信 OAuth2 授权页 URL。mode=scan(默认)桌面端轮询出码;mode=app 手机企微内静默授权登录。需先在系统配置中启用企业微信。
// @Tags         认证
// @Produce      json
// @Param        mode  query  string  false  "scan=桌面端轮询出码 / app=手机企微内同步登录"  default(scan)
// @Success      200  {object}  xresponse.Response
// @Router       /system/auth/wecom/qrcode [get]
func (h *AuthHandler) WecomQrcode(c *gin.Context) {
	mode := c.DefaultQuery("mode", "scan")
	url, state, err := h.wecomSvc.GetLoginQrcodeURL(c.Request.Context(), mode)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"url": url, "state": state})
}

// WecomCallback 企业微信扫码回调
// @Summary      企业微信扫码登录回调
// @Description  接收企业微信回调的 code,换取用户身份并签发 JWT。仅已绑定企业微信的账号可登录。桌面端轮询模式(state 以 login_ 开头)不直接回传 token,改为存 Redis 供 PC 轮询。
// @Tags         认证
// @Accept       json
// @Produce      json
// @Param        body  body  object  true  "回调请求"  example({"code":"AUTH_CODE","state":"xxx"})
// @Success      200   {object}  xresponse.Response{data=service.LoginResponse}
// @Router       /system/auth/wecom/callback [post]
func (h *AuthHandler) WecomCallback(c *gin.Context) {
	var body struct {
		Code  string `json:"code" binding:"required"`
		State string `json:"state"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	resp, isScanPoll, err := h.wecomSvc.LoginByCode(c.Request.Context(), body.Code, body.State)
	if err != nil {
		// 桌面扫码模式:把错误存票据,供 PC 轮询即时获知失败原因(如未绑定)
		h.wecomSvc.StoreLoginError(c.Request.Context(), body.State, err.Error())
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	middleware.RecordLogin(c, "企业微信扫码登录", resp.UserID, resp.Username, true, "")
	if resp.UserID == service.RootAccountID {
		service.AlertRootAccountLogin(c.Request.Context(), c.ClientIP())
	}
	// 桌面端轮询模式:token 已存 Redis 供 PC 轮询,这里提示扫码端(手机)回电脑端
	if isScanPoll {
		response.OK(c, gin.H{"scan_login": true, "message": "登录成功,请在电脑端查看"})
		return
	}
	response.OK(c, resp)
}

// WecomLoginStatus 桌面端轮询扫码登录状态
// @Summary      企业微信扫码登录状态轮询
// @Description  桌面端出码后轮询此接口。status=success 时返回登录 token;waiting=等待扫码完成;expired=二维码过期需重新出码。
// @Tags         认证
// @Produce      json
// @Param        state  query  string  true  "出码时返回的 state"
// @Success      200  {object}  xresponse.Response
// @Router       /system/auth/wecom/login-status [get]
func (h *AuthHandler) WecomLoginStatus(c *gin.Context) {
	state := c.Query("state")
	if state == "" {
		response.Fail(c, errcode.ErrParam, "参数错误: state 不能为空")
		return
	}
	status, resp, errMsg := h.wecomSvc.PollLoginStatus(c.Request.Context(), state)
	if status == "error" {
		response.OK(c, gin.H{"status": "error", "message": errMsg})
		return
	}
	if status == "success" && resp != nil {
		response.OK(c, gin.H{
			"status":        "success",
			"access_token":  resp.AccessToken,
			"refresh_token": resp.RefreshToken,
			"access_expire": resp.AccessExpire,
			"user_id":       resp.UserID,
			"username":      resp.Username,
			"nickname":      resp.Nickname,
		})
		return
	}
	response.OK(c, gin.H{"status": status})
}

// Setup2FA 生成 2FA 绑定密钥
// @Summary      生成 2FA 绑定密钥
// @Description  为当前用户生成 TOTP 密钥与 otpauth URL(前端渲染二维码);已开启用户返回错误,解绑后才能重新绑定
// @Tags         认证
// @Produce      json
// @Success      200  {object}  xresponse.Response{data=service.Setup2FAResponse}
// @Router       /system/auth/2fa/setup [post]
func (h *AuthHandler) Setup2FA(c *gin.Context) {
	res, err := h.svc.Setup2FA(c.Request.Context(), middleware.GetUserID(c))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, res)
}

// Enable2FA 确认开启 2FA
// @Summary      确认开启 2FA
// @Description  校验 setup 密钥生成的 6 位动态码,通过后落库并踢下线(下次登录走 2FA)
// @Tags         认证
// @Accept       json
// @Produce      json
// @Param        body  body      service.Enable2FARequest  true  "密钥+动态码"
// @Success      200   {object}  xresponse.Response
// @Router       /system/auth/2fa/enable [post]
func (h *AuthHandler) Enable2FA(c *gin.Context) {
	var req service.Enable2FARequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	if err := h.svc.Enable2FA(c.Request.Context(), middleware.GetUserID(c), &req); err != nil {
		if err.Error() == "动态码错误或已过期" {
			response.Fail(c, errcode.ErrPasswordWrong, err.Error())
			return
		}
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"message": "双重验证已开启,请重新登录"})
}

// Disable2FA 关闭 2FA
// @Summary      关闭 2FA
// @Description  验密码后关闭本人的双重验证并踢下线
// @Tags         认证
// @Accept       json
// @Produce      json
// @Param        body  body      service.Disable2FARequest  true  "密码确认"
// @Success      200   {object}  xresponse.Response
// @Router       /system/auth/2fa/disable [post]
func (h *AuthHandler) Disable2FA(c *gin.Context) {
	var req service.Disable2FARequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	if err := h.svc.Disable2FA(c.Request.Context(), middleware.GetUserID(c), &req); err != nil {
		if err.Error() == "密码错误" {
			response.Fail(c, errcode.ErrPasswordWrong, err.Error())
			return
		}
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"message": "双重验证已关闭,请重新登录"})
}
