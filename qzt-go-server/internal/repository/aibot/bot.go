package aibot

import (
	"context"
	"errors"
	"time"

	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/repository"

	"gorm.io/gorm"
	"qzt-go-server/internal/pkg/dialect"
)

// bot.go AI 获客助手 repository。直接用 repository.DBFrom(ctx) 取事务感知句柄。

func repoDB(ctx context.Context) *gorm.DB { return repository.DBFrom(ctx) }

// ── 配置 ──

type ConfigRepo struct {
	repository.BaseRepo[aibotmodel.BotConfig]
}

func NewConfigRepo() *ConfigRepo { return &ConfigRepo{} }

// Get 读配置值(不存在返回空串)。
func (r *ConfigRepo) Get(ctx context.Context, key string) string {
	var row aibotmodel.BotConfig
	err := repoDB(ctx).Where(dialect.Quote("key")+" = ?", key).First(&row).Error
	if err != nil {
		return ""
	}
	return row.Value
}

// Set upsert 配置(不存在插入,存在更新)。
func (r *ConfigRepo) Set(ctx context.Context, key, value string) error {
	return repoDB(ctx).Where(dialect.Quote("key")+" = ?", key).
		Assign(map[string]any{"value": value}).
		FirstOrCreate(&aibotmodel.BotConfig{Key: key, Value: value}).Error
}

// All 读全部配置(key→value)。
func (r *ConfigRepo) All(ctx context.Context) (map[string]string, error) {
	var rows []aibotmodel.BotConfig
	if err := repoDB(ctx).Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make(map[string]string, len(rows))
	for _, row := range rows {
		out[row.Key] = row.Value
	}
	return out, nil
}

// ── 访客 ──

type VisitorRepo struct {
	repository.BaseRepo[aibotmodel.Visitor]
}

func NewVisitorRepo() *VisitorRepo { return &VisitorRepo{} }

// GetByChannel 按渠道身份取访客(不存在返回 ErrRecordNotFound 语义,由调用方处理)。
func (r *VisitorRepo) GetByChannel(ctx context.Context, channel, channelUID string) (*aibotmodel.Visitor, error) {
	var v aibotmodel.Visitor
	err := repoDB(ctx).Where("channel = ? AND channel_uid = ?", channel, channelUID).First(&v).Error
	if err != nil {
		return nil, err
	}
	return &v, nil
}

