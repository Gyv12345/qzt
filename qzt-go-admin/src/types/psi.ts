// PSI 进销存模块 API 契约类型,与 qzt-go-server swagger 定义保持一致
// 注意:数量/金额字段后端以字符串(decimal)返回
import type { CrmFieldValue } from './crm'

/** 供应商 */
export interface PsiSupplier {
  id: number
  name: string
  supplier_no: string
  contact_person: string
  phone: string
  email: string
  address: string
  bank_name: string
  bank_account: string
  /** 1 启用 0 停用 */
  status: number
  remark: string
  /** 自定义字段值(field_id -> value),详情时返回 */
  fields?: Record<string, string>
  created_at: string
  updated_at: string
}

/** 创建/更新供应商请求 */
export interface PsiSupplierPayload {
  name: string
  supplier_no?: string
  contact_person?: string
  phone?: string
  email?: string
  address?: string
  bank_name?: string
  bank_account?: string
  status?: number
  remark?: string
  /** 自定义字段值 */
  fields?: CrmFieldValue[]
}

/** 仓库 */
export interface PsiWarehouse {
  id: number
  code: string
  name: string
  address: string
  manager_id: number | null
  phone: string
  sort: number
  /** 1 启用 0 停用 */
  status: number
  /** 1 默认仓库 */
  is_default: number
  remark: string
  created_at: string
  updated_at: string
}

/** 创建/更新仓库请求 */
export interface PsiWarehousePayload {
  code: string
  name: string
  address?: string
  manager_id?: number
  phone?: string
  sort?: number
  status?: number
  is_default?: number
  remark?: string
}

/** 单据明细行(请求)。sku_id 不传时后端解析商品默认规格(多规格商品必传) */
export interface PsiOrderItemPayload {
  product_id: number
  sku_id?: number
  quantity: number
  unit_price?: number
  unit_cost?: number
  remark?: string
}

/** 采购单 */
export interface PsiPurchaseOrder {
  id: number
  order_no: string
  supplier_id: number
  warehouse_id: number
  order_date: string
  expected_date: string | null
  total_quantity: string
  total_amount: string
  discount_amount: string
  /** 1 正常 */
  status: number
  /** NONE / PENDING / APPROVED / REJECTED */
  approval_status: string
  operator_id: number
  remark: string
  /** 自定义字段值(field_id -> value),详情时返回 */
  fields?: Record<string, string>
  created_at: string
  updated_at: string
  /** 详情时返回 */
  items?: PsiPurchaseOrderItem[]
}

/** 采购单明细 */
export interface PsiPurchaseOrderItem {
  id: number
  order_id: number
  product_id: number
  sku_id?: number
  /** 规格描述(后端回填,空 = 默认规格) */
  sku_spec?: string
  quantity: string
  received_quantity: string
  unit_price: string
  amount: string
  remark: string
  created_at: string
  updated_at: string
}

/** 创建采购单请求 */
export interface PsiPurchaseOrderPayload {
  supplier_id: number
  warehouse_id: number
  order_date?: string
  expected_date?: string
  discount_amount?: number
  remark?: string
  /** 自定义字段值 */
  fields?: CrmFieldValue[]
  items: PsiOrderItemPayload[]
}

/** 销售单 */
export interface PsiSalesOrder {
  id: number
  order_no: string
  customer_id: number
  /** 关联 CRM 合同 */
  contract_id?: number | null
  warehouse_id: number
  order_date: string
  total_quantity: string
  total_amount: string
  discount_amount: string
  status: number
  approval_status: string
  operator_id: number
  remark: string
  /** 自定义字段值(field_id -> value),详情时返回 */
  fields?: Record<string, string>
  created_at: string
  updated_at: string
  items?: PsiSalesOrderItem[]
}

/** 销售单明细 */
export interface PsiSalesOrderItem {
  id: number
  order_id: number
  product_id: number
  sku_id?: number
  /** 规格描述(后端回填,空 = 默认规格) */
  sku_spec?: string
  quantity: string
  /** 已出库数量(后端字段为 delivered_quantity) */
  delivered_quantity?: string
  unit_price: string
  amount: string
  remark: string
  created_at: string
  updated_at: string
}

/** 创建销售单请求 */
export interface PsiSalesOrderPayload {
  customer_id: number
  /** 关联 CRM 合同(合同转销售单带入) */
  contract_id?: number
  warehouse_id: number
  order_date?: string
  discount_amount?: number
  remark?: string
  /** 自定义字段值 */
  fields?: CrmFieldValue[]
  items: PsiOrderItemPayload[]
}

/** 退货单(采购退货/销售退货共用结构) */
export interface PsiReturnOrder {
  id: number
  order_no?: string
  return_no?: string
  supplier_id?: number
  customer_id?: number
  warehouse_id: number
  order_date: string
  total_quantity: string
  total_amount: string
  status: number
  operator_id: number
  remark: string
  created_at: string
  updated_at: string
  items?: PsiReturnOrderItem[]
}

