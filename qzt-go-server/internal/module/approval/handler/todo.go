package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/approval/service"
	"qzt-go-server/internal/module/system/errcode"
	syservice "qzt-go-server/internal/module/system/service"
	response "qzt-go-server/pkg/xresponse"
)

// TodoHandler 审批待办。
type TodoHandler struct {
	svc *service.TodoService
}

func NewTodoHandler() *TodoHandler { return &TodoHandler{svc: service.NewTodoService()} }

// ListTodo 待办列表
// @Summary      我的待办
// @Description  当前用户待处理的审批任务
// @Tags         审批待办
// @Produce      json
// @Security     BearerAuth
// @Param        page       query  int  false  "页码(默认1)"
// @Param        page_size  query  int  false  "每页条数(默认10)"
// @Success      200  {object}  xresponse.Response
// @Router       /approval/todos [get]
func (h *TodoHandler) ListTodo(c *gin.Context) {
	p := syservice.GetPagination(c)
	userID := middleware.GetUserID(c)
	list, total, err := h.svc.ListTodo(c.Request.Context(), p.Page, p.PageSize, userID)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

// ListProcessed 已办列表
// @Summary      我的已办
// @Description  当前用户已处理的审批任务
// @Tags         审批待办
// @Produce      json
// @Security     BearerAuth
// @Param        page       query  int  false  "页码(默认1)"
// @Param        page_size  query  int  false  "每页条数(默认10)"
// @Success      200  {object}  xresponse.Response
// @Router       /approval/processed [get]
func (h *TodoHandler) ListProcessed(c *gin.Context) {
	p := syservice.GetPagination(c)
	userID := middleware.GetUserID(c)
	list, total, err := h.svc.ListProcessed(c.Request.Context(), p.Page, p.PageSize, userID)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

// ListInitiated 我发起的
// @Summary      我发起的审批
// @Description  当前用户提交的审批实例
// @Tags         审批待办
// @Produce      json
// @Security     BearerAuth
// @Param        page       query  int  false  "页码(默认1)"
// @Param        page_size  query  int  false  "每页条数(默认10)"
// @Success      200  {object}  xresponse.Response
// @Router       /approval/initiated [get]
func (h *TodoHandler) ListInitiated(c *gin.Context) {
	p := syservice.GetPagination(c)
	userID := middleware.GetUserID(c)
	list, total, err := h.svc.ListInitiated(c.Request.Context(), p.Page, p.PageSize, userID)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, gin.H{"list": list, "total": total})
}

// GetDetail 审批详情
// @Summary      审批实例详情
// @Description  实例信息 + 任务列表 + 审批记录
// @Tags         审批待办
// @Produce      json
// @Security     BearerAuth
// @Param        id  path      int  true  "实例ID"
// @Success      200  {object}  xresponse.Response
// @Router       /approval/instances/{id} [get]
func (h *TodoHandler) GetDetail(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	detail, err := h.svc.GetDetail(c.Request.Context(), uint(id))
	if err != nil {
		response.Fail(c, errcode.ErrNotFound, err.Error())
		return
	}
	response.OK(c, detail)
}

// GetInstanceGraph 实例流程图
// @Summary      审批实例流程图
// @Description  按实例绑定的流程版本返回节点图+连线+已走/当前轨迹(visited_node_ids/current_node_id),供详情抽屉轨迹可视化
// @Tags         审批待办
// @Produce      json
// @Security     BearerAuth
// @Param        id  path      int  true  "实例ID"
// @Success      200  {object}  xresponse.Response
// @Router       /approval/instances/{id}/graph [get]
func (h *TodoHandler) GetInstanceGraph(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	graph, err := h.svc.GetInstanceGraph(c.Request.Context(), uint(id))
	if err != nil {
		response.Fail(c, errcode.ErrNotFound, err.Error())
		return
	}
	response.OK(c, graph)
}

// GetResource 审批原单摘要
// @Summary      审批实例的原单摘要
// @Description  按表单类型从业务表取只读摘要(标题字段+可选明细行),供详情抽屉展示"批的是什么";原单不存在时 found=false
// @Tags         审批待办
// @Produce      json
// @Security     BearerAuth
// @Param        id  path      int  true  "实例ID"
// @Success      200  {object}  xresponse.Response
// @Router       /approval/instances/{id}/resource [get]
func (h *TodoHandler) GetResource(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	summary, err := h.svc.GetResourceSummary(c.Request.Context(), uint(id))
	if err != nil {
		response.Fail(c, errcode.ErrNotFound, err.Error())
		return
	}
	response.OK(c, summary)
}

// GetDetailByResource 按业务资源查最近一次审批实例详情
// @Summary      按业务资源查审批详情
// @Description  form_type + resource_id 定位该业务资源最近一次审批实例,返回与 /approval/instances/{id} 同构的详情(任务+记录+标题);无实例返回 NotFound。供业务详情页「审批状态」点击跳转
// @Tags         审批待办
// @Produce      json
// @Security     BearerAuth
// @Param        form_type    query  string  true  "表单类型(CONTRACT/EXPENSE 等)"
// @Param        resource_id  query  int     true  "业务资源ID"
// @Success      200  {object}  xresponse.Response
// @Router       /approval/instances/by-resource [get]
func (h *TodoHandler) GetDetailByResource(c *gin.Context) {
	formType := c.Query("form_type")
	rid, err := strconv.ParseUint(c.Query("resource_id"), 10, 64)
	if formType == "" || err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	inst, err := h.svc.LatestInstanceByResource(c.Request.Context(), formType, uint(rid))
	if err != nil {
		response.Fail(c, errcode.ErrNotFound, "该单据暂无审批记录")
		return
	}
	detail, err := h.svc.GetDetail(c.Request.Context(), inst.ID)
	if err != nil {
		response.Fail(c, errcode.ErrNotFound, err.Error())
		return
	}
	response.OK(c, detail)
}
