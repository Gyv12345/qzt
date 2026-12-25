package handler

// ai_ws.go — AI Workspace 会话接口(P2a,docs/sql/ai_ws_conversation.sql sys_api 1048~1051)。
// 仅 JWT 不进 Casbin 组(同 /api/ai/chat 口径):成本闸门是 ai.chat_enabled + 本人归属校验。

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/api/service"
	"qzt-go-server/internal/module/system/errcode"
	response "qzt-go-server/pkg/xresponse"
)

// AIWSHandler AI Workspace 会话。
type AIWSHandler struct{}

func NewAIWSHandler() *AIWSHandler {
	return &AIWSHandler{}
}

// Create 创建会话
// @Summary      AI Workspace 创建会话
// @Description  为当前用户创建会话(归属本人);title 可空(首条消息后自动填充截断标题)
// @Tags         AIWorkspace
// @Produce      json
// @Security     BearerAuth
// @Param        body  body  service.WSCreateConversationReq  true  "标题与来源"
// @Success      200  {object}  xresponse.Response{data=service.WSConversationItem}
// @Router       /api/ai/ws/conversations [post]
func (h *AIWSHandler) Create(c *gin.Context) {
	var req service.WSCreateConversationReq
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误: "+err.Error())
		return
	}
	item, err := service.WSCreateConversation(c.Request.Context(), middleware.GetUserID(c), req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, item)
}

// List 会话列表
// @Summary      AI Workspace 会话列表
// @Description  当前用户的会话列表(按最近更新倒序,最多 100 条)
// @Tags         AIWorkspace
// @Produce      json
// @Security     BearerAuth
// @Success      200  {object}  xresponse.Response{data=[]service.WSConversationItem}
// @Router       /api/ai/ws/conversations [get]
func (h *AIWSHandler) List(c *gin.Context) {
	items, err := service.WSListConversations(c.Request.Context(), middleware.GetUserID(c), 100)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, items)
}

// Messages 会话消息
// @Summary      AI Workspace 会话消息
// @Description  归属校验后返回会话全部消息(seq 升序)
// @Tags         AIWorkspace
// @Produce      json
// @Security     BearerAuth
// @Param        id  path  int  true  "会话 ID"
// @Success      200  {object}  xresponse.Response{data=[]object}
// @Router       /api/ai/ws/conversations/{id}/messages [get]
func (h *AIWSHandler) Messages(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		response.Fail(c, errcode.ErrParam, "会话 ID 非法")
		return
	}
	items, err := service.WSListMessages(c.Request.Context(), middleware.GetUserID(c), uint(id))
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, items)
}

// Delete 删除会话
// @Summary      AI Workspace 删除会话
// @Description  软删会话(仅归属人可删)
// @Tags         AIWorkspace
// @Produce      json
// @Security     BearerAuth
// @Param        id  path  int  true  "会话 ID"
// @Success      200  {object}  xresponse.Response
// @Router       /api/ai/ws/conversations/{id} [delete]
func (h *AIWSHandler) Delete(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		response.Fail(c, errcode.ErrParam, "会话 ID 非法")
		return
	}
	if err := service.WSDeleteConversation(c.Request.Context(), middleware.GetUserID(c), uint(id)); err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	response.OK(c, nil)
}
