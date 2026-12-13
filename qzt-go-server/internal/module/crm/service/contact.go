package service

import (
	"context"

	"qzt-go-server/internal/model/base"
	crmmodel "qzt-go-server/internal/model/crm"
	"qzt-go-server/internal/pkg/numbergen"
	"qzt-go-server/internal/repository"
	crrepo "qzt-go-server/internal/repository/crm"
)

// contact.go 客户联系人服务。

type ContactService struct {
	repo *crrepo.CustomerContactRepo
}

func NewContactService() *ContactService {
	return &ContactService{repo: crrepo.NewCustomerContactRepo()}
}

// CreateContactRequest 创建联系人请求。
type CreateContactRequest struct {
	CustomerID         uint   `json:"customer_id" binding:"required"`
	Name               string `json:"name" binding:"required"`
	ContactNo          string `json:"contact_no"` // 留空则自动生成
	Phone              string `json:"phone"`
	Email              string `json:"email"`
	Position           string `json:"position"`
	Department         string `json:"department"`
	IsKeyDecisionMaker *int8  `json:"is_key_decision_maker"`
	Remark             string `json:"remark"`
}

func (s *ContactService) Create(ctx context.Context, req *CreateContactRequest) error {
	contactNo := req.ContactNo
	if contactNo == "" {
		contactNo, _ = numbergen.Generate(ctx, "contact")
	}
	contact := &crmmodel.CrmCustomerContact{
		CustomerID: req.CustomerID, Name: req.Name, ContactNo: contactNo, Phone: req.Phone, Email: req.Email,
		Position: req.Position, Department: req.Department, Remark: req.Remark, Status: base.StatusEnabled,
	}
	if req.IsKeyDecisionMaker != nil {
		contact.IsKeyDecisionMaker = *req.IsKeyDecisionMaker
	}
	return s.repo.Create(ctx, contact)
}

func (s *ContactService) GetByID(ctx context.Context, id uint) (*crmmodel.CrmCustomerContact, error) {
	c, err := s.repo.GetByID(ctx, id)
	return c, repository.NotFoundOr(err, "联系人不存在")
}

// GetByNo 按编号查联系人(如 LXR20261211001);供 MCP 编号检索场景。
func (s *ContactService) GetByNo(ctx context.Context, no string) (*crmmodel.CrmCustomerContact, error) {
	c, err := s.repo.GetOne(ctx, &repository.QueryOptions{Where: map[string]any{"contact_no": no}})
	return c, repository.NotFoundOr(err, "联系人不存在")
}

// UpdateContactRequest 更新联系人请求。可空字段用指针:仅传入字段被覆盖。
type UpdateContactRequest struct {
	Name               string `json:"name" binding:"required"`
	Phone              *string `json:"phone"`
	Email              *string `json:"email"`
	Position           *string `json:"position"`
	Department         *string `json:"department"`
	IsKeyDecisionMaker *int8  `json:"is_key_decision_maker"`
	Status             *int8  `json:"status"`
	Remark             *string `json:"remark"`
}

func (s *ContactService) Update(ctx context.Context, id uint, req *UpdateContactRequest) error {
	contact, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return repository.NotFoundOr(err, "联系人不存在")
	}
	contact.Name = req.Name
	if req.Phone != nil {
		contact.Phone = *req.Phone
	}
	if req.Email != nil {
		contact.Email = *req.Email
	}
	if req.Position != nil {
		contact.Position = *req.Position
	}
	if req.Department != nil {
		contact.Department = *req.Department
	}
	if req.IsKeyDecisionMaker != nil {
		contact.IsKeyDecisionMaker = *req.IsKeyDecisionMaker
	}
	if req.Status != nil {
		contact.Status = *req.Status
	}
	if req.Remark != nil {
		contact.Remark = *req.Remark
	}
	return s.repo.Update(ctx, contact)
}

func (s *ContactService) Delete(ctx context.Context, id uint) error {
	return s.repo.Delete(ctx, id)
}

func (s *ContactService) ListByCustomer(ctx context.Context, customerID uint) ([]crmmodel.CrmCustomerContact, error) {
	return s.repo.ListByCustomer(ctx, customerID)
}

// List 全局联系人分页(关键词搜姓名/电话/邮箱,带客户名)。
func (s *ContactService) List(ctx context.Context, page, pageSize int, keyword, customerID string) ([]crrepo.ContactListRow, int64, error) {
	return s.repo.PageListAll(ctx, page, pageSize, keyword, customerID)
}