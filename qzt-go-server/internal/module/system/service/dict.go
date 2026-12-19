package service

import (
	"context"
	"errors"

	"gorm.io/gorm"
	"qzt-go-server/internal/model"
	"qzt-go-server/internal/repository"
)

// DictService 字典服务。
type DictService struct {
	dictRepo *repository.DictRepo
}

func NewDictService() *DictService {
	return &DictService{dictRepo: repository.NewDictRepo()}
}

// CreateDictRequest 创建字典请求。
type CreateDictRequest struct {
	Name   string           `json:"name" binding:"required"`
	Code   string           `json:"code" binding:"required"`
	Status *int8            `json:"status"`
	Remark string           `json:"remark"`
	Items  []CreateDictItem `json:"items"`
	I18n   []DictI18nText   `json:"i18n"`
}

// DictI18nText 字典名称单语言文本(界面填入,缺失语言回落中文 name)。
type DictI18nText struct {
	Lang string `json:"lang"`
	Name string `json:"name"`
}

// DictItemI18nText 字典项单语言文本(界面填入,缺失语言回落中文 label)。
type DictItemI18nText struct {
	Lang  string `json:"lang" binding:"required"`
	Label string `json:"label"`
}

// CreateDictItem 字典项。
type CreateDictItem struct {
	Label  string             `json:"label" binding:"required"`
	Value  string             `json:"value" binding:"required"`
	Sort   int                `json:"sort"`
	Status *int8              `json:"status"`
	Remark string             `json:"remark"`
	I18n   []DictItemI18nText `json:"i18n"`
}

func (s *DictService) Create(ctx context.Context, req *CreateDictRequest) error {
	// 编码唯一性预检
	exists, err := s.dictRepo.Exists(ctx, &repository.QueryOptions{
		Where: map[string]any{"code": req.Code},
	})
	if err != nil {
		return err
	}
	if exists {
		return errors.New("字典编码已存在")
	}

	status := model.StatusEnabled
	if req.Status != nil {
		status = *req.Status
	}
	dict := &model.SysDict{
		Name:   req.Name,
		Code:   req.Code,
		Status: status,
		Remark: req.Remark,
	}

	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.dictRepo.Create(ctx, dict); err != nil {
			if errors.Is(err, gorm.ErrDuplicatedKey) {
				return errors.New("字典编码已存在")
			}
			return err
		}
		if err := s.dictRepo.ReplaceDictI18n(ctx, dict.ID, expandDictI18n(req.I18n)); err != nil {
			return err
		}
		if len(req.Items) > 0 {
			items := make([]model.SysDictItem, 0, len(req.Items))
			for _, it := range req.Items {
				st := model.StatusEnabled
				if it.Status != nil {
					st = *it.Status
				}
				items = append(items, model.SysDictItem{
					DictID: dict.ID,
					Label:  it.Label,
					Value:  it.Value,
					Sort:   it.Sort,
					Status: st,
					Remark: it.Remark,
				})
			}
			if err := s.dictRepo.SetItems(ctx, dict.ID, items); err != nil {
				return err
			}
			return s.dictRepo.ReplaceI18n(ctx, dict.ID, expandI18n(req.Items))
		}
		return nil
	})
}

// expandDictI18n 把请求体里字典名称的多语言文本平铺为落库行。
func expandDictI18n(in []DictI18nText) []model.SysDictI18n {
	rows := make([]model.SysDictI18n, 0, len(in))
	for _, it := range in {
		rows = append(rows, model.SysDictI18n{Lang: it.Lang, Name: it.Name})
	}
	return rows
}

// expandI18n 把请求体里每个字典项的多语言文本平铺为落库行。
func expandI18n(items []CreateDictItem) []model.SysDictItemI18n {
	rows := make([]model.SysDictItemI18n, 0, len(items)*2)
	for _, it := range items {
		for _, tx := range it.I18n {
			rows = append(rows, model.SysDictItemI18n{Value: it.Value, Lang: tx.Lang, Label: tx.Label})
		}
	}
	return rows
}

