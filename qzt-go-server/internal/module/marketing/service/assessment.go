package service

// assessment.go P5 AI 测评获客钩子:评分引擎(纯函数) + LLM 个性化建议(降级契约) + 留资直入公海。
// 评分链路:官网问卷(6 题×4 选项) → 规则算分(确定性强,不烧 token) → LLM 按 6 维度
// 生成总评+3 条建议(feature=marketing.assessment 记账;未配置/失败/解析失败一律降级
// 通用模板,llm_used=0,测评主链路不被 LLM 阻断——同 geo QC 的 ErrQCSkipped 哲学)。
// 留资链路:报告页提交姓名/电话/公司 → 直接建 CRM 线索入默认公海(评分+自动分配,
// 同官网留言/AI 球口径;不再经线索池中转,2026-12-14 归一)。

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/model/marketing"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/pkg/llm"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/repository"
	crmsvc "qzt-go-server/internal/module/crm/service"
	mktrepo "qzt-go-server/internal/repository/marketing"
	"qzt-go-server/pkg/xlogger"
	"qzt-go-server/pkg/xtime"
)

// 问卷结构(与官网 /assessment 页面契约一致):6 题×4 选项,选项分值固定 [0,2,5,8]。
var (
	// assessmentDimensions 六个维度名(下标与题目一一对应)。
	assessmentDimensions = []string{"线索获取", "客户全景", "销售过程", "数据互通", "审批协作", "智能自动化"}
	// assessmentOptionScores 每题选项分值(选项下标 → 分)。
	assessmentOptionScores = []int{0, 2, 5, 8}
	// assessmentRawMax raw 满分 48(6×8),报告归一化到 0-100。
	assessmentRawMax = 48
)

// assessmentJSONRe LLM 输出中的 JSON 对象提取(容错代码围栏与说明文字,同 geo qc)。
var assessmentJSONRe = regexp.MustCompile(`\{[\s\S]*\}`)

// 测评分级。
const (
	AssessLevelStart   = "起步期"
	AssessLevelGrowing = "成长期"
	AssessLevelMature  = "成熟期"
	AssessLevelModel   = "标杆期"
)

// ErrAssessmentAnswers 答案不合法(题数/取值越界)。
var ErrAssessmentAnswers = errors.New("答案格式不正确")

// AssessmentReport 报告(公开返回体,不含留资字段)。
type AssessmentReport struct {
	ID             uint     `json:"id"`
	TotalScore     int      `json:"total_score"`
	Level          string   `json:"level"`
	Dimensions     []string `json:"dimensions"`
	DimensionScore []int    `json:"dimension_score"`
	Summary        string   `json:"summary"`
	Suggestions    []string `json:"suggestions"`
	LlmUsed        bool     `json:"llm_used"`
	Contacted      bool     `json:"contacted"`
}

// ── 纯函数(单测覆盖) ──

// validateAssessmentAnswers 校验答案数组:恰 6 元素,每个取值 0-3。
func validateAssessmentAnswers(answers []int) error {
	if len(answers) != len(assessmentDimensions) {
		return ErrAssessmentAnswers
	}
	for _, a := range answers {
		if a < 0 || a >= len(assessmentOptionScores) {
			return ErrAssessmentAnswers
		}
	}
	return nil
}

// computeAssessmentScore 纯函数:答案 → (归一化总分 0-100, 分级, 维度分)。
// raw=各题分值求和(0-48),归一化 round(raw/48*100)。
func computeAssessmentScore(answers []int) (int, string, []int) {
	raw := 0
	dims := make([]int, len(answers))
	for i, a := range answers {
		s := assessmentOptionScores[a]
		dims[i] = s
		raw += s
	}
	total := raw * 100 / assessmentRawMax
	// 四舍五入:余数 ≥ 半格进一
	if (raw*100)%assessmentRawMax >= assessmentRawMax/2 {
		total++
	}
	if total > 100 {
		total = 100
	}
	return total, assessmentLevel(total), dims
}

// assessmentLevel 纯函数:总分 → 分级。
func assessmentLevel(total int) string {
	switch {
	case total >= 80:
		return AssessLevelModel
	case total >= 60:
		return AssessLevelMature
	case total >= 40:
		return AssessLevelGrowing
	default:
		return AssessLevelStart
	}
}

// parseAssessmentLLMJSON 解析 LLM 输出 {summary, suggestions},容错围栏(同 geo qc)。
func parseAssessmentLLMJSON(content string) (string, []string, error) {
	m := assessmentJSONRe.FindString(content)
	if m == "" {
		return "", nil, errors.New("输出不含 JSON 对象")
	}
	var raw struct {
		Summary     string   `json:"summary"`
		Suggestions []string `json:"suggestions"`
	}
	if err := json.Unmarshal([]byte(m), &raw); err != nil {
		return "", nil, err
	}
	if raw.Summary == "" || len(raw.Suggestions) == 0 {
		return "", nil, errors.New("summary/suggestions 为空")
	}
	return raw.Summary, raw.Suggestions, nil
}

