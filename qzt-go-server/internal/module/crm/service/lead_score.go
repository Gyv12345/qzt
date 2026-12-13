package service

// lead_score.go P-F9 轻量线索评分(评分引擎 + 定时刷新 + 动作挂钩)。
// 线索进入后按 sys_config 规则算 0~100 分,并按阈值同步等级(A/B/C)——
// 等级是既有消费端的输入:P-F5 自动分配按等级路由、P27 工作流按等级分支,
// 本模块只负责「打分 + 定级」,培育动作由工作流引擎承接。
//
// 配置存 sys_config 两条:
//   - crm.lead.score_enabled(bool):总开关,默认关
//   - crm.lead.score_rules(json):{sync_level,threshold_a,threshold_b,rules[]}
//
// 刷新时机三路:
//   - 定时:sys_job bean_class=crm.lead.score(每日 02:30)全量重算
//   - 动作:新建线索 / 官网留言入公海 / 抖音同步入公海 / 新增跟进记录,单条即时刷新
//   - 手动:POST /crm/leads/rescore 批量重算(配置中心按钮)
//
// 安全护栏:规则 JSON 解析失败或规则为空时拒绝重算(评分会清零覆写,比"不评"更危险,
// 与 recycle_evaluator 的保守设计同源)。手工改过的等级会被下次评分覆盖——设计使然,
// 配置页有文案说明。

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	crmmodel "qzt-go-server/internal/model/crm"
	crrepo "qzt-go-server/internal/repository/crm"
	entsvc "qzt-go-server/internal/module/enterprise/service"
	"qzt-go-server/internal/pkg/setting"
	"qzt-go-server/pkg/xlogger"
)

// sys_config 配置键。
const (
	LeadScoreEnabledKey = "crm.lead.score_enabled"
	LeadScoreRulesKey   = "crm.lead.score_rules"
)

// 评分维度(facts 键)。
const (
	ScoreDimSource      = "source"       // 线索来源(字符串)
	ScoreDimIndustry    = "industry"     // 行业(字符串)
	ScoreDimHasPhone    = "has_phone"    // 是否留了电话(布尔)
	ScoreDimInPool      = "in_pool"      // 是否在公海(布尔)
	ScoreDimFollowTotal = "follow_total" // 跟进记录总数(数值)
	ScoreDimFollow7d    = "follow_7d"    // 近7天跟进次数(数值)
	ScoreDimFollow30d   = "follow_30d"   // 近30天跟进次数(数值)
	ScoreDimIdleDays    = "idle_days"    // 距最近互动天数(数值;从未互动回退领取/创建时间)
	ScoreDimAgeDays     = "age_days"     // 线索创建至今天数(数值)
)

// 比较运算符。
const (
	ScoreOpEq  = "eq"
	ScoreOpNe  = "ne"
	ScoreOpIn  = "in"
	ScoreOpGt  = "gt"
	ScoreOpGte = "gte"
	ScoreOpLt  = "lt"
	ScoreOpLte = "lte"
)

// LeadScoreRule 单条评分规则(存 sys_config crm.lead.score_rules 的 rules 数组)。
// 维度决定 facts 字段的类型:source/industry 走字符串比较,has_phone/in_pool 走布尔,
// 其余走数值比较;未知维度/运算符一律不命中(保守,同 recycle_evaluator)。
type LeadScoreRule struct {
	Name      string `json:"name"`      // 规则名(仅展示)
	Dimension string `json:"dimension"` // 评分维度(见 ScoreDim*)
	Op        string `json:"op"`        // 比较运算符(eq/ne/in/gt/gte/lt/lte)
	Value     string `json:"value"`     // 比较值(in 为逗号分隔;布尔用 1/0)
	Score     int    `json:"score"`     // 命中加减分(可为负)
	Enabled   bool   `json:"enabled"`   // 单条启停
}

// LeadScoreConfig 评分配置(score_rules 的 JSON 结构)。
type LeadScoreConfig struct {
	SyncLevel  bool            `json:"sync_level"`  // 按阈值同步等级(A/B/C)
	ThresholdA int             `json:"threshold_a"` // A 级下限(>=)
	ThresholdB int             `json:"threshold_b"` // B 级下限(>=),其余 C
	Rules      []LeadScoreRule `json:"rules"`       // 规则数组,全部求和后截断到 [0,100]
}

// LeadScoreFacts 单条线索的评分事实(由 buildLeadScoreFacts 构造,纯数据)。
type LeadScoreFacts struct {
	Source      string
	Industry    string
	HasPhone    bool
	InPool      bool
	FollowTotal int
	Follow7d    int
	Follow30d   int
	IdleDays    int
	AgeDays     int
}

