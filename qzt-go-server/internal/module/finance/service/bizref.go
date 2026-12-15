package service

import (
	"context"
	"errors"
	"fmt"

	crmrepo "qzt-go-server/internal/repository/crm"
	oarepo "qzt-go-server/internal/repository/oa"
	psirepo "qzt-go-server/internal/repository/psi"
)

// 财务单据「业务类型+业务 ID」关联的统一枚举与校验。
// 枚举须覆盖自动写入方(crm payment_listener 的 CONTRACT_PAYMENT 自动凭证)。
var BizTypeLabels = map[string]string{
	"CONTRACT":         "合同",
	"CONTRACT_PAYMENT": "回款记录",
	"SALES_ORDER":      "销售单",
	"PURCHASE_ORDER":   "采购单",
	"EXPENSE":          "报销单",
	"LOAN":             "借款单",
	"OTHER":            "其他",
}

// validateBizType 业务类型白名单(空值放行=不关联)。
func validateBizType(bizType string) error {
	if bizType == "" {
		return nil
	}
	if _, ok := BizTypeLabels[bizType]; !ok {
		return fmt.Errorf("biz_type 非法,可选值:%v", bizTypeKeys())
	}
	return nil
}

func bizTypeKeys() []string {
	keys := make([]string, 0, len(BizTypeLabels))
	for k := range BizTypeLabels {
		keys = append(keys, k)
	}
	return keys
}

// ValidateBizRef 业务关联校验:biz_id>0 时按类型确认业务单据存在。
// OTHER 类型 ID 为自由填报不校验;仅填类型不填 ID 也放行。
func ValidateBizRef(ctx context.Context, bizType string, bizID *uint) error {
	if err := validateBizType(bizType); err != nil {
		return err
	}
	if bizID == nil || *bizID == 0 || bizType == "" || bizType == "OTHER" {
		return nil
	}
	id := *bizID
	exists := func(err error) error {
		if err != nil {
			if errors.Is(err, context.DeadlineExceeded) {
				return err
			}
			return fmt.Errorf("业务单据不存在:%s#%d", bizType, id)
		}
		return nil
	}
	switch bizType {
	case "CONTRACT":
		_, err := crmrepo.NewContractRepo().GetByID(ctx, id)
		return exists(err)
	case "CONTRACT_PAYMENT":
		_, err := crmrepo.NewPaymentRecordRepo().GetByID(ctx, id)
		return exists(err)
	case "SALES_ORDER":
		_, err := psirepo.NewSalesOrderRepo().GetByID(ctx, id)
		return exists(err)
	case "PURCHASE_ORDER":
		_, err := psirepo.NewPurchaseOrderRepo().GetByID(ctx, id)
		return exists(err)
	case "EXPENSE":
		_, err := oarepo.NewExpenseRepo().GetByID(ctx, id)
		return exists(err)
	case "LOAN":
		_, err := oarepo.NewLoanRepo().GetByID(ctx, id)
		return exists(err)
	default:
		return fmt.Errorf("biz_type 非法,可选值:%v", bizTypeKeys())
	}
}