/** 退货单明细 */
export interface PsiReturnOrderItem {
  id: number
  order_id: number
  product_id: number
  sku_id?: number
  /** 规格描述(后端回填,空 = 默认规格) */
  sku_spec?: string
  quantity: string
  unit_price?: string
  amount?: string
  remark: string
  created_at: string
  updated_at: string
}

/** 其他入库单/出库单 */
export interface PsiStockOrder {
  id: number
  order_no: string
  /** 入库:INIT/PROFIT/GIFT/OTHER;出库:LOSS/SCRAP/USE/OTHER */
  biz_type: string
  warehouse_id: number
  order_date: string
  total_quantity: string
  status: number
  operator_id: number
  remark: string
  created_at: string
  updated_at: string
  items?: PsiStockOrderItem[]
}

/** 其他出入库单明细 */
export interface PsiStockOrderItem {
  id: number
  order_id: number
  product_id: number
  sku_id?: number
  /** 规格描述(后端回填,空 = 默认规格) */
  sku_spec?: string
  quantity: string
  unit_cost?: string
  remark: string
  created_at: string
  updated_at: string
}

/** 创建其他入库单请求 */
export interface PsiStockInPayload {
  warehouse_id: number
  biz_type: string
  order_date?: string
  remark?: string
  items: PsiOrderItemPayload[]
}

/** 创建其他出库单请求 */
export interface PsiStockOutPayload {
  warehouse_id: number
  biz_type: string
  order_date?: string
  remark?: string
  items: PsiOrderItemPayload[]
}

/** 库存结余(按 规格SKU+仓库 维度) */
export interface PsiStock {
  id: number
  product_id: number
  sku_id: number
  /** 规格描述(后端回填,空 = 默认规格) */
  sku_spec: string
  warehouse_id: number
  /** 仓库名称(后端回填,含停用仓库) */
  warehouse_name?: string
  quantity: string
  safety_stock: string
  product_name: string
  product_no: string
  unit: string
  category: string
  created_at: string
  updated_at: string
}

/** 库存收发明细 */
export interface PsiStockMovement {
  id: number
  /** PURCHASE_IN / SALE_OUT / RETURN_IN / RETURN_OUT / OTHER_IN / OTHER_OUT 等 */
  biz_type: string
  biz_order_type: string
  biz_order_id: number
  biz_order_no: string
  product_id: number
  /** 商品名称(后端回填) */
  product_name: string
  sku_id: number
  /** 规格描述(后端回填,空 = 默认规格) */
  sku_spec: string
  warehouse_id: number
  /** 仓库名称(后端回填,含停用仓库) */
  warehouse_name?: string
  in_qty: string
  out_qty: string
  balance_after: string
  unit_cost: string
  operator_id: number
  remark: string
  created_at: string
  updated_at: string
}

/** 采购汇总数据点 */
export interface PsiPurchaseSummaryItem {
  date: string
  count: number
  amount: string
}

/** 商品销量排行(后端文档未定义,字段按常规推断,均为可选) */
export interface PsiSalesRankItem {
  product_id?: number
  product_name?: string
  product_no?: string
  quantity?: string
  amount?: string
}

// ---------- 固定资产 ----------

export interface PsiAsset {
  id: number
  asset_no: string
  name: string
  category: string
  spec: string
  serial_no: string
  warehouse_id: number | null
  dept_id: number | null
  owner_id: number | null
  purchase_date: string | null
  purchase_price: string
  depreciation: string
  net_value: string
  useful_life: number
  status: number
  location: string
  remark: string
  created_at: string
  updated_at: string
}

export const ASSET_STATUS: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '使用中', textKey: 'asset.status.inUse', color: 'success' },
  2: { text: '闲置', textKey: 'asset.status.idle', color: 'default' },
  3: { text: '维修中', textKey: 'asset.status.repairing', color: 'warning' },
  4: { text: '已报废', textKey: 'asset.status.scrapped', color: 'error' },
  5: { text: '丢失', textKey: 'asset.status.lost', color: 'error' },
}

export const ASSET_CATEGORY: Record<string, string> = {
  电脑: '电脑', 设备: '设备', 家具: '家具', 车辆: '车辆', 其他: '其他',
}

// ── 资产盘点/折旧(P33) ──

/** 资产盘点单状态 */
export const ASSET_STOCKTAKE_STATUS: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '进行中', textKey: 'assetStocktake.status.ongoing', color: 'processing' },
  2: { text: '已完成', textKey: 'assetStocktake.status.finished', color: 'success' },
}

/** 盘点范围类型 */
export const ASSET_STOCKTAKE_SCOPES: Record<string, string> = {
  all: '全部资产',
  category: '按分类',
  dept: '按部门',
}

