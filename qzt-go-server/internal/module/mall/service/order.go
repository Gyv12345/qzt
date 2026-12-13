package service

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"

	"qzt-go-server/internal/app"
	crmmodel "qzt-go-server/internal/model/crm"
	mallmodel "qzt-go-server/internal/model/mall"
	psimodel "qzt-go-server/internal/model/psi"
	psisvc "qzt-go-server/internal/module/psi/service"
	"qzt-go-server/internal/repository"
	crmrepo "qzt-go-server/internal/repository/crm"
	mallrepo "qzt-go-server/internal/repository/mall"
	psirepo "qzt-go-server/internal/repository/psi"
)

// order.go 商城订单服务。
// 垂直商城定位:商品=crm_product 上架商品(价格 standard_price);订单落库为待支付,
// 支付成功后由 OrderLifecycleService 生成 PSI 销售单(散客客户按手机号在商城域内复用)。
// 营销计价顺序(服务端权威,不信任客户端价格):
//   1) 每行按 SKU 售价;2) 命中限时特价的商品整行覆盖为活动价;
//   3) 汇总应付合计;4) 传券码则校验并抵扣(discount 上限=应付合计);
//   5) 事务内插单+明细+条件核销券,取消订单条件回退券。

// 支付超时分钟数(超时未支付自动关闭;worker 定时扫描+查询懒关闭双保险)。
const payExpireMinutes = 30

// MallService 商城服务。
type MallService struct {
	orderRepo      *mallrepo.OrderRepo
	itemRepo       *mallrepo.ItemRepo
	trackRepo      *mallrepo.TrackRepo
	custRepo       *crmrepo.CustomerRepo
	prodRepo       *crmrepo.ProductRepo
	skuRepo        *crmrepo.ProductSkuRepo
	whRepo         *psirepo.WarehouseRepo
	salesRepo      *psirepo.SalesOrderRepo
	salesSvc       *psisvc.SalesService
	promoRepo      *mallrepo.PromotionRepo
	couponRepo     *mallrepo.CouponRepo
	userCouponRepo *mallrepo.UserCouponRepo
	promoSvc       *PromotionService
	couponSvc      *CouponService
	lifecycle      *OrderLifecycleService
}

// NewMallService 构造。
func NewMallService() *MallService {
	return &MallService{
		orderRepo:      mallrepo.NewOrderRepo(),
		itemRepo:       mallrepo.NewItemRepo(),
		trackRepo:      mallrepo.NewTrackRepo(),
		custRepo:       crmrepo.NewCustomerRepo(),
		prodRepo:       crmrepo.NewProductRepo(),
		skuRepo:        crmrepo.NewProductSkuRepo(),
		whRepo:         psirepo.NewWarehouseRepo(),
		salesRepo:      psirepo.NewSalesOrderRepo(),
		salesSvc:       psisvc.NewSalesService(),
		promoRepo:      mallrepo.NewPromotionRepo(),
		couponRepo:     mallrepo.NewCouponRepo(),
		userCouponRepo: mallrepo.NewUserCouponRepo(),
		promoSvc:       NewPromotionService(),
		couponSvc:      NewCouponService(),
		lifecycle:      NewOrderLifecycleService(),
	}
}

// ── 公开(免鉴权) ──

// MallSkuDTO 商城商品规格视图。不含成本价。
type MallSkuDTO struct {
	ID       uint            `json:"id"`
	Spec     string          `json:"spec"` // 规格描述(空=默认规格/单规格)
	SkuNo    string          `json:"sku_no"`
	Price    decimal.Decimal `json:"price"`
	ImageURL string          `json:"image_url"`
	// 全仓库存汇总(只做"有货/无货"参考)
	StockQty decimal.Decimal `json:"stock_qty"`
	InStock  bool            `json:"in_stock"`
}

