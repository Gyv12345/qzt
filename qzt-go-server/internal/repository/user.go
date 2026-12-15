package repository

import (
	"context"

	"gorm.io/gorm"
	"qzt-go-server/internal/model"
)

type UserRepo struct {
	BaseRepo[model.SysUser]
}

func NewUserRepo() *UserRepo {
	return &UserRepo{}
}

// GetByID overrides the generic version to preload Roles.
func (d *UserRepo) GetByID(ctx context.Context, id uint) (*model.SysUser, error) {
	return d.BaseRepo.GetByID(ctx, id, "Roles")
}

func (d *UserRepo) GetByUsername(ctx context.Context, username string) (*model.SysUser, error) {
	var user model.SysUser
	if err := dbFrom(ctx).Preload("Roles").Where("username = ?", username).First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

// GetTokenVersion returns the user's current token version (session revocation).
func (d *UserRepo) GetTokenVersion(ctx context.Context, id uint) (int, error) {
	var user model.SysUser
	if err := dbFrom(ctx).Select("token_version").First(&user, id).Error; err != nil {
		return 0, err
	}
	return user.TokenVersion, nil
}

// Update writes only base columns; Roles is managed by SetRoles.
// ExternalID/IDSource/Username/Remark 由通讯录同步(P32)经 SyncUpdate 专用方法写入;
// TOTPSecret/TOTPEnabled 仅由 2FA 自助绑定/解绑与管理员重置三个入口写入。
func (d *UserRepo) Update(ctx context.Context, user *model.SysUser) error {
	return d.BaseRepo.Update(ctx, user, "Nickname", "DeptID", "LeaderID", "Email", "Phone", "Avatar", "Status", "Password", "TokenVersion", "WecomUserID", "TOTPSecret", "TOTPEnabled")
}

// SyncUpdate 通讯录同步专用更新列(含外部绑定与备注;用户名允许手机号口径写入)。
func (d *UserRepo) SyncUpdate(ctx context.Context, user *model.SysUser) error {
	return d.BaseRepo.Update(ctx, user, "Nickname", "DeptID", "Email", "Phone", "Avatar", "Status", "ExternalID", "IDSource", "Remark", "Username")
}

// GetByExternalID 按 (来源平台, 外部平台ID) 精确匹配用户(通讯录对账/扫码登录)。
func (d *UserRepo) GetByExternalID(ctx context.Context, source, externalID string) (*model.SysUser, error) {
	var user model.SysUser
	if err := dbFrom(ctx).Preload("Roles").
		Where("id_source = ? AND external_id = ?", source, externalID).
		First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

// GetByPhone 按手机号精确匹配用户(通讯录/扫码自动建号前的查重;任意状态,
// 同号多行优先启用中的最早账号,避免误绑废弃号)。
func (d *UserRepo) GetByPhone(ctx context.Context, phone string) (*model.SysUser, error) {
	var user model.SysUser
	if err := dbFrom(ctx).Preload("Roles").
		Where("phone = ? AND phone <> ''", phone).
		Order("status DESC, id ASC").
		First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

// ListByIDSource 列出绑定某平台全部用户(通讯录全量对账:找消失人员用)。
func (d *UserRepo) ListByIDSource(ctx context.Context, source string) ([]model.SysUser, error) {
	var users []model.SysUser
	if err := dbFrom(ctx).
		Where("id_source = ?", source).
		Find(&users).Error; err != nil {
		return nil, err
	}
	return users, nil
}

// GetUsernamesByList 用户名批量查重(同步新建 username=手机号被占用时的兜底判重)。
func (d *UserRepo) GetUsernamesByList(ctx context.Context, usernames []string) (map[string]struct{}, error) {
	set := make(map[string]struct{}, len(usernames))
	if len(usernames) == 0 {
		return set, nil
	}
	var rows []string
	if err := dbFrom(ctx).Model(&model.SysUser{}).
		Where("username IN ?", usernames).
		Pluck("username", &rows).Error; err != nil {
		return nil, err
	}
	for _, u := range rows {
		set[u] = struct{}{}
	}
	return set, nil
}

// UpdateStatus 显式更新账号状态。
// SysUser.Status 带 gorm:"default:1",零值(禁用)在 Create 的 INSERT 中会被
// GORM 跳过、落库为默认 1——"新建即禁用"必须经本方法显式补写。
func (d *UserRepo) UpdateStatus(ctx context.Context, id uint, status int8) error {
	return d.BaseRepo.Update(ctx, &model.SysUser{ID: id, Status: status}, "Status")
}

// GetByWecomUserID 按企业微信 UserID 查找用户(扫码登录用)。找不到返回 gorm.ErrRecordNotFound。
func (d *UserRepo) GetByWecomUserID(ctx context.Context, wecomUserID string) (*model.SysUser, error) {
	var user model.SysUser
	if err := dbFrom(ctx).Preload("Roles").Where("wecom_user_id = ?", wecomUserID).First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

// GetByWechatOpenID 按微信服务号 openid 查找用户(微信内免登录用)。找不到返回 gorm.ErrRecordNotFound。
func (d *UserRepo) GetByWechatOpenID(ctx context.Context, openid string) (*model.SysUser, error) {
	var user model.SysUser
	if err := dbFrom(ctx).Preload("Roles").Where("wechat_openid = ?", openid).First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

// SearchOptions 用户简表检索:仅 status=正常 用户,按用户名/昵称模糊匹配,
// 只 Select 选人必需字段(id/username/nickname/dept_id),供站内信收件人、
// 转移负责人等登录即可用的选人场景。keyword 参数化绑定,limit 由服务端钳制。
func (d *UserRepo) SearchOptions(ctx context.Context, keyword string, limit int) ([]model.SysUser, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	q := dbFrom(ctx).Model(&model.SysUser{}).
		Select("id", "username", "nickname", "dept_id").
		Where("status = ?", 1).
		Order("id ASC")
	if keyword != "" {
		kw := "%" + keyword + "%"
		q = q.Where("username LIKE ? OR nickname LIKE ?", kw, kw)
	}
	var users []model.SysUser
	if err := q.Limit(limit).Find(&users).Error; err != nil {
		return nil, err
	}
	return users, nil
}

// Delete soft-deletes the user, clears its role associations (sys_user_role),
// and mangles the username so the unique index is freed — letting the same
// username be reused later. The soft-deleted row is kept for audit.
func (d *UserRepo) Delete(ctx context.Context, id uint) error {
	return Transaction(ctx, func(ctx context.Context) error {
		if err := dbFrom(ctx).Model(&model.SysUser{}).Where("id = ?", id).
			Update("username", gorm.Expr("CONCAT('del#', id, '#', LEFT(username, 40))")).Error; err != nil {
			return err
		}
		return dbFrom(ctx).Select("Roles").Delete(&model.SysUser{ID: id}).Error
	})
}

func (d *UserRepo) SetRoles(ctx context.Context, userID uint, roleIDs []uint) error {
	user := &model.SysUser{ID: userID}
	var roles []model.SysRole
	for _, id := range roleIDs {
		roles = append(roles, model.SysRole{ID: id})
	}
	return dbFrom(ctx).Model(user).Association("Roles").Replace(roles)
}

// GetDeptID 查用户部门 ID(无部门返回 nil)。审批人解析(DEPT_HEAD)用。
func (d *UserRepo) GetDeptID(ctx context.Context, id uint) *uint {
	var deptID *uint
	dbFrom(ctx).Table("sys_user").Where("id = ?", id).Select("dept_id").Scan(&deptID)
	return deptID
}

// GetLeaderID 查用户直属上级 ID(未设置返回 nil)。审批人解析(SUPERIOR)用。
func (d *UserRepo) GetLeaderID(ctx context.Context, id uint) *uint {
	var leaderID *uint
	dbFrom(ctx).Table("sys_user").Where("id = ?", id).Select("leader_id").Scan(&leaderID)
	return leaderID
}

// ListBriefsByIDs 批量取用户简表(仅 id/nickname/username)。协作成员列表等 enrichment 用。
func (d *UserRepo) ListBriefsByIDs(ctx context.Context, ids []uint) ([]model.SysUser, error) {
	var users []model.SysUser
	err := dbFrom(ctx).Table("sys_user").
		Select("id, nickname, username").
		Where("id IN ?", ids).
		Scan(&users).Error
	return users, err
}
