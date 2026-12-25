package handler

import (
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/module/kb/service"
	"qzt-go-server/internal/module/system/errcode"
	syservice "qzt-go-server/internal/module/system/service"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xenv"
	"qzt-go-server/pkg/xlogger"
	response "qzt-go-server/pkg/xresponse"
)

// ── 分类 Handler ──

type CategoryHandler struct {
	svc *service.CategoryService
}

func NewCategoryHandler() *CategoryHandler {
	return &CategoryHandler{svc: service.NewCategoryService()}
}

func (h *CategoryHandler) List(c *gin.Context) {
	list, err := h.svc.ListAll(c.Request.Context())
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list})
}

func (h *CategoryHandler) Create(c *gin.Context) {
	var req service.CreateKbCategoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	cat, err := h.svc.Create(c.Request.Context(), &req, middleware.GetUserID(c))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, cat)
}

func (h *CategoryHandler) Update(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var req service.CreateKbCategoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	if err := h.svc.Update(c.Request.Context(), uint(id), &req); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

func (h *CategoryHandler) Delete(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := h.svc.Delete(c.Request.Context(), uint(id)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// ── 文档 Handler ──

type DocumentHandler struct {
	svc *service.DocumentService
}

func NewDocumentHandler() *DocumentHandler {
	return &DocumentHandler{svc: service.NewDocumentService()}
}

// firstNonEmpty 返回第一个非空串(列表筛选参数兜底用)。
func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}

func (h *DocumentHandler) List(c *gin.Context) {
	p := syservice.GetPagination(c)
	categoryID, _ := strconv.ParseUint(c.Query("category_id"), 10, 64)
	list, total, err := h.svc.List(c.Request.Context(), p.Page, p.PageSize, uint(categoryID), firstNonEmpty(c.Query("keyword"), c.Query("title")), c.Query("status"))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

func (h *DocumentHandler) GetByID(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	doc, err := h.svc.GetByID(c.Request.Context(), uint(id))
	if err != nil {
		response.Fail(c, errcode.ErrNotFound, err.Error())
		return
	}
	response.OK(c, doc)
}

func (h *DocumentHandler) Create(c *gin.Context) {
	var req service.CreateDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	doc, err := h.svc.Create(c.Request.Context(), &req, middleware.GetUserID(c))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, doc)
}

func (h *DocumentHandler) Update(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	var req service.UpdateDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	if err := h.svc.Update(c.Request.Context(), uint(id), &req, middleware.GetUserID(c)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

func (h *DocumentHandler) Delete(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if err := h.svc.Delete(c.Request.Context(), uint(id)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// Reindex POST /kb/documents/:id/reindex — 强制重建文档向量切片（P17）。
// @Summary 重建文档向量索引
// @Description 强制重建文档的切片与向量（embedding 未配置时报错）
// @Tags KB
// @Security BearerAuth
// @Param id path int true "文档ID"
// @Success 200 {object} xresponse.Response{data=object{chunks=int}}
// @Router /kb/documents/{id}/reindex [post]
func (h *DocumentHandler) Reindex(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	n, err := h.svc.ReindexDocument(c.Request.Context(), uint(id), middleware.GetUserID(c))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"chunks": n})
}

// ── 版本 Handler ──

type VersionHandler struct {
	svc *service.VersionService
}

func NewVersionHandler() *VersionHandler { return &VersionHandler{svc: service.NewVersionService()} }

func (h *VersionHandler) List(c *gin.Context) {
	docID, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	p := syservice.GetPagination(c)
	list, total, err := h.svc.ListVersions(c.Request.Context(), uint(docID), p.Page, p.PageSize)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

func (h *VersionHandler) Restore(c *gin.Context) {
	docID, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	versionID, _ := strconv.ParseUint(c.Param("versionId"), 10, 64)
	if err := h.svc.Restore(c.Request.Context(), uint(docID), uint(versionID), middleware.GetUserID(c)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// ── 协同编辑 WebSocket Handler ──

// wsUpgrader 协同编辑 WS 升级器:同源校验(安全审计 X-03:此前 CheckOrigin 恒 true)。
// 浏览器会带 Origin:同源(Origin host == 请求 Host)放行;开发环境额外放行
// localhost 源(vite 代理 changeOrigin 改写 Host);非浏览器客户端无 Origin 放行。
var wsUpgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		origin := r.Header.Get("Origin")
		if origin == "" {
			return true
		}
		u, err := url.Parse(origin)
		if err != nil {
			return false
		}
		if strings.EqualFold(u.Host, r.Host) {
			return true
		}
		if xenv.Dev() {
			h := u.Hostname()
			return h == "localhost" || h == "127.0.0.1" || h == "::1"
		}
		return false
	},
}

type CollabHandler struct{}

func NewCollabHandler() *CollabHandler { return &CollabHandler{} }

// collabCanAccess 角色是否对某文档路径拥有 method 权限(Casbin;
// 超管由 rbac_model matcher 放行,此处显式短路一致)。
func collabCanAccess(roles []string, path, method string) bool {
	for _, rc := range roles {
		if rc == model.SuperAdminRoleCode {
			return true
		}
		if ok, err := app.Enforcer.Enforce(rc, path, method); err == nil && ok {
			return true
		}
	}
	return false
}

// CollabTicket POST /kb/documents/:id/collab-ticket — 签发协同编辑一次性票据(30 秒)。
// 长期 access token 不再进 WS URL query(安全审计 X-03:会落 nginx/代理访问日志);
// 本接口走 JWT 鉴权并在服务端做 Casbin 读权限校验,票据绑定 userID+docID。
func (h *CollabHandler) CollabTicket(c *gin.Context) {
	docID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || docID == 0 {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	userID := middleware.GetUserID(c)
	docPath := "/kb/documents/" + strconv.FormatUint(docID, 10)
	if !collabCanAccess(middleware.GetRoleCodes(c), docPath, http.MethodGet) {
		response.Fail(c, errcode.ErrForbidden, "无权限访问该文档")
		return
	}
	ticket, err := cache.IssueCollabTicket(userID, uint(docID))
	if err != nil {
		response.Fail(c, errcode.ErrServer, "签发协同票据失败")
		return
	}
	response.OK(c, gin.H{"ticket": ticket})
}

// HandleCollab GET /kb/documents/:id/collab — WebSocket 协同编辑
func (h *CollabHandler) HandleCollab(c *gin.Context) {
	docID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || docID == 0 {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}

	// 一次性票据鉴权(安全审计 X-03):WS 不走鉴权中间件链,票据由上面的
	// CollabTicket 接口签发(30 秒、单次消费),票据绑定 userID+docID;
	// 不再接受长期 access token 出现在 URL query。
	userID, ticketDocID, ok := cache.ConsumeCollabTicket(c.Query("ticket"))
	if !ok || ticketDocID != uint(docID) {
		c.String(http.StatusUnauthorized, "未认证或票据无效")
		return
	}
	wsUser, err := repository.NewUserRepo().GetByID(c.Request.Context(), userID)
	if err != nil || wsUser.Status != 1 {
		c.String(http.StatusUnauthorized, "登录状态已失效")
		return
	}

	// 文档权限校验(安全审计 X-03):入房需读权限(GET 文档),保存快照与
	// 广播变更需写权限(PUT 文档);此前只验 JWT 不验文档权限,任意登录用户
	// 可连接任意文档并覆盖保存。
	roles := make([]string, 0, len(wsUser.Roles))
	for _, r := range wsUser.Roles {
		roles = append(roles, r.Code)
	}
	docPath := "/kb/documents/" + strconv.FormatUint(docID, 10)
	if !collabCanAccess(roles, docPath, http.MethodGet) {
		c.String(http.StatusForbidden, "无权限访问该文档")
		return
	}
	canEdit := collabCanAccess(roles, docPath, http.MethodPut)

	conn, err := wsUpgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		xlogger.ErrorfCtx(c.Request.Context(), "kb collab ws upgrade error: %v", err)
		return
	}
	defer conn.Close()

	dID := uint(docID)
	service.GlobalCollab.Join(dID, conn)
	defer service.GlobalCollab.Leave(dID, conn)

	xlogger.InfofCtx(c.Request.Context(), "kb collab: user %d joined doc %d (canEdit=%v)", userID, dID, canEdit)

	for {
		msgType, data, err := conn.ReadMessage()
		if err != nil {
			break
		}
		if !canEdit {
			continue // 只读用户不得保存快照或广播任何变更
		}

		// 区分消息类型:文本消息(JSON 控制消息) vs 二进制(Yjs update)
		if msgType == websocket.TextMessage {
			// 文本消息:保存快照指令
			content := string(data)
			if len(content) > 0 && content[0] == '{' {
				// 可能是 save 指令,先简单处理:内容即 HTML 快照
				service.SaveSnapshot(c.Request.Context(), dID, userID, content)
			}
		}

		// 广播给房间内其他连接
		service.GlobalCollab.Broadcast(dID, conn, msgType, data)
	}

	xlogger.InfofCtx(c.Request.Context(), "kb collab: user %d left doc %d", userID, dID)
}
