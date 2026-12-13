package handler

import (
	"context"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/api/service"
	crmmodel "qzt-go-server/internal/model/crm"
	crmsvc "qzt-go-server/internal/module/crm/service"
	"qzt-go-server/internal/module/system/errcode"
	response "qzt-go-server/pkg/xresponse"
)

// AILeadHandler AI 悬浮球留资(演示访客留电话 → 线索池 + 企微推)。
type AILeadHandler struct{}

func NewAILeadHandler() *AILeadHandler { return &AILeadHandler{} }

// Lead 提交留资
// @Summary      AI 球留资(演示环境)
// @Description  悬浮球留资卡提交手机号:校验+全局查重后建线索入默认公海,异步评分+自动分配,并企微通知超管(演示环境留资标题命中企微豁免名单);登录态接口,频控 3 次/分
// @Tags         AI助手
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        body  body  service.AILeadRequest  true  "手机号(必填)+称呼/需求(选填)"
// @Success      200  {object}  xresponse.Response{data=string}
// @Router       /api/ai/lead [post]
func (h *AILeadHandler) Lead(c *gin.Context) {
	var req service.AILeadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "请填写手机号")
		return
	}
	userID := middleware.GetUserID(c)
	lead, err := service.AILead(c.Request.Context(), userID, req)
	if err != nil {
		response.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	// 异步评分定级→自动分配(评分在 crm/service,与 api/service 存在反向依赖,
	// 只能在 handler 层调用;同 public_contact.go 口径先评分再分配)
	go func(l *crmmodel.CrmLead) {
		bg := context.Background()
		_ = crmsvc.NewLeadScoreService().RefreshOne(bg, l.ID)
		crmsvc.NewAutoAssignService().AssignNewPoolLead(bg, l)
	}(lead)
	response.OK(c, lead.LeadNo)
}
