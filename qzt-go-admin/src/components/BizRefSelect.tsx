import { useEffect, useRef, useState } from 'react'
import { InputNumber, Select } from 'antd'
import { formatMoney } from '../utils/format'
import { listContracts, listAllPaymentRecords } from '../services/crm'
import { listPurchaseOrders, listSalesOrders } from '../services/psi'
import { listExpenses, listLoans } from '../services/oa'

/** 财务「业务类型+业务 ID」统一枚举(与后端 bizref.go 白名单一致) */
export const BIZ_TYPE_OPTIONS = [
  { label: '合同', value: 'CONTRACT' },
  { label: '回款记录', value: 'CONTRACT_PAYMENT' },
  { label: '销售单', value: 'SALES_ORDER' },
  { label: '采购单', value: 'PURCHASE_ORDER' },
  { label: '报销单', value: 'EXPENSE' },
  { label: '借款单', value: 'LOAN' },
  { label: '其他', value: 'OTHER' },
]

export const bizTypeLabel = (v?: string | null) =>
  BIZ_TYPE_OPTIONS.find((o) => o.value === v)?.label ?? (v ? v : '-')

/** 业务单据下拉通用项 */
interface IdOption {
  label: string
  value: number
}

/** 各业务类型的单据下拉数据源(懒加载前 100 条,展示单号/摘要+金额) */
const FETCHERS: Record<string, () => Promise<IdOption[]>> = {
  CONTRACT: () =>
    listContracts({ page: 1, page_size: 100 }).then((res) =>
      (res.list ?? []).map((c) => ({
        value: c.id,
        label: `${c.contract_no || `#${c.id}`} ${c.name} ${formatMoney(c.total_amount)}`,
      })),
    ),
  CONTRACT_PAYMENT: () =>
    listAllPaymentRecords({ page: 1, page_size: 100 }).then((res) =>
      (res.list ?? []).map((r) => ({
        value: r.id,
        label: `${r.contract_no || `#${r.contract_id}`} ${r.received_date ?? ''} ${formatMoney(r.amount)}`,
      })),
    ),
  SALES_ORDER: () =>
    listSalesOrders({ page: 1, page_size: 100 }).then((res) =>
      (res.list ?? []).map((o) => ({
        value: o.id,
        label: `${o.order_no || `#${o.id}`} ${formatMoney(o.total_amount)}`,
      })),
    ),
  PURCHASE_ORDER: () =>
    listPurchaseOrders({ page: 1, page_size: 100 }).then((res) =>
      (res.list ?? []).map((o) => ({
        value: o.id,
        label: `${o.order_no || `#${o.id}`} ${formatMoney(o.total_amount)}`,
      })),
    ),
  EXPENSE: () =>
    listExpenses({ page: 1, page_size: 100 } as never).then((res) =>
      ((res as { list?: { id: number; expense_no: string; title: string; amount: string }[] }).list ?? []).map((e) => ({
        value: e.id,
        label: `${e.expense_no || `#${e.id}`} ${e.title} ${formatMoney(e.amount)}`,
      })),
    ),
  LOAN: () =>
    listLoans({ page: 1, page_size: 100 } as never).then((res) =>
      ((res as { list?: { id: number; loan_no: string; title: string; amount: string }[] }).list ?? []).map((l) => ({
        value: l.id,
        label: `${l.loan_no || `#${l.id}`} ${l.title} ${formatMoney(l.amount)}`,
      })),
    ),
}

/** 业务类型下拉 */
export function BizTypeSelect({
  value,
  onChange,
  allowClear = true,
}: {
  value?: string
  onChange?: (v?: string) => void
  allowClear?: boolean
}) {
  return (
    <Select
      value={value || undefined}
      onChange={(v) => onChange?.(v)}
      options={BIZ_TYPE_OPTIONS}
      placeholder="业务类型"
      allowClear={allowClear}
      style={{ width: '100%' }}
    />
  )
}

/**
 * 业务单据下拉:按业务类型懒加载对应列表端点;
 * OTHER 退化为数字手填(自由填报,后端不校验存在性)。
 */
export function BizIdSelect({
  bizType,
  value,
  onChange,
}: {
  bizType?: string
  value?: number
  onChange?: (v?: number) => void
}) {
  const [options, setOptions] = useState<IdOption[]>([])
  const [loading, setLoading] = useState(false)
  /** 类型实际变化才清值(避免编辑回显被首挂载误清) */
  const prevType = useRef(bizType)

  useEffect(() => {
    if (prevType.current !== bizType) {
      prevType.current = bizType
      onChange?.(undefined)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bizType])

  useEffect(() => {
    if (!bizType || bizType === 'OTHER') {
      setOptions([])
      return
    }
    const fetcher = FETCHERS[bizType]
    if (!fetcher) return
    setLoading(true)
    fetcher()
      .then(setOptions)
      .catch(() => setOptions([]))
      .finally(() => setLoading(false))
  }, [bizType])

  if (bizType === 'OTHER') {
    return (
      <InputNumber
        min={0}
        precision={0}
        value={value}
        onChange={(v) => onChange?.(v == null ? undefined : Number(v))}
        placeholder="业务 ID(自由填报)"
        style={{ width: '100%' }}
      />
    )
  }
  return (
    <Select
      showSearch
      optionFilterProp="label"
      value={value}
      onChange={(v) => onChange?.(v)}
      options={options}
      loading={loading}
      disabled={!bizType}
      placeholder={bizType ? '选择业务单据' : '先选业务类型'}
      allowClear
      style={{ width: '100%' }}
    />
  )
}