// LoadLeadScoreConfig 读取评分配置:总开关 + 规则 JSON。
// JSON 缺省字段回落默认值(sync_level=true / A>=80 / B>=60);解析失败返回可读 error,
// 调用方记日志后必须跳过本轮重算(防止空规则把存量评分清零)。
func LoadLeadScoreConfig(ctx context.Context) (bool, LeadScoreConfig, error) {
	enabled := cfgBool(ctx, LeadScoreEnabledKey, false)
	cfg := LeadScoreConfig{SyncLevel: true, ThresholdA: 80, ThresholdB: 60}
	raw := strings.TrimSpace(setting.Get(ctx, LeadScoreRulesKey))
	if raw == "" {
		return enabled, cfg, nil
	}
	if err := json.Unmarshal([]byte(raw), &cfg); err != nil {
		return enabled, cfg, fmt.Errorf("线索评分规则 JSON 解析失败:%v", err)
	}
	if cfg.ThresholdA <= 0 {
		cfg.ThresholdA = 80
	}
	if cfg.ThresholdB <= 0 {
		cfg.ThresholdB = 60
	}
	return enabled, cfg, nil
}

// EvaluateLeadScore 纯函数:按规则求和命中分值,截断到 [0,100]。
func EvaluateLeadScore(facts LeadScoreFacts, rules []LeadScoreRule) int {
	total := 0
	for _, r := range rules {
		if r.Enabled && matchScoreRule(facts, r) {
			total += r.Score
		}
	}
	if total < 0 {
		return 0
	}
	if total > 100 {
		return 100
	}
	return total
}

// LevelFromScore 纯函数:评分映射等级(>=A 阈值 → A;>=B 阈值 → B;其余 C)。
func LevelFromScore(score, thresholdA, thresholdB int) string {
	if score >= thresholdA {
		return "A"
	}
	if score >= thresholdB {
		return "B"
	}
	return "C"
}

// matchScoreRule 纯函数:单条规则是否命中。未知维度/运算符/值格式一律不命中。
func matchScoreRule(facts LeadScoreFacts, r LeadScoreRule) bool {
	switch r.Dimension {
	case ScoreDimSource, ScoreDimIndustry:
		var actual string
		if r.Dimension == ScoreDimSource {
			actual = facts.Source
		} else {
			actual = facts.Industry
		}
		return matchScoreString(actual, r.Op, r.Value)
	case ScoreDimHasPhone, ScoreDimInPool:
		var actual bool
		if r.Dimension == ScoreDimHasPhone {
			actual = facts.HasPhone
		} else {
			actual = facts.InPool
		}
		want := r.Value == "1" || strings.EqualFold(r.Value, "true")
		switch r.Op {
		case ScoreOpEq:
			return actual == want
		case ScoreOpNe:
			return actual != want
		}
		return false
	case ScoreDimFollowTotal, ScoreDimFollow7d, ScoreDimFollow30d, ScoreDimIdleDays, ScoreDimAgeDays:
		var actual int
		switch r.Dimension {
		case ScoreDimFollowTotal:
			actual = facts.FollowTotal
		case ScoreDimFollow7d:
			actual = facts.Follow7d
		case ScoreDimFollow30d:
			actual = facts.Follow30d
		case ScoreDimIdleDays:
			actual = facts.IdleDays
		default:
			actual = facts.AgeDays
		}
		return matchScoreNumber(actual, r.Op, r.Value)
	}
	return false
}

// matchScoreString 字符串比较:eq/ne/in(in 值为逗号分隔列表,精确匹配)。
func matchScoreString(actual, op, value string) bool {
	switch op {
	case ScoreOpEq:
		return actual == value
	case ScoreOpNe:
		return actual != value
	case ScoreOpIn:
		for _, v := range strings.Split(value, ",") {
			if strings.TrimSpace(v) == actual {
				return true
			}
		}
		return false
	}
	return false
}

// matchScoreNumber 数值比较:eq/ne/gt/gte/lt/lte;value 非法时不命中。
func matchScoreNumber(actual int, op, value string) bool {
	var want int
	if _, err := fmt.Sscanf(strings.TrimSpace(value), "%d", &want); err != nil {
		return false
	}
	switch op {
	case ScoreOpEq:
		return actual == want
	case ScoreOpNe:
		return actual != want
	case ScoreOpGt:
		return actual > want
	case ScoreOpGte:
		return actual >= want
	case ScoreOpLt:
		return actual < want
	case ScoreOpLte:
		return actual <= want
	}
	return false
}

