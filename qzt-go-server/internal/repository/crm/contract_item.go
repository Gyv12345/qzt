package crm

import (
	"context"

	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/repository"
)

// contract_item.go 合同产品明细 repository。

type ContractItemRepo struct {
	repository.BaseRepo[crmmodel.CrmContractItem]
}

func NewContractItemRepo() *ContractItemRepo { return &ContractItemRepo{} }

// Update 按显式列更新;Discount 必须在列内——service 已按新折扣重算 Amount,
// 漏列会造成「折扣未存、小计已打折」的金额不一致。
func (r *ContractItemRepo) Update(ctx context.Context, m *crmmodel.CrmContractItem) error {
	return r.BaseRepo.Update(ctx, m, "ProductID", "ProductName", "Quantity", "Unit", "UnitPrice", "Discount", "Amount", "Remark")
}

func (r *ContractItemRepo) ListByContract(ctx context.Context, contractID uint) ([]crmmodel.CrmContractItem, error) {
	return r.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"contract_id": contractID},
		Order: []string{"id ASC"},
	})
}
