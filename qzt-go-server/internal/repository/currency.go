package repository

import (
	"context"

	"qzt-go-server/internal/model"
)

// CurrencyRepo 币种仓储。
type CurrencyRepo struct {
	BaseRepo[model.SysCurrency]
}

func NewCurrencyRepo() *CurrencyRepo {
	return &CurrencyRepo{}
}

// ListAll 全部币种(按 sort)。
func (r *CurrencyRepo) ListAll(ctx context.Context) ([]model.SysCurrency, error) {
	var list []model.SysCurrency
	if err := dbFrom(ctx).Order("is_base DESC, sort ASC, id ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

// GetByCode 按代码查询。
func (r *CurrencyRepo) GetByCode(ctx context.Context, code string) (*model.SysCurrency, error) {
	var c model.SysCurrency
	if err := dbFrom(ctx).Where("code = ?", code).First(&c).Error; err != nil {
		return nil, err
	}
	return &c, nil
}

// Update 仅更新业务列。
func (r *CurrencyRepo) Update(ctx context.Context, c *model.SysCurrency) error {
	return r.BaseRepo.Update(ctx, c, "Code", "Name", "Symbol", "RateToBase", "IsBase", "Sort", "Status")
}
