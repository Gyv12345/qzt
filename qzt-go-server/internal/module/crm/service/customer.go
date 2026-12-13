package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"qzt-go-server/internal/model"
	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/pkg/datascope"
	"qzt-go-server/internal/pkg/diff"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/repository"
	crrepo "qzt-go-server/internal/repository/crm"
	"qzt-go-server/pkg/xevent"
	"qzt-go-server/pkg/xtime"
)

// customerFieldDefs 客户可对比的业务字段(CrmCustomer 实际存在的字段)。
var customerFieldDefs = []diff.FieldDef{
	{Name: "Name", Label: "客户名称"},
	{Name: "Level", Label: "级别"},
	{Name: "Source", Label: "来源"},
	{Name: "Industry", Label: "行业"},
	{Name: "Status", Label: "状态"},
}

// customer.go 客户服务:CRUD + 联系人 + 协作 + 公海操作 + 自定义字段。

// CustomerService 客户服务。
type CustomerService struct {
	repo        *crrepo.CustomerRepo
	contactRepo *crrepo.CustomerContactRepo
	historyRepo *crrepo.CustomerOwnerHistoryRepo
	fieldSvc    *CustomFieldService
	// 官网合作方由「官网内容→官网首页配置→合作伙伴」精选决定,
	// 公开接口据此过滤,不能把 CRM 全部客户暴露到官网。
	homepageModuleRepo  *repository.HomepageModuleRepo
	homepageFeatureRepo *repository.HomepageFeatureRepo
}

func NewCustomerService() *CustomerService {
	return &CustomerService{
		repo:                crrepo.NewCustomerRepo(),
		contactRepo:         crrepo.NewCustomerContactRepo(),
		historyRepo:         crrepo.NewCustomerOwnerHistoryRepo(),
		fieldSvc:            NewCustomFieldService(),
		homepageModuleRepo:  repository.NewHomepageModuleRepo(),
		homepageFeatureRepo: repository.NewHomepageFeatureRepo(),
	}
}

// CreateCustomerRequest 创建客户请求。
type CreateCustomerRequest struct {
	Name       string       `json:"name" binding:"required"`
	CustomerNo string       `json:"customer_no"` // 留空则自动生成
	Level      string       `json:"level"`
	Source     string       `json:"source"`
	Industry   string       `json:"industry"`
	OwnerID    *uint        `json:"owner_id"`
	Fields     []FieldValue `json:"fields"`
}

// Create 创建客户(默认私海,owner 默认当前用户;写自定义字段值)。
func (s *CustomerService) Create(ctx context.Context, req *CreateCustomerRequest, currentUserID uint) (*crmmodel.CrmCustomer, error) {
	// 名称唯一性预检
	exists, err := s.repo.Exists(ctx, &repository.QueryOptions{Where: map[string]any{"name": req.Name}})
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, errors.New("客户名称已存在")
	}

	ownerID := req.OwnerID
	if ownerID == nil {
		ownerID = &currentUserID // 默认创建人为负责人
	}
	now := time.Now()
	// 自动生成客户编号(用户填了用手填的,留空才自动)
	customerNo := req.CustomerNo
	if customerNo == "" {
		customerNo, _ = numbergen.Generate(ctx, "customer")
	}
	customer := &crmmodel.CrmCustomer{
		Name:           req.Name,
		CustomerNo:     customerNo,
		Level:          req.Level,
		Source:         req.Source,
		Industry:       req.Industry,
		Status:         crmmodel.CustomerStatusNormal,
		OwnerID:        ownerID,
		InPool:         crmmodel.InPoolPrivate,
		CollectionTime: xtime.NewNullDateTimeFromTime(now),
	}

	err = repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.repo.Create(ctx, customer); err != nil {
			if errors.Is(err, gorm.ErrDuplicatedKey) {
				return errors.New("客户名称已存在")
			}
			return err
		}
		// 写自定义字段值
		if len(req.Fields) > 0 {
			if err := s.fieldSvc.SaveCustomerValues(ctx, formatResourceID(customer.ID), req.Fields); err != nil {
				return err
			}
		}
		// 归属历史
		return s.historyRepo.Create(ctx, &crmmodel.CrmCustomerOwnerHistory{
			CustomerID: customer.ID, OwnerID: ownerID, Action: crmmodel.OwnerActionTake,
			OperatorID: currentUserID,
		})
	})
	if err != nil {
		return nil, err
	}
	// P27 自动化工作流:新客户建档事件(工作流引擎订阅分发);ownerID 解引用避免 payload 带指针地址
	ownerVal := uint(0)
	if ownerID != nil {
		ownerVal = *ownerID
	}
	xevent.Publish(ctx, "crm.customer.created", map[string]any{
		"customer_id": customer.ID, "name": customer.Name,
		"owner_id": ownerVal, "level": customer.Level, "source": customer.Source,
	})
	return customer, nil
}

// ── 公开(免鉴权)接口 ──

// PublicPartnerDTO 公开合作方/客户视图。仅暴露对外可展示字段,不含负责人/跟进人等内部信息。
type PublicPartnerDTO struct {
	ID       uint   `json:"id"`
	Name     string `json:"name"`
	Level    string `json:"level"`
	Industry string `json:"industry"`
	Source   string `json:"source"`
}

// ListPartners 公开合作方列表,只返回「官网内容→官网首页配置→合作伙伴」
// 精选的客户,按精选顺序排列;板块关闭或未配置精选时返回空列表。
// 绝不回退为全量客户——公开接口不能把 CRM 全部客户暴露到官网。
func (s *CustomerService) ListPartners(ctx context.Context) ([]PublicPartnerDTO, int64, error) {
	mod, err := s.homepageModuleRepo.GetOne(ctx, &repository.QueryOptions{
		Where: map[string]any{"module": "partner"},
	})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return []PublicPartnerDTO{}, 0, nil
		}
		return nil, 0, err
	}
	if !mod.Enabled {
		return []PublicPartnerDTO{}, 0, nil
	}

	features, err := s.homepageFeatureRepo.ListByModule(ctx, "partner")
	if err != nil {
		return nil, 0, err
	}
	if len(features) == 0 {
		return []PublicPartnerDTO{}, 0, nil
	}
	ids := make([]uint, 0, len(features))
	for _, f := range features {
		ids = append(ids, f.ItemID)
	}

	// 精选里可能混入已删除/已非正常状态的客户,过滤后按精选顺序重排
	customers, err := s.repo.List(ctx, &repository.QueryOptions{
		Where:  map[string]any{"status": crmmodel.CustomerStatusNormal},
		Select: []string{"id", "name", "level", "industry", "source"},
		Conds:  []repository.Cond{{Query: "id IN ?", Args: []any{ids}}},
	})
	if err != nil {
		return nil, 0, err
	}
	byID := make(map[uint]*crmmodel.CrmCustomer, len(customers))
	for i := range customers {
		byID[customers[i].ID] = &customers[i]
	}
	out := make([]PublicPartnerDTO, 0, len(ids))
	for _, id := range ids {
		c, ok := byID[id]
		if !ok {
			continue
		}
		out = append(out, PublicPartnerDTO{
			ID: c.ID, Name: c.Name, Level: c.Level, Industry: c.Industry, Source: c.Source,
		})
	}
	return out, int64(len(out)), nil
}

// GetByID 客户详情(含自定义字段值)。
func (s *CustomerService) GetByID(ctx context.Context, id uint) (*crmmodel.CrmCustomer, map[string]string, error) {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, nil, repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return nil, nil, err
	}
	fields, _ := s.fieldSvc.GetCustomerValues(ctx, formatResourceID(id))
	return customer, fields, nil
}

// GetByNo 按编号查客户(如 KH2026121000001),权限语义与 GetByID 一致;供 MCP 编号检索场景。
func (s *CustomerService) GetByNo(ctx context.Context, no string) (*crmmodel.CrmCustomer, map[string]string, error) {
	customer, err := s.repo.GetOne(ctx, &repository.QueryOptions{Where: map[string]any{"customer_no": no}})
	if err != nil {
		return nil, nil, repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return nil, nil, err
	}
	fields, _ := s.fieldSvc.GetCustomerValues(ctx, formatResourceID(customer.ID))
	return customer, fields, nil
}

// UpdateCustomerRequest 更新客户请求。
type UpdateCustomerRequest struct {
	Name     string       `json:"name" binding:"required"`
	Level    *string      `json:"level"`
	Source   *string      `json:"source"`
	Status   *int8        `json:"status"`
	Industry *string      `json:"industry"`
	Fields   []FieldValue `json:"fields"`
}

