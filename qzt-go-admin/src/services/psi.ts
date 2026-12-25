import request from '../utils/request'
import type {
  PsiAsset,
  PsiAssetStocktake,
  PsiAssetStocktakeDetail,
  PsiAssetStocktakeSummary,
  PsiDepreciateRunResult,
  PsiDepreciationLog,
  PsiPurchaseOrder,
  PsiPurchaseOrderPayload,
  PsiPurchaseSummaryItem,
  PsiReturnOrder,
  PsiSalesOrder,
  PsiSalesOrderPayload,
  PsiSalesRankItem,
  PsiStock,
  PsiStockInPayload,
  PsiStockMovement,
  PsiStockOrder,
  PsiStockOutPayload,
  PsiStocktake,
  PsiStocktakeActualPayload,
  PsiStocktakeDetail,
  PsiStockTransfer,
  PsiStockTransferDetail,
  PsiStockTransferPayload,
  PsiSupplier,
  PsiSupplierPayload,
  PsiWarehouse,
  PsiWarehousePayload,
} from '../types/psi'
import type { PageParams } from '../types'

/** PSI 分页结构(只有 list+total) */
export interface PsiPageResult<T> {
  list: T[]
  total: number
}

// ---------- 供应商 ----------

export interface SupplierQuery extends PageParams {
  keyword?: string
  status?: number
}

export const listSuppliers = (params?: SupplierQuery) =>
  request.get<unknown, PsiPageResult<PsiSupplier>>('/psi/suppliers', { params })

/** 启用供应商(下拉用) */
export const listEnabledSuppliers = () =>
  request.get<unknown, PsiSupplier[]>('/psi/suppliers/enabled')

export const getSupplier = (id: number) =>
  request.get<unknown, PsiSupplier>(`/psi/suppliers/${id}`)

export const createSupplier = (data: PsiSupplierPayload) => request.post('/psi/suppliers', data)

export const updateSupplier = (id: number, data: PsiSupplierPayload) =>
  request.put(`/psi/suppliers/${id}`, data)

export const deleteSupplier = (id: number) => request.delete(`/psi/suppliers/${id}`)

// ---------- 仓库 ----------

export interface WarehouseQuery extends PageParams {
  keyword?: string
  status?: number
}

export const listWarehouses = (params?: WarehouseQuery) =>
  request.get<unknown, PsiPageResult<PsiWarehouse>>('/psi/warehouses', { params })

/** 启用仓库(下拉用) */
export const listEnabledWarehouses = () =>
  request.get<unknown, PsiWarehouse[]>('/psi/warehouses/enabled')

export const createWarehouse = (data: PsiWarehousePayload) => request.post('/psi/warehouses', data)

export const updateWarehouse = (id: number, data: PsiWarehousePayload) =>
  request.put(`/psi/warehouses/${id}`, data)

export const deleteWarehouse = (id: number) => request.delete(`/psi/warehouses/${id}`)

// ---------- 采购单 ----------

export interface PurchaseOrderQuery extends PageParams {
  keyword?: string
  supplier_id?: number
  status?: number
  approval_status?: string
}

export const listPurchaseOrders = (params?: PurchaseOrderQuery) =>
  request.get<unknown, PsiPageResult<PsiPurchaseOrder>>('/psi/purchase-orders', { params })

export const getPurchaseOrder = (id: number) =>
  request.get<unknown, PsiPurchaseOrder>(`/psi/purchase-orders/${id}`)

export const createPurchaseOrder = (data: PsiPurchaseOrderPayload) =>
  request.post('/psi/purchase-orders', data)

export const updatePurchaseOrder = (id: number, data: PsiPurchaseOrderPayload) =>
  request.put(`/psi/purchase-orders/${id}`, data)

export const deletePurchaseOrder = (id: number) => request.delete(`/psi/purchase-orders/${id}`)

/** 执行采购入库(无请求体) */
export const stockInPurchaseOrder = (id: number) =>
  request.post(`/psi/purchase-orders/${id}/stock-in`)

// ---------- 采购退货 ----------

export interface PurchaseReturnQuery extends PageParams {
  keyword?: string
  supplier_id?: number
  status?: number
}

export const listPurchaseReturns = (params?: PurchaseReturnQuery) =>
  request.get<unknown, PsiPageResult<PsiReturnOrder>>('/psi/purchase-returns', { params })

export const getPurchaseReturn = (id: number) =>
  request.get<unknown, PsiReturnOrder>(`/psi/purchase-returns/${id}`)

