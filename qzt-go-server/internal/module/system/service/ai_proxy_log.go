package service

import (
	"context"
	"strings"
	"time"

	"qzt-go-server/internal/model"
	"qzt-go-server/internal/pkg/ipregion"
	"qzt-go-server/internal/repository"
	"qzt-go-server/pkg/xtime"
)

// ai_proxy_log.go 模型代理调用日志查询服务（后台「模型代理日志」页）。
// 数据由 /open/v1/ai/chat/completions 代理链路写入 sys_ai_proxy_log；
// 本服务提供分页明细、单条详情（含提示词/回复）与按员工/按日/按模型统计。

// AIProxyLogService 模型代理日志查询服务。
type AIProxyLogService struct {
	repo *repository.AIProxyLogRepo
}

func NewAIProxyLogService() *AIProxyLogService {
	return &AIProxyLogService{repo: repository.NewAIProxyLogRepo()}
}

// ListAIProxyLogRequest 调用明细筛选条件。
type ListAIProxyLogRequest struct {
	UserID    uint
	Username  string
	Status    string
	StartTime string
	EndTime   string
}

// AIProxyLogListItem 调用明细列表行（不含 prompt_json/response_text 大字段）。
type AIProxyLogListItem struct {
	ID               uint           `json:"id"`
	UserID           uint           `json:"user_id"`
	Username         string         `json:"username"`
	APIKeyID         uint           `json:"api_key_id"`
	APIKeyName       string         `json:"api_key_name"`
	AuthMethod       string         `json:"auth_method"`
	ClientIP         string         `json:"client_ip"`
	Region           string         `json:"region"`
	Model            string         `json:"model"`
	Stream           bool           `json:"stream"`
	RequestBytes     int            `json:"request_bytes"`
	PromptTokens     int            `json:"prompt_tokens"`
	CompletionTokens int            `json:"completion_tokens"`
	TotalTokens      int            `json:"total_tokens"`
	LatencyMs        int64          `json:"latency_ms"`
	HTTPStatus       int            `json:"http_status"`
	Status           string         `json:"status"`
	ErrMsg           string         `json:"err_msg"`
	CreatedAt        xtime.DateTime `json:"created_at"`
}

// List 分页查询调用明细。列表不加载 prompt/response 大字段，详情走 GetByID。
func (s *AIProxyLogService) List(ctx context.Context, page, pageSize int, req ListAIProxyLogRequest) ([]AIProxyLogListItem, int64, error) {
	q := &repository.QueryOptions{
		Where: map[string]any{},
		Order: []string{"id DESC"},
		Select: []string{
			"id", "user_id", "username", "api_key_id", "api_key_name", "auth_method",
			"client_ip", "model", "stream", "request_bytes", "prompt_tokens",
			"completion_tokens", "total_tokens", "latency_ms", "http_status",
			"status", "err_msg", "created_at",
		},
	}
	if req.UserID > 0 {
		q.Where["user_id"] = req.UserID
	}
	if req.Username != "" {
		q.Conds = append(q.Conds, repository.Cond{Query: "username LIKE ?", Args: []any{"%" + req.Username + "%"}})
	}
	if req.Status != "" {
		q.Where["status"] = req.Status
	}
	if start := parseTimeRange(req.StartTime); !start.IsZero() {
		q.Conds = append(q.Conds, repository.Cond{Query: "created_at >= ?", Args: []any{start}})
	}
	if end := parseProxyTimeEnd(req.EndTime); !end.IsZero() {
		q.Conds = append(q.Conds, repository.Cond{Query: "created_at <= ?", Args: []any{end}})
	}
	list, total, err := s.repo.PageList(ctx, page, pageSize, q)
	if err != nil {
		return nil, 0, err
	}
	out := make([]AIProxyLogListItem, 0, len(list))
	for i := range list {
		m := &list[i]
		out = append(out, AIProxyLogListItem{
			ID:               m.ID,
			UserID:           m.UserID,
			Username:         m.Username,
			APIKeyID:         m.APIKeyID,
			APIKeyName:       m.APIKeyName,
			AuthMethod:       m.AuthMethod,
			ClientIP:         m.ClientIP,
			Region:           ipregion.Lookup(m.ClientIP),
			Model:            m.Model,
			Stream:           m.Stream,
			RequestBytes:     m.RequestBytes,
			PromptTokens:     m.PromptTokens,
			CompletionTokens: m.CompletionTokens,
			TotalTokens:      m.TotalTokens,
			LatencyMs:        m.LatencyMs,
			HTTPStatus:       m.HTTPStatus,
			Status:           m.Status,
			ErrMsg:           m.ErrMsg,
			CreatedAt:        m.CreatedAt,
		})
	}
	return out, total, nil
}

// GetByID 单条详情（含 prompt_json 与 response_text）。
func (s *AIProxyLogService) GetByID(ctx context.Context, id uint) (*model.SysAIProxyLog, error) {
	m, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	m.Region = ipregion.Lookup(m.ClientIP)
	return m, nil
}

// AIProxyStats 模型代理用量统计（时间范围内）。
type AIProxyStats struct {
	Summary repository.AIProxySummary     `json:"summary"`
	Users   []repository.AIProxyUserStat  `json:"users"`
	Daily   []repository.AIProxyDailyStat `json:"daily"`
	Models  []repository.AIProxyModelStat `json:"models"`
}

// Stats 汇总 + 按员工聚合 + 按日趋势 + 按模型分布。
func (s *AIProxyLogService) Stats(ctx context.Context, startTime, endTime string) (*AIProxyStats, error) {
	start := parseTimeRange(startTime)
	end := parseProxyTimeEnd(endTime)

	summary, err := s.repo.Summary(ctx, start, end)
	if err != nil {
		return nil, err
	}
	users, err := s.repo.ByUser(ctx, start, end)
	if err != nil {
		return nil, err
	}
	daily, err := s.repo.Daily(ctx, start, end)
	if err != nil {
		return nil, err
	}
	models, err := s.repo.ByModel(ctx, start, end)
	if err != nil {
		return nil, err
	}
	if users == nil {
		users = []repository.AIProxyUserStat{}
	}
	if daily == nil {
		daily = []repository.AIProxyDailyStat{}
	}
	if models == nil {
		models = []repository.AIProxyModelStat{}
	}
	return &AIProxyStats{Summary: summary, Users: users, Daily: daily, Models: models}, nil
}

// parseProxyTimeEnd 与 parseTimeRange 相同，但纯日期（YYYY-MM-DD）按当天
// 23:59:59.999999999 处理，保证前端日期范围含结束日整日。
func parseProxyTimeEnd(s string) time.Time {
	trimmed := strings.TrimSpace(s)
	if trimmed == "" {
		return time.Time{}
	}
	if t, err := time.ParseInLocation("2006-01-02", trimmed, time.Local); err == nil {
		return t.Add(24*time.Hour - time.Nanosecond)
	}
	return parseTimeRange(trimmed)
}