// Update 更新客户(含自定义字段值,先删后写)。
func (s *CustomerService) Update(ctx context.Context, id uint, req *UpdateCustomerRequest, operatorID uint) error {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return err
	}
	// 名称唯一性(排除自身)
	if req.Name != customer.Name {
		exists, err := s.repo.Exists(ctx, &repository.QueryOptions{
			Conds: []repository.Cond{{Query: "name = ? AND id != ?", Args: []any{req.Name, id}}},
		})
		if err != nil {
			return err
		}
		if exists {
			return errors.New("客户名称已存在")
		}
	}
	// 复制旧值快照(用于 diff)
	oldSnapshot := *customer
	customer.Name = req.Name
	if req.Level != nil {
		customer.Level = *req.Level
	}
	if req.Source != nil {
		customer.Source = *req.Source
	}
	if req.Industry != nil {
		customer.Industry = *req.Industry
	}
	if req.Status != nil {
		customer.Status = *req.Status
	}
	// diff 字段变更
	changes := diff.DiffStructs(&oldSnapshot, customer, customerFieldDefs)

	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.repo.Update(ctx, customer); err != nil {
			return err
		}
		recordChanges(ctx, model.BizTypeCustomer, id, operatorID, changes)
		if req.Fields != nil {
			return s.fieldSvc.SaveCustomerValues(ctx, formatResourceID(id), req.Fields)
		}
		return nil
	})
}

// Delete 删除客户(级联软删除联系人/协作,清自定义字段值)。
func (s *CustomerService) Delete(ctx context.Context, id uint) error {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return err
	}
	// 校验业务引用:存在关联合同/商机/工单/跟进/项目/销售单等则拒绝删除,避免悬空引用。
	if err := rejectIfReferenced(ctx, id); err != nil {
		return err
	}
	return repository.Transaction(ctx, func(ctx context.Context) error {
		// 软删联系人
		if err := crrepoDeleteContactsByCustomer(ctx, id); err != nil {
			return err
		}
		// 删自定义字段值
		if err := s.fieldSvc.DeleteCustomerValues(ctx, formatResourceID(id)); err != nil {
			return err
		}
		return s.repo.Delete(ctx, id)
	})
}

// customerRefTables 删除客户时需要校验的业务引用表(表名 → 业务名称)。
// 联系人/自定义字段值已由 Delete 级联软删,归属历史为审计流水保留,线索转化(converted_customer_id)为历史记录,均不阻止删除。
var customerRefTables = []struct {
	table string
	label string
}{
	{"crm_contract", "合同"},
	{"crm_opportunity", "商机"},
	{"crm_ticket", "工单"},
	{"follow_up_record", "跟进记录"},
	{"follow_up_plan", "跟进计划"},
	{"proj_project", "项目"},
	{"psi_sales_order", "销售订单"},
	{"psi_sales_return", "销售退货"},
}

// rejectIfReferenced 检查客户是否被未删除的业务单据引用,有则阻止删除(避免悬空引用)。
func rejectIfReferenced(ctx context.Context, customerID uint) error {
	for _, r := range customerRefTables {
		n, err := crrepo.CountRefsByColumn(ctx, r.table, "customer_id", customerID)
		if err != nil {
			return err
		}
		if n > 0 {
			return fmt.Errorf("该客户存在关联的%s(%d条),无法删除", r.label, n)
		}
	}
	return nil
}

// List 客户列表(分页 + 主字段过滤)。
func (s *CustomerService) List(ctx context.Context, page, pageSize int, keyword, level, source, status, industry, poolFilter string, poolID uint) ([]crmmodel.CrmCustomer, int64, error) {
	q := &repository.QueryOptions{Order: []string{"id DESC"}}
	where := map[string]any{}
	if keyword != "" {
		q.Search = map[string]string{"name": keyword}
	}
	if level != "" {
		where["level"] = level
	}
	if source != "" {
		where["source"] = source
	}
	if status != "" {
		where["status"] = status
	}
	if industry != "" {
		where["industry"] = industry
	}
	// 公海/私海过滤:PUBLIC=公海(跳过 owner 数据权限,公海公共可见);PRIVATE=私海;空=默认(走数据权限)
	if poolFilter == "PUBLIC" {
		where["in_pool"] = crmmodel.InPoolPublic
		if poolID > 0 {
			where["pool_id"] = poolID
		}
	} else {
		if poolFilter == "PRIVATE" {
			where["in_pool"] = crmmodel.InPoolPrivate
		}
		// 数据权限过滤(仅私海/默认模式应用)
		if cond := datascope.BuildCond(ctx, "owner_id"); cond != nil {
			q.Conds = append(q.Conds, *cond)
		}
	}
	if len(where) > 0 {
		q.Where = where
	}
	return s.repo.PageList(ctx, page, pageSize, q)
}

