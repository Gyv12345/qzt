package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/module/marketing/service"
	"qzt-go-server/internal/module/system/errcode"
	response "qzt-go-server/pkg/xresponse"
)

// AssessmentHandler P5 AI 测评获客钩子(公开接口,免鉴权)。
type AssessmentHandler struct {
	svc *service.AssessmentService
}

func NewAssessmentHandler() *AssessmentHandler {
	return &AssessmentHandler{svc: service.NewAssessmentService()}
}

// SubmitRequestBody 提交体:{answers:[6 元素选项下标]}。
type SubmitRequestBody struct {
	Answers []int `json:"answers" binding:"required"`
}

// Submit 提交问卷
// @Summary  CRM 健康度自测提交
// @Description 规则算分+LLM 个性化建议(未配置时降级模板);单 IP 每分钟 3 次
// @Tags     公共接口
// @Accept   json
// @Produce  json
// @Param    body body SubmitRequestBody true "答案数组(6 元素,每项 0-3)"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/public/assessment [post]
func (h *AssessmentHandler) Submit(c *gin.Context) {
	var req SubmitRequestBody
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "请完成全部题目后提交")
		return
	}
	report, err := h.svc.Submit(c.Request.Context(), c.ClientIP(), req.Answers)
	if err != nil {
		response.Fail(c, errcode.ErrParam, err.Error())
		return
	}
	response.OK(c, report)
}

// Get 报告查询
// @Summary  测评报告查询
// @Tags     公共接口
// @Produce  json
// @Param    id path int true "测评ID"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/public/assessment/{id} [get]
func (h *AssessmentHandler) Get(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	report, err := h.svc.Get(c.Request.Context(), uint(id))
	if err != nil {
		response.Fail(c, errcode.ErrParam, "测评报告不存在")
		return
	}
	response.OK(c, report)
}

// ContactRequestBody 留资体。
type ContactRequestBody struct {
	Name    string `json:"name" binding:"required,max=64"`
	Phone   string `json:"phone" binding:"required,max=30"`
	Company string `json:"company" binding:"max=255"`
}

// Contact 留资(写 P3 线索池)
// @Summary  测评报告留资
// @Description 姓名+电话写入线索池(AI健康度测评渠道),顾问后续联系
// @Tags     公共接口
// @Accept   json
// @Produce  json
// @Param    id path int true "测评ID"
// @Param    body body ContactRequestBody true "联系信息"
// @Success  200  {object}  xresponse.Response
// @Router   /marketing/public/assessment/{id}/contact [post]
func (h *AssessmentHandler) Contact(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	var req ContactRequestBody
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, errcode.ErrParam, "请填写姓名与电话")
		return
	}
	if err := h.svc.Contact(c.Request.Context(), uint(id), req.Name, req.Phone, req.Company, c.ClientIP()); err != nil {
		response.Fail(c, errcode.ErrParam, err.Error())
		return
	}
	response.OK(c, gin.H{"done": true})
}
