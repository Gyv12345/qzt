package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"

	"qzt-go-server/config"
	"qzt-go-server/internal/model/scrm"
	"qzt-go-server/internal/pkg/wecom"
	"qzt-go-server/internal/repository"
	scrmrepo "qzt-go-server/internal/repository/scrm"
	"qzt-go-server/pkg/xlogger"
)

// sync.go 企微外部联系人同步服务(SCRM 客户同步核心)。
// 流程:读配置 → 授权成员 → 逐成员客户列表 → 逐客户详情 Upsert → 手机号撞库自动绑定。
// 绑定歧义(同号多条联系人)不自动绑,落待认领由人工在 admin 处理;
// job 每日全量重跑对未绑定行重新撞库,天然覆盖「CRM 后建客户」的反向触发场景,零侵入 CRM 代码。

// loadWecomExtConfig 组装客户联系 Client 配置:
// 复用 sys_oauth_config provider=wecom 行的自建应用凭证(corp_id + AppSecret)——
// 客户联系功能在企微后台授权给自建应用后,该应用 secret 即可调客户联系 API(用户确认的授权方式)。
// 兜底:extra.external_secret(个别企业用客户联系独立 secret 时手工填进扩展配置) / .env WECOM_EXTERNAL_SECRET。
func loadWecomExtConfig(ctx context.Context) (*wecom.Client, error) {
	var c struct {
		AppID     string
		AppSecret string
		Extra     string
	}
	err := repository.DBFrom(ctx).Table("sys_oauth_config").
		Where("provider = ? AND deleted_at IS NULL", "wecom").
		Order("enabled DESC, sort ASC, id DESC").Limit(1).
		Scan(&c).Error
	if err != nil {
		return nil, fmt.Errorf("读取企业微信配置失败: %w", err)
	}
	if c.AppID == "" {
		return nil, errors.New("企微自建应用未配置: 请在「第三方登录配置→企业微信」填写 CorpID 与 Secret(客户联系已授权给该应用)")
	}
	secret := extSecretFromExtra(c.Extra) // 显式覆盖(客户联系独立 secret 场景)
	if secret == "" {
		secret = c.AppSecret // 主路径:自建应用 secret(客户联系已授权给该应用)
	}
	if secret == "" {
		secret = config.Get().WecomExt.Secret // .env 兜底
	}
	if secret == "" {
		return nil, errors.New("企微客户联系未配置: sys_oauth_config wecom 行 AppSecret 缺失,请在「第三方登录配置→企业微信」补全自建应用 Secret")
	}
	client := wecom.NewClient(wecom.Config{CorpID: c.AppID, Secret: secret})
	return client, nil
}

// extSecretFromExtra 从 extra JSON 解析 external_secret(后台配置入口)。
func extSecretFromExtra(extra string) string {
	if extra == "" {
		return ""
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(extra), &m); err != nil {
		return ""
	}
	v, _ := m["external_secret"].(string)
	if strings.HasPrefix(v, "****") {
		return "" // 脱敏串不参与真实调用
	}
	return v
}

// SyncService 外部联系人同步。
type SyncService struct {
	repo *scrmrepo.ExternalContactRepo
}

func NewSyncService() *SyncService {
	return &SyncService{repo: scrmrepo.NewExternalContactRepo()}
}

// SyncResult 一次同步的结果摘要。
type SyncResult struct {
	FollowUsers int      `json:"follow_users"` // 授权成员数
	ExternalCnt int      `json:"external_cnt"` // 外部联系人去重总数
	Upserted    int      `json:"upserted"`     // 本次写入/更新的行数
	AutoBound   int      `json:"auto_bound"`   // 本次自动绑定数
	Errors      []string `json:"errors"`       // 非致命错误(单客户详情失败等)
}