// ── 公海操作 ──

// ReleaseToPool 释放客户到公海(退回公海)。
func (s *CustomerService) ReleaseToPool(ctx context.Context, id, poolID, operatorID uint, reason string) error {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return err
	}
	if customer.InPool == crmmodel.InPoolPublic {
		return errors.New("客户已在公海")
	}
	return repository.Transaction(ctx, func(ctx context.Context) error {
		customer.InPool = crmmodel.InPoolPublic
		customer.PoolID = &poolID
		customer.OwnerID = nil
		customer.CollectionTime = xtime.NullDateTime{}
		customer.PoolReason = reason
		if err := s.repo.Update(ctx, customer); err != nil {
			return err
		}
		return s.historyRepo.Create(ctx, &crmmodel.CrmCustomerOwnerHistory{
			CustomerID: id, OwnerID: nil, Action: crmmodel.OwnerActionRelease,
			OperatorID: operatorID, Reason: reason,
		})
	})
}

// PickFromPool 从公海领取客户。
func (s *CustomerService) PickFromPool(ctx context.Context, id, operatorID uint) error {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return err
	}
	if customer.InPool != crmmodel.InPoolPublic {
		return errors.New("客户不在公海")
	}
	now := time.Now()
	return repository.Transaction(ctx, func(ctx context.Context) error {
		customer.InPool = crmmodel.InPoolPrivate
		customer.PoolID = nil
		customer.OwnerID = &operatorID
		customer.CollectionTime = xtime.NewNullDateTimeFromTime(now)
		customer.PoolReason = ""
		if err := s.repo.Update(ctx, customer); err != nil {
			return err
		}
		return s.historyRepo.Create(ctx, &crmmodel.CrmCustomerOwnerHistory{
			CustomerID: id, OwnerID: &operatorID, Action: crmmodel.OwnerActionTake,
			OperatorID: operatorID,
		})
	})
}

// Transfer 转移客户给其他用户。
func (s *CustomerService) Transfer(ctx context.Context, id, toUserID, operatorID uint) error {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return err
	}
	if customer.InPool == crmmodel.InPoolPublic {
		return errors.New("公海客户不可直接转移,请先领取")
	}
	return repository.Transaction(ctx, func(ctx context.Context) error {
		customer.OwnerID = &toUserID
		if err := s.repo.Update(ctx, customer); err != nil {
			return err
		}
		return s.historyRepo.Create(ctx, &crmmodel.CrmCustomerOwnerHistory{
			CustomerID: id, OwnerID: &toUserID, Action: crmmodel.OwnerActionTransfer,
			OperatorID: operatorID,
		})
	})
}

// OwnerHistory 客户归属变更历史。
func (s *CustomerService) OwnerHistory(ctx context.Context, id uint) ([]crmmodel.CrmCustomerOwnerHistory, error) {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, repository.NotFoundOr(err, "客户不存在")
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return nil, err
	}
	return s.historyRepo.ListByCustomer(ctx, id)
}

// UpdateFollow 更新客户的跟进人/跟进时间(跟进记录创建后由 follow service 调用)。
func (s *CustomerService) UpdateFollow(ctx context.Context, id, followerID uint, followTime time.Time) error {
	customer, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil // 客户可能不存在(关联可选),静默忽略
	}
	if err := checkOwnerScope(ctx, customer.OwnerID); err != nil {
		return err
	}
	customer.FollowerID = &followerID
	customer.FollowTime = xtime.NewNullDateTimeFromTime(followTime)
	return s.repo.Update(ctx, customer)
}

// formatResourceID 业务实体 ID(uint)转字符串(自定义字段值表 resource_id 是字符串)。
func formatResourceID(id uint) string {
	return uintToStr(id)
}

// uintToStr uint 转十进制字符串。
func uintToStr(n uint) string {
	if n == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}

// crrepoDeleteContactsByCustomer 软删除某客户的全部联系人。
func crrepoDeleteContactsByCustomer(ctx context.Context, customerID uint) error {
	return crrepoDeleteByColumn(ctx, &crmmodel.CrmCustomerContact{}, "customer_id", customerID)
}

// crrepoDeleteByColumn 按列名软删除(GORM 软删除自动加 deleted_at 条件)。
func crrepoDeleteByColumn(ctx context.Context, model any, column string, value uint) error {
	return crrepo.DeleteByColumn(ctx, model, column, value)
}
