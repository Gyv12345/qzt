package service

import (
	"context"
	"fmt"
	"strings"

	"github.com/shopspring/decimal"

	"qzt-go-server/internal/model"
	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/pkg/datascope"
	"qzt-go-server/internal/repository"
	crrepo "qzt-go-server/internal/repository/crm"
)

// contract_item.go 合同产品明细服务。
// 管理合同关联的产品明细行(CRUD),并为合同模板渲染提供 ${productTable} 变量。
// 明细增删改后同事务把合同金额回写为明细成交小计合计(见 syncContractTotal)。

// ContractItemService 合同产品明细服务。
type ContractItemService struct {
	repo         *crrepo.ContractItemRepo
	contractRepo *crrepo.ContractRepo
}

func NewContractItemService() *ContractItemService {
	return &ContractItemService{
		repo:         crrepo.NewContractItemRepo(),
		contractRepo: crrepo.NewContractRepo(),
	}
}

// CreateContractItemRequest 创建明细请求。
type CreateContractItemRequest struct {
	ProductID   *uint           `json:"product_id"`
	ProductName string          `json:"product_name" binding:"required"`
	Quantity    decimal.Decimal `json:"quantity" binding:"required"`
	Unit        string          `json:"unit"`
	UnitPrice   decimal.Decimal `json:"unit_price"`
	// Discount 折扣(1=不打折,0.85=85折);缺省 1。Amount=数量*单价*折扣
	Discount *decimal.Decimal `json:"discount"`
	Remark   string           `json:"remark"`
}

// itemAmount 成交小计 = 数量 × 单价 × 折扣(折扣非法/为 0 时按 1 计,防负数与清零)。
func itemAmount(qty, price, discount decimal.Decimal) decimal.Decimal {
	if discount.LessThanOrEqual(decimal.Zero) || discount.GreaterThan(decimal.NewFromInt(1)) {
		discount = decimal.NewFromInt(1)
	}
	return qty.Mul(price).Mul(discount)
}

// sumItemAmounts 明细成交小计合计,保留 2 位(与 decimal(14,2) 落库及界面展示口径一致)。
func sumItemAmounts(items []crmmodel.CrmContractItem) decimal.Decimal {
	total := decimal.Zero
	for _, it := range items {
		total = total.Add(it.Amount)
	}
	return total.Round(2)
}

// linkedContractTotal 明细变更后应写回合同的金额,以及是否真的发生变化。
// 有明细且合计大于 0 → 取合计;明细删光或合计为 0 → 保留原金额且不回写
// (合同金额必须大于 0,不能被明细刷成 0,这种情况留给用户手填处理)。
// 合计与原金额相同也返回 false,避免无意义的写入与审计。
func linkedContractTotal(current decimal.Decimal, items []crmmodel.CrmContractItem) (decimal.Decimal, bool) {
	if len(items) == 0 {
		return current, false
	}
	total := sumItemAmounts(items)
	if total.LessThanOrEqual(decimal.Zero) || total.Equal(current) {
		return current, false
	}
	return total, true
}

// syncContractTotal 明细增删改后把合同金额回写为明细成交小计合计。
// 必须在明细写入的同一事务内调用,保证「明细变了金额没变」不会单独提交。
// 金额确有变化时记一条字段变更审计(与手工改金额、合同变更同一套留痕)。
func (s *ContractItemService) syncContractTotal(ctx context.Context, contractID uint) error {
	contract, err := s.contractRepo.GetByID(ctx, contractID)
	if err != nil {
		return repository.NotFoundOr(err, "合同不存在")
	}
	items, err := s.repo.ListByContract(ctx, contractID)
	if err != nil {
		return err
	}
	total, changed := linkedContractTotal(contract.TotalAmount, items)
	if !changed {
		return nil
	}
	if err := s.contractRepo.UpdateTotalAmountByID(ctx, contractID, total); err != nil {
		return err
	}
	_, _, operatorID := datascope.GetScope(ctx)
	recordChanges(ctx, model.BizTypeContract, contractID, operatorID,
		contractChangeFieldDiffs(contract.TotalAmount, total, contract.EndDate, contract.EndDate))
	return nil
}

