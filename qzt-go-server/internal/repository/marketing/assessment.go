package marketing

import (
	"context"

	mktmodel "qzt-go-server/internal/model/marketing"
	"qzt-go-server/internal/repository"
)

// assessment.go P5 测评记录 repository。

type AssessmentRepo struct {
	repository.BaseRepo[mktmodel.MarketingAssessment]
}

func NewAssessmentRepo() *AssessmentRepo { return &AssessmentRepo{} }

// Update 覆写:白名单留资回填字段。
func (r *AssessmentRepo) Update(ctx context.Context, m *mktmodel.MarketingAssessment) error {
	return r.BaseRepo.Update(ctx, m, "Name", "Phone", "Company", "ContactedAt", "PoolLeadID")
}