// MallGoodsDTO 公开商品视图。不含成本价。
type MallGoodsDTO struct {
	ID            uint            `json:"id"`
	Name          string          `json:"name"`
	ProductNo     string          `json:"product_no"`
	Category      string          `json:"category"`
	Unit          string          `json:"unit"`
	StandardPrice decimal.Decimal `json:"standard_price"`
	ImageURL      string          `json:"image_url"`
	Description   string          `json:"description"`
	// 限时特价:当前生效活动价(无活动为 null);original_price 为原价
	// (最低 SKU 价,无 SKU 商品回落标准价)。展示价与下单计价共用同一查询口径。
	PromoPrice    *decimal.Decimal `json:"promo_price"`
	OriginalPrice decimal.Decimal  `json:"original_price"`
	// 全仓库存汇总(只做"有货/无货"参考,不承诺精确)
	StockQty decimal.Decimal `json:"stock_qty"`
	InStock  bool            `json:"in_stock"`
	// 规格列表(单规格商品只有一条 spec 为空的记录,前端无需展示选择器)
	Skus []MallSkuDTO `json:"skus"`
}

// PublicGoods 商城商品列表:全部上架商品(SKU 少,一次拉取,上限 200)。
// 每个商品附带规格列表与按规格汇总的库存。
func (s *MallService) PublicGoods(ctx context.Context) ([]MallGoodsDTO, error) {
	products, err := s.prodRepo.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"status": crmmodel.ProductStatusOn},
		Order: []string{"id ASC"},
	})
	if err != nil {
		return nil, err
	}
	if len(products) > 200 {
		products = products[:200]
	}
	productIDs := make([]uint, 0, len(products))
	for _, p := range products {
		productIDs = append(productIDs, p.ID)
	}

	// 批量取规格 + 全仓库存汇总(按 SKU group by)
	skus, err := s.skuRepo.ListByProducts(ctx, productIDs)
	if err != nil {
		return nil, err
	}
	skuIDs := make([]uint, 0, len(skus))
	for _, sku := range skus {
		skuIDs = append(skuIDs, sku.ID)
	}
	type stockRow struct {
		SkuID uint
		Qty   decimal.Decimal
	}
	var rows []stockRow
	if len(skuIDs) > 0 {
		if err := repository.DBFrom(ctx).
			Table(psimodel.PsiStock{}.TableName()).
			Select("sku_id AS sku_id, SUM(quantity) AS qty").
			Where("sku_id IN ?", skuIDs).
			Group("sku_id").
			Find(&rows).Error; err != nil {
			return nil, err
		}
	}
	stockBySku := make(map[uint]decimal.Decimal, len(rows))
	for _, r := range rows {
		stockBySku[r.SkuID] = r.Qty
	}

	skusByProduct := make(map[uint][]MallSkuDTO, len(products))
	for _, sku := range skus {
		qty := stockBySku[sku.ID]
		skusByProduct[sku.ProductID] = append(skusByProduct[sku.ProductID], MallSkuDTO{
			ID: sku.ID, Spec: sku.Spec, SkuNo: sku.SkuNo,
			Price: sku.Price, ImageURL: sku.ImageURL,
			StockQty: qty, InStock: qty.IsPositive(),
		})
	}

	// 限时特价批查(一次查当前生效活动,按商品取最低活动价)
	promoByProduct := s.promoSvc.ActivePricesByProducts(ctx, productIDs)

	out := make([]MallGoodsDTO, 0, len(products))
	for _, p := range products {
		skuList := skusByProduct[p.ID]
		if skuList == nil {
			skuList = []MallSkuDTO{}
		}
		var qty decimal.Decimal
		var original decimal.Decimal
		for i, sku := range skuList {
			qty = qty.Add(sku.StockQty)
			// 原价 = 最低 SKU 价;无 SKU 商品回落标准价
			if i == 0 || sku.Price.LessThan(original) {
				original = sku.Price
			}
		}
		if len(skuList) == 0 {
			original = p.StandardPrice
		}
		dto := MallGoodsDTO{
			ID: p.ID, Name: p.Name, ProductNo: p.ProductNo, Category: p.Category,
			Unit: p.Unit, StandardPrice: p.StandardPrice, ImageURL: p.ImageURL,
			Description: p.Description, StockQty: qty, InStock: qty.IsPositive(),
			OriginalPrice: original,
			Skus:          skuList,
		}
		if promo, ok := promoByProduct[p.ID]; ok {
			price := promo // 需要局部变量取地址,避免循环变量逃逸歧义
			dto.PromoPrice = &price
		}
		out = append(out, dto)
	}
	return out, nil
}

