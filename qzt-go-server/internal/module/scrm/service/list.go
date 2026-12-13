package service

import (
	"context"

	"gorm.io/gorm"

	"qzt-go-server/internal/pkg/datascope"
	"qzt-go-server/internal/repository"
)

// list.go 外部联系人分页列表(带 CRM 客户名 + 数据权限)。
// 数据权限:镜像行的"owner"= 主跟进企微员工 → 映射 sys_user.id 后套 datascope;
// 管理员(scope=ALL)不加条件全量可见。

// ExternalContactListRow 列表行(含关联客户名/联系人名)。
type ExternalContactListRow struct {
	ID             uint   `json:"id"`
	ExternalUserID string `json:"external_userid" gorm:"column:external_userid"`
	Name           string `json:"name"` // 企微昵称
	Type           int8   `json:"type"`
	CorpName       string `json:"corp_name"`        // 外部企业简称
	Remark         string `json:"remark"`           // 跟进员工备注
	RemarkCorpName string `json:"remark_corp_name"` // 备注企业名
	RemarkPhones   string `json:"remark_phones"`
	AddWay         int8   `json:"add_way"`
	FollowUserID   string `json:"follow_userid" gorm:"column:follow_userid"`
	FollowUserIDs  string `json:"follow_userids" gorm:"column:follow_userids"`
	AddTime        int64  `json:"add_time"`
	BindStatus     int8   `json:"bind_status"`
	BindReason     string `json:"bind_reason"`
	CustomerID     *uint  `json:"customer_id"`
	ContactID      *uint  `json:"contact_id"`
	CustomerName   string `json:"customer_name"` // 关联 CRM 客户名
	ContactName    string `json:"contact_name"`  // 关联 CRM 联系人名
	LastSyncAt     int64  `json:"last_sync_at"`
}

// PageList 分页查询。bindStatus: nil=全部;keyword 搜企微昵称/备注/备注企业/手机号;
// customerID>0 时按关联客户过滤(客户详情页「已加企微」标记用)。
func (s *SyncService) PageList(ctx context.Context, page, pageSize int, bindStatus *int8, keyword string, customerID uint) ([]ExternalContactListRow, int64, error) {
	db := repository.DBFrom(ctx).Table("scrm_external_contact AS e").
		Select("e.id, e.external_userid, e.name, e.type, e.corp_name, e.remark, e.remark_corp_name, " +
			"e.remark_phones, e.add_way, e.follow_userid, e.follow_userids, e.add_time, " +
			"e.bind_status, e.bind_reason, e.customer_id, e.contact_id, e.last_sync_at, " +
			"cust.name AS customer_name, ct.name AS contact_name").
		Joins("LEFT JOIN crm_customer AS cust ON cust.id = e.customer_id AND cust.deleted_at IS NULL").
		Joins("LEFT JOIN crm_customer_contact AS ct ON ct.id = e.contact_id AND ct.deleted_at IS NULL").
		Where("e.deleted_at IS NULL")

	// 数据权限:跟进员工映射 sys_user 后按其 id 过滤(公海无主语义不适用,未绑定的行按跟进员工算)
	cond := datascope.BuildCond(ctx, "u.id")
	if cond != nil {
		db = db.Joins("LEFT JOIN sys_user AS u ON u.wecom_user_id = e.follow_userid AND u.deleted_at IS NULL").
			Where("("+cond.Query+" OR u.id IS NULL)", cond.Args...)
	}

	if bindStatus != nil {
		db = db.Where("e.bind_status = ?", *bindStatus)
	}
	if keyword != "" {
		kw := "%" + keyword + "%"
		db = db.Where("(e.name LIKE ? OR e.remark LIKE ? OR e.remark_corp_name LIKE ? OR e.remark_phones LIKE ?)", kw, kw, kw, kw)
	}
	if customerID > 0 {
		db = db.Where("e.customer_id = ?", customerID)
	}

	var total int64
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var rows []ExternalContactListRow
	if err := db.Order("e.id DESC").
		Offset((page - 1) * pageSize).Limit(pageSize).
		Scan(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}
