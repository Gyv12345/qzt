package crm

import (
	"context"
	"time"

	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/repository"
)

// lead.go 线索 + 线索公海池 repository。
// 嵌入 repository.BaseRepo[T] 获得通用 CRUD;按需覆写带特定查询的方法。
// 线索公海镜像客户公海(pool.go),规则表 1:1(pool_id 主键)。

// ── 线索 ──

type LeadRepo struct {
	repository.BaseRepo[crmmodel.CrmLead]
}

func NewLeadRepo() *LeadRepo { return &LeadRepo{} }

// GetByID 覆写:无需预加载。
func (r *LeadRepo) GetByID(ctx context.Context, id uint) (*crmmodel.CrmLead, error) {
	return r.BaseRepo.GetByID(ctx, id)
}

// Update 覆写:白名单含全部公海字段 + 转化字段,确保公海状态变更能持久化。
func (r *LeadRepo) Update(ctx context.Context, m *crmmodel.CrmLead) error {
	return r.BaseRepo.Update(ctx, m,
		"Name", "LeadNo", "ContactName", "Phone", "Email", "Company",
		"Level", "Source", "Status", "Industry",
		"OwnerID", "FollowerID", "FollowTime", "InPool", "PoolID", "CollectionTime", "PoolReason",
		"ConvertedCustomerID", "ConvertedAt")
}

// CountByOwner 统计某用户私海线索数(容量校验用)。
func (r *LeadRepo) CountByOwner(ctx context.Context, ownerID uint) (int64, error) {
	return r.Count(ctx, &repository.QueryOptions{
		Where: map[string]any{"owner_id": ownerID, "in_pool": crmmodel.InPoolPrivate},
	})
}

// CountByNoPrefix 统计 lead_no LIKE 前缀% 且非空的记录数(自动编号规则 X 推算用)。
func (r *LeadRepo) CountByNoPrefix(ctx context.Context, prefix string) (int64, error) {
	var n int64
	err := repoDB(ctx).Unscoped().Model(&crmmodel.CrmLead{}).
		Where("lead_no LIKE ?", prefix+"%").
		Where("lead_no != ''").
		Count(&n).Error
	return n, err
}

// LeadFollowStat 线索跟进统计(评分引擎 P-F9 用)。
type LeadFollowStat struct {
	LeadID uint
	Total  int64 // 跟进记录总数
	D7     int64 // 近7天跟进次数
	D30    int64 // 近30天跟进次数
}

// FollowStats 按线索聚合跟进记录数(总数 + 近7天 + 近30天;软删自动过滤)。
// 一次分组查询取全量,供批量重算使用,避免 N+1。
func (r *LeadRepo) FollowStats(ctx context.Context, since7, since30 time.Time) (map[uint]LeadFollowStat, error) {
	var rows []LeadFollowStat
	err := repoDB(ctx).Model(&crmmodel.FollowUpRecord{}).
		Select("lead_id, COUNT(*) AS total, "+
			"COALESCE(SUM(CASE WHEN follow_time >= ? THEN 1 ELSE 0 END), 0) AS d7, "+
			"COALESCE(SUM(CASE WHEN follow_time >= ? THEN 1 ELSE 0 END), 0) AS d30", since7, since30).
		Where("lead_id IS NOT NULL").
		Group("lead_id").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make(map[uint]LeadFollowStat, len(rows))
	for _, row := range rows {
		out[row.LeadID] = row
	}
	return out, nil
}

// FollowStatOne 单线索跟进统计(单条即时刷新用)。
func (r *LeadRepo) FollowStatOne(ctx context.Context, leadID uint, since7, since30 time.Time) (LeadFollowStat, error) {
	var st LeadFollowStat
	err := repoDB(ctx).Model(&crmmodel.FollowUpRecord{}).
		Select("COUNT(*) AS total, "+
			"COALESCE(SUM(CASE WHEN follow_time >= ? THEN 1 ELSE 0 END), 0) AS d7, "+
			"COALESCE(SUM(CASE WHEN follow_time >= ? THEN 1 ELSE 0 END), 0) AS d30", since7, since30).
		Where("lead_id = ?", leadID).
		Scan(&st).Error
	return st, err
}

