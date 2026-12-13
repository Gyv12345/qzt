package service

// customer_value.go P-F12 客户价值分析(RFM):聚合刷新服务 + 八象限分层纯函数 + 定时任务。
// R=最近回款(recency)/F=合同数(frequency)/M=累计回款(monetary),三维各切高低,
// 组合八象限:重要价值/重要保持/重要发展/重要挽留/一般价值/一般保持/一般发展/一般挽留。
// 阈值存 sys_config crm.rfm.thresholds JSON,缺省 R≤90 天/F≥2 单/M≥10000 元为高。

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
	"qzt-go-server/pkg/xtime"
)

// sys_config 配置键。
const RFMThresholdsKey = "crm.rfm.thresholds"

// RFMThresholds 三维高低阈值(存 sys_config crm.rfm.thresholds JSON)。
type RFMThresholds struct {
	// R 高:距最近回款天数 ≤ RDays(从未回款恒为低)
	RDays int `json:"r_days"`
	// F 高:未软删合同数 ≥ FCount
	FCount int `json:"f_count"`
	// M 高:累计回款金额 ≥ MAmount
	MAmount float64 `json:"m_amount"`
}

// LoadRFMThresholds 读取阈值配置;缺省/解析失败回落默认(R90/F2/M10000)。
func LoadRFMThresholds(ctx context.Context) RFMThresholds {
	th := RFMThresholds{RDays: 90, FCount: 2, MAmount: 10000}
	raw := strings.TrimSpace(setting.Get(ctx, RFMThresholdsKey))
	if raw == "" {
		return th
	}
	if err := json.Unmarshal([]byte(raw), &th); err != nil {
		xlogger.ErrorfCtx(ctx, "RFM 阈值 JSON 解析失败,回落默认: %v", err)
		return RFMThresholds{RDays: 90, FCount: 2, MAmount: 10000}
	}
	if th.RDays <= 0 {
		th.RDays = 90
	}
	if th.FCount <= 0 {
		th.FCount = 2
	}
	if th.MAmount < 0 {
		th.MAmount = 10000
	}
	return th
}

// rfmLevel 纯函数:单维高低判定。
func rfmLevel(rDays *int, thR int, fCount int, thF int, mAmount float64, thM float64) (r, f, m bool) {
	r = rDays != nil && *rDays <= thR
	f = fCount >= thF
	m = mAmount >= thM
	return
}

// SegmentFromLevels 纯函数:三维高低 → 八象限分层名。
func SegmentFromLevels(r, f, m bool) string {
	switch {
	case r && f && m:
		return "重要价值客户"
	case !r && f && m:
		return "重要保持客户" // 久未回款的高价值老客,重点回访
	case r && !f && m:
		return "重要发展客户" // 单笔大额新客,推动复购
	case !r && !f && m:
		return "重要挽留客户" // 曾经大额、如今沉睡
	case r && f && !m:
		return "一般价值客户"
	case !r && f && !m:
		return "一般保持客户"
	case r && !f && !m:
		return "一般发展客户"
	default:
		return "一般挽留客户"
	}
}

// CustomerValueService 客户价值分析服务。
type CustomerValueService struct {
	repo *crrepo.CustomerValueRepo
}

func NewCustomerValueService() *CustomerValueService {
	return &CustomerValueService{repo: crrepo.NewCustomerValueRepo()}
}

// RefreshAll 全量重算物化表:聚合全部客户三指标 → 定档 → 事务内重建。
func (s *CustomerValueService) RefreshAll(ctx context.Context) (int, error) {
	raws, err := s.repo.AggregateRaw(ctx)
	if err != nil {
		return 0, fmt.Errorf("聚合客户交易数据失败:%w", err)
	}
	th := LoadRFMThresholds(ctx)
	now := time.Now()
	computedAt := xtime.NewDateTime(now)
	rows := make([]crmmodel.CrmCustomerValue, 0, len(raws))
	for _, raw := range raws {
		var rDays *int
		if raw.LastPaymentDate != nil {
			d := int(now.Sub(*raw.LastPaymentDate).Hours() / 24)
			if d < 0 {
				d = 0
			}
			rDays = &d
		}
		r, f, m := rfmLevel(rDays, th.RDays, int(raw.ContractCount), th.FCount, raw.TotalAmount, th.MAmount)
		lastPay := xtime.NewNullDateTime(raw.LastPaymentDate)
		rows = append(rows, crmmodel.CrmCustomerValue{
			CustomerID:      raw.CustomerID,
			CustomerName:    raw.CustomerName,
			OwnerID:         raw.OwnerID,
			LastPaymentDate: lastPay,
			RDays:           rDays,
			ContractCount:   int(raw.ContractCount),
			TotalAmount:     raw.TotalAmount,
			RLevel:          boolToInt8(r),
			FLevel:          boolToInt8(f),
			MLevel:          boolToInt8(m),
			Segment:         SegmentFromLevels(r, f, m),
			ComputedAt:      computedAt,
		})
	}
	if err := s.repo.ReplaceAll(ctx, rows); err != nil {
		return 0, fmt.Errorf("重建客户价值物化表失败:%w", err)
	}
	return len(rows), nil
}

// List 分页查询;Distribution 八象限分布。
func (s *CustomerValueService) List(ctx context.Context, page, pageSize int, segment, keyword string) ([]crmmodel.CrmCustomerValue, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 20
	}
	return s.repo.PageBySegment(ctx, page, pageSize, segment, keyword)
}

func (s *CustomerValueService) Distribution(ctx context.Context) (map[string]int64, error) {
	return s.repo.Distribution(ctx)
}

func boolToInt8(b bool) int8 {
	if b {
		return 1
	}
	return 0
}

// customerValueJob bean_class=crm.customer_value.refresh,由 enterprise JobScheduler 调度。
type customerValueJob struct{}

// Execute 全量重算(物化表可重建,无总开关——任务被 sys_job 行停用即停)。
func (h *customerValueJob) Execute(ctx context.Context) error {
	n, err := NewCustomerValueService().RefreshAll(ctx)
	if err != nil {
		return err
	}
	xlogger.InfofCtx(ctx, "客户价值分析完成:物化 %d 个客户", n)
	return nil
}

var _ entsvc.JobHandler = (*customerValueJob)(nil)
