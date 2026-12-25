package service

import (
	"context"
	"errors"
	"time"

	"github.com/shopspring/decimal"

	"qzt-go-server/internal/model"
	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/pkg/datascope"
	"qzt-go-server/internal/pkg/diff"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/repository"
	apprrepo "qzt-go-server/internal/repository/approval"
	crrepo "qzt-go-server/internal/repository/crm"
	"qzt-go-server/pkg/xlogger"
	"qzt-go-server/pkg/xtime"
)

// contractFieldDefs 合同可对比的业务字段(CrmContract 实际存在的字段)。
// 注意:金额字段是 TotalAmount(不是 Amount)。
var contractFieldDefs = []diff.FieldDef{
	{Name: "Name", Label: "合同名称"},
	{Name: "CustomerID", Label: "客户"},
	{Name: "OpportunityID", Label: "商机"},
	{Name: "TotalAmount", Label: "合同金额"},
	{Name: "Stage", Label: "阶段"},
	{Name: "OwnerID", Label: "负责人"},
	{Name: "SignedDate", Label: "签订日期"},
	{Name: "Content", Label: "合同内容"},
}

// contract.go 合同服务:CRUD + 跟进联动。回款累计逻辑见 payment.go。

// ContractService 合同服务。
type ContractService struct {
	repo       *crrepo.ContractRepo
	planRepo   *crrepo.PaymentPlanRepo
	recordRepo *crrepo.PaymentRecordRepo
	titleRepo  *crrepo.BusinessTitleRepo
	changeRepo *crrepo.ContractChangeRepo
	itemRepo   *crrepo.ContractItemRepo
}

func NewContractService() *ContractService {
	return &ContractService{
		repo:       crrepo.NewContractRepo(),
		planRepo:   crrepo.NewPaymentPlanRepo(),
		recordRepo: crrepo.NewPaymentRecordRepo(),
		titleRepo:  crrepo.NewBusinessTitleRepo(),
		changeRepo: crrepo.NewContractChangeRepo(),
		itemRepo:   crrepo.NewContractItemRepo(),
	}
}

// CreateContractRequest 创建合同请求。
type CreateContractRequest struct {
	Name          string             `json:"name" binding:"required"`
	ContractNo    string             `json:"contract_no"` // 留空则自动生成
	CustomerID    uint               `json:"customer_id"` // 选商机时可省,自动取商机关联客户
	OpportunityID *uint              `json:"opportunity_id"`
	TitleID       *uint              `json:"title_id"`
	TotalAmount   decimal.Decimal    `json:"total_amount"` // 留空/0 时按明细成交小计汇总;仍为 0 则拒绝
	SignedDate    xtime.NullDateTime `json:"signed_date"`
	StartDate     xtime.NullDateTime `json:"start_date"`
	EndDate       xtime.NullDateTime `json:"end_date"`
	Category      string             `json:"category"`
	OwnerID       *uint              `json:"owner_id"`
	Content       string             `json:"content"`
	// Items 随合同同事务落库的产品明细(可选);提供时合同金额=Σ(数量*单价*折扣)
	Items []ContractItemInput `json:"items"`
}

// ContractItemInput 创建合同时一并提交的产品明细(结构同明细创建,内联轻量版)。
type ContractItemInput struct {
	ProductID   *uint           `json:"product_id"`
	ProductName string          `json:"product_name" binding:"required"`
	Quantity    decimal.Decimal `json:"quantity"`
	Unit        string          `json:"unit"`
	UnitPrice   decimal.Decimal `json:"unit_price"`
	Discount    *decimal.Decimal `json:"discount"`
	Remark      string          `json:"remark"`
}

