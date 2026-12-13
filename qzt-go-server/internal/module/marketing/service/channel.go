package service

// channel.go P3 全渠道线索中心:表单渠道管理 + 公开提交入口。
// 提交流程:任意表单 POST /marketing/public/forms/:token → IP 频控 → 校验 → 写线索池 → 通知超管。
// 转化在 pool_lead.go。

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strings"
	"time"

	mktmodel "qzt-go-server/internal/model/marketing"
	"qzt-go-server/internal/pkg/cache"
	"qzt-go-server/internal/pkg/notify"
	"qzt-go-server/internal/repository"
	mktrepo "qzt-go-server/internal/repository/marketing"
	"qzt-go-server/pkg/xlogger"
)

// FormChannelService 表单渠道服务。
type FormChannelService struct {
	repo *mktrepo.FormChannelRepo
}

func NewFormChannelService() *FormChannelService {
	return &FormChannelService{repo: mktrepo.NewFormChannelRepo()}
}

// FormChannelPayload 渠道创建/编辑。
type FormChannelPayload struct {
	Name    string `json:"name" binding:"required,max=64"`
	Remark  string `json:"remark" binding:"max=255"`
	Enabled *int8  `json:"enabled"`
}

// List / Create / Update / Delete 渠道 CRUD(token 创建后不可改,删除仅停用场景建议;
// 这里按物理语义直接删——池线索冗余了渠道名,不受影响)。
func (s *FormChannelService) List(ctx context.Context) ([]mktmodel.MarketingFormChannel, error) {
	return s.repo.List(ctx, &repository.QueryOptions{Order: []string{"id DESC"}})
}

func (s *FormChannelService) Create(ctx context.Context, req *FormChannelPayload, userID uint) (*mktmodel.MarketingFormChannel, error) {
	token, err := generateChannelToken(s.repo, ctx)
	if err != nil {
		return nil, err
	}
	ch := &mktmodel.MarketingFormChannel{
		Name:      strings.TrimSpace(req.Name),
		Token:     token,
		Remark:    req.Remark,
		Enabled:   1,
		CreatedBy: userID,
	}
	if req.Enabled != nil {
		ch.Enabled = *req.Enabled
	}
	if err := s.repo.Create(ctx, ch); err != nil {
		return nil, err
	}
	return ch, nil
}

func (s *FormChannelService) Update(ctx context.Context, id uint, req *FormChannelPayload) error {
	ch, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	ch.Name = strings.TrimSpace(req.Name)
	ch.Remark = req.Remark
	if req.Enabled != nil {
		ch.Enabled = *req.Enabled
	}
	return s.repo.Update(ctx, ch)
}

func (s *FormChannelService) Delete(ctx context.Context, id uint) error {
	return s.repo.Delete(ctx, id)
}

// generateChannelToken 生成 16 字节随机 hex(32 字符),碰撞重试 3 次。
func generateChannelToken(repo *mktrepo.FormChannelRepo, ctx context.Context) (string, error) {
	for i := 0; i < 3; i++ {
		b := make([]byte, 16)
		if _, err := rand.Read(b); err != nil {
			return "", fmt.Errorf("生成渠道凭证失败:%w", err)
		}
		token := hex.EncodeToString(b)
		exists, err := repo.TokenExists(ctx, token)
		if err != nil {
			return "", err
		}
		if !exists {
			return token, nil
		}
	}
	return "", fmt.Errorf("渠道凭证生成冲突,请重试")
}

// FormSubmission 公开表单提交体。
type FormSubmission struct {
	Name      string `json:"name"`
	Phone     string `json:"phone"`
	Email     string `json:"email"`
	Company   string `json:"company"`
	Message   string `json:"message"`
	SourceURL string `json:"source_url"`
}