// UpsertVisitor 先查后插(SQLite/MySQL 单实例无并发竞态;不依赖 ON CONFLICT 后 LastInsertId 语义)。
func (r *VisitorRepo) UpsertVisitor(ctx context.Context, channel, channelUID string) (*aibotmodel.Visitor, error) {
	if v, err := r.GetByChannel(ctx, channel, channelUID); err == nil {
		return v, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	v := &aibotmodel.Visitor{Channel: channel, ChannelUID: channelUID}
	if err := repoDB(ctx).Create(v).Error; err != nil {
		return nil, err
	}
	return v, nil
}

// PageByFilter 访客分页(渠道/意向/关键词)。
func (r *VisitorRepo) PageByFilter(ctx context.Context, page, pageSize int, channel, intent, keyword string) ([]aibotmodel.Visitor, int64, error) {
	db := repoDB(ctx).Model(&aibotmodel.Visitor{})
	if channel != "" {
		db = db.Where("channel = ?", channel)
	}
	if intent != "" {
		db = db.Where("intent = ?", intent)
	}
	if keyword != "" {
		kw := "%" + keyword + "%"
		db = db.Where("name LIKE ? OR contact LIKE ? OR company LIKE ?", kw, kw, kw)
	}
	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var list []aibotmodel.Visitor
	err := db.Order("updated_at DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&list).Error
	return list, total, err
}

// ── 消息 ──

type MessageRepo struct {
	repository.BaseRepo[aibotmodel.Message]
}

func NewMessageRepo() *MessageRepo { return &MessageRepo{} }

// Recent 取访客最近 n 条消息(按 id 正序返回,供拼对话历史)。
func (r *MessageRepo) Recent(ctx context.Context, visitorID int64, n int) ([]aibotmodel.Message, error) {
	var ids []uint
	if err := repoDB(ctx).Model(&aibotmodel.Message{}).Where("visitor_id = ?", visitorID).
		Order("id DESC").Limit(n).Pluck("id", &ids).Error; err != nil {
		return nil, err
	}
	if len(ids) == 0 {
		return nil, nil
	}
	var out []aibotmodel.Message
	err := repoDB(ctx).Where("id IN ?", ids).Order("id ASC").Find(&out).Error
	return out, err
}

// UnknownUserMessages 未知问题用户消息(倒序分页;unknown=模板降级或 rag_missed=检索无命中)。
func (r *MessageRepo) UnknownUserMessages(ctx context.Context, limit, offset int) ([]aibotmodel.Message, int64, error) {
	db := repoDB(ctx).Model(&aibotmodel.Message{}).
		Where("role = ? AND (unknown = 1 OR rag_missed = 1)", "user")
	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var list []aibotmodel.Message
	err := db.Order("id DESC").Offset(offset).Limit(limit).Find(&list).Error
	return list, total, err
}

// CountByVisitor 访客消息数(画像分析的轮数依据)。
func (r *MessageRepo) CountByVisitor(ctx context.Context, visitorID uint) (int64, error) {
	var n int64
	err := repoDB(ctx).Model(&aibotmodel.Message{}).Where("visitor_id = ?", visitorID).Count(&n).Error
	return n, err
}

// ── 去重 ──

type DedupRepo struct {
	repository.BaseRepo[aibotmodel.Dedup]
}

func NewDedupRepo() *DedupRepo { return &DedupRepo{} }

// SeenBefore 渠道消息幂等:首次见到返回 false 并记录;重复见到返回 true。
func (r *DedupRepo) SeenBefore(ctx context.Context, msgID string) (bool, error) {
	if msgID == "" {
		return false, nil
	}
	res := repoDB(ctx).Exec(dialect.InsertIgnore(`INTO aibot_dedup (msg_id, seen_at) VALUES (?, ?)`), msgID, time.Now().Unix())
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected == 0, nil
}

// Cleanup 清理 7 天前去重记录(防膨胀;可挂 sys_job,一期量小暂不挂)。
func (r *DedupRepo) Cleanup(ctx context.Context) error {
	return repoDB(ctx).Where("seen_at < ?", time.Now().Unix()-7*86400).
		Delete(&aibotmodel.Dedup{}).Error
}

// ── 三连问 ──

type QualifyRepo struct {
	repository.BaseRepo[aibotmodel.Qualify]
}

func NewQualifyRepo() *QualifyRepo { return &QualifyRepo{} }

// GetByVisitor 读三连问状态(无行返回零值)。
func (r *QualifyRepo) GetByVisitor(ctx context.Context, visitorID uint) (*aibotmodel.Qualify, error) {
	var q aibotmodel.Qualify
	err := repoDB(ctx).Where("visitor_id = ?", visitorID).First(&q).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &aibotmodel.Qualify{VisitorID: visitorID}, nil
		}
		return nil, err
	}
	return &q, nil
}

// Save upsert 三连问状态。
func (r *QualifyRepo) Save(ctx context.Context, q *aibotmodel.Qualify) error {
	return repoDB(ctx).Where("visitor_id = ?", q.VisitorID).
		Assign(map[string]any{
			"asked_form": q.AskedForm, "answered_form": q.AnsweredForm,
			"asked_budget": q.AskedBudget, "answered_budget": q.AnsweredBudget,
			"asked_timeline": q.AskedTimeline, "answered_timeline": q.AnsweredTimeline,
			"contact_asked": q.ContactAsked,
		}).
		FirstOrCreate(q).Error
}

// ── 人工接管 ──

type TakeoverRepo struct {
	repository.BaseRepo[aibotmodel.Takeover]
}

func NewTakeoverRepo() *TakeoverRepo { return &TakeoverRepo{} }

// IsTakenOver 是否已被人工接管。
func (r *TakeoverRepo) IsTakenOver(ctx context.Context, visitorID uint) (bool, error) {
	var n int64
	err := repoDB(ctx).Model(&aibotmodel.Takeover{}).Where("visitor_id = ?", visitorID).Count(&n).Error
	return n > 0, err
}

// TakeOver 标记接管(幂等)。
func (r *TakeoverRepo) TakeOver(ctx context.Context, visitorID uint) error {
	return repoDB(ctx).
		Where("visitor_id = ?", visitorID).
		FirstOrCreate(&aibotmodel.Takeover{VisitorID: visitorID, TakenAt: time.Now().Unix()}).Error
}
