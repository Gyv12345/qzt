package psi

import (
	"context"

	psimodel "qzt-go-server/internal/model/psi"
	"qzt-go-server/internal/repository"
)

// customfield.go 进销存自定义字段值 repository(通用两张值表,resource_type 区分实体)。

// CustomFieldValueRepo 自定义字段值(单值)。
type CustomFieldValueRepo struct {
	repository.BaseRepo[psimodel.PsiCustomFieldValue]
}

func NewCustomFieldValueRepo() *CustomFieldValueRepo { return &CustomFieldValueRepo{} }

// ListByResource 列出某实体全部单值字段值。
func (r *CustomFieldValueRepo) ListByResource(ctx context.Context, resourceType, resourceID string) ([]psimodel.PsiCustomFieldValue, error) {
	return r.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"resource_type": resourceType, "resource_id": resourceID},
	})
}

// DeleteByResource 删除某实体全部单值字段值。
func (r *CustomFieldValueRepo) DeleteByResource(ctx context.Context, resourceType, resourceID string) error {
	return repository.DBFrom(ctx).
		Where("resource_type = ? AND resource_id = ?", resourceType, resourceID).
		Delete(&psimodel.PsiCustomFieldValue{}).Error
}

// BulkCreate 批量写入单值。
func (r *CustomFieldValueRepo) BulkCreate(ctx context.Context, rows []psimodel.PsiCustomFieldValue) error {
	if len(rows) == 0 {
		return nil
	}
	return repository.DBFrom(ctx).Create(&rows).Error
}

// CustomFieldValueBlobRepo 自定义字段大值(BLOB 类型)。
type CustomFieldValueBlobRepo struct {
	repository.BaseRepo[psimodel.PsiCustomFieldValueBlob]
}

func NewCustomFieldValueBlobRepo() *CustomFieldValueBlobRepo { return &CustomFieldValueBlobRepo{} }

// ListByResource 列出某实体全部大值字段值。
func (r *CustomFieldValueBlobRepo) ListByResource(ctx context.Context, resourceType, resourceID string) ([]psimodel.PsiCustomFieldValueBlob, error) {
	return r.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"resource_type": resourceType, "resource_id": resourceID},
	})
}

// DeleteByResource 删除某实体全部大值字段值。
func (r *CustomFieldValueBlobRepo) DeleteByResource(ctx context.Context, resourceType, resourceID string) error {
	return repository.DBFrom(ctx).
		Where("resource_type = ? AND resource_id = ?", resourceType, resourceID).
		Delete(&psimodel.PsiCustomFieldValueBlob{}).Error
}

// BulkCreate 批量写入大值。
func (r *CustomFieldValueBlobRepo) BulkCreate(ctx context.Context, rows []psimodel.PsiCustomFieldValueBlob) error {
	if len(rows) == 0 {
		return nil
	}
	return repository.DBFrom(ctx).Create(&rows).Error
}

// DeleteCustomFieldValues 删除某实体的全部自定义字段值(单值 + BLOB)。删实体时调用。
func DeleteCustomFieldValues(ctx context.Context, resourceType, resourceID string) error {
	if err := NewCustomFieldValueRepo().DeleteByResource(ctx, resourceType, resourceID); err != nil {
		return err
	}
	return NewCustomFieldValueBlobRepo().DeleteByResource(ctx, resourceType, resourceID)
}
