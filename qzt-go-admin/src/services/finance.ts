import request from '../utils/request'
import type {
  BalanceSheet,
  CreateAccountPayload,
  CreateInvoicePayload,
  CreateVoucherPayload,
  FinAccount,
  FinInvoice,
  FinReceivable,
  FinVoucher,
  IncomeStatement,
  InvoiceOcrResult,
} from '../types/finance'
import type { PageParams, PageResult } from '../types'

/** 财务分页结构(只有 list+total,与 PSI/CRM 一致) */
export interface FinancePageResult<T> {
  list: T[]
  total: number
}

// ---------- 会计科目(返回数组,非分页) ----------

export interface AccountQuery {
  /** 科目类型 ASSET/LIABILITY/EQUITY/INCOME/EXPENSE */
  type?: string
}

export const listAccounts = (params?: AccountQuery) =>
  request.get<unknown, FinAccount[]>('/finance/accounts', { params })

export const createAccount = (data: CreateAccountPayload) => request.post('/finance/accounts', data)

/** 删除科目(软删;被凭证引用/有子科目/种子科目会被后端拒绝) */
export const deleteAccount = (id: number) => request.delete(`/finance/accounts/${id}`)

// ---------- 记账凭证(分页) ----------

export interface VoucherQuery extends PageParams {
  /** DRAFT/CONFIRMED */
  status?: string
  account_id?: number
  start_date?: string
  end_date?: string
}

export const listVouchers = (params?: VoucherQuery) =>
  request.get<unknown, FinancePageResult<FinVoucher>>('/finance/vouchers', { params })

export const createVoucher = (data: CreateVoucherPayload) => request.post('/finance/vouchers', data)

/** 确认凭证(草稿 → 已确认),无请求体 */
export const confirmVoucher = (id: number) => request.put(`/finance/vouchers/${id}/confirm`)

// ---------- 发票管理(分页) ----------

export interface InvoiceQuery extends PageParams {
  /** RECEIVED/ISSUED */
  direction?: string
  start_date?: string
  end_date?: string
}

export const listInvoices = (params?: InvoiceQuery) =>
  request.get<unknown, FinancePageResult<FinInvoice>>('/finance/invoices', { params })

export const createInvoice = (data: CreateInvoicePayload) => request.post('/finance/invoices', data)

/**
 * 发票图片 OCR 识别(multipart,字段 file;jpg/png/webp,≤10MB)。
 * 每用户每日 50 次限额,超限时后端报错文案由拦截器透传弹出。
 */
export const ocrInvoice = (file: File) => {
  const formData = new FormData()
  formData.append('file', file)
  return request.post<unknown, InvoiceOcrResult>('/finance/invoices/ocr', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  })
}

// ---------- 财务报表(单对象) ----------

export const getIncomeStatement = (params: { start_date: string; end_date: string }) =>
  request.get<unknown, IncomeStatement>('/finance/reports/income-statement', { params })

export const getBalanceSheet = (params: { end_date: string }) =>
  request.get<unknown, BalanceSheet>('/finance/reports/balance-sheet', { params })

// ---------- 应收应付 ----------

export interface ReceivableQuery extends PageParams {
  direction?: string
  party_type?: string
  party_id?: number
  status?: number
  biz_type?: string
  keyword?: string
}

export const listReceivables = (params: ReceivableQuery) =>
  request.get<unknown, PageResult<FinReceivable>>('/finance/receivables', { params })

export const getReceivable = (id: number) =>
  request.get<unknown, FinReceivable>(`/finance/receivables/${id}`)

export const createReceivable = (data: {
  direction: string
  party_name: string
  occur_date: string
  original_amount: string
  party_type?: string
  party_id?: number
  due_date?: string
  biz_type?: string
  biz_id?: number
  remark?: string
}) => request.post<unknown, FinReceivable>('/finance/receivables', data)

export const settleReceivable = (id: number, amount: string, remark?: string) =>
  request.post<unknown, FinReceivable>(`/finance/receivables/${id}/settle`, { amount, remark })
