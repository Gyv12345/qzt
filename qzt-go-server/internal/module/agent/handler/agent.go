package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/agent/service"
	"qzt-go-server/internal/module/system/errcode"
	response "qzt-go-server/pkg/xresponse"
)

// AgentHandler P-A1 Agent 统一注册层管理接口(仅超管可达)。
type AgentHandler struct {
	svc *service.AgentService
}

func NewAgentHandler() *AgentHandler {
	return &AgentHandler{svc: service.NewAgentService()}
}

// List 场景列表
// @Summary  AI 场景列表
// @Tags     AI智能体
// @Produce  json
// @Security BearerAuth
// @Param    keyword  query  string  false  "关键词(匹配场景标识/名称)"
// @Param    enabled  query  string  false  "开关筛选(1启用/0停用,空=全部)"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/agents [get]
func (h *AgentHandler) List(c *gin.Context) {
	list, err := h.svc.ListAgents(c.Request.Context(), c.Query("keyword"), c.Query("enabled"))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, list)
}

// Create 新建场景
// @Summary  新建 AI 场景
// @Tags     AI智能体
// @Accept   json
// @Produce  json
// @Security BearerAuth
// @Param    body  body      service.CreateAgentRequest  true  "新建场景请求"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/agents [post]
func (h *AgentHandler) Create(c *gin.Context) {
	var req service.CreateAgentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	ag, err := h.svc.CreateAgent(c.Request.Context(), &req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, ag)
}

// Update 修改场景
// @Summary  修改 AI 场景
// @Tags     AI智能体
// @Accept   json
// @Produce  json
// @Security BearerAuth
// @Param    id    path  int                       true  "场景ID"
// @Param    body  body  service.UpdateAgentRequest  true  "修改场景请求"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/agents/{id} [put]
func (h *AgentHandler) Update(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	var req service.UpdateAgentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	ag, err := h.svc.UpdateAgent(c.Request.Context(), uint(id), &req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, ag)
}

// Delete 删除场景
// @Summary  删除 AI 场景
// @Tags     AI智能体
// @Produce  json
// @Security BearerAuth
// @Param    id  path  int  true  "场景ID"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/agents/{id} [delete]
func (h *AgentHandler) Delete(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	if err := h.svc.DeleteAgent(c.Request.Context(), uint(id)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// ListSkills 技能列表
// @Summary  AI 技能列表
// @Tags     AI智能体
// @Produce  json
// @Security BearerAuth
// @Param    keyword  query  string  false  "关键词(匹配技能名)"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/skills [get]
func (h *AgentHandler) ListSkills(c *gin.Context) {
	list, err := h.svc.ListSkills(c.Request.Context(), c.Query("keyword"))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, list)
}

// CreateSkill 新建技能
// @Summary  新建 AI 技能
// @Tags     AI智能体
// @Accept   json
// @Produce  json
// @Security BearerAuth
// @Param    body  body      service.CreateSkillRequest  true  "新建技能请求"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/skills [post]
func (h *AgentHandler) CreateSkill(c *gin.Context) {
	var req service.CreateSkillRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	sk, err := h.svc.CreateSkill(c.Request.Context(), &req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, sk)
}

// UpdateSkill 修改技能
// @Summary  修改 AI 技能
// @Tags     AI智能体
// @Accept   json
// @Produce  json
// @Security BearerAuth
// @Param    id    path  int                       true  "技能ID"
// @Param    body  body  service.UpdateSkillRequest  true  "修改技能请求"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/skills/{id} [put]
func (h *AgentHandler) UpdateSkill(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	var req service.UpdateSkillRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	sk, err := h.svc.UpdateSkill(c.Request.Context(), uint(id), &req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, sk)
}

// DeleteSkill 删除技能
// @Summary  删除 AI 技能
// @Tags     AI智能体
// @Produce  json
// @Security BearerAuth
// @Param    id  path  int  true  "技能ID"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/skills/{id} [delete]
func (h *AgentHandler) DeleteSkill(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	if err := h.svc.DeleteSkill(c.Request.Context(), uint(id)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}

// Run 场景试运行
// @Summary  AI 场景试运行
// @Description  走统一运行时(aiagent.Run):按场景加载配置+Skill组装→LLM 网关→输出;限次由场景 rate_limit 控制
// @Tags     AI智能体
// @Accept   json
// @Produce  json
// @Security BearerAuth
// @Param    body  body      service.RunRequest  true  "试运行请求"
// @Success  200  {object}  xresponse.Response
// @Router   /agent/run [post]
func (h *AgentHandler) Run(c *gin.Context) {
	var req service.RunRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	out, err := h.svc.Run(c.Request.Context(), middleware.GetUserID(c), &req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, out)
}