// validateSubmission 提交体校验(纯函数,单测覆盖):姓名/电话必填,各字段限长。
func validateSubmission(sub *FormSubmission) error {
	sub.Name = strings.TrimSpace(sub.Name)
	sub.Phone = strings.TrimSpace(sub.Phone)
	sub.Email = strings.TrimSpace(sub.Email)
	sub.Company = strings.TrimSpace(sub.Company)
	sub.Message = strings.TrimSpace(sub.Message)
	sub.SourceURL = strings.TrimSpace(sub.SourceURL)
	if sub.Name == "" {
		return fmt.Errorf("姓名不能为空")
	}
	if len([]rune(sub.Name)) > 64 {
		return fmt.Errorf("姓名过长")
	}
	if sub.Phone == "" {
		return fmt.Errorf("电话不能为空")
	}
	if len(sub.Phone) > 30 {
		return fmt.Errorf("电话过长")
	}
	if len(sub.Email) > 100 {
		return fmt.Errorf("邮箱过长")
	}
	if len([]rune(sub.Company)) > 255 {
		return fmt.Errorf("公司名过长")
	}
	if len([]rune(sub.Message)) > 1000 {
		return fmt.Errorf("留言内容过长")
	}
	if len(sub.SourceURL) > 255 {
		return fmt.Errorf("来源地址过长")
	}
	return nil
}

// submitRatePerMinute 单渠道单 IP 每分钟提交上限。
const submitRatePerMinute = 3

// Submit 公开提交:频控 → 校验 → 落池 → 通知超管。
// 渠道停用/不存在一律同一句拒绝(不泄露 token 有效性)。
func (s *FormChannelService) Submit(ctx context.Context, token, ip string, sub *FormSubmission) (*mktmodel.MarketingFormChannel, *mktmodel.MarketingPoolLead, error) {
	// IP 频控(先于渠道查询,防 token 爆破)
	rateKey := "mkt_form:rate:" + token + ":" + ip
	count, _ := cache.GetStore().Incr(rateKey)
	if count == 1 {
		cache.GetStore().Expire(rateKey, time.Minute)
	}
	if count > submitRatePerMinute {
		return nil, nil, fmt.Errorf("提交过于频繁,请稍后再试")
	}

	ch, err := s.repo.GetByToken(ctx, token)
	if err != nil {
		return nil, nil, fmt.Errorf("提交渠道不存在或已停用")
	}
	if err := validateSubmission(sub); err != nil {
		return nil, nil, err
	}

	lead := &mktmodel.MarketingPoolLead{
		ChannelID:   ch.ID,
		ChannelName: ch.Name,
		Name:        sub.Name,
		Phone:       sub.Phone,
		Email:       sub.Email,
		Company:     sub.Company,
		Message:     sub.Message,
		SourceURL:   sub.SourceURL,
		IP:          ip,
		Status:      mktmodel.PoolLeadStatusPending,
	}
	repo := mktrepo.NewPoolLeadRepo()
	if err := repo.Create(ctx, lead); err != nil {
		xlogger.ErrorfCtx(ctx, "表单渠道 %d 线索落池失败: %v", ch.ID, err)
		return nil, nil, fmt.Errorf("提交失败,请稍后重试")
	}

	go notifySuperAdminsPoolLead(context.Background(), lead)
	return ch, lead, nil
}

// notifySuperAdminsPoolLead 通知超管角色用户有新池线索待处理(同官网留言通知口径)。
func notifySuperAdminsPoolLead(ctx context.Context, lead *mktmodel.MarketingPoolLead) {
	var userIDs []uint
	err := repository.DBFrom(ctx).
		Table("sys_user_role AS ur").
		Joins("JOIN sys_role AS r ON r.id = ur.sys_role_id").
		Joins("JOIN sys_user AS u ON u.id = ur.sys_user_id").
		Where("r.code = ? AND u.status = 1 AND u.deleted_at IS NULL", "super_admin").
		Pluck("ur.sys_user_id", &userIDs).Error
	if err != nil || len(userIDs) == 0 {
		return
	}
	title := "📋 新表单线索待处理"
	content := fmt.Sprintf("渠道「%s」新增线索:%s(%s),请前往线索池处理", lead.ChannelName, lead.Name, lead.Phone)
	for _, uid := range userIDs {
		notify.Dispatch(ctx, uid, title, content, "/marketing/pool-lead")
	}
}
