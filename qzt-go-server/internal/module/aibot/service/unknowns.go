package service

// unknowns.go 未知问题挖掘(对标 ChatWiki 未知问题聚类):
// ①引擎已在未知轮次落 unknown(模板降级/LLM失败)与 rag_missed(RAG无命中)信号;
// ②本文件把标记消息拉出 → LLM 聚类成主题 → 存 kv 供管理台展示;
// ③检索测试:同一检索链路透传命中明细,供调知识库时验证(所见即机器人所得)。

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"

	kbsvc "qzt-go-server/internal/module/kb/service"
	"qzt-go-server/internal/pkg/llm"
	aibotrepo "qzt-go-server/internal/repository/aibot"
)

// kv 键:聚类结果缓存(管理台展示;手动触发重新聚类)。
const kvUnknownClusters = "aibot_unknown_clusters"

// UnknownItem 未知问题列表行。
type UnknownItem struct {
	ID        uint      `json:"id"`
	VisitorID uint      `json:"visitor_id"`
	Channel   string    `json:"channel"`
	Content   string    `json:"content"`
	Unknown   bool      `json:"unknown"`    // 模板降级/LLM失败
	RagMissed bool      `json:"rag_missed"` // RAG 无命中
	CreatedAt time.Time `json:"created_at"`
}

// ClusterGroup 聚类主题。
type ClusterGroup struct {
	Topic    string   `json:"topic"`    // 主题名
	Count    int      `json:"count"`    // 归入条数
	Examples []string `json:"examples"` // 代表问题(最多3条)
	Action   string   `json:"action"`   // 建议动作:补文档 / 已有资料需优化 / 产品缺口
}

// ClusterResult 聚类结果(存 kv 的结构)。
type ClusterResult struct {
	Summary string         `json:"summary"` // 一句话总结缺口
	Groups  []ClusterGroup `json:"groups"`
	From    int            `json:"from"` // 参与聚类的消息数
	At      time.Time      `json:"at"`   // 聚类时间
}

// UnknownService 未知问题挖掘服务。
type UnknownService struct{}

func NewUnknownService() *UnknownService { return &UnknownService{} }

// List 未知问题分页列表。
func (s *UnknownService) List(ctx context.Context, page, pageSize int) ([]UnknownItem, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 50
	}
	msgs, total, err := aibotrepo.NewMessageRepo().UnknownUserMessages(ctx, pageSize, (page-1)*pageSize)
	if err != nil {
		return nil, 0, err
	}
	out := make([]UnknownItem, 0, len(msgs))
	for i := range msgs {
		m := &msgs[i]
		out = append(out, UnknownItem{
			ID: m.ID, VisitorID: m.VisitorID, Channel: m.Channel,
			Content: truncateRunes(m.Content, 300),
			Unknown: m.Unknown, RagMissed: m.RagMissed,
			CreatedAt: m.CreatedAt.Time(),
		})
	}
	return out, total, nil
}

