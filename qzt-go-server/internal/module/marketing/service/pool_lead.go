package service

// pool_lead.go P3 全渠道线索中心:线索池管理 + 一键转 CRM 线索。
// 转化链路(与官网留言直通通道同一套联动):
// 查重(phone 命中 CRM 存量线索默认拒绝,force 强转) → 建 crm_lead 入公海(挂默认池)
// → 异步「先评分定级再自动分配」(P-F9/P-F5 契约) → 回填池行状态与 crm_lead_id。

import (
	"context"
	"errors"
	"fmt"
	"strings"

	crmmodel "qzt-go-server/internal/model/crm"
	mktmodel "qzt-go-server/internal/model/marketing"
	crmsvc "qzt-go-server/internal/module/crm/service"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/repository"
	mktrepo "qzt-go-server/internal/repository/marketing"
)

// ErrDupPhone 池线索电话与 CRM 存量线索重复(convert 未带 force 时返回)。
var ErrDupPhone = errors.New("该电话已存在于 CRM 线索")

// DupInfo 查重命中详情。
type DupInfo struct {
	Dup    bool   `json:"dup"`
	LeadNo string `json:"lead_no,omitempty"`
}

// PoolLeadService 线索池服务。
type PoolLeadService struct {
	repo *mktrepo.PoolLeadRepo
}

func NewPoolLeadService() *PoolLeadService {
	return &PoolLeadService{repo: mktrepo.NewPoolLeadRepo()}
}

// Page 分页查询(渠道/状态/关键词筛选) + 附带查重标记(未处理行 phone 命中 CRM 线索时标出)。
func (s *PoolLeadService) Page(ctx context.Context, page, pageSize int, channelID uint, status *int8, keyword string) ([]map[string]any, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 20
	}
	list, total, err := s.repo.PageByFilter(ctx, page, pageSize, channelID, status, keyword)
	if err != nil {
		return nil, 0, err
	}
	// 批量查重(仅待处理行的非空电话)
	phones := make([]string, 0, len(list))
	for _, l := range list {
		if l.Status == mktmodel.PoolLeadStatusPending && l.Phone != "" {
			phones = append(phones, l.Phone)
		}
	}
	dups, err := s.repo.DupMarks(ctx, phones)
	if err != nil {
		// 查重失败不阻断列表,标记留空
		dups = map[string]string{}
	}
	out := make([]map[string]any, 0, len(list))
	for _, l := range list {
		row := map[string]any{
			"item": l,
			"dup":  DupInfo{},
		}
		if leadNo, ok := dups[l.Phone]; ok && l.Status == mktmodel.PoolLeadStatusPending {
			row["dup"] = DupInfo{Dup: true, LeadNo: leadNo}
		}
		out = append(out, row)
	}
	return out, total, nil
}

// Ignore 忽略池线索(仅待处理状态可忽略)。
func (s *PoolLeadService) Ignore(ctx context.Context, id uint) error {
	lead, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if lead.Status != mktmodel.PoolLeadStatusPending {
		return fmt.Errorf("仅待处理线索可忽略")
	}
	return s.repo.SetIgnored(ctx, id)
}

// ConvertRequest 转化请求。
type ConvertRequest struct {
	// 电话与 CRM 存量线索重复时是否强制转化
	Force bool `json:"force"`
}

// Convert 一键转 CRM 线索(入公海,联动评分+自动分配)。
// 查重命中且未带 force 时返回 ErrDupPhone(附存量线索编号,由 handler 包装为 409 语义)。
func (s *PoolLeadService) Convert(ctx context.Context, id uint, req *ConvertRequest) (*crmmodel.CrmLead, *DupInfo, error) {
	lead, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, nil, err
	}
	if lead.Status != mktmodel.PoolLeadStatusPending {
		return nil, nil, fmt.Errorf("仅待处理线索可转化")
	}

	// 查重:CRM 线索表已有同电话(软删不计)
	if lead.Phone != "" {
		dups, err := s.repo.DupMarks(ctx, []string{lead.Phone})
		if err != nil {
			return nil, nil, fmt.Errorf("查重失败:%w", err)
		}
		if leadNo, ok := dups[lead.Phone]; ok && !req.Force {
			return nil, &DupInfo{Dup: true, LeadNo: leadNo}, ErrDupPhone
		}
	}

	// 建 CRM 线索(复用官网留言直通通道的构造口径:入公海+挂默认池+留言入 Remark)
	leadNo, _ := numbergen.Generate(ctx, "lead")
	name := lead.Name
	if lead.Company != "" {
		name = lead.Company + "-" + lead.Name
	}
	remark := lead.Message
	if lead.SourceURL != "" {
		remark = strings.TrimSpace(remark + "\n来源:" + lead.SourceURL)
	}
	var poolID *uint
	var defaultPool crmmodel.CrmLeadPool
	if err := repository.DBFrom(ctx).
		Where("is_default = 1 AND enabled = 1 AND deleted_at IS NULL").
		First(&defaultPool).Error; err == nil {
		poolID = &defaultPool.ID
	}
	crmLead := &crmmodel.CrmLead{
		Name:        name,
		LeadNo:      leadNo,
		ContactName: lead.Name,
		Phone:       lead.Phone,
		Email:       lead.Email,
		Company:     lead.Company,
		Source:      lead.ChannelName,
		Status:      crmmodel.LeadStatusNew,
		InPool:      crmmodel.InPoolPublic,
		PoolID:      poolID,
		Remark:      remark,
	}
	if err := repository.DBFrom(ctx).Create(crmLead).Error; err != nil {
		return nil, nil, fmt.Errorf("创建 CRM 线索失败:%w", err)
	}

	// P-F9/P-F5 契约:先评分定级再自动分配(同 goroutine 顺序执行;失败仅记日志)
	go func(l *crmmodel.CrmLead) {
		_ = crmsvc.NewLeadScoreService().RefreshOne(context.Background(), l.ID)
		crmsvc.NewAutoAssignService().AssignNewPoolLead(context.Background(), l)
	}(crmLead)

	if err := s.repo.SetConverted(ctx, id, crmLead.ID); err != nil {
		return nil, nil, fmt.Errorf("回填池状态失败:%w", err)
	}
	return crmLead, &DupInfo{Dup: false}, nil
}