// ListScorable 可评线索:未转化且未失效(含公海——公海线索评分定级后供自动分配按等级路由)。
func (r *LeadRepo) ListScorable(ctx context.Context) ([]crmmodel.CrmLead, error) {
	var list []crmmodel.CrmLead
	err := repoDB(ctx).Model(&crmmodel.CrmLead{}).
		Where("status NOT IN ?", []int8{crmmodel.LeadStatusConverted, crmmodel.LeadStatusInvalid}).
		Find(&list).Error
	return list, err
}

// UpdateScore 写入评分结果(评分/等级/评分时间);等级由调用方按 sync_level 决定是否变化。
func (r *LeadRepo) UpdateScore(ctx context.Context, leadID uint, score int, level string, scoredAt time.Time) error {
	return repoDB(ctx).Model(&crmmodel.CrmLead{}).Where("id = ?", leadID).
		Updates(map[string]any{"score": score, "level": level, "last_scored_at": scoredAt}).Error
}

// ── 线索归属历史 ──

type LeadOwnerHistoryRepo struct {
	repository.BaseRepo[crmmodel.CrmLeadOwnerHistory]
}

func NewLeadOwnerHistoryRepo() *LeadOwnerHistoryRepo { return &LeadOwnerHistoryRepo{} }

// ListByLead 按线索列归属变更历史。
func (r *LeadOwnerHistoryRepo) ListByLead(ctx context.Context, leadID uint) ([]crmmodel.CrmLeadOwnerHistory, error) {
	return r.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"lead_id": leadID},
		Order: []string{"id DESC"},
	})
}

// ── 线索公海池 ──

type LeadPoolRepo struct {
	repository.BaseRepo[crmmodel.CrmLeadPool]
}

func NewLeadPoolRepo() *LeadPoolRepo { return &LeadPoolRepo{} }

// Create 覆盖泛型版本(同 customer pool:Enabled 零值 0 能正常写入,service 层默认 1)。
func (r *LeadPoolRepo) Create(ctx context.Context, m *crmmodel.CrmLeadPool) error {
	return repoDB(ctx).Create(m).Error
}

func (r *LeadPoolRepo) Update(ctx context.Context, m *crmmodel.CrmLeadPool) error {
	return r.BaseRepo.Update(ctx, m, "Name", "ScopeDeptIDs", "ScopeRoleIDs", "AdminUserIDs", "Enabled", "AutoRecycle")
}

// ListAutoRecycleIDs 列出启用自动回收的线索公海池 ID(定时回收任务用)。
func (r *LeadPoolRepo) ListAutoRecycleIDs(ctx context.Context) ([]uint, error) {
	var ids []uint
	err := repoDB(ctx).Model(&crmmodel.CrmLeadPool{}).
		Where("auto_recycle = ?", 1).
		Pluck("id", &ids).Error
	return ids, err
}

// ListEnabled 列出启用的线索公海池(enabled=1)。
func (r *LeadPoolRepo) ListEnabled(ctx context.Context) ([]crmmodel.CrmLeadPool, error) {
	return r.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"enabled": 1},
		Order: []string{"id ASC"},
	})
}

// ListAll 列出全部线索公海池(含禁用,管理端用)。
func (r *LeadPoolRepo) ListAll(ctx context.Context) ([]crmmodel.CrmLeadPool, error) {
	return r.List(ctx, &repository.QueryOptions{
		Order: []string{"enabled DESC", "id ASC"},
	})
}

// ── 线索领取规则 ──

type LeadPoolPickRuleRepo struct {
	repository.BaseRepo[crmmodel.CrmLeadPoolPickRule]
}

func NewLeadPoolPickRuleRepo() *LeadPoolPickRuleRepo { return &LeadPoolPickRuleRepo{} }

func (r *LeadPoolPickRuleRepo) GetByPool(ctx context.Context, poolID uint) (*crmmodel.CrmLeadPoolPickRule, error) {
	return r.GetOne(ctx, &repository.QueryOptions{Where: map[string]any{"pool_id": poolID}})
}

// ── 线索回收规则 ──

type LeadPoolRecycleRuleRepo struct {
	repository.BaseRepo[crmmodel.CrmLeadPoolRecycleRule]
}

func NewLeadPoolRecycleRuleRepo() *LeadPoolRecycleRuleRepo { return &LeadPoolRecycleRuleRepo{} }

func (r *LeadPoolRecycleRuleRepo) GetByPool(ctx context.Context, poolID uint) (*crmmodel.CrmLeadPoolRecycleRule, error) {
	return r.GetOne(ctx, &repository.QueryOptions{Where: map[string]any{"pool_id": poolID}})
}
