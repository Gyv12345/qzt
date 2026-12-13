package service

// upload.go kb 文档上传:.docx/.pdf/.txt/.md/.html → 解析纯文本 → 建文档 → 异步切片向量化。
//
// 流程:校验扩展名/大小 → SavePrivateBytes 落私有桶留档(绕开 MIME 魔数嗅探对 docx
// zip 容器的误拒) → 建文档(ingest_status=processing,content 暂空,status=published)
// → 立即返回(请求秒回);异步 detached goroutine:docparse.ExtractText → 回填 Content →
// syncRAG(切片向量化,串行分批分钟级,不能占请求) → ingest_status=done/failed。
//
// 失败语义:ingest_status=failed 时 content 写失败原因说明(前端可见);
// 防重复:processing 即锁;解析完成由前端轮询文档详情感知(chunk_count>0)。

import (
	"context"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	kbmodel "qzt-go-server/internal/model/kb"
	kbrepo "qzt-go-server/internal/repository/kb"
	docparse "qzt-go-server/internal/pkg/docparse"
	"qzt-go-server/internal/pkg/storage"
	"qzt-go-server/pkg/xlogger"
)

// 上传限制。
const (
	ingestMaxMB     = 50 // 单文件上限(与 GetActiveMaxUploadMB prod 配置同口径)
	emptyContentMin = 20 // 解析文本低于此长度视为失败(扫描件/空文档)
)

// allowedIngestExt kb 上传支持的扩展名(小写含点)。
var allowedIngestExt = map[string]bool{
	".docx": true, ".pdf": true, ".txt": true, ".md": true, ".html": true, ".htm": true,
	".pptx": true, ".xlsx": true, // MarkItDown 后端解析(未装 CLI 时上传会收到部署提示)
}

// UploadParams 上传参数(handler 解析 multipart 后传入)。
type UploadParams struct {
	FileName   string           // 原文件名(判定格式+留档)
	Data       []byte           // 文件字节
	Title      string           // 标题(空=文件名去扩展名)
	CategoryID uint
	UserID     uint             // 创建人
	Uploader   storage.Uploader // 存储接口(handler 侧 app.GetUploader() 注入;service 不引 app 防环)
}

// IngestDocument 上传主流程:落桶留档 → 建文档(processing) → 异步解析。
// 返回创建的文档行(含 docID 供前端轮询)。
func (s *DocumentService) IngestDocument(ctx context.Context, p UploadParams) (*kbmodel.KbDocument, error) {
	ext := strings.ToLower(filepath.Ext(p.FileName))
	if !allowedIngestExt[ext] {
		return nil, fmt.Errorf("不支持的文件格式 %s(支持 .docx/.pdf/.txt/.md/.html;老版 .doc 请另存为 .docx)", ext)
	}
	if p.FileName == "" || len(p.Data) == 0 {
		return nil, fmt.Errorf("文件为空")
	}
	if len(p.Data) > ingestMaxMB*1<<20 {
		return nil, fmt.Errorf("文件超过大小上限 %dMB", ingestMaxMB)
	}

	// 落私有桶留档(SavePrivateBytes 只查扩展名白名单,绕开 MIME 魔数对 zip 容器的误拒)
	if p.Uploader == nil {
		return nil, fmt.Errorf("存储未配置,无法上传")
	}
	if _, err := p.Uploader.SavePrivateBytes(p.FileName, p.Data, "application/octet-stream", "kb/ingest"); err != nil {
		return nil, fmt.Errorf("文件暂存失败: %w", err)
	}

	title := strings.TrimSpace(p.Title)
	if title == "" {
		title = strings.TrimSuffix(filepath.Base(p.FileName), ext)
	}

	// 建文档:content 暂空(解析中),ingest_status=processing,status=published(RAG 无状态过滤,解析完成即可召回)
	doc := &kbmodel.KbDocument{
		CategoryID:   p.CategoryID,
		Title:        title,
		Status:       "published",
		IngestStatus: "processing",
		SourceFile:   p.FileName,
		CreatorID:    p.UserID,
	}
	if err := s.repo.Create(ctx, doc); err != nil {
		return nil, fmt.Errorf("创建文档失败: %w", err)
	}

	// 异步解析(detached goroutine;embedding 分钟级,不占请求)
	docID := doc.ID
	editor := p.UserID
	filename := p.FileName
	raw := p.Data
	go func() {
		defer func() {
			if r := recover(); r != nil {
				xlogger.ErrorfCtx(context.Background(), "[kb upload] panic doc=%d: %v", docID, r)
				_ = s.repo.UpdateIngestFailed(context.Background(), docID, "解析异常,请重试或改用手动录入")
			}
		}()
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
		defer cancel()
		s.ingestFile(ctx, s.repo, docID, editor, filename, raw)
	}()

	return doc, nil
}

// ingestFile 异步解析主体:抽取文本 → 回填 → syncRAG → done/failed。
func (s *DocumentService) ingestFile(ctx context.Context, repo *kbrepo.DocumentRepo, docID uint, editorID uint, filename string, raw []byte) {
	text, err := docparse.ExtractText(filename, raw)
	if err != nil {
		_ = repo.UpdateIngestFailed(ctx, docID, err.Error())
		return
	}
	if len([]rune(text)) < emptyContentMin {
		_ = repo.UpdateIngestFailed(ctx, docID, "解析出的文本内容过少(可能为扫描版/图片型文件),建议手工录入关键内容")
		return
	}
	if err := repo.UpdateIngestDone(ctx, docID, text); err != nil {
		xlogger.ErrorfCtx(ctx, "[kb upload] 回填正文 doc=%d: %v", docID, err)
		return
	}
	s.syncRAG(ctx, docID, editorID)
	xlogger.InfofCtx(ctx, "[kb upload] doc=%d 解析完成(%s)", docID, filename)
}