export const createPurchaseReturn = (data: PsiPurchaseOrderPayload) =>
  request.post('/psi/purchase-returns', data)

/** 执行采购退货出库(无请求体) */
export const stockOutPurchaseReturn = (id: number) =>
  request.post(`/psi/purchase-returns/${id}/stock-out`)

// ---------- 销售单 ----------

export interface SalesOrderQuery extends PageParams {
  keyword?: string
  customer_id?: number
  contract_id?: number
  status?: number
  approval_status?: string
}

export const listSalesOrders = (params?: SalesOrderQuery) =>
  request.get<unknown, PsiPageResult<PsiSalesOrder>>('/psi/sales-orders', { params })

export const getSalesOrder = (id: number) =>
  request.get<unknown, PsiSalesOrder>(`/psi/sales-orders/${id}`)

export const createSalesOrder = (data: PsiSalesOrderPayload) =>
  request.post('/psi/sales-orders', data)

export const updateSalesOrder = (id: number, data: PsiSalesOrderPayload) =>
  request.put(`/psi/sales-orders/${id}`, data)

export const deleteSalesOrder = (id: number) => request.delete(`/psi/sales-orders/${id}`)

/** 执行销售出库(无请求体) */
export const stockOutSalesOrder = (id: number) =>
  request.post(`/psi/sales-orders/${id}/stock-out`)

// ---------- 销售退货 ----------

export interface SalesReturnQuery extends PageParams {
  keyword?: string
  customer_id?: number
  status?: number
}

export const listSalesReturns = (params?: SalesReturnQuery) =>
  request.get<unknown, PsiPageResult<PsiReturnOrder>>('/psi/sales-returns', { params })

export const getSalesReturn = (id: number) =>
  request.get<unknown, PsiReturnOrder>(`/psi/sales-returns/${id}`)

export const createSalesReturn = (data: PsiSalesOrderPayload) =>
  request.post('/psi/sales-returns', data)

/** 执行销售退货入库(无请求体) */
export const stockInSalesReturn = (id: number) =>
  request.post(`/psi/sales-returns/${id}/stock-in`)

// ---------- 其他出入库 ----------

export interface StockOrderQuery extends PageParams {
  warehouse_id?: number
  biz_type?: string
}

export const listStockInOrders = (params?: StockOrderQuery) =>
  request.get<unknown, PsiPageResult<PsiStockOrder>>('/psi/stock-in-orders', { params })

export const getStockInOrder = (id: number) =>
  request.get<unknown, PsiStockOrder>(`/psi/stock-in-orders/${id}`)

export const createStockInOrder = (data: PsiStockInPayload) =>
  request.post('/psi/stock-in-orders', data)

export const listStockOutOrders = (params?: StockOrderQuery) =>
  request.get<unknown, PsiPageResult<PsiStockOrder>>('/psi/stock-out-orders', { params })

export const getStockOutOrder = (id: number) =>
  request.get<unknown, PsiStockOrder>(`/psi/stock-out-orders/${id}`)

export const createStockOutOrder = (data: PsiStockOutPayload) =>
  request.post('/psi/stock-out-orders', data)

// ---------- 库存 ----------

export interface StockQuery extends PageParams {
  warehouse_id?: number
  keyword?: string
  /** 只看低库存 */
  low_stock?: boolean
}

export const listStock = (params?: StockQuery) =>
  request.get<unknown, PsiPageResult<PsiStock>>('/psi/stock', { params })

export interface MovementQuery extends PageParams {
  warehouse_id?: number
  product_id?: number
  biz_type?: string
}

export const listStockMovements = (params?: MovementQuery) =>
  request.get<unknown, PsiPageResult<PsiStockMovement>>('/psi/stock/movements', { params })

// ---------- 报表 ----------

export const getPurchaseSummary = (params?: { start_date?: string; end_date?: string }) =>
  request.get<unknown, PsiPurchaseSummaryItem[]>('/psi/reports/purchase-summary', { params })

export const getSalesRanking = (params?: {
  warehouse_id?: number
  start_date?: string
  end_date?: string
  limit?: number
}) => request.get<unknown, PsiSalesRankItem[]>('/psi/reports/sales-ranking', { params })

// ---------- 固定资产 ----------

export interface AssetQuery extends PageParams {
  keyword?: string
  category?: string
  status?: number
  owner_id?: number
  dept_id?: number
}

export const listAssets = (params: AssetQuery) =>
  request.get<unknown, PsiPageResult<PsiAsset>>('/psi/assets', { params })