// Create 创建合同(默认 stage=DRAFT,received_amount=0;带 items 时同事务落明细,
// 合同金额=明细成交小计汇总——前端以明细为源,避免手填金额与明细不一致;
// 只选商机未选客户时,客户自动取商机关联客户——支持「先选商机」的录入顺序)。
func (s *ContractService) Create(ctx context.Context, req *CreateContractRequest, currentUserID uint) (*crmmodel.CrmContract, error) {
	// 客户口径:未填客户但选了商机 → 从商机回填客户;客户与商机的客户不一致 → 以商机为准并记日志
	if req.OpportunityID != nil && *req.OpportunityID > 0 {
		opp, err := crrepo.NewOpportunityRepo().GetByID(ctx, *req.OpportunityID)
		if err != nil {
			return nil, repository.NotFoundOr(err, "关联商机不存在")
		}
		if req.CustomerID == 0 {
			req.CustomerID = opp.CustomerID
		} else if req.CustomerID != opp.CustomerID {
			xlogger.InfofCtx(ctx, "合同创建: 客户(%d)与商机关联客户(%d)不一致,以商机关联客户为准 contract=%s",
				req.CustomerID, opp.CustomerID, req.Name)
			req.CustomerID = opp.CustomerID
		}
	}
	if req.CustomerID == 0 {
		return nil, errors.New("请选择客户或关联商机(商机的客户将自动带入)")
	}
	ownerID := req.OwnerID
	if ownerID == nil {
		ownerID = &currentUserID
	}
	// 自动生成合同编号(用户填了用手填的,留空才自动)
	contractNo := req.ContractNo
	if contractNo == "" {
		contractNo, _ = numbergen.Generate(ctx, "contract")
	}

	// 金额口径:有明细时以明细成交小计汇总为准(手填值忽略),无明细时用请求值
	total := req.TotalAmount
	if len(req.Items) > 0 {
		total = decimal.Zero
		for _, it := range req.Items {
			discount := decimal.NewFromInt(1)
			if it.Discount != nil {
				discount = *it.Discount
			}
			if it.Quantity.LessThanOrEqual(decimal.Zero) {
				return nil, errors.New("产品明细数量必须大于 0")
			}
			total = total.Add(itemAmount(it.Quantity, it.UnitPrice, discount))
		}
		if total.LessThanOrEqual(decimal.Zero) {
			return nil, errors.New("合同金额必须大于 0(明细汇总为零,请检查明细单价/折扣)")
		}
	} else if total.LessThanOrEqual(decimal.Zero) {
		return nil, errors.New("合同金额必须大于 0")
	}

	contract := &crmmodel.CrmContract{
		Name: req.Name, ContractNo: contractNo, CustomerID: req.CustomerID, OpportunityID: req.OpportunityID, TitleID: req.TitleID,
		TotalAmount: total, ReceivedAmount: decimal.Zero, SignedDate: req.SignedDate,
		StartDate: req.StartDate, EndDate: req.EndDate, Stage: crmmodel.ContractStageDraft,
		Category: req.Category, OwnerID: ownerID, Content: req.Content,
	}
	if err := repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.repo.Create(ctx, contract); err != nil {
			return err
		}
		// 明细同事务落库(失败整体回滚,防"合同在明细不在")
		for i := range req.Items {
			it := req.Items[i]
			discount := decimal.NewFromInt(1)
			if it.Discount != nil {
				discount = *it.Discount
			}
			item := &crmmodel.CrmContractItem{
				ContractID:  contract.ID,
				ProductID:   it.ProductID,
				ProductName: it.ProductName,
				Quantity:    it.Quantity,
				Unit:        it.Unit,
				UnitPrice:   it.UnitPrice,
				Discount:    discount,
				Amount:      itemAmount(it.Quantity, it.UnitPrice, discount),
				Remark:      it.Remark,
			}
			if err := s.itemRepo.Create(ctx, item); err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		return nil, err
	}
	return contract, nil
}

// GetByID 合同详情。
func (s *ContractService) GetByID(ctx context.Context, id uint) (*crmmodel.CrmContract, error) {
	c, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, repository.NotFoundOr(err, "合同不存在")
	}
	if err := checkOwnerScope(ctx, c.OwnerID); err != nil {
		return nil, err
	}
	return c, nil
}

// GetByNo 按编号查合同(如 HT20261210001),权限语义与 GetByID 一致;供 MCP 编号检索场景。
func (s *ContractService) GetByNo(ctx context.Context, no string) (*crmmodel.CrmContract, error) {
	c, err := s.repo.GetOne(ctx, &repository.QueryOptions{Where: map[string]any{"contract_no": no}})
	if err != nil {
		return nil, repository.NotFoundOr(err, "合同不存在")
	}
	if err := checkOwnerScope(ctx, c.OwnerID); err != nil {
		return nil, err
	}
	return c, nil
}

// UpdateContractRequest 更新合同请求(received_amount 不接受客户端传入,由回款维护)。
type UpdateContractRequest struct {
	Name          string              `json:"name" binding:"required"`
	CustomerID    uint                `json:"customer_id" binding:"required"`
	OpportunityID *uint               `json:"opportunity_id"`
	TitleID       *uint               `json:"title_id"`
	TotalAmount   *decimal.Decimal    `json:"total_amount" binding:"required"`
	SignedDate    *xtime.NullDateTime `json:"signed_date"`
	StartDate     *xtime.NullDateTime `json:"start_date"`
	EndDate       *xtime.NullDateTime `json:"end_date"`
	Category      *string             `json:"category"`
	Stage         string              `json:"stage"`
	OwnerID       *uint               `json:"owner_id"`
	Content       *string             `json:"content"`
}