// buildLeadScoreFacts 由线索记录 + 跟进统计构造评分事实。
// 互动基准时间回退链 follow_time → collection_time → created_at
// (与跟进提醒 job 的 COALESCE 口径一致),保证从未跟进的线索也有 idle_days。
func buildLeadScoreFacts(lead *crmmodel.CrmLead, st crrepo.LeadFollowStat, now time.Time) LeadScoreFacts {
	baseline := lead.FollowTime.Ptr()
	if baseline == nil || baseline.IsZero() {
		baseline = lead.CollectionTime.Ptr()
	}
	if baseline == nil || baseline.IsZero() {
		t := lead.CreatedAt.Time()
		baseline = &t
	}
	idleDays := 0
	if baseline != nil && !baseline.IsZero() {
		idleDays = int(now.Sub(*baseline).Hours() / 24)
		if idleDays < 0 {
			idleDays = 0
		}
	}
	ageDays := int(now.Sub(lead.CreatedAt.Time()).Hours() / 24)
	if ageDays < 0 {
		ageDays = 0
	}
	return LeadScoreFacts{
		Source:      lead.Source,
		Industry:    lead.Industry,
		HasPhone:    strings.TrimSpace(lead.Phone) != "",
		InPool:      lead.InPool == crmmodel.InPoolPublic,
		FollowTotal: int(st.Total),
		Follow7d:    int(st.D7),
		Follow30d:   int(st.D30),
		IdleDays:    idleDays,
		AgeDays:     ageDays,
	}
}

// LeadScoreService 线索评分服务。
type LeadScoreService struct {
	repo *crrepo.LeadRepo
}

func NewLeadScoreService() *LeadScoreService {
	return &LeadScoreService{repo: crrepo.NewLeadRepo()}
}

// RefreshAll 批量重算全部可评线索(未转化未失效,含公海)。
// 规则为空/解析失败直接报错跳过——评分会覆写存量分值,宁可不评不可评错。
func (s *LeadScoreService) RefreshAll(ctx context.Context) (int, error) {
	_, cfg, err := LoadLeadScoreConfig(ctx)
	if err != nil {
		return 0, err
	}
	if len(cfg.Rules) == 0 {
		return 0, fmt.Errorf("评分规则为空,跳过重算(防止全量清零)")
	}
	leads, err := s.repo.ListScorable(ctx)
	if err != nil {
		return 0, fmt.Errorf("查询可评线索失败:%w", err)
	}
	if len(leads) == 0 {
		return 0, nil
	}
	now := time.Now()
	stats, err := s.repo.FollowStats(ctx, now.AddDate(0, 0, -7), now.AddDate(0, 0, -30))
	if err != nil {
		return 0, fmt.Errorf("聚合跟进统计失败:%w", err)
	}
	updated := 0
	for i := range leads {
		lead := &leads[i]
		score := EvaluateLeadScore(buildLeadScoreFacts(lead, stats[lead.ID], now), cfg.Rules)
		newLevel := lead.Level
		if cfg.SyncLevel {
			newLevel = LevelFromScore(score, cfg.ThresholdA, cfg.ThresholdB)
		}
		if score == lead.Score && newLevel == lead.Level {
			continue
		}
		if err := s.repo.UpdateScore(ctx, lead.ID, score, newLevel, now); err != nil {
			xlogger.ErrorfCtx(ctx, "写入线索评分失败 leadID=%d: %v", lead.ID, err)
			continue
		}
		updated++
	}
	return updated, nil
}

// RefreshOne 单条即时刷新(新建/入公海/新增跟进后调用;失败由调用方记日志,不阻断业务)。
func (s *LeadScoreService) RefreshOne(ctx context.Context, leadID uint) error {
	lead, err := s.repo.GetByID(ctx, leadID)
	if err != nil {
		return err
	}
	if lead.Status == crmmodel.LeadStatusConverted || lead.Status == crmmodel.LeadStatusInvalid {
		return nil
	}
	_, cfg, err := LoadLeadScoreConfig(ctx)
	if err != nil {
		return err
	}
	if len(cfg.Rules) == 0 {
		return nil
	}
	now := time.Now()
	st, err := s.repo.FollowStatOne(ctx, leadID, now.AddDate(0, 0, -7), now.AddDate(0, 0, -30))
	if err != nil {
		return fmt.Errorf("查询跟进统计失败:%w", err)
	}
	score := EvaluateLeadScore(buildLeadScoreFacts(lead, st, now), cfg.Rules)
	newLevel := lead.Level
	if cfg.SyncLevel {
		newLevel = LevelFromScore(score, cfg.ThresholdA, cfg.ThresholdB)
	}
	if score == lead.Score && newLevel == lead.Level {
		return nil
	}
	return s.repo.UpdateScore(ctx, lead.ID, score, newLevel, now)
}

// leadScoreJob bean_class=crm.lead.score,由 enterprise JobScheduler 按 sys_job 调度。
type leadScoreJob struct{}

// Execute 总开关关闭时跳过;否则全量重算并记日志(返回 error 落 sys_job_log)。
func (h *leadScoreJob) Execute(ctx context.Context) error {
	if !cfgBool(ctx, LeadScoreEnabledKey, false) {
		xlogger.InfofCtx(ctx, "线索评分:总开关关闭,跳过")
		return nil
	}
	updated, err := NewLeadScoreService().RefreshAll(ctx)
	if err != nil {
		return err
	}
	xlogger.InfofCtx(ctx, "线索评分完成:更新 %d 条", updated)
	return nil
}

// 编译期断言:确保 job 实现调度器接口(与 job_handlers.go 同包注册)。
var _ entsvc.JobHandler = (*leadScoreJob)(nil)