/** 盘点结果(1在库 2缺失 3损坏) */
export const ASSET_CHECK_RESULT: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '在库', textKey: 'assetStocktake.result.inStock', color: 'success' },
  2: { text: '缺失', textKey: 'assetStocktake.result.missing', color: 'error' },
  3: { text: '损坏', textKey: 'assetStocktake.result.damaged', color: 'warning' },
}

/** 资产盘点单 */
export interface PsiAssetStocktake {
  id: number
  stocktake_no: string
  /** all 全部 / category 按分类 / dept 按部门 */
  scope_type: 'all' | 'category' | 'dept'
  /** 范围值:分类名或部门ID */
  scope_value: string | null
  /** 1进行中 2已完成 */
  status: number
  total_count: number
  checked_count: number
  stocktake_by: number | null
  /** 盘点(发起)时间 */
  stocktake_at: string
  finished_at: string
  remark: string
  created_at: string
  updated_at: string
}

/** 资产盘点明细 */
export interface PsiAssetStocktakeItem {
  id: number
  stocktake_id: number
  asset_id: number
  asset_no: string
  asset_name: string
  /** 盘点时资产状态(1使用 2闲置 3维修 4报废 5丢失) */
  expected_status: number
  /** 盘点结果 null=未盘 */
  result_status: number | null
  result_remark: string
  checked_by: number | null
  checked_at: string
}

/** 资产盘点详情(含明细) */
export interface PsiAssetStocktakeDetail extends PsiAssetStocktake {
  items: PsiAssetStocktakeItem[]
}

/** 完成盘点返回的差异统计 */
export interface PsiAssetStocktakeSummary {
  total: number
  in_stock: number
  missing: number
  damaged: number
}

/** 资产折旧计提结果 */
export interface PsiDepreciateRunResult {
  count: number
  total_amount: string
}

/** 资产折旧日志 */
export interface PsiDepreciationLog {
  id: number
  asset_id: number
  /** 计提期间,如 2026-11 */
  period: string
  /** 本期计提 */
  amount: string
  /** 期初累计折旧 */
  before_depreciation: string
  /** 期末累计折旧 */
  after_depreciation: string
  created_at: string
}

// ── 库存盘点/调拨(P15) ──

/** 盘点单状态 */
export const STOCKTAKE_STATUS: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '盘点中', textKey: 'stocktake.status.counting', color: 'processing' },
  2: { text: '已确认', textKey: 'stocktake.status.confirmed', color: 'success' },
  3: { text: '已作废', textKey: 'stocktake.status.cancelled', color: 'default' },
}

/** 盘点单 */
export interface PsiStocktake {
  id: number
  stocktake_no: string
  warehouse_id: number
  /** 1盘点中 2已确认 3已作废 */
  status: number
  take_date: string
  operator_id: number | null
  confirm_time: string
  remark: string
  created_at: string
  updated_at: string
  /** 后端回填仓库名 */
  warehouse_name?: string
}

/** 盘点明细 */
export interface PsiStocktakeItem {
  id: number
  stocktake_id: number
  product_id: number
  sku_id: number
  sku_spec?: string
  /** 账面数量(发起时快照) */
  expected_qty: string
  /** 实盘数量(未盘 null) */
  actual_qty: string | null
  /** 差异数量(actual-expected) */
  diff_qty: string
  remark: string
}

/** 盘点单详情(含明细) */
export interface PsiStocktakeDetail extends PsiStocktake {
  items: PsiStocktakeItem[] | null
}

/** 录实盘请求 */
export interface PsiStocktakeActualPayload {
  items: { item_id: number; actual_qty: number }[]
}

/** 调拨单状态 */
export const STOCK_TRANSFER_STATUS: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '在途', textKey: 'transfer.status.inTransit', color: 'processing' },
  2: { text: '完成', textKey: 'transfer.status.completed', color: 'success' },
  3: { text: '已作废', textKey: 'transfer.status.cancelled', color: 'default' },
}

/** 调拨单 */
export interface PsiStockTransfer {
  id: number
  transfer_no: string
  from_warehouse_id: number
  to_warehouse_id: number
  /** 1在途 2完成 3已作废 */
  status: number
  transfer_date: string
  operator_id: number | null
  execute_time: string
  remark: string
  created_at: string
  updated_at: string
  /** 后端回填仓库名 */
  from_warehouse_name?: string
  to_warehouse_name?: string
}

/** 调拨明细 */
export interface PsiStockTransferItem {
  id: number
  transfer_id: number
  product_id: number
  sku_id: number
  sku_spec?: string
  quantity: string
  remark: string
}

/** 调拨单详情(含明细) */
export interface PsiStockTransferDetail extends PsiStockTransfer {
  items: PsiStockTransferItem[] | null
}

/** 创建调拨单请求 */
export interface PsiStockTransferPayload {
  from_warehouse_id: number
  to_warehouse_id: number
  order_date?: string
  remark?: string
  items: PsiOrderItemPayload[]
}
