package service

import (
	"context"

	"qzt-go-server/internal/pkg/numbergen"
	scrmrepo "qzt-go-server/internal/repository/scrm"
)

// number_rules.go 通话编号自动规则(DH+日期+3位序号,可经 sys_config number.call.* 热覆盖)。

func init() {
	numbergen.Register("call", numbergen.Rule{
		Enabled:    true,
		Prefix:     "DH",
		DateFormat: "YYYYMMDD",
		SeqWidth:   3,
		CountFunc:  countCalls,
	})
}

// countCalls 适配 CallRecordRepo.CountByNoPrefix。
func countCalls(ctx context.Context, prefix, datePart string) (int64, error) {
	return scrmrepo.NewCallRecordRepo().CountByNoPrefix(ctx, prefix+datePart)
}