// CreateOrderItemRequest 下单明细项。
type CreateOrderItemRequest struct {
	ProductID uint `json:"product_id" binding:"required"`
	// 规格SKU ID(0=单规格商品自动取默认规格;多规格商品必须指定)
	SkuID    uint            `json:"sku_id"`
	Quantity decimal.Decimal `json:"quantity" binding:"required"`
}

// CreateOrderRequest 公开下单请求。
type CreateOrderRequest struct {
	Items []CreateOrderItemRequest `json:"items" binding:"required,min=1,max=50,dive"`
	// 地址簿ID(登录买家可选;传了以地址簿收货三件套为准,忽略手填字段)
	AddressID uint `json:"address_id"`
	// 手填收货三件套(匿名必填;登录买家无 address_id 时必填)
	ContactName  string `json:"contact_name" binding:"max=64"`
	ContactPhone string `json:"contact_phone" binding:"max=30"`
	Address      string `json:"address" binding:"max=255"`
	Remark       string `json:"remark" binding:"max=500"`
	// 优惠券码(可选)。仅登录买家可用;匿名传券码直接报错。
	CouponNo string `json:"coupon_no" binding:"max=32"`
}

// CreateOrderResult 下单结果。
type CreateOrderResult struct {
	OrderNo     string          `json:"order_no"`
	TotalAmount decimal.Decimal `json:"total_amount"`
	// 优惠券抵扣金额(无券为 0)
	DiscountAmount decimal.Decimal `json:"discount_amount"`
	Status         int8            `json:"status"`
	// 支付截止时间(超时未支付自动关闭)
	ExpireAt *time.Time `json:"expire_at"`
}

var phoneRegexp = regexp.MustCompile(`^1[3-9]\d{9}$`)

