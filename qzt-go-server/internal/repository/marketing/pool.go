package marketing

import (
	"context"

	mktmodel "qzt-go-server/internal/model/marketing"
	"qzt-go-server/internal/repository"
)

// pool.go P3 全渠道线索中心 repository(表单渠道 + 线索池)。
// 复用本包已有的 repoDB(见 marketing.go)。

// ── 表单渠道 ──

type FormChannelRepo struct {
	repository.BaseRepo[mktmodel.MarketingFormChannel]
}

func NewFormChannelRepo() *FormChannelRepo { return &FormChannelRepo{} }

// GetByToken 按提交凭证取启用中的渠道(公开提交入口;未启用返回 not found 语义)。
func (r *FormChannelRepo) GetByToken(ctx context.Context, token string) (*mktmodel.MarketingFormChannel, error) {
	var ch mktmodel.MarketingFormChannel
	err := repoDB(ctx).Where("token = ? AND enabled = 1", token).First(&ch).Error
	if err != nil {
		return nil, err
	}
	return &ch, nil
}

// TokenExists token 唯一性校验(生成后防碰撞重查)。
func (r *FormChannelRepo) TokenExists(ctx context.Context, token string) (bool, error) {
	var n int64
	err := repoDB(ctx).Model(&mktmodel.MarketingFormChannel{}).
		Where("token = ?", token).Count(&n).Error
	return n > 0, err
}

// ── 线索池 ──

type PoolLeadRepo struct {
	repository.BaseRepo[mktmodel.MarketingPoolLead]
}

func NewPoolLeadRepo() *PoolLeadRepo { return &PoolLeadRepo{} }

// PageByFilter 分页(渠道/状态筛选 + 电话/姓名/公司关键词)。
func (r *PoolLeadRepo) PageByFilter(ctx context.Context, page, pageSize int, channelID uint, status *int8, keyword string) ([]mktmodel.MarketingPoolLead, int64, error) {
	db := repoDB(ctx).Model(&mktmodel.MarketingPoolLead{})
	if channelID > 0 {
		db = db.Where("channel_id = ?", channelID)
	}
	if status != nil {
		db = db.Where("status = ?", *status)
	}
	if keyword != "" {
		kw := "%" + keyword + "%"
		db = db.Where("name LIKE ? OR phone LIKE ? OR company LIKE ?", kw, kw, kw)
	}
	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var list []mktmodel.MarketingPoolLead
	err := db.Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&list).Error
	return list, total, err
}

// DupMarks 批量查重:给一批电话,返回在 CRM 线索表已存在的电话集合(软删行不计)。
func (r *PoolLeadRepo) DupMarks(ctx context.Context, phones []string) (map[string]string, error) {
	out := map[string]string{}
	if len(phones) == 0 {
		return out, nil
	}
	type row struct {
		Phone  string
		LeadNo string
	}
	var rows []row
	err := repoDB(ctx).Table("crm_lead").
		Select("phone, MAX(lead_no) AS lead_no").
		Where("phone IN ? AND phone != ''", phones).
		Group("phone").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		out[r.Phone] = r.LeadNo
	}
	return out, nil
}

// SetConverted 标记已转 CRM 并回填线索ID。
func (r *PoolLeadRepo) SetConverted(ctx context.Context, id, crmLeadID uint) error {
	return repoDB(ctx).Model(&mktmodel.MarketingPoolLead{}).Where("id = ?", id).
		Updates(map[string]any{"status": mktmodel.PoolLeadStatusConverted, "crm_lead_id": crmLeadID}).Error
}

// SetIgnored 标记已忽略。
func (r *PoolLeadRepo) SetIgnored(ctx context.Context, id uint) error {
	return repoDB(ctx).Model(&mktmodel.MarketingPoolLead{}).Where("id = ?", id).
		Update("status", mktmodel.PoolLeadStatusIgnored).Error
}
