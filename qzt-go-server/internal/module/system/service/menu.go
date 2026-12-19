package service

import (
	"context"
	"errors"

	"qzt-go-server/internal/model"
	"qzt-go-server/internal/repository"
)

type MenuService struct {
	menuRepo *repository.MenuRepo
	roleRepo *repository.RoleRepo
}

func NewMenuService() *MenuService {
	return &MenuService{
		menuRepo: repository.NewMenuRepo(),
		roleRepo: repository.NewRoleRepo(),
	}
}

// MenuI18nInput 菜单名称多语言输入。
type MenuI18nInput struct {
	Lang string `json:"lang"`
	Name string `json:"name"`
}

type CreateMenuRequest struct {
	ParentID   uint            `json:"parent_id"`
	Name       string          `json:"name" binding:"required"`
	Path       string          `json:"path"`
	Component  string          `json:"component"`
	Icon       string          `json:"icon"`
	Sort       int             `json:"sort"`
	Type       int8            `json:"type"`
	Permission string          `json:"permission"`
	Visible    int8            `json:"visible"`
	Status     int8            `json:"status"`
	APIIDs     []uint          `json:"api_ids"`
	I18n       []MenuI18nInput `json:"i18n"`
}

type UpdateMenuRequest struct {
	ParentID   *uint           `json:"parent_id"`
	Name       string          `json:"name"`
	Path       string          `json:"path"`
	Component  string          `json:"component"`
	Icon       string          `json:"icon"`
	Sort       int             `json:"sort"`
	Type       int8            `json:"type"`
	Permission string          `json:"permission"`
	Visible    int8            `json:"visible"`
	Status     int8            `json:"status"`
	APIIDs     *[]uint         `json:"api_ids"`
	I18n       []MenuI18nInput `json:"i18n"`
}

func (s *MenuService) Create(ctx context.Context, req *CreateMenuRequest) error {
	menu := &model.SysMenu{
		ParentID:   req.ParentID,
		Name:       req.Name,
		Path:       req.Path,
		Component:  req.Component,
		Icon:       req.Icon,
		Sort:       req.Sort,
		Type:       req.Type,
		Permission: req.Permission,
		Visible:    req.Visible,
		Status:     req.Status,
	}
	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.menuRepo.Create(ctx, menu); err != nil {
			return err
		}
		if err := s.menuRepo.ReplaceI18n(ctx, menu.ID, toMenuI18nRows(req.I18n)); err != nil {
			return err
		}
		if len(req.APIIDs) > 0 {
			return s.menuRepo.SetAPIs(ctx, menu.ID, req.APIIDs)
		}
		return nil
	})
}

// toMenuI18nRows 把请求体的多语言名称平铺为落库行。
func toMenuI18nRows(in []MenuI18nInput) []model.SysMenuI18n {
	rows := make([]model.SysMenuI18n, 0, len(in))
	for _, it := range in {
		rows = append(rows, model.SysMenuI18n{Lang: it.Lang, Name: it.Name})
	}
	return rows
}

func (s *MenuService) GetByID(ctx context.Context, id uint) (*model.SysMenu, error) {
	return s.menuRepo.GetByID(ctx, id)
}

func (s *MenuService) Update(ctx context.Context, id uint, req *UpdateMenuRequest) error {
	menu, err := s.menuRepo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "菜单不存在")
	}

	if req.ParentID != nil {
		menu.ParentID = *req.ParentID
	}
	if req.Name != "" {
		menu.Name = req.Name
	}
	if req.Path != "" {
		menu.Path = req.Path
	}
	if req.Component != "" {
		menu.Component = req.Component
	}
	if req.Icon != "" {
		menu.Icon = req.Icon
	}
	menu.Sort = req.Sort
	menu.Type = req.Type
	if req.Permission != "" {
		menu.Permission = req.Permission
	}
	menu.Visible = req.Visible
	menu.Status = req.Status

	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := s.menuRepo.Update(ctx, menu); err != nil {
			return err
		}
		if req.I18n != nil {
			if err := s.menuRepo.ReplaceI18n(ctx, id, toMenuI18nRows(req.I18n)); err != nil {
				return err
			}
		}
		if req.APIIDs != nil {
			return s.menuRepo.SetAPIs(ctx, id, *req.APIIDs)
		}
		return nil
	})
}

func (s *MenuService) Delete(ctx context.Context, id uint) error {
	has, err := s.menuRepo.HasChildren(ctx, id)
	if err != nil {
		return err
	}
	if has {
		return errors.New("存在子菜单，无法删除")
	}
	return s.menuRepo.Delete(ctx, id)
}