// ClusterUnknowns 触发 LLM 聚类:拉最近 200 条未知/无命中用户消息,归并主题后存 kv。
// 消息量小(去重后通常几十条),单次 LLM 调用足够;结果缓存到下次手动触发才更新。
func (s *UnknownService) ClusterUnknowns(ctx context.Context) (*ClusterResult, error) {
	msgs, _, err := aibotrepo.NewMessageRepo().UnknownUserMessages(ctx, 200, 0)
	if err != nil {
		return nil, err
	}
	if len(msgs) == 0 {
		return &ClusterResult{Summary: "暂无未知问题记录", Groups: []ClusterGroup{}, At: time.Now()}, nil
	}
	// 去重(同一问题重复问只留一条)+短消息过滤(<4 字的多为寒暄)
	seen := map[string]bool{}
	var lines []string
	for i := range msgs {
		q := strings.TrimSpace(msgs[i].Content)
		if len([]rune(q)) < 4 {
			continue
		}
		key := q
		if seen[key] {
			continue
		}
		seen[key] = true
		lines = append(lines, q)
	}
	if len(lines) == 0 {
		return &ClusterResult{Summary: "暂无有效未知问题", Groups: []ClusterGroup{}, At: time.Now()}, nil
	}

	prompt := fmt.Sprintf(`以下是一家企业 AI 客服机器人「没有真正答上」的用户提问(模板兜底或知识库检索无命中)。
请把这些问题聚类成主题,输出 JSON:
1. clusters 数组,每项: topic(主题名,10字内)、count(估计条数)、examples(最多3条原话)、action(建议动作,只能是:补文档=知识库该补充这个内容 / 已有资料需优化=资料有但表述没对上 / 产品缺口=产品暂无此能力被反复问起)
2. summary: 一句话总结最紧迫的知识库缺口
3. 按重要性排序;问题少于 3 条时也照样聚类
4. 只输出 JSON

问题列表:
%s`, strings.Join(lines, "\n"))

	resp, err := llm.Chat(ctx, llm.ChatRequest{
		Messages: []llm.Message{
			{Role: "system", Content: "你是数据分析器。只输出 JSON。"},
			{Role: "user", Content: prompt},
		},
		MaxTokens: 800,
		Feature:   "aibot.cluster",
	})
	if err != nil {
		return nil, fmt.Errorf("cluster: llm: %w", err)
	}
	out := s.extractJSON(resp.Content)
	if out == nil {
		return nil, fmt.Errorf("cluster: 模型输出解析失败: %s", truncateRunes(resp.Content, 200))
	}
	out.From = len(lines)
	out.At = time.Now()
	b, _ := json.Marshal(out)
	if err := aibotrepo.NewConfigRepo().Set(ctx, kvUnknownClusters, string(b)); err != nil {
		return nil, err
	}
	return out, nil
}

// GetClusters 读缓存聚类结果(未聚类过返回 nil)。
func (s *UnknownService) GetClusters(ctx context.Context) (*ClusterResult, error) {
	raw := aibotrepo.NewConfigRepo().Get(ctx, kvUnknownClusters)
	if raw == "" {
		return nil, nil
	}
	var out ClusterResult
	if err := json.Unmarshal([]byte(raw), &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// extractJSON 从模型输出提取 ClusterResult(容忍围栏;失败返回 nil)。
func (s *UnknownService) extractJSON(s2 string) *ClusterResult {
	s2 = strings.TrimSpace(s2)
	if i := strings.Index(s2, "{"); i >= 0 {
		if j := strings.LastIndex(s2, "}"); j > i {
			s2 = s2[i : j+1]
		}
	}
	var out ClusterResult
	if err := json.Unmarshal([]byte(s2), &out); err != nil {
		return nil
	}
	sort.SliceStable(out.Groups, func(i, j int) bool { return out.Groups[i].Count > out.Groups[j].Count })
	return &out
}

// RetrievalHit 检索测试命中行(所见即机器人所得)。
type RetrievalHit struct {
	Title   string  `json:"title"`
	Score   float64 `json:"score"`
	Content string  `json:"content"` // 截断 400 字
}

// RetrievalTest 检索测试:用与 aibot 对话完全相同的链路(top5+0.3阈值)跑一次检索,
// 返回命中明细——知识库调参时所见即机器人所得。
func (s *UnknownService) RetrievalTest(ctx context.Context, query string) ([]RetrievalHit, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, nil
	}
	hits, err := kbsvc.NewRAGService().Search(ctx, query, ragTopK)
	if err != nil {
		return nil, err
	}
	out := make([]RetrievalHit, 0, len(hits))
	for _, h := range hits {
		out = append(out, RetrievalHit{
			Title:   h.DocTitle,
			Score:   h.Score,
			Content: truncateRunes(h.Content, 400),
		})
	}
	return out, nil
}