export const createAsset = (data: {
  name: string
  category?: string
  spec?: string
  serial_no?: string
  dept_id?: number
  owner_id?: number
  purchase_date?: string
  purchase_price?: string
  useful_life?: number
  location?: string
  remark?: string
}) => request.post('/psi/assets', data)

export const updateAsset = (id: number, data: Partial<Parameters<typeof createAsset>[0]> & {
  depreciation?: string
  net_value?: string
  status?: number
}) => request.put(`/psi/assets/${id}`, data)

export const deleteAsset = (id: number) => request.delete(`/psi/assets/${id}`)

// ---------- 库存盘点/调拨(P15) ----------

export const listStocktakeOrders = (params?: PageParams & { warehouse_id?: number; status?: number }) =>
  request.get<unknown, PsiPageResult<PsiStocktake>>('/psi/stocktake-orders', { params })

export const getStocktakeOrder = (id: number) =>
  request.get<unknown, PsiStocktakeDetail>(`/psi/stocktake-orders/${id}`)

export const createStocktakeOrder = (data: { warehouse_id: number; remark?: string }) =>
  request.post('/psi/stocktake-orders', data)

export const updateStocktakeActual = (id: number, data: PsiStocktakeActualPayload) =>
  request.put(`/psi/stocktake-orders/${id}`, data)

export const confirmStocktakeOrder = (id: number) =>
  request.post(`/psi/stocktake-orders/${id}/confirm`)

export const cancelStocktakeOrder = (id: number) =>
  request.put(`/psi/stocktake-orders/${id}/cancel`)

export const deleteStocktakeOrder = (id: number) =>
  request.delete(`/psi/stocktake-orders/${id}`)

export const listStockTransferOrders = (params?: PageParams & { from_warehouse_id?: number; to_warehouse_id?: number; status?: number }) =>
  request.get<unknown, PsiPageResult<PsiStockTransfer>>('/psi/stock-transfer-orders', { params })

export const getStockTransferOrder = (id: number) =>
  request.get<unknown, PsiStockTransferDetail>(`/psi/stock-transfer-orders/${id}`)

export const createStockTransferOrder = (data: PsiStockTransferPayload) =>
  request.post('/psi/stock-transfer-orders', data)

export const executeStockTransferOrder = (id: number) =>
  request.post(`/psi/stock-transfer-orders/${id}/execute`)

export const cancelStockTransferOrder = (id: number) =>
  request.put(`/psi/stock-transfer-orders/${id}/cancel`)

export const deleteStockTransferOrder = (id: number) =>
  request.delete(`/psi/stock-transfer-orders/${id}`)

// ---------- 资产盘点(P33) ----------

export interface AssetStocktakeCreatePayload {
  /** all 全部 / category 按分类 / dept 按部门 */
  scope_type: 'all' | 'category' | 'dept'
  /** 范围值:按分类传分类名,按部门传部门ID(其余可省) */
  scope_value?: string | number
  remark?: string
}

export const createAssetStocktake = (data: AssetStocktakeCreatePayload) =>
  request.post('/psi/assets/stocktakes', data)

export const listAssetStocktakes = (params?: PageParams) =>
  request.get<unknown, PsiPageResult<PsiAssetStocktake>>('/psi/assets/stocktakes', { params })

export const getAssetStocktake = (id: number) =>
  request.get<unknown, PsiAssetStocktakeDetail>(`/psi/assets/stocktakes/${id}`)

/** 填报单条明细(结果 + 备注) */
export const updateAssetStocktakeItem = (
  stocktakeId: number,
  itemId: number,
  data: { result_status: 1 | 2 | 3; result_remark?: string },
) => request.put(`/psi/assets/stocktakes/${stocktakeId}/items/${itemId}`, data)

/** 完成盘点(需全部盘点完成,返回差异统计) */
export const finishAssetStocktake = (id: number) =>
  request.post<unknown, PsiAssetStocktakeSummary>(`/psi/assets/stocktakes/${id}/finish`)

// ---------- 资产折旧(P33) ----------

/** 手动计提折旧(直线法,按当前月;重复执行幂等跳过) */
export const runAssetDepreciation = (period?: string) =>
  request.post<unknown, PsiDepreciateRunResult>('/psi/assets/depreciate/run', period ? { period } : {})

/** 某资产的折旧日志 */
export const listAssetDepreciationLogs = (assetId: number) =>
  request.get<unknown, PsiDepreciationLog[]>(`/psi/assets/${assetId}/depreciation-logs`)
