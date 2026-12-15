package service

import (
	"context"

	"qzt-go-server/internal/model"
	"qzt-go-server/internal/pkg/ipregion"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xlogger"
)

// audit_log.go 行为审计服务(截图/下载/上传 记录操作人与 IP)。

// 审计行为类型常量(前后端共用口径)。
const (
	AuditActionUpload     = "upload"     // 文件上传
	AuditActionDownload   = "download"   // 文件下载(含私有签名取链/免登录分享下载)
	AuditActionScreenshot = "screenshot" // 截图(前端 PrintScreen 监听上报,尽力而为)
)

type AuditLogService struct {
	repo *repository.AuditLogRepo
}

func NewAuditLogService() *AuditLogService {
	return &AuditLogService{repo: repository.NewAuditLogRepo()}
}

// AuditEntry 一条审计记录(跨模块埋点入口的参数载体)。
type AuditEntry struct {
	UserID    *uint  // 操作人用户ID(免登录场景为 nil)
	Username  string // 操作人用户名(冗余)
	Action    string // upload/download/screenshot
	Detail    string // 文件名/对象/来源场景
	IP        string // 客户端IP
	UserAgent string
}

// Record 跨模块埋点入口(api/cloud/kb 等模块调用):写入一条审计记录。
// 审计是附属信息:写入失败仅记应用日志,不回滚主业务。
func (s *AuditLogService) Record(ctx context.Context, e AuditEntry) {
	if e.Action == "" {
		return
	}
	rec := &model.SysAuditLog{
		UserID:    e.UserID,
		Username:  e.Username,
		Action:    e.Action,
		Detail:    truncateAudit(e.Detail, 500),
		IP:        e.IP,
		UserAgent: truncateAudit(e.UserAgent, 255),
	}
	if err := s.repo.Create(ctx, rec); err != nil {
		xlogger.ErrorfCtx(ctx, "写入行为审计失败 action=%s user=%s: %v", e.Action, e.Username, err)
	}
}

// ListAuditLogRequest 审计列表查询条件。
type ListAuditLogRequest struct {
	Action    string // upload/download/screenshot,空=全部
	Username  string
	Keyword   string // 详情关键词
	StartTime string
	EndTime   string
}

// List 审计记录分页(安全与水印页展示;IP 归属地查询时解析)。
func (s *AuditLogService) List(ctx context.Context, page, pageSize int, req *ListAuditLogRequest) ([]model.SysAuditLog, int64, error) {
	q := &repository.QueryOptions{
		Where: map[string]any{},
		Order: []string{"id DESC"},
	}
	if req.Action != "" {
		q.Where["action"] = req.Action
	}
	if req.Username != "" {
		q.Where["username"] = req.Username
	}
	if start := parseTimeRange(req.StartTime); !start.IsZero() {
		q.Conds = append(q.Conds, repository.Cond{Query: "created_at >= ?", Args: []any{start}})
	}
	if end := parseTimeRange(req.EndTime); !end.IsZero() {
		q.Conds = append(q.Conds, repository.Cond{Query: "created_at <= ?", Args: []any{end}})
	}
	if req.Keyword != "" {
		q.Conds = append(q.Conds, repository.Cond{Query: "detail LIKE ?", Args: []any{"%" + req.Keyword + "%"}})
	}
	list, total, err := s.repo.PageList(ctx, page, pageSize, q)
	if err != nil {
		return nil, 0, err
	}
	for i := range list {
		list[i].Region = ipregion.Lookup(list[i].IP)
	}
	return list, total, nil
}

// truncateAudit 按 rune 截断,避免中文多字节把 varchar 撑爆。
func truncateAudit(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}