func (s *MenuService) GetTree(ctx context.Context) ([]*model.SysMenu, error) {
	menus, err := s.menuRepo.ListAllWithAPIs(ctx)
	if err != nil {
		return nil, err
	}
	tree := repository.BuildMenuTree(menus, 0)
	s.fillI18n(ctx, tree)
	return tree, nil
}

// fillI18n 批量填充菜单多语言名称(含整棵树);查询失败不阻塞主流程。
func (s *MenuService) fillI18n(ctx context.Context, menus []*model.SysMenu) {
	var ids []uint
	var walk func(list []*model.SysMenu)
	walk = func(list []*model.SysMenu) {
		for _, m := range list {
			ids = append(ids, m.ID)
			walk(m.Children)
		}
	}
	walk(menus)
	rows, err := s.menuRepo.ListI18nByMenuIDs(ctx, ids)
	if err != nil || len(rows) == 0 {
		return
	}
	byID := make(map[uint][]model.SysMenuI18n, len(ids))
	for _, r := range rows {
		byID[r.MenuID] = append(byID[r.MenuID], r)
	}
	var assign func(list []*model.SysMenu)
	assign = func(list []*model.SysMenu) {
		for _, m := range list {
			m.I18n = byID[m.ID]
			assign(m.Children)
		}
	}
	assign(menus)
}

func (s *MenuService) GetUserMenuTree(ctx context.Context, userID uint) ([]*model.SysMenu, error) {
	userDAO := repository.NewUserRepo()
	user, err := userDAO.GetByID(ctx, userID)
	if err != nil {
		return nil, repository.NotFoundOr(err, "用户不存在")
	}

	// 超管直接返回所有菜单(与其他权限检查的超管旁路一致)
	for _, role := range user.Roles {
		if role.Code == model.SuperAdminRoleCode {
			all, err := s.menuRepo.ListAll(ctx)
			if err != nil {
				return nil, err
			}
			visible := make([]model.SysMenu, 0, len(all))
			for _, m := range all {
				if m.Type <= 1 && m.Visible == 1 && m.Status == 1 {
					visible = append(visible, m)
				}
			}
			tree := repository.BuildMenuTree(visible, 0)
			s.fillI18n(ctx, tree)
			return tree, nil
		}
	}

	menuIDSet := make(map[uint]bool)
	for _, role := range user.Roles {
		menus, err := s.roleRepo.GetMenusByRoleID(ctx, role.ID)
		if err != nil {
			continue
		}
		for _, m := range menus {
			menuIDSet[m.ID] = true
		}
	}

	if len(menuIDSet) == 0 {
		return []*model.SysMenu{}, nil
	}

	ids := make([]uint, 0, len(menuIDSet))
	for id := range menuIDSet {
		ids = append(ids, id)
	}

	menus, err := s.menuRepo.GetByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}

	// Filter: only directories (0) and menus (1), visible and enabled
	visible := make([]model.SysMenu, 0, len(menus))
	for _, m := range menus {
		if m.Type <= 1 && m.Visible == 1 && m.Status == 1 {
			visible = append(visible, m)
		}
	}

	tree := repository.BuildMenuTree(visible, 0)
	s.fillI18n(ctx, tree)
	return tree, nil
}

// GetUserPermissions returns all permission identifiers (including buttons) for a user.
func (s *MenuService) GetUserPermissions(ctx context.Context, userID uint) ([]string, error) {
	userDAO := repository.NewUserRepo()
	user, err := userDAO.GetByID(ctx, userID)
	if err != nil {
		return nil, repository.NotFoundOr(err, "用户不存在")
	}

	// Super admin has all permissions
	for _, role := range user.Roles {
		if role.Code == model.SuperAdminRoleCode {
			return []string{"*"}, nil
		}
	}

	menuIDSet := make(map[uint]bool)
	for _, role := range user.Roles {
		menus, err := s.roleRepo.GetMenusByRoleID(ctx, role.ID)
		if err != nil {
			continue
		}
		for _, m := range menus {
			menuIDSet[m.ID] = true
		}
	}

	if len(menuIDSet) == 0 {
		return []string{}, nil
	}

	ids := make([]uint, 0, len(menuIDSet))
	for id := range menuIDSet {
		ids = append(ids, id)
	}

	menus, err := s.menuRepo.GetByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}

	perms := make([]string, 0)
	for _, m := range menus {
		if m.Permission != "" && m.Status == 1 {
			perms = append(perms, m.Permission)
		}
	}
	return perms, nil
}