// Update 更新合同。可空字段指针化:仅传入字段被覆盖,未传保留原值。
func (s *ContractService) Update(ctx context.Context, id uint, req *UpdateContractRequest, operatorID uint) error {
	if req.TotalAmount != nil && req.TotalAmount.LessThanOrEqual(decimal.Zero) {
		return errors.New("合同金额必须大于 0")
	}
	c, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "合同不存在")
	}
	if err := checkOwnerScope(ctx, c.OwnerID); err != nil {
		return err
	}
	// 复制旧值快照(用于 diff)
	oldSnapshot := *c
	c.Name = req.Name
	c.CustomerID = req.CustomerID
	c.OpportunityID = req.OpportunityID
	// TitleID 不随编辑更新:编辑表单无工商抬头控件且当前无 UI 写入口,
	// 全量覆盖会把已有抬头清成 NULL(HTTP 层无法区分"未传"与"显式 null")。
	// 维护抬头走专门入口后再开放覆盖。
	// c.TitleID = req.TitleID
	if req.TotalAmount != nil {
		c.TotalAmount = *req.TotalAmount
	}
	if req.SignedDate != nil {
		c.SignedDate = *req.SignedDate
	}
	if req.StartDate != nil {
		c.StartDate = *req.StartDate
	}
	if req.EndDate != nil {
		c.EndDate = *req.EndDate
	}
	if req.Category != nil {
		c.Category = *req.Category
	}

	if req.Stage != "" {
		c.Stage = req.Stage
	}
	c.OwnerID = req.OwnerID
	if req.Content != nil {
		c.Content = *req.Content
	}
	// diff 字段变更
	changes := diff.DiffStructs(&oldSnapshot, c, contractFieldDefs)

	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.repo.Update(ctx, c); err != nil {
			return err
		}
		recordChanges(ctx, model.BizTypeContract, id, operatorID, changes)
		return nil
	})
}

// Delete 删除合同。
func (s *ContractService) Delete(ctx context.Context, id uint) error {
	c, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "合同不存在")
	}
	if err := checkOwnerScope(ctx, c.OwnerID); err != nil {
		return err
	}
	if apprrepo.HasInstance(ctx, "CONTRACT", id) {
		return errors.New("该合同已进入审批流程,不能删除")
	}
	return s.repo.Delete(ctx, id)
}

// List 合同列表(分页 + keyword 名称模糊 + customerID/stage/category 过滤 +
// archived 归档过滤:all/yes/no,默认 no 即列表默认不含已归档)。
func (s *ContractService) List(ctx context.Context, page, pageSize int, keyword string,
	customerID uint, stage, category, archived string) ([]crmmodel.CrmContract, int64, error) {
	q := &repository.QueryOptions{Order: []string{"id DESC"}}
	where := map[string]any{}
	if keyword != "" {
		q.Search = map[string]string{"name": keyword}
	}
	if customerID > 0 {
		where["customer_id"] = customerID
	}
	if stage != "" {
		where["stage"] = stage
	}
	if category != "" {
		// 分类支持部分匹配(输入「服务」可命中「服务类合同」)
		q.Conds = append(q.Conds, repository.Cond{Query: "category LIKE ?", Args: []any{"%" + category + "%"}})
	}
	// 归档过滤(枚举由服务端判定,不拼客户端标识符):
	// no=默认只看未归档;yes=只看已归档;all=不过滤
	switch archived {
	case "yes":
		q.Conds = append(q.Conds, repository.Cond{Query: "archived_at IS NOT NULL"})
	case "all":
		// 无条件
	default:
		q.Conds = append(q.Conds, repository.Cond{Query: "archived_at IS NULL"})
	}
	if len(where) > 0 {
		q.Where = where
	}
	if cond := datascope.BuildCond(ctx, "owner_id"); cond != nil {
		q.Conds = append(q.Conds, *cond)
	}
	return s.repo.PageList(ctx, page, pageSize, q)
}

// UpdateFollow 更新合同的跟进人/跟进时间(跟进记录创建后调用)。
func (s *ContractService) UpdateFollow(ctx context.Context, id, followerID uint, followTime time.Time) error {
	c, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil // 关联可选,静默忽略
	}
	if err := checkOwnerScope(ctx, c.OwnerID); err != nil {
		return err
	}
	c.FollowerID = &followerID
	c.FollowTime = xtime.NewNullDateTimeFromTime(followTime)
	return s.repo.Update(ctx, c)
}