// fallbackSuggestions 降级模板:按分级给通用建议(llm_used=0)。
func fallbackSuggestions(level string) (string, []string) {
	switch level {
	case AssessLevelStart:
		return "您的团队尚处在数字化起步期,首要任务是搭建统一的数据底座。",
			[]string{
				"先用一套 CRM 把客户/线索从表格与聊天记录里迁出来,建立单一事实来源",
				"把线索到回款的漏斗跑通:来源 → 跟进 → 商机 → 合同 → 回款,先有数据再谈分析",
				"选型时优先考虑一体化平台,避免 CRM/进销存/财务各买一套形成新孤岛",
			}
	case AssessLevelGrowing:
		return "您已具备基础数字化能力,当前的主要矛盾是数据互通与流程标准化。",
			[]string{
				"统一商机阶段定义与准入标准,把「跟进中」拆成可度量的阶段并配停滞提醒",
				"打通 CRM 与进销存/财务数据,让合同回款自动生成凭证与应收",
				"用公海规则+自动回收代替人工盯跟进,把客户资源周转起来",
			}
	case AssessLevelMature:
		return "流程与数据基础扎实,下一步是用自动化把人从重复动作里解放出来。",
			[]string{
				"把线索分配/回收/到期提醒交给规则引擎与定时任务,减少人工流转",
				"用自动化工作流编排培育动作:新线索触发通知、阶段流转触发任务",
				"建立客户价值分层(RFM),让高价值客户的跟进频率有数据依据",
			}
	default:
		return "您已是行业标杆水位,重点在让 AI 深度介入业务判断与操作。",
			[]string{
				"把业务系统接入 AI 客户端(MCP 协议),让 AI 直接查询与操作客户数据",
				"沉淀销售话术/方案/案例到知识库,用 RAG 让 AI 生成跟进与方案草稿",
				"用 BI 看板监控漏斗转化与回款质量,从经验管理走向数据管理",
			}
	}
}

// ── 服务 ──

// AssessmentService P5 测评服务。
type AssessmentService struct {
	repo *mktrepo.AssessmentRepo
}

func NewAssessmentService() *AssessmentService {
	return &AssessmentService{repo: mktrepo.NewAssessmentRepo()}
}

// assessmentRatePerMinute 单 IP 每分钟提交上限。
const assessmentRatePerMinute = 3

// Submit 提交问卷:频控 → 校验 → 算分 → LLM 建议(可降级) → 落库 → 返回报告。
func (s *AssessmentService) Submit(ctx context.Context, ip string, answers []int) (*AssessmentReport, error) {
	rateKey := "mkt_assess:rate:" + ip
	count, _ := cache.GetStore().Incr(rateKey)
	if count == 1 {
		cache.GetStore().Expire(rateKey, time.Minute)
	}
	if count > assessmentRatePerMinute {
		return nil, fmt.Errorf("提交过于频繁,请稍后再试")
	}
	if err := validateAssessmentAnswers(answers); err != nil {
		return nil, err
	}

	total, level, dims := computeAssessmentScore(answers)
	summary, suggestions, llmUsed := s.generateAdvice(ctx, level, answers, dims)

	ansJSON, _ := json.Marshal(answers)
	dimJSON, _ := json.Marshal(dims)
	sugJSON, _ := json.Marshal(suggestions)
	rec := &marketing.MarketingAssessment{
		AnswersJSON:         string(ansJSON),
		TotalScore:          total,
		Level:               level,
		DimensionScoresJSON: string(dimJSON),
		Summary:             summary,
		SuggestionsJSON:     string(sugJSON),
		LlmUsed:             boolToInt8v(llmUsed),
	}
	if err := s.repo.Create(ctx, rec); err != nil {
		return nil, fmt.Errorf("保存测评失败:%w", err)
	}
	return reportOf(rec), nil
}

// Get 报告查询(公开;不含留资字段)。
func (s *AssessmentService) Get(ctx context.Context, id uint) (*AssessmentReport, error) {
	rec, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	return reportOf(rec), nil
}

// generateAdvice LLM 个性化建议;未配置/失败/解析失败一律降级模板(主链路不被阻断)。
func (s *AssessmentService) generateAdvice(ctx context.Context, level string, answers, dims []int) (string, []string, bool) {
	fallbackSummary, fallbackSugs := fallbackSuggestions(level)
	client := llm.Default()
	if !client.Enabled() {
		return fallbackSummary, fallbackSugs, false
	}
	dimDesc := make([]string, len(dims))
	for i, d := range dims {
		q := answers[i] + 1
		dimDesc = append(dimDesc, fmt.Sprintf("%s:%d/8(选了第%d档)", assessmentDimensions[i], d, q))
	}
	resp, err := client.Chat(ctx, llm.ChatRequest{
		Messages: []llm.Message{
			{Role: "system", Content: assessmentSystemPrompt()},
			{Role: "user", Content: "【测评分级】" + level + "\n【各维度得分】\n" + strings.Join(dimDesc, "\n")},
		},
		Feature: "marketing.assessment",
	})
	if err != nil {
		xlogger.ErrorfCtx(ctx, "assessment: LLM 建议生成失败,降级模板: %v", err)
		return fallbackSummary, fallbackSugs, false
	}
	summary, sugs, perr := parseAssessmentLLMJSON(resp.Content)
	if perr != nil {
		xlogger.ErrorfCtx(ctx, "assessment: LLM 输出解析失败,降级模板: %v", perr)
		return fallbackSummary, fallbackSugs, false
	}
	// 建议最多取 3 条,防超长输出
	if len(sugs) > 3 {
		sugs = sugs[:3]
	}
	return summary, sugs, true
}

