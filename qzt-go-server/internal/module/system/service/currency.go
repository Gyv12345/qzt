package service

import (
	"context"
	"errors"

	"gorm.io/gorm"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/repository"
)

// CurrencyService 币种与汇率服务。
type CurrencyService struct {
	currencyRepo *repository.CurrencyRepo
}

func NewCurrencyService() *CurrencyService {
	return &CurrencyService{currencyRepo: repository.NewCurrencyRepo()}
}

// SaveCurrencyRequest 创建/更新币种请求。
type SaveCurrencyRequest struct {
	Code       string  `json:"code" binding:"required"`
	Name       string  `json:"name" binding:"required"`
	Symbol     string  `json:"symbol"`
	RateToBase float64 `json:"rate_to_base" binding:"required"`
	Sort       int     `json:"sort"`
	Status     *int8   `json:"status"`
}

// Create 新增币种。
func (s *CurrencyService) Create(ctx context.Context, req *SaveCurrencyRequest) error {
	if req.Code == "" {
		return errors.New("币种代码不能为空")
	}
	if req.RateToBase <= 0 {
		return errors.New("换算率必须大于 0")
	}
	exists, err := s.currencyRepo.Exists(ctx, &repository.QueryOptions{Where: map[string]any{"code": req.Code}})
	if err != nil {
		return err
	}
	if exists {
		return errors.New("币种代码已存在")
	}
	status := model.StatusEnabled
	if req.Status != nil {
		status = *req.Status
	}
	return s.currencyRepo.Create(ctx, &model.SysCurrency{
		Code:       req.Code,
		Name:       req.Name,
		Symbol:     req.Symbol,
		RateToBase: req.RateToBase,
		Sort:       req.Sort,
		Status:     status,
	})
}

// Update 更新币种;基准币种不可改换算率(恒 1)与停用。
func (s *CurrencyService) Update(ctx context.Context, id uint, req *SaveCurrencyRequest) error {
	c, err := s.currencyRepo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "币种不存在")
	}
	if c.IsBase == 1 && req.RateToBase != 1 {
		return errors.New("基准币种换算率恒为 1,不可修改")
	}
	if c.IsBase == 1 && req.Status != nil && *req.Status != model.StatusEnabled {
		return errors.New("基准币种不可停用")
	}
	if req.RateToBase <= 0 {
		return errors.New("换算率必须大于 0")
	}
	c.Name = req.Name
	c.Symbol = req.Symbol
	c.RateToBase = req.RateToBase
	c.Sort = req.Sort
	if req.Status != nil {
		c.Status = *req.Status
	}
	if err := s.currencyRepo.Update(ctx, c); err != nil {
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return errors.New("币种代码已存在")
		}
		return err
	}
	return nil
}

// Delete 删除币种;基准币种与已启用币种不可删。
func (s *CurrencyService) Delete(ctx context.Context, id uint) error {
	c, err := s.currencyRepo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "币种不存在")
	}
	if c.IsBase == 1 {
		return errors.New("基准币种不可删除")
	}
	return s.currencyRepo.Delete(ctx, id)
}

// List 列表(管理面,分页)。
func (s *CurrencyService) List(ctx context.Context, page, pageSize int) ([]model.SysCurrency, int64, error) {
	return s.currencyRepo.PageList(ctx, page, pageSize, &repository.QueryOptions{
		Order: []string{"is_base DESC", "sort ASC", "id ASC"},
	})
}

// ListEnabled 全部启用币种(下拉/换算用,不分页)。
func (s *CurrencyService) ListEnabled(ctx context.Context) ([]model.SysCurrency, error) {
	return s.currencyRepo.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"status": model.StatusEnabled},
		Order: []string{"is_base DESC", "sort ASC", "id ASC"},
	})
}
