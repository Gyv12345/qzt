package service

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"gorm.io/gorm"

	"qzt-go-server/internal/model/scrm"
	scrmmodel "qzt-go-server/internal/model/scrm"
	"qzt-go-server/internal/pkg/callout"
	"qzt-go-server/internal/pkg/dialect"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/pkg/setting"
	"qzt-go-server/internal/repository"
	scrmrepo "qzt-go-server/internal/repository/scrm"
	"qzt-go-server/pkg/xlogger"
	"qzt-go-server/pkg/xtime"
)

// call.go 云外呼回拨服务:发起双呼、话单回调、通话清单。
// 通话完成后自动写一条 follow_up_record(type=PHONE),复用 CRM 跟进时间线展示。

// providerKey sys_config 键:外呼供应商(mock/aliyun)。
const providerKey = "scrm.callout.provider"

// resolveProvider 按配置返回供应商。
func resolveProvider() callout.Provider {
	switch strings.ToLower(setting.Get(context.Background(), providerKey)) {
	case "aliyun":
		return callout.NewAliyunProvider()
	default:
		return callout.NewMockProvider()
	}
}

// CallService 通话记录服务。
type CallService struct {
	repo *scrmrepo.CallRecordRepo
}

func NewCallService() *CallService {
	return &CallService{repo: scrmrepo.NewCallRecordRepo()}
}

// DialRequest 发起回拨请求。
type DialRequest struct {
	CustomerID    uint   `json:"customer_id" binding:"required"`
	ContactID     *uint  `json:"contact_id"`
	CustomerPhone string `json:"customer_phone" binding:"required"`
	SalesPhone    string `json:"sales_phone"` // 缺省取发起人 sys_user.phone
}

// Dial 发起双呼。
func (s *CallService) Dial(ctx context.Context, ownerID uint, salesUserPhone string, req *DialRequest) (*scrm.ScrmCallRecord, error) {
	salesPhone := req.SalesPhone
	if salesPhone == "" {
		salesPhone = salesUserPhone
	}
	if !isPhone(salesPhone) {
		return nil, errors.New("销售手机号缺失: 请在个人中心完善手机号,或请求中传 sales_phone")
	}
	if !isPhone(req.CustomerPhone) {
		return nil, errors.New("客户手机号格式不正确(11位)")
	}

	prov := resolveProvider()
	callID, err := prov.Dial(ctx, salesPhone, req.CustomerPhone)
	if err != nil {
		return nil, err
	}

	callNo, _ := numbergen.Generate(ctx, "call")
	now := xtime.NewNullDateTimeFromTime(time.Now())
	row := &scrm.ScrmCallRecord{
		CallNo:         callNo,
		OwnerID:        ownerID,
		CustomerID:     req.CustomerID,
		ContactID:      req.ContactID,
		SalesPhone:     salesPhone,
		CustomerPhone:  req.CustomerPhone,
		Status:         scrm.CallStatusDialing,
		Provider:       prov.Name(),
		ProviderCallID: callID,
		StartedAt:      now,
	}
	if err := s.repo.Create(ctx, row); err != nil {
		return nil, fmt.Errorf("通话记录落库失败: %w", err)
	}
	xlogger.InfofCtx(ctx, "SCRM 通话发起: %s 销售=%s 客户=%s 供应商=%s callID=%s",
		row.CallNo, maskPhone(salesPhone), maskPhone(req.CustomerPhone), prov.Name(), callID)
	return row, nil
}

// MockFinish 模拟通话完成(仅 mock 供应商可用):随机时长+写跟进。
func (s *CallService) MockFinish(ctx context.Context, id uint) (*scrm.ScrmCallRecord, error) {
	row, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, repository.NotFoundOr(err, "通话记录不存在")
	}
	if row.Provider != "mock" {
		return nil, errors.New("仅 mock 供应商的通话可模拟完成")
	}
	if row.Status == scrmmodel.CallStatusFinished {
		return row, nil
	}
	// 随机 1~5 分钟通话时长(骨架验证演示用)
	duration := 60 + int(time.Now().UnixNano()%240)
	return s.finishRow(ctx, row, duration, "")
}