// assessmentSystemPrompt 评分建议的系统提示词。
func assessmentSystemPrompt() string {
	return "你是企业数字化顾问。根据一家中小企业的 CRM 健康度自测结果,输出严格如下的 JSON(不要多余文字):" +
		`{"summary":"<80-150字总评,点明最大短板与首要动作>","suggestions":["<建议1,一句话,可落地>","<建议2>","<建议3>"]}` +
		"。要求:建议具体到动作而非口号,不出现任何具体产品品牌名,语气专业克制。"
}

// Contact 留资:回填测评记录 + 直建 CRM 线索入默认公海(评分+自动分配,同官网留言口径)。
func (s *AssessmentService) Contact(ctx context.Context, id uint, name, phone, company, ip string) error {
	rateKey := "mkt_assess:contact:" + ip
	count, _ := cache.GetStore().Incr(rateKey)
	if count == 1 {
		cache.GetStore().Expire(rateKey, time.Minute)
	}
	if count > assessmentRatePerMinute {
		return fmt.Errorf("提交过于频繁,请稍后再试")
	}
	name = strings.TrimSpace(name)
	phone = strings.TrimSpace(phone)
	if name == "" || phone == "" {
		return fmt.Errorf("请填写姓名与电话")
	}
	rec, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}

	// 手机号查重:同号已有未删除线索则不重建(与 ai_lead.go 同口径)
	var exist int64
	if err := repository.DBFrom(ctx).Model(&crmmodel.CrmLead{}).
		Where("phone = ? AND deleted_at IS NULL", phone).Count(&exist).Error; err == nil && exist > 0 {
		// 已有线索:仅回填测评记录,不重建
		now := xtime.NewNullDateTimeFromTime(time.Now())
		rec.Name = name
		rec.Phone = phone
		rec.Company = strings.TrimSpace(company)
		rec.ContactedAt = now
		return s.repo.Update(ctx, rec)
	}

	leadNo, _ := numbergen.Generate(ctx, "lead")
	// 默认公海(必须挂池,否则公海页面查不到)
	var poolID *uint
	var defaultPool crmmodel.CrmLeadPool
	if err := repository.DBFrom(ctx).
		Where("is_default = 1 AND enabled = 1 AND deleted_at IS NULL").
		First(&defaultPool).Error; err == nil {
		poolID = &defaultPool.ID
	}

	lead := &crmmodel.CrmLead{
		Name:   name,
		LeadNo: leadNo,
		Phone:  phone,
		Source: "AI测评",
		PoolID: poolID,
		Status: crmmodel.LeadStatusNew,
		Company: strings.TrimSpace(company),
		Remark: fmt.Sprintf("AI 测评留资:CRM 健康度 %d 分(%s),报告 #%d", rec.TotalScore, rec.Level, rec.ID),
		OwnerID: nil, // 入公海,无负责人
	}
	if err := repository.DBFrom(ctx).Create(lead).Error; err != nil {
		return fmt.Errorf("提交失败,请稍后重试")
	}
	// 评分定级 → 自动分配(异步;与官网留言同顺序)
	go func(l *crmmodel.CrmLead) {
		bg := context.Background()
		_ = crmsvc.NewLeadScoreService().RefreshOne(bg, l.ID)
		crmsvc.NewAutoAssignService().AssignNewPoolLead(bg, l)
	}(lead)

	now := xtime.NewNullDateTimeFromTime(time.Now())
	rec.Name = name
	rec.Phone = phone
	rec.Company = strings.TrimSpace(company)
	rec.ContactedAt = now
	if err := s.repo.Update(ctx, rec); err != nil {
		xlogger.ErrorfCtx(ctx, "assessment: 留资回填失败 id=%d: %v", id, err)
	}
	return nil
}

// reportOf 记录 → 公开报告体。
func reportOf(rec *marketing.MarketingAssessment) *AssessmentReport {
	var answers []int
	_ = json.Unmarshal([]byte(rec.AnswersJSON), &answers)
	var dims []int
	_ = json.Unmarshal([]byte(rec.DimensionScoresJSON), &dims)
	var sugs []string
	_ = json.Unmarshal([]byte(rec.SuggestionsJSON), &sugs)
	return &AssessmentReport{
		ID:             rec.ID,
		TotalScore:     rec.TotalScore,
		Level:          rec.Level,
		Dimensions:     assessmentDimensions,
		DimensionScore: dims,
		Summary:        rec.Summary,
		Suggestions:    sugs,
		LlmUsed:        rec.LlmUsed == 1,
		Contacted:      rec.PoolLeadID != nil,
	}
}

func boolToInt8v(b bool) int8 {
	if b {
		return 1
	}
	return 0
}
