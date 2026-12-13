package crm

import (
	"context"
	"time"

	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/repository"
)

// customer_value.go P-F12 客户价值物化表 repository:聚合原始行 + 全量重建 + 分页/分布查询。

// CustomerValueRaw 聚合中间行(一条 JOIN 查询取全量客户的三指标原始值)。
type CustomerValueRaw struct {
	CustomerID      uint
	CustomerName    string
	OwnerID         *uint
	LastPaymentDate *time.Time
	ContractCount   int64
	TotalAmount     float64
}

// CustomerValueRepo 客户价值 repository。
type CustomerValueRepo struct {
	repository.BaseRepo[crmmodel.CrmCustomerValue]
}

func NewCustomerValueRepo() *CustomerValueRepo { return &CustomerValueRepo{} }

// AggregateRaw 聚合全部未软删客户的三指标原始值:
// F=未软删合同数,M=累计回款额,R=最近回款日期(LEFT JOIN,无回款客户行也保留)。
func (r *CustomerValueRepo) AggregateRaw(ctx context.Context) ([]CustomerValueRaw, error) {
	var rows []CustomerValueRaw
	err := repoDB(ctx).Table("crm_customer AS cu").
		Select("cu.id AS customer_id, cu.name AS customer_name, cu.owner_id, " +
			"pay.last_payment_date, COALESCE(pay.contract_count, 0) AS contract_count, " +
			"COALESCE(pay.total_amount, 0) AS total_amount").
		Joins("LEFT JOIN (SELECT c.customer_id, MAX(rec.received_date) AS last_payment_date, " +
			"COUNT(DISTINCT c.id) AS contract_count, SUM(rec.amount) AS total_amount " +
			"FROM crm_contract c LEFT JOIN crm_contract_payment_record rec ON rec.contract_id = c.id AND rec.deleted_at IS NULL " +
			"WHERE c.deleted_at IS NULL GROUP BY c.customer_id) pay ON pay.customer_id = cu.id").
		Where("cu.deleted_at IS NULL").
		Scan(&rows).Error
	return rows, err
}

// ReplaceAll 全量重建物化表(事务内清空后批量写入)。
func (r *CustomerValueRepo) ReplaceAll(ctx context.Context, rows []crmmodel.CrmCustomerValue) error {
	return repository.Transaction(ctx, func(ctx context.Context) error {
		if err := repoDB(ctx).Where("1 = 1").Delete(&crmmodel.CrmCustomerValue{}).Error; err != nil {
			return err
		}
		if len(rows) == 0 {
			return nil
		}
		return repoDB(ctx).Create(&rows).Error
	})
}

// PageBySegment 分页查询(segment 空=全部;keyword 按客户名模糊)。
func (r *CustomerValueRepo) PageBySegment(ctx context.Context, page, pageSize int, segment, keyword string) ([]crmmodel.CrmCustomerValue, int64, error) {
	db := repoDB(ctx).Model(&crmmodel.CrmCustomerValue{})
	if segment != "" {
		db = db.Where("segment = ?", segment)
	}
	if keyword != "" {
		db = db.Where("customer_name LIKE ?", "%"+keyword+"%")
	}
	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var list []crmmodel.CrmCustomerValue
	err := db.Order("total_amount DESC, contract_count DESC"). // 金额优先排序,价值视角
									Offset((page - 1) * pageSize).Limit(pageSize).
									Find(&list).Error
	return list, total, err
}

// Distribution 八象限分布(全量计数)。
func (r *CustomerValueRepo) Distribution(ctx context.Context) (map[string]int64, error) {
	type row struct {
		Segment string
		Cnt     int64
	}
	var rows []row
	err := repoDB(ctx).Model(&crmmodel.CrmCustomerValue{}).
		Select("segment, COUNT(*) AS cnt").Group("segment").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make(map[string]int64, len(rows))
	for _, r := range rows {
		out[r.Segment] = r.Cnt
	}
	return out, nil
}