// Sync 全量同步主流程(job 与手动触发共用)。
func (s *SyncService) Sync(ctx context.Context) (*SyncResult, error) {
	client, err := loadWecomExtConfig(ctx)
	if err != nil {
		return nil, err
	}
	res := &SyncResult{}

	// 1. 授权成员
	userIDs, err := client.GetFollowUserList(ctx)
	if err != nil {
		return nil, fmt.Errorf("获取客户联系成员列表失败: %w", err)
	}
	res.FollowUsers = len(userIDs)

	// 2. 逐成员拉客户 external_userid,汇总去重
	seen := map[string]struct{}{}
	for _, uid := range userIDs {
		extIDs, err := client.GetExternalContactList(ctx, uid)
		if err != nil {
			// 单成员失败不中断(常见:该成员未开通客户联系)
			res.Errors = append(res.Errors, fmt.Sprintf("成员 %s 客户列表失败: %v", uid, err))
			continue
		}
		for _, ext := range extIDs {
			if _, ok := seen[ext]; ok {
				continue
			}
			seen[ext] = struct{}{}
		}
	}
	res.ExternalCnt = len(seen)

	// 3. 逐客户详情 Upsert
	now := time.Now().Unix()
	for extID := range seen {
		detail, err := client.GetExternalContact(ctx, extID)
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("客户 %s 详情失败: %v", extID, err))
			continue
		}
		if err := s.upsert(ctx, detail, now); err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("客户 %s 落库失败: %v", extID, err))
			continue
		}
		res.Upserted++
	}

	// 4. 全量重跑自动绑定(未绑定行重新撞库,覆盖 CRM 侧后建客户/改手机号的场景)
	res.AutoBound = s.autoBindAll(ctx)
	return res, nil
}

// upsert 按 external_userid 幂等写镜像行(软删的旧行也复用:先查含软删,命中则恢复更新)。
func (s *SyncService) upsert(ctx context.Context, d *wecom.ExternalContactDetail, now int64) error {
	// 主跟进人 = createtime 最早的 follow_user(缺时间按序取首个);手机号与全部跟进人随行收集
	var main wecom.ExternalFollowUser
	var phones []string
	ids := make([]string, 0, len(d.FollowUser))
	for _, f := range d.FollowUser {
		if main.UserID == "" || (f.CreateTime > 0 && (main.CreateTime == 0 || f.CreateTime < main.CreateTime)) {
			main = f
		}
		for _, p := range f.RemarkMobiles {
			phones = append(phones, p)
		}
		ids = append(ids, f.UserID)
	}

	// 查含软删的旧行
	var old scrm.ScrmExternalContact
	err := repository.DBFrom(ctx).Unscoped().
		Where("external_userid = ?", d.ExternalUserID).First(&old).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	if old.ID != 0 && old.SyncEnabled == 0 {
		return nil // 人工删除过,跳过不复活
	}
	createdAt := old.CreatedAt
	row := &scrm.ScrmExternalContact{
		ID:             old.ID,
		ExternalUserID: d.ExternalUserID,
		Name:           d.Name,
		Type:           int8(d.Type),
		Position:       d.Position,
		CorpName:       d.CorpName,
		Remark:         main.Remark,
		RemarkCorpName: main.RemarkCorpName,
		RemarkPhones:   strings.Join(phones, ","),
		AddWay:         int8(main.AddWay),
		FollowUserID:   main.UserID,
		FollowUserIDs:  strings.Join(ids, ","),
		AddTime:        main.CreateTime,
		LastSyncAt:     now,
	}
	// 绑定字段保留旧值(同步不重置人工/自动绑定结果)
	row.BindStatus = old.BindStatus
	row.BindReason = old.BindReason
	row.CustomerID = old.CustomerID
	row.ContactID = old.ContactID
	row.CreatedAt = createdAt

	if old.ID == 0 {
		row.SyncEnabled = 1
		return s.repo.Create(ctx, row)
	}
	row.SyncEnabled = old.SyncEnabled
	// 软删行复活:清 DeletedAt
	if !old.DeletedAt.Time.IsZero() {
		return repository.DBFrom(ctx).Unscoped().Save(row).Error
	}
	return repository.DBFrom(ctx).Save(row).Error
}