// CreateOrder 公开下单:校验 → 计价(SKU 价 → 限时特价覆盖 → 用券抵扣)→
// 建商城订单(待支付,30 分钟支付截止,价格快照+核销券+轨迹)。
// PSI 销售单在支付成功后由 OrderLifecycleService 生成(P-M1 状态机升级)。
// buyerID=0 表示匿名下单(此时传券码直接报错)。
func (s *MallService) CreateOrder(ctx context.Context, req *CreateOrderRequest, buyerID uint) (*CreateOrderResult, error) {
	req.CouponNo = strings.TrimSpace(req.CouponNo)

	// 收货三件套:登录买家传 address_id 优先取地址簿;否则手填必填
	var contactName, contactPhone, address string
	if req.AddressID > 0 {
		if buyerID == 0 {
			return nil, errors.New("请登录后使用地址簿")
		}
		addrRepo := mallrepo.NewAddressRepo()
		addr, err := addrRepo.GetForUser(ctx, req.AddressID, buyerID)
		if err != nil {
			return nil, err
		}
		contactName = addr.ContactName
		contactPhone = addr.ContactPhone
		address = strings.TrimSpace(addr.Region + " " + addr.Detail)
	} else {
		contactName = strings.TrimSpace(req.ContactName)
		contactPhone = strings.TrimSpace(req.ContactPhone)
		address = strings.TrimSpace(req.Address)
	}
	if contactName == "" || contactPhone == "" || address == "" {
		return nil, errors.New("请填写收货人与地址")
	}
	if !phoneRegexp.MatchString(contactPhone) {
		return nil, errors.New("手机号格式不正确")
	}

	// 商品校验与快照(同商品多规格按 SKU 去重合并)
	type itemKey struct {
		productID, skuID uint
	}
	ids := make([]uint, 0, len(req.Items))
	qtyBySku := make(map[itemKey]decimal.Decimal, len(req.Items))
	productSeen := make(map[uint]bool, len(req.Items))
	for _, it := range req.Items {
		if !it.Quantity.IsPositive() {
			return nil, errors.New("商品数量必须大于 0")
		}
		if it.Quantity.GreaterThan(decimal.NewFromInt(999)) {
			return nil, errors.New("单件商品数量不能超过 999")
		}
		key := itemKey{it.ProductID, it.SkuID}
		if _, dup := qtyBySku[key]; dup {
			return nil, errors.New("订单内商品规格重复")
		}
		qtyBySku[key] = it.Quantity
		if !productSeen[it.ProductID] {
			productSeen[it.ProductID] = true
			ids = append(ids, it.ProductID)
		}
	}
	products, err := s.prodRepo.List(ctx, &repository.QueryOptions{
		Where: map[string]any{"status": crmmodel.ProductStatusOn},
		Conds: []repository.Cond{{Query: "id IN ?", Args: []any{ids}}},
	})
	if err != nil {
		return nil, err
	}
	if len(products) != len(ids) {
		return nil, errors.New("包含已下架或不存在的商品,请刷新后重试")
	}
	prodByID := make(map[uint]*crmmodel.CrmProduct, len(products))
	for i := range products {
		prodByID[products[i].ID] = &products[i]
	}

	// 计价:①每行按 SKU 售价 → ②命中限时特价的商品整行覆盖为活动价(服务端权威)
	promoByProduct := s.promoSvc.ActivePricesByProducts(ctx, ids)
	var totalQty, totalAmt decimal.Decimal
	items := make([]mallmodel.MallOrderItem, 0, len(req.Items))
	for _, it := range req.Items {
		p := prodByID[it.ProductID]
		sku, err := s.skuRepo.ResolveForProduct(ctx, it.ProductID, it.SkuID)
		if err != nil {
			return nil, errors.New("商品「" + p.Name + "」" + err.Error())
		}
		unit := sku.Price
		if promo, ok := promoByProduct[it.ProductID]; ok {
			unit = promo // 限时特价生效,整行覆盖为活动价
		}
		amt := it.Quantity.Mul(unit)
		totalQty = totalQty.Add(it.Quantity)
		totalAmt = totalAmt.Add(amt)
		items = append(items, mallmodel.MallOrderItem{
			ProductID: p.ID, SkuID: sku.ID, ProductName: p.Name, Spec: sku.Spec,
			Quantity: it.Quantity, UnitPrice: unit, Amount: amt,
		})
	}
	if totalAmt.GreaterThan(decimal.NewFromInt(1_000_000)) {
		return nil, errors.New("订单金额超出上限,请联系客服下单")
	}

	// ③优惠券抵扣:登录买家身份才可用券;归属本人/未使用/模板启用/时间窗/满减门槛
	// 逐项校验;抵扣额封顶=应付合计。校验失败返回可读话术,引导用户去掉券码重下。
	var discount decimal.Decimal
	if req.CouponNo != "" {
		if buyerID == 0 {
			return nil, errors.New("请登录后使用优惠券")
		}
		var err error
		discount, err = s.couponSvc.ValidateForOrder(ctx, req.CouponNo, buyerID, totalAmt)
		if err != nil {
			return nil, err
		}
	}
	// 应付 = 合计 - 优惠;订单 TotalAmount 语义为「应付总额(已扣券)」,
	// DiscountAmount 单独记录优惠额(合计 = TotalAmount + DiscountAmount)。
	payAmt := totalAmt.Sub(discount)

	now := time.Now()
	expireAt := now.Add(payExpireMinutes * time.Minute)
	order := &mallmodel.MallOrder{
		OrderNo:        genOrderNo("MO"),
		UserID:         buyerID,
		ContactName:    contactName,
		ContactPhone:   contactPhone,
		Address:        address,
		Remark:         strings.TrimSpace(req.Remark),
		TotalQuantity:  totalQty,
		TotalAmount:    payAmt,
		DiscountAmount: discount,
		CouponNo:       req.CouponNo,
		Status:         mallmodel.OrderStatusPending,
		ExpireAt:       &expireAt,
	}

	err = repository.Transaction(ctx, func(ctx context.Context) error {
		// 散客客户:按手机号在商城域内复用,无则创建公海客户
		customerID, err := s.ensureCustomer(ctx, contactPhone, contactName)
		if err != nil {
			return err
		}
		order.CustomerID = customerID

		if err := s.orderRepo.Create(ctx, order); err != nil {
			return err
		}
		for i := range items {
			items[i].OrderID = order.ID
			if err := s.itemRepo.Create(ctx, &items[i]); err != nil {
				return err
			}
		}
		// 条件核销券(归属本人+未使用才命中);失败回滚整单
		if req.CouponNo != "" {
			ok, err := s.userCouponRepo.Redeem(ctx, req.CouponNo, buyerID, order.OrderNo)
			if err != nil {
				return err
			}
			if !ok {
				return errors.New("优惠券不可用,请去掉券码后重下")
			}
		}
		// 轨迹:下单
		if err := s.trackRepo.Append(ctx, order.OrderNo,
			fmt.Sprintf("订单创建,请在 %d 分钟内支付", payExpireMinutes)); err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &CreateOrderResult{
		OrderNo:        order.OrderNo,
		TotalAmount:    order.TotalAmount,
		DiscountAmount: order.DiscountAmount,
		Status:         order.Status,
		ExpireAt:       order.ExpireAt,
	}, nil
}

// ensureCustomer 商城散客:复用同手机号历史订单的客户,否则创建公海客户(source=MALL)。
func (s *MallService) ensureCustomer(ctx context.Context, phone, name string) (*uint, error) {
	prev, err := s.orderRepo.GetOne(ctx, &repository.QueryOptions{
		Where: map[string]any{"contact_phone": phone},
		Order: []string{"id DESC"},
	})
	if err == nil && prev.CustomerID != nil {
		return prev.CustomerID, nil
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	customer := &crmmodel.CrmCustomer{
		Name:   fmt.Sprintf("商城-%s", name),
		Source: "5", // 字典 CUSTOMER_SOURCE 5=商城(与数字编码体系一致,勿写英文枚举)
		Status: crmmodel.CustomerStatusNormal,
		InPool: crmmodel.InPoolPublic,
	}
	if err := s.custRepo.Create(ctx, customer); err != nil {
		return nil, err
	}
	return &customer.ID, nil
}

// tryGenerateSalesOrder 已迁移至 OrderLifecycleService.ensureSalesOrder
// (P-M1 状态机升级:PSI 销售单改在支付成功后生成)。

// PublicOrderDTO 公开订单查询视图(凭订单号,只暴露最少信息)。
type PublicOrderDTO struct {
	OrderNo        string               `json:"order_no"`
	Status         int8                 `json:"status"`
	StatusLabel    string               `json:"status_label"`
	TotalAmount    decimal.Decimal      `json:"total_amount"`
	DiscountAmount decimal.Decimal      `json:"discount_amount"`
	Items          []PublicOrderItemDTO `json:"items"`
	CreatedAt      string               `json:"created_at"`
}

// PublicOrderItemDTO 公开订单明细。
type PublicOrderItemDTO struct {
	ProductName string          `json:"product_name"`
	Spec        string          `json:"spec"`
	Quantity    decimal.Decimal `json:"quantity"`
	UnitPrice   decimal.Decimal `json:"unit_price"`
	Amount      decimal.Decimal `json:"amount"`
}

// GetByOrderNo 凭订单号查单(公开)。查单路径带查询懒关闭:待支付且已过支付截止的
// 单即时关闭(与超时关单 worker 双保险),游客与买家看到的即时状态保持准确。
func (s *MallService) GetByOrderNo(ctx context.Context, orderNo string) (*PublicOrderDTO, error) {
	s.lifecycle.LazyCloseIfExpired(ctx, orderNo)
	order, err := s.orderRepo.GetOne(ctx, &repository.QueryOptions{
		Where: map[string]any{"order_no": orderNo},
	})
	if err != nil {
		return nil, repository.NotFoundOr(err, "订单不存在")
	}
	items, err := s.itemRepo.ListByOrder(ctx, order.ID)
	if err != nil {
		return nil, err
	}
	dto := &PublicOrderDTO{
		OrderNo:        order.OrderNo,
		Status:         order.Status,
		StatusLabel:    OrderStatusLabel(order.Status),
		TotalAmount:    order.TotalAmount,
		DiscountAmount: order.DiscountAmount,
		Items:          make([]PublicOrderItemDTO, 0, len(items)),
		CreatedAt:      order.CreatedAt.String(),
	}
	for _, it := range items {
		dto.Items = append(dto.Items, PublicOrderItemDTO{
			ProductName: it.ProductName, Spec: it.Spec, Quantity: it.Quantity,
			UnitPrice: it.UnitPrice, Amount: it.Amount,
		})
	}
	return dto, nil
}

// OrderStatusLabel 状态中文。
func OrderStatusLabel(status int8) string {
	switch status {
	case mallmodel.OrderStatusPending:
		return "待支付"
	case mallmodel.OrderStatusPaid:
		return "已支付"
	case mallmodel.OrderStatusShipped:
		return "已发货"
	case mallmodel.OrderStatusFinished:
		return "已完成"
	case mallmodel.OrderStatusCancelled:
		return "已取消"
	case mallmodel.OrderStatusClosed:
		return "已关闭"
	}
	return "未知"
}

// ── 管理(后台) ──

// OrderDetailDTO 管理侧订单详情(含明细与关联信息)。
type OrderDetailDTO struct {
	mallmodel.MallOrder
	StatusLabel  string                    `json:"status_label"`
	Items        []mallmodel.MallOrderItem `json:"items"`
	CustomerName string                    `json:"customer_name"`
	SalesOrderNo string                    `json:"sales_order_no"`
}

// List 管理侧订单分页(status/keyword 筛选)。
func (s *MallService) List(ctx context.Context, page, pageSize int, status *int8, keyword string) ([]mallmodel.MallOrder, int64, error) {
	q := &repository.QueryOptions{
		Order: []string{"id DESC"},
	}
	if status != nil && *status > 0 {
		q.Where = map[string]any{"status": *status}
	}
	if keyword != "" {
		q.Search = map[string]string{
			"order_no":      keyword,
			"contact_name":  keyword,
			"contact_phone": keyword,
		}
	}
	return s.orderRepo.PageList(ctx, page, pageSize, q)
}

// GetByID 管理侧订单详情。
func (s *MallService) GetByID(ctx context.Context, id uint) (*OrderDetailDTO, error) {
	order, err := s.orderRepo.GetByID(ctx, id)
	if err != nil {
		return nil, repository.NotFoundOr(err, "订单不存在")
	}
	items, err := s.itemRepo.ListByOrder(ctx, id)
	if err != nil {
		return nil, err
	}
	dto := &OrderDetailDTO{
		MallOrder:   *order,
		StatusLabel: OrderStatusLabel(order.Status),
		Items:       items,
	}
	if order.CustomerID != nil {
		if c, err := s.custRepo.GetByID(ctx, *order.CustomerID); err == nil {
			dto.CustomerName = c.Name
		}
	}
	if order.PsiOrderID != nil {
		if so, err := s.salesRepo.GetByID(ctx, *order.PsiOrderID); err == nil {
			dto.SalesOrderNo = so.OrderNo
		}
	}
	return dto, nil
}

// UpdateStatus 状态流转(P-M1 收窄:仅支持待支付→已取消;支付/发货/收货各自走
// OrderLifecycleService 专属链路,不允许自由改状态绕过支付/退款联动)。
func (s *MallService) UpdateStatus(ctx context.Context, id uint, status int8) error {
	if status != mallmodel.OrderStatusCancelled {
		return errors.New("仅支持取消操作;收款/发货请在对应操作入口处理")
	}
	lifecycle := NewOrderLifecycleService()
	return lifecycle.AdminCancel(ctx, id, "管理员取消")
}

// GenerateSalesOrder 手动生成 PSI 销售单(支付成功后无默认仓库的订单,后台选仓库补生成)。
func (s *MallService) GenerateSalesOrder(ctx context.Context, id uint, warehouseID uint) (string, error) {
	return NewOrderLifecycleService().GenerateSalesOrder(ctx, id, warehouseID)
}

// RateLimitOK IP 下单限流:每 IP 每分钟 5 单(Redis 固定窗口)。
func (s *MallService) RateLimitOK(ctx context.Context, ip string) bool {
	key := "mall:order:rl:" + ip
	n, err := app.Redis.Incr(ctx, key).Result()
	if err != nil {
		return true // Redis 异常时放行,不影响正常用户
	}
	if n == 1 {
		app.Redis.Expire(ctx, key, time.Minute)
	}
	return n <= 5
}

// number.go 商城订单号:MO + yyyyMMdd + 6 位纳秒尾(对齐 PSI 单号风格,DB 唯一索引兜底)。

func genOrderNo(prefix string) string {
	now := time.Now()
	return fmt.Sprintf("%s%s%06d", prefix, now.Format("20060102"), now.UnixNano()%1000000)
}
