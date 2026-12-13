package handler

// unknowns.go 未知问题挖掘与检索测试端点(AI助手管理面)。

import (
	"strconv"

	"qzt-go-server/internal/module/aibot/service"
	"qzt-go-server/internal/module/system/errcode"
	"qzt-go-server/pkg/xresponse"

	"github.com/gin-gonic/gin"
)

// UnknownHandler 未知问题挖掘。
type UnknownHandler struct {
	svc *service.UnknownService
}

func NewUnknownHandler() *UnknownHandler {
	return &UnknownHandler{svc: service.NewUnknownService()}
}

// List 未知问题分页(GET /aibot/unknowns)。
func (h *UnknownHandler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))
	list, total, err := h.svc.List(c.Request.Context(), page, pageSize)
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, gin.H{"list": list, "total": total})
}

// Clusters 读取聚类缓存(GET /aibot/unknowns/clusters;nil=尚未聚类)。
func (h *UnknownHandler) Clusters(c *gin.Context) {
	out, err := h.svc.GetClusters(c.Request.Context())
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, out)
}

// Cluster 触发重新聚类(POST /aibot/unknowns/cluster;LLM 单次调用,秒级返回)。
func (h *UnknownHandler) Cluster(c *gin.Context) {
	out, err := h.svc.ClusterUnknowns(c.Request.Context())
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, out)
}

// RetrievalTestHandler 检索测试。
type RetrievalTestHandler struct {
	svc *service.UnknownService
}

func NewRetrievalTestHandler() *RetrievalTestHandler {
	return &RetrievalTestHandler{svc: service.NewUnknownService()}
}

// Test 检索测试(POST /aibot/retrieval-test {query} → 命中明细)。
func (h *RetrievalTestHandler) Test(c *gin.Context) {
	var body struct {
		Query string `json:"query" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		xresponse.Fail(c, errcode.ErrParam, "请输入测试问题")
		return
	}
	hits, err := h.svc.RetrievalTest(c.Request.Context(), body.Query)
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, gin.H{"hits": hits})
}