// Delete 人工删除镜像行:软删 + sync_enabled=0,后续同步跳过不再复活。
func (s *SyncService) Delete(ctx context.Context, id uint) error {
	return repository.DBFrom(ctx).Model(&scrm.ScrmExternalContact{}).
		Where("id = ?", id).
		Updates(map[string]any{"sync_enabled": 0, "deleted_at": time.Now()}).Error
}

// autoBindAll 对全部未绑定行按备注手机号撞 crm_customer_contact.phone。
// 返回本次自动绑定数。歧义(同号在多个联系人出现)不绑,留待人工。
func (s *SyncService) autoBindAll(ctx context.Context) int {
	rows, err := s.repo.ListUnclaimed(ctx)
	if err != nil {
		xlogger.ErrorfCtx(ctx, "SCRM 自动绑定:读取未绑定行失败: %v", err)
		return 0
	}
	bound := 0
	for _, r := range rows {
		if r.RemarkPhones == "" {
			continue
		}
		custID, contactID, ambiguous := matchContact(ctx, strings.Split(r.RemarkPhones, ","))
		if ambiguous {
			continue
		}
		if custID == nil {
			continue
		}
		updates := map[string]any{
			"bind_status": scrm.BindAuto, "bind_reason": "auto_phone",
			"customer_id": *custID, "contact_id": contactID,
		}
		if err := repository.DBFrom(ctx).Model(&scrm.ScrmExternalContact{}).
			Where("id = ?", r.ID).Updates(updates).Error; err != nil {
			xlogger.ErrorfCtx(ctx, "SCRM 自动绑定:行 %d 更新失败: %v", r.ID, err)
			continue
		}
		bound++
	}
	return bound
}

// matchContact 手机号精确撞库:返回 (customerID, contactID, 是否歧义)。
// 命中恰好一条 → 绑定;命中多条(转介绍/误录同号) → 歧义不绑;零命中 → 不绑。
func matchContact(ctx context.Context, phones []string) (*uint, *uint, bool) {
	for _, p := range phones {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		var contacts []struct {
			ID         uint
			CustomerID uint
		}
		if err := repository.DBFrom(ctx).Table("crm_customer_contact").
			Select("id, customer_id").
			Where("phone = ? AND deleted_at IS NULL", p).
			Find(&contacts).Error; err != nil {
			xlogger.ErrorfCtx(ctx, "SCRM 撞库查询失败(phone=%s): %v", p, err)
			return nil, nil, true
		}
		if len(contacts) == 1 {
			cid := contacts[0].CustomerID
			ctid := contacts[0].ID
			return &cid, &ctid, false
		}
		if len(contacts) > 1 {
			return nil, nil, true // 歧义:同号多条,人工裁决
		}
	}
	return nil, nil, false
}

// Bind 手动绑定到 CRM 客户(+可选联系人)。
func (s *SyncService) Bind(ctx context.Context, id uint, customerID uint, contactID *uint) error {
	updates := map[string]any{
		"bind_status": scrm.BindManual, "bind_reason": "manual",
		"customer_id": customerID,
	}
	if contactID != nil {
		updates["contact_id"] = *contactID
	}
	return repository.DBFrom(ctx).Model(&scrm.ScrmExternalContact{}).
		Where("id = ?", id).Updates(updates).Error
}

// Unbind 解绑(回到待认领)。
func (s *SyncService) Unbind(ctx context.Context, id uint) error {
	updates := map[string]any{
		"bind_status": scrm.BindUnbound, "bind_reason": "",
		"customer_id": nil, "contact_id": nil,
	}
	return repository.DBFrom(ctx).Model(&scrm.ScrmExternalContact{}).
		Where("id = ?", id).Updates(updates).Error
}