// fillI18n 按 (dict_id, value) 匹配填充字典项的多语言文本;查询失败不阻塞主流程。
func (s *DictService) fillI18n(ctx context.Context, dicts []model.SysDict) {
	if len(dicts) == 0 {
		return
	}
	ids := make([]uint, 0, len(dicts))
	for i := range dicts {
		ids = append(ids, dicts[i].ID)
	}
	rows, err := s.dictRepo.ListI18nByDictIDs(ctx, ids)
	if err == nil && len(rows) > 0 {
		for di := range dicts {
			for ii := range dicts[di].Items {
				for _, r := range rows {
					if r.DictID == dicts[di].ID && r.Value == dicts[di].Items[ii].Value {
						dicts[di].Items[ii].I18n = append(dicts[di].Items[ii].I18n, r)
					}
				}
			}
		}
	}
	nameRows, err := s.dictRepo.ListDictI18nByDictIDs(ctx, ids)
	if err != nil || len(nameRows) == 0 {
		return
	}
	byDict := make(map[uint][]model.SysDictI18n, len(ids))
	for _, r := range nameRows {
		byDict[r.DictID] = append(byDict[r.DictID], r)
	}
	for di := range dicts {
		dicts[di].I18n = byDict[dicts[di].ID]
	}
}

func (s *DictService) GetByID(ctx context.Context, id uint) (*model.SysDict, error) {
	d, err := s.dictRepo.GetByID(ctx, id)
	if err != nil {
		return nil, repository.NotFoundOr(err, "字典不存在")
	}
	s.fillI18n(ctx, []model.SysDict{*d})
	return d, nil
}

// UpdateDictRequest 更新字典请求。
type UpdateDictRequest struct {
	Name   string           `json:"name" binding:"required"`
	Code   string           `json:"code" binding:"required"`
	Status *int8            `json:"status"`
	Remark string           `json:"remark"`
	Items  []CreateDictItem `json:"items"`
	I18n   []DictI18nText   `json:"i18n"`
}

func (s *DictService) Update(ctx context.Context, id uint, req *UpdateDictRequest) error {
	dict, err := s.dictRepo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "字典不存在")
	}
	dict.Name = req.Name
	dict.Code = req.Code
	if req.Status != nil {
		dict.Status = *req.Status
	}
	dict.Remark = req.Remark

	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.dictRepo.Update(ctx, dict); err != nil {
			if errors.Is(err, gorm.ErrDuplicatedKey) {
				return errors.New("字典编码已存在")
			}
			return err
		}
		if req.I18n != nil {
			if err := s.dictRepo.ReplaceDictI18n(ctx, id, expandDictI18n(req.I18n)); err != nil {
				return err
			}
		}
		if req.Items != nil {
			items := make([]model.SysDictItem, 0, len(req.Items))
			for _, it := range req.Items {
				st := model.StatusEnabled
				if it.Status != nil {
					st = *it.Status
				}
				items = append(items, model.SysDictItem{
					Label:  it.Label,
					Value:  it.Value,
					Sort:   it.Sort,
					Status: st,
					Remark: it.Remark,
				})
			}
			if err := s.dictRepo.SetItems(ctx, id, items); err != nil {
				return err
			}
			return s.dictRepo.ReplaceI18n(ctx, id, expandI18n(req.Items))
		}
		return nil
	})
}

func (s *DictService) Delete(ctx context.Context, id uint) error {
	if _, err := s.dictRepo.GetByID(ctx, id); err != nil {
		return repository.NotFoundOr(err, "字典不存在")
	}
	return s.dictRepo.Delete(ctx, id)
}

func (s *DictService) List(ctx context.Context, page, pageSize int, keyword string) ([]model.SysDict, int64, error) {
	q := &repository.QueryOptions{
		Order:    []string{"sort ASC", "id ASC"},
		Preloads: []string{"Items"},
	}
	if keyword != "" {
		q.Search = map[string]string{"name": keyword, "code": keyword}
	}
	list, total, err := s.dictRepo.PageList(ctx, page, pageSize, q)
	if err != nil {
		return nil, 0, err
	}
	s.fillI18n(ctx, list)
	return list, total, nil
}

// ListAll 返回全部启用字典（含字典项），用于下拉选项。
func (s *DictService) ListAll(ctx context.Context) ([]model.SysDict, error) {
	list, err := s.dictRepo.ListAll(ctx)
	if err != nil {
		return nil, err
	}
	s.fillI18n(ctx, list)
	return list, nil
}