// HandleProviderCallback 供应商话单回调:按 provider_call_id 对账更新状态。
// 供应商 JSON 形态各异(阿里云/聚合商),骨架期做宽容解析,字段对不上时记日志人工跟。
func (s *CallService) HandleProviderCallback(ctx context.Context, body map[string]any) error {
	callID, _ := body["call_id"].(string)
	if callID == "" {
		callID, _ = body["callId"].(string)
	}
	if callID == "" {
		callID, _ = body["CallId"].(string)
	}
	if callID == "" {
		return errors.New("回调缺少 call_id")
	}
	row, err := s.repo.GetByProviderCallID(ctx, callID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			xlogger.ErrorfCtx(ctx, "SCRM 话单回调对账失败: 未找到 callID=%s 的记录", callID)
			return nil // 供应商侧幂等要求:未知 callID 也回 200
		}
		return err
	}
	status, _ := body["status"].(string)
	duration := 0
	switch v := body["duration"].(type) {
	case float64:
		duration = int(v)
	case string:
		duration, _ = strconv.Atoi(v)
	}
	recordURL, _ := body["record_url"].(string)
	if recordURL != "" {
		// 安全审计 X-05:录音地址白名单/协议校验(可配 scrm.callout.record_domains)。
		if err := ValidateRecordURL(recordURL); err != nil {
			return err
		}
	}

	switch strings.ToLower(status) {
	case "connected", "answering":
		row.Status = scrm.CallStatusConnected
	case "finished", "completed":
		row.Status = scrm.CallStatusFinished
	default:
		row.Status = scrm.CallStatusFinished // 未知状态按完成收口
	}
	if duration > 0 {
		row.Duration = duration
	}
	if recordURL != "" {
		row.RecordURL = recordURL
	}
	return s.applyFinish(ctx, row)
}

// finishRow 模拟/回调共用的完成处理。
func (s *CallService) finishRow(ctx context.Context, row *scrm.ScrmCallRecord, duration int, recordURL string) (*scrm.ScrmCallRecord, error) {
	row.Status = scrm.CallStatusFinished
	row.Duration = duration
	row.RecordURL = recordURL
	if err := s.applyFinish(ctx, row); err != nil {
		return nil, err
	}
	return row, nil
}

// applyFinish 更新记录 + 写跟进(已写过则跳过)。
func (s *CallService) applyFinish(ctx context.Context, row *scrm.ScrmCallRecord) error {
	row.EndedAt = xtime.NewNullDateTimeFromTime(time.Now())
	if err := s.repo.Update(ctx, row,
		"Status", "Duration", "RecordURL", "EndedAt"); err != nil {
		return fmt.Errorf("通话完成更新失败: %w", err)
	}
	if err := s.writeFollowUp(ctx, row); err != nil {
		// 跟进写失败不影响通话状态,记日志可人工补
		xlogger.ErrorfCtx(ctx, "SCRM 通话跟进写入失败 call=%s: %v", row.CallNo, err)
	}
	xlogger.InfofCtx(ctx, "SCRM 通话完成: %s 时长=%ds", row.CallNo, row.Duration)
	return nil
}

// writeFollowUp 通话自动写跟进记录(type=PHONE,直插 follow_up_record,零侵入 crm)。
func (s *CallService) writeFollowUp(ctx context.Context, row *scrm.ScrmCallRecord) error {
	// 幂等:同 call_no 的跟进已存在则跳过
	var n int64
	if err := repository.DBFrom(ctx).Table("follow_up_record").
		Where("follow_no = ?", "CALL:"+row.CallNo).
		Count(&n).Error; err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	mins, secs := row.Duration/60, row.Duration%60
	content := fmt.Sprintf("通话 %d 分 %d 秒", mins, secs)
	if row.Status == scrm.CallStatusFailed || row.Duration == 0 {
		content = "电话未接通"
	}
	return repository.DBFrom(ctx).Exec(
		"INSERT INTO follow_up_record (follow_no, type, content, follow_time, owner_id, customer_id, contact_id, created_at, updated_at) "+
			"VALUES (?, ?, ?, "+dialect.Now()+", ?, ?, ?, "+dialect.Now()+", "+dialect.Now()+")",
		"CALL:"+row.CallNo, "PHONE", content, row.OwnerID, row.CustomerID, row.ContactID).Error
}

// PageList 通话清单分页(datascope 按 owner_id,由 handler 侧拼条件或此处直接拼)。
func (s *CallService) PageList(ctx context.Context, page, pageSize int, customerID uint, status *int8, ownerCond *repository.Cond) ([]scrm.ScrmCallRecord, int64, error) {
	q := &repository.QueryOptions{Order: []string{"id DESC"}}
	if customerID > 0 {
		q.Where = map[string]any{"customer_id": customerID}
	}
	if status != nil {
		if q.Where == nil {
			q.Where = map[string]any{}
		}
		q.Where["status"] = *status
	}
	if ownerCond != nil {
		q.Conds = append(q.Conds, *ownerCond)
	}
	return s.repo.PageList(ctx, page, pageSize, q)
}

// isPhone 简单手机号校验(11 位 1 开头)。
func isPhone(p string) bool {
	if len(p) != 11 || !strings.HasPrefix(p, "1") {
		return false
	}
	for _, c := range p {
		if c < '0' || c > '9' {
			return false
		}
	}
	return true
}

// maskPhone 日志脱敏(留前3后4)。
func maskPhone(p string) string {
	if len(p) != 11 {
		return "***"
	}
	return p[:3] + "****" + p[7:]
}
