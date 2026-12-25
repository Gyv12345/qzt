package service

import (
	"context"
	"fmt"
	"strconv"
	"strings"

	"github.com/google/uuid"

	crmmodel "qzt-go-server/internal/model/crm"
	crrepo "qzt-go-server/internal/repository/crm"
	psimodel "qzt-go-server/internal/model/psi"
	psirepo "qzt-go-server/internal/repository/psi"
)

// customfield.go 进销存自定义字段引擎服务。
//
// 字段定义复用 CRM 引擎(sys_module_form/sys_module_field/sys_module_field_blob,
// form_key 为 psimodel 的 SUPPLIER/PURCHASE_ORDER/SALES_ORDER);
// 字段值统一存 psi_custom_field_value / psi_custom_field_value_blob 两张通用表,
// resource_type 区分实体——后续仓库/资产等新实体接入无需再加值表。
// 写入策略为先删后写(与 CRM 引擎一致),值按 field type 路由单值/BLOB,空值跳过。

// FieldValue 单个自定义字段值(前端提交,JSON 契约与 CRM 引擎一致)。
type FieldValue struct {
	FieldID string `json:"field_id"`
	Value   string `json:"value"`
}

// CustomFieldService 进销存自定义字段值服务。
type CustomFieldService struct {
	valueRepo     *psirepo.CustomFieldValueRepo
	valueBlobRepo *psirepo.CustomFieldValueBlobRepo
}

func NewCustomFieldService() *CustomFieldService {
	return &CustomFieldService{
		valueRepo:     psirepo.NewCustomFieldValueRepo(),
		valueBlobRepo: psirepo.NewCustomFieldValueBlobRepo(),
	}
}

// SaveEntityValues 保存实体的自定义字段值(先删后写)。resourceType 取 psimodel 的
// CustomFieldResource* 常量,resourceID 为业务实体 uint 主键。
func (s *CustomFieldService) SaveEntityValues(ctx context.Context, formKey crmmodel.FormKey, resourceType string, resourceID uint, values []FieldValue) error {
	if len(values) == 0 {
		return nil
	}
	typeMap, err := s.fieldTypeMap(ctx, formKey)
	if err != nil {
		return err
	}
	resID := strconv.FormatUint(uint64(resourceID), 10)
	var singles []psimodel.PsiCustomFieldValue
	var blobs []psimodel.PsiCustomFieldValueBlob
	for _, v := range values {
		ft, ok := typeMap[v.FieldID]
		if !ok || v.Value == "" {
			continue
		}
		if ft.IsBlob() {
			blobs = append(blobs, psimodel.PsiCustomFieldValueBlob{ID: newFieldID(), ResourceType: resourceType, ResourceID: resID, FieldID: v.FieldID, FieldValue: v.Value})
		} else {
			singles = append(singles, psimodel.PsiCustomFieldValue{ID: newFieldID(), ResourceType: resourceType, ResourceID: resID, FieldID: v.FieldID, FieldValue: v.Value})
		}
	}
	// 先删后写
	if err := s.valueRepo.DeleteByResource(ctx, resourceType, resID); err != nil {
		return err
	}
	if err := s.valueBlobRepo.DeleteByResource(ctx, resourceType, resID); err != nil {
		return err
	}
	if len(singles) > 0 {
		if err := s.valueRepo.BulkCreate(ctx, singles); err != nil {
			return fmt.Errorf("写入单值字段失败: %w", err)
		}
	}
	if len(blobs) > 0 {
		if err := s.valueBlobRepo.BulkCreate(ctx, blobs); err != nil {
			return fmt.Errorf("写入大值字段失败: %w", err)
		}
	}
	return nil
}

// GetEntityValues 读取实体的自定义字段值(field_id -> value)。
func (s *CustomFieldService) GetEntityValues(ctx context.Context, resourceType string, resourceID uint) (map[string]string, error) {
	resID := strconv.FormatUint(uint64(resourceID), 10)
	singles, err := s.valueRepo.ListByResource(ctx, resourceType, resID)
	if err != nil {
		return nil, err
	}
	blobs, err := s.valueBlobRepo.ListByResource(ctx, resourceType, resID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(singles)+len(blobs))
	for _, v := range singles {
		out[v.FieldID] = v.FieldValue
	}
	for _, v := range blobs {
		out[v.FieldID] = v.FieldValue
	}
	return out, nil
}

// DeleteEntityValues 删除实体的全部自定义字段值。
func (s *CustomFieldService) DeleteEntityValues(ctx context.Context, resourceType string, resourceID uint) error {
	resID := strconv.FormatUint(uint64(resourceID), 10)
	return psirepo.DeleteCustomFieldValues(ctx, resourceType, resID)
}

// fieldTypeMap 取表单下字段定义的 field_id -> type 映射(经 CRM 引擎的定义表)。
func (s *CustomFieldService) fieldTypeMap(ctx context.Context, formKey crmmodel.FormKey) (map[string]crmmodel.FieldType, error) {
	form, err := crrepo.NewModuleFormRepo().GetByKey(ctx, formKey)
	if err != nil {
		return nil, err
	}
	fields, err := crrepo.NewModuleFieldRepo().ListByForm(ctx, form.ID)
	if err != nil {
		return nil, err
	}
	typeMap := make(map[string]crmmodel.FieldType, len(fields))
	for _, d := range fields {
		typeMap[d.ID] = d.Type
	}
	return typeMap, nil
}

// newFieldID 生成字段值主键(UUID 去连字符,32 字符,匹配 VARCHAR(32) 列)。
func newFieldID() string {
	return strings.ReplaceAll(uuid.NewString(), "-", "")
}
