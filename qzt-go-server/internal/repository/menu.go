package repository

import (
	"context"

	"qzt-go-server/internal/model"
)

type MenuRepo struct {
	BaseRepo[model.SysMenu]
}

func NewMenuRepo() *MenuRepo {
	return &MenuRepo{}
}

// GetByID overrides the generic version to preload APIs.
func (d *MenuRepo) GetByID(ctx context.Context, id uint) (*model.SysMenu, error) {
	return d.BaseRepo.GetByID(ctx, id, "APIs")
}

// Update writes only base columns; APIs is managed by SetAPIs.
func (d *MenuRepo) Update(ctx context.Context, menu *model.SysMenu) error {
	return d.BaseRepo.Update(ctx, menu, "ParentID", "Name", "Path", "Component", "Icon", "Sort", "Type", "Permission", "Visible", "Status")
}

// Delete removes the menu, its API associations (sys_menu_api) and its i18n rows.
func (d *MenuRepo) Delete(ctx context.Context, id uint) error {
	return Transaction(ctx, func(ctx context.Context) error {
		if err := dbFrom(ctx).Unscoped().Where("menu_id = ?", id).Delete(&model.SysMenuI18n{}).Error; err != nil {
			return err
		}
		return dbFrom(ctx).Select("APIs").Delete(&model.SysMenu{ID: id}).Error
	})
}

// ListI18nByMenuIDs 批量取菜单多语言名称。
func (d *MenuRepo) ListI18nByMenuIDs(ctx context.Context, menuIDs []uint) ([]model.SysMenuI18n, error) {
	if len(menuIDs) == 0 {
		return nil, nil
	}
	var rows []model.SysMenuI18n
	if err := dbFrom(ctx).Where("menu_id IN ?", menuIDs).Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ReplaceI18n 整体替换某菜单的多语言名称(lang/name 为空的行跳过)。
// 硬删除:表上有 (menu_id,lang) 物理唯一索引,软删行会占住唯一键导致重插撞
// duplicated key;i18n 为附属展示数据,无审计价值,直接物理删。
func (d *MenuRepo) ReplaceI18n(ctx context.Context, menuID uint, rows []model.SysMenuI18n) error {
	valid := make([]model.SysMenuI18n, 0, len(rows))
	for _, r := range rows {
		if r.Lang == "" || r.Name == "" {
			continue
		}
		r.ID = 0
		r.MenuID = menuID
		valid = append(valid, r)
	}
	return Transaction(ctx, func(ctx context.Context) error {
		if err := dbFrom(ctx).Unscoped().Where("menu_id = ?", menuID).Delete(&model.SysMenuI18n{}).Error; err != nil {
			return err
		}
		if len(valid) == 0 {
			return nil
		}
		return dbFrom(ctx).Create(&valid).Error
	})
}

// ListAll 全部菜单(不预载 API 关联;用户菜单树/权限码路径只需要菜单字段)。
func (d *MenuRepo) ListAll(ctx context.Context) ([]model.SysMenu, error) {
	var menus []model.SysMenu
	if err := dbFrom(ctx).Order("sort ASC, id ASC").Find(&menus).Error; err != nil {
		return nil, err
	}
	return menus, nil
}

// ListAllWithAPIs 全部菜单并预载 API 关联(仅菜单管理页使用:编辑行要反显已关联 API,
// 缺失会导致编辑保存时静默清空关联)。
func (d *MenuRepo) ListAllWithAPIs(ctx context.Context) ([]model.SysMenu, error) {
	var menus []model.SysMenu
	if err := dbFrom(ctx).Preload("APIs").Order("sort ASC, id ASC").Find(&menus).Error; err != nil {
		return nil, err
	}
	return menus, nil
}

// GetByIDs 批量查菜单,不预载 API 关联(菜单树/权限码路径只需要菜单字段;
// 预载 APIs 会多查一次 sys_menu_api 并把整个关联数组序列化进响应)。
// 需要 APIs 的场景(角色保存菜单生成 casbin 策略)用 GetByIDsWithAPIs。
func (d *MenuRepo) GetByIDs(ctx context.Context, ids []uint) ([]model.SysMenu, error) {
	var menus []model.SysMenu
	if err := dbFrom(ctx).Where("id IN ?", ids).Order("sort ASC, id ASC").Find(&menus).Error; err != nil {
		return nil, err
	}
	return menus, nil
}

// GetByIDsWithAPIs 批量查菜单并预载 API 关联(角色保存菜单时据此生成 casbin 策略)。
func (d *MenuRepo) GetByIDsWithAPIs(ctx context.Context, ids []uint) ([]model.SysMenu, error) {
	var menus []model.SysMenu
	if err := dbFrom(ctx).Preload("APIs").Where("id IN ?", ids).Order("sort ASC, id ASC").Find(&menus).Error; err != nil {
		return nil, err
	}
	return menus, nil
}

func (d *MenuRepo) SetAPIs(ctx context.Context, menuID uint, apiIDs []uint) error {
	menu := &model.SysMenu{ID: menuID}
	var apis []model.SysAPI
	for _, id := range apiIDs {
		apis = append(apis, model.SysAPI{ID: id})
	}
	return dbFrom(ctx).Model(menu).Association("APIs").Replace(apis)
}

func (d *MenuRepo) HasChildren(ctx context.Context, id uint) (bool, error) {
	var count int64
	if err := dbFrom(ctx).Model(&model.SysMenu{}).Where("parent_id = ?", id).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

func BuildMenuTree(menus []model.SysMenu, parentID uint) []*model.SysMenu {
	tree := make([]*model.SysMenu, 0)
	for i := range menus {
		if menus[i].ParentID == parentID {
			node := &menus[i]
			node.Children = BuildMenuTree(menus, node.ID)
			tree = append(tree, node)
		}
	}
	return tree
}
