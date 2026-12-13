package handler

// upload.go kb 文档上传 handler:multipart 解析 → service.IngestDocument(参数化注入 uploader)。

import (
	"io"

	"qzt-go-server/internal/app"
	"qzt-go-server/internal/module/kb/service"
	"qzt-go-server/internal/module/system/errcode"
	syssvc "qzt-go-server/internal/module/system/service"
	"qzt-go-server/internal/middleware"
	"qzt-go-server/pkg/xresponse"
	"strconv"

	"github.com/gin-gonic/gin"
)

// Upload 文档上传(POST /kb/documents/upload;multipart file + 可选 title/category_id)。
// 返回文档行(ingest_status=processing,前端轮询直至 done/failed)。
// recordKbAudit 行为审计埋点(知识库文档上传):失败仅记日志,不回滚业务。
func recordKbAudit(c *gin.Context, action, detail string) {
	syssvc.NewAuditLogService().Record(c.Request.Context(), syssvc.AuditEntry{
		UserID:    middleware.UserIDPtr(c),
		Username:  middleware.GetUsername(c),
		Action:    action,
		Detail:    detail,
		IP:        c.ClientIP(),
		UserAgent: c.Request.UserAgent(),
	})
}

func (h *DocumentHandler) Upload(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		xresponse.Fail(c, errcode.ErrParam, "请选择上传文件")
		return
	}
	src, err := file.Open()
	if err != nil {
		xresponse.Fail(c, errcode.ErrParam, "读取文件失败")
		return
	}
	defer src.Close()
	data, err := io.ReadAll(src)
	if err != nil {
		xresponse.Fail(c, errcode.ErrParam, "读取文件失败")
		return
	}
	categoryID, _ := strconv.ParseUint(c.PostForm("category_id"), 10, 64)
	doc, err := h.svc.IngestDocument(c.Request.Context(), service.UploadParams{
		FileName:   file.Filename,
		Data:       data,
		Title:      c.PostForm("title"),
		CategoryID: uint(categoryID),
		UserID:     middleware.GetUserID(c),
		Uploader:   app.GetUploader(),
	})
	if err != nil {
		xresponse.Fail(c, errcode.ErrParam, err.Error())
		return
	}
	recordKbAudit(c, syssvc.AuditActionUpload, doc.Title)
	xresponse.OK(c, doc)
}