func (s *ContractItemService) Create(ctx context.Context, contractID uint, req *CreateContractItemRequest) (*crmmodel.CrmContractItem, error) {
	discount := decimal.NewFromInt(1)
	if req.Discount != nil {
		discount = *req.Discount
	}
	item := &crmmodel.CrmContractItem{
		ContractID:  contractID,
		ProductID:   req.ProductID,
		ProductName: req.ProductName,
		Quantity:    req.Quantity,
		Unit:        req.Unit,
		UnitPrice:   req.UnitPrice,
		Discount:    discount,
		Amount:      itemAmount(req.Quantity, req.UnitPrice, discount),
		Remark:      req.Remark,
	}
	if err := repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.repo.Create(ctx, item); err != nil {
			return err
		}
		return s.syncContractTotal(ctx, contractID)
	}); err != nil {
		return nil, err
	}
	return item, nil
}

// UpdateContractItemRequest 更新明细请求。
type UpdateContractItemRequest struct {
	// ProductID 关联产品ID;传 0 表示清空关联(退回自由文本行),缺省不改
	ProductID   *uint            `json:"product_id"`
	ProductName *string          `json:"product_name"`
	Quantity    *decimal.Decimal `json:"quantity"`
	Unit        *string          `json:"unit"`
	UnitPrice   *decimal.Decimal `json:"unit_price"`
	Discount    *decimal.Decimal `json:"discount"`
	Remark      *string          `json:"remark"`
}

func (s *ContractItemService) Update(ctx context.Context, id uint, req *UpdateContractItemRequest) error {
	item, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "明细不存在")
	}
	if req.ProductID != nil {
		// repo.Update 以显式列名更新,置 nil 可落库为 NULL
		if *req.ProductID == 0 {
			item.ProductID = nil
		} else {
			item.ProductID = req.ProductID
		}
	}
	if req.ProductName != nil {
		item.ProductName = *req.ProductName
	}
	if req.Quantity != nil {
		item.Quantity = *req.Quantity
	}
	if req.Unit != nil {
		item.Unit = *req.Unit
	}
	if req.UnitPrice != nil {
		item.UnitPrice = *req.UnitPrice
	}
	if req.Discount != nil {
		item.Discount = *req.Discount
	}
	item.Amount = itemAmount(item.Quantity, item.UnitPrice, item.Discount)
	if req.Remark != nil {
		item.Remark = *req.Remark
	}
	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.repo.Update(ctx, item); err != nil {
			return err
		}
		return s.syncContractTotal(ctx, item.ContractID)
	})
}

func (s *ContractItemService) Delete(ctx context.Context, id uint) error {
	item, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "明细不存在")
	}
	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.repo.Delete(ctx, id); err != nil {
			return err
		}
		return s.syncContractTotal(ctx, item.ContractID)
	})
}

func (s *ContractItemService) ListByContract(ctx context.Context, contractID uint) ([]crmmodel.CrmContractItem, error) {
	return s.repo.ListByContract(ctx, contractID)
}

// BuildProductTable 查询合同产品明细,生成 Markdown 表格字符串(供 ${productTable} 变量)。
func (s *ContractItemService) BuildProductTable(ctx context.Context, contractID uint) string {
	items, err := s.repo.ListByContract(ctx, contractID)
	if err != nil || len(items) == 0 {
		return ""
	}

	var sb strings.Builder
	sb.WriteString("| 产品名称 | 数量 | 单位 | 单价 | 小计 |\n")
	sb.WriteString("| --- | ---: | --- | ---: | ---: |\n")
	total := decimal.Zero
	for _, item := range items {
		sb.WriteString(fmt.Sprintf("| %s | %s | %s | ¥%s | ¥%s |\n",
			item.ProductName,
			item.Quantity.String(),
			item.Unit,
			item.UnitPrice.String(),
			item.Amount.String(),
		))
		total = total.Add(item.Amount)
	}
	sb.WriteString(fmt.Sprintf("| | | | **合计** | **¥%s** |", total.String()))
	return sb.String()
}
