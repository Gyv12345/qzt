import { useEffect, useMemo, useState } from 'react'
import { App, Alert, DatePicker, Form, Input, Modal, Select, Space, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import dayjs, { type Dayjs } from 'dayjs'
import { createSalesOrder, listSalesOrders, listWarehouses } from '../../../services/psi'
import { listContractItems, listProductSkus } from '../../../services/crm'
import type { CrmProductSku } from '../../../types/crm'
import type { CrmContract } from '../../../types/crm'
import type { PsiWarehouse } from '../../../types/psi'
import { useMoney } from '../../../utils/format'

interface SalesOrderModalProps {
  /** 合同(打开时传入,客户/明细自动带入) */
  contract: CrmContract | null
  /** 客户名称(展示用,合同 DTO 不含,由调用方传入) */
  customerName?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

/** 弹窗内可编辑明细行(合同明细带入) */
interface LineItem {
  key: string
  product_id: number | null
  product_name: string
  quantity: number
  unit_price: number
  sku_id?: number
}

/**
 * 合同「转销售单」弹窗:客户/关联合同只读,产品明细自动带入;
 * 单规格商品 SKU 留空由后端 resolveSkuID 兜底,多规格行需补选规格;
 * 已有同合同销售单时顶部提示(不硬拦,分批出货是常态)。
 */
export default function SalesOrderModal({ contract, customerName, open, onOpenChange, onSuccess }: SalesOrderModalProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const [form] = Form.useForm<{ warehouse_id: number; order_date: Dayjs; remark?: string }>()
  const [items, setItems] = useState<LineItem[]>([])
  const [warehouses, setWarehouses] = useState<PsiWarehouse[]>([])
  const [skuMap, setSkuMap] = useState<Record<number, CrmProductSku[]>>({})
  const [submitting, setSubmitting] = useState(false)
  /** 同合同已关联的销售单(防重提示) */
  const [existing, setExisting] = useState<{ id: number; order_no?: string }[]>([])

  const ensureSkus = (productId: number) => {
    if (skuMap[productId]) return
    setSkuMap((prev) => ({ ...prev, [productId]: [] })) // 占位防重复请求
    listProductSkus(productId)
      .then((res) => setSkuMap((prev) => ({ ...prev, [productId]: res.list ?? [] })))
      .catch(() => setSkuMap((prev) => ({ ...prev, [productId]: [] })))
  }

  // 打开时:仓库下拉、合同明细带入、已有销售单查询
  useEffect(() => {
    if (!open || !contract) return
    form.setFieldsValue({ order_date: dayjs(), warehouse_id: undefined, remark: undefined })
    listWarehouses({ page: 1, page_size: 100, status: 1 })
      .then((res) => setWarehouses(res.list ?? []))
      .catch(() => setWarehouses([]))
    listSalesOrders({ page: 1, page_size: 20, contract_id: contract.id })
      .then((res) => setExisting((res.list ?? []).map((o) => ({ id: o.id, order_no: o.order_no }))))
      .catch(() => setExisting([]))
    setSkuMap({})
    // 合同明细(列表 DTO 不含,单独拉取)
    listContractItems(contract.id)
      .then((res) => {
        const list = res ?? []
        const lines: LineItem[] = list.map((it, i) => ({
          key: `so_${it.id}_${i}_${Date.now()}`,
          product_id: it.product_id,
          product_name: it.product_name,
          quantity: Number(it.quantity),
          unit_price: Number(it.unit_price) * Number(it.discount || 1),
        }))
        setItems(lines)
        lines.forEach((it) => {
          if (it.product_id) ensureSkus(it.product_id)
        })
      })
      .catch(() => setItems([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contract?.id])

  /** 商品缺失(合同自由文本行)、无规格或多规格未选的行不可提交 */
  const invalidRows = useMemo(
    () =>
      items.filter(
        (it) =>
          !it.product_id ||
          (it.product_id && (skuMap[it.product_id]?.length ?? 0) === 0) ||
          (it.product_id && (skuMap[it.product_id]?.length ?? 0) > 1 && !it.sku_id),
      ),
    [items, skuMap],
  )

  const updateItem = (key: string, patch: Partial<LineItem>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)))

  const removeItem = (key: string) => setItems((list) => list.filter((it) => it.key !== key))

  const onSubmit = async () => {
    if (!contract) return
    if (items.length === 0) {
      message.warning(t('contract.salesOrder.atLeastOne'))
      return
    }
    if (invalidRows.length > 0) {
      message.warning(t('contract.salesOrder.invalidRows'))
      return
    }
    const v = await form.validateFields()
    setSubmitting(true)
    try {
      await createSalesOrder({
        customer_id: contract.customer_id,
        contract_id: contract.id,
        warehouse_id: v.warehouse_id,
        order_date: v.order_date?.format('YYYY-MM-DD'),
        remark: v.remark,
        items: items.map((it) => ({
          product_id: it.product_id as number,
          sku_id: it.sku_id,
          quantity: it.quantity,
          unit_price: it.unit_price,
        })),
      })
      message.success(t('contract.salesOrder.created'))
      onOpenChange(false)
      onSuccess()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      title={t('contract.salesOrder.title', { no: contract?.contract_no || contract?.name || '' })}
      open={open}
      onCancel={() => onOpenChange(false)}
      onOk={onSubmit}
      confirmLoading={submitting}
      okText={t('contract.salesOrder.okText')}
      width={760}
      destroyOnHidden
    >
      {(customerName || contract?.customer_id) && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={t('contract.salesOrder.info', {
            customer: customerName ?? `#${contract?.customer_id}`,
            amount: money(contract?.total_amount),
          })}
          description={
            existing.length > 0
              ? t('contract.salesOrder.existingOrders', {
                  count: existing.length,
                  orders: existing.map((o) => o.order_no || `#${o.id}`).join('、'),
                })
              : undefined
          }
        />
      )}
      <Form form={form} layout="vertical">
        <Space size={16} style={{ display: 'flex' }}>
          <Form.Item name="warehouse_id" label={t('contract.salesOrder.warehouse')} rules={[{ required: true, message: t('contract.salesOrder.warehouseRequired') }]} style={{ width: 220 }}>
            <Select
              placeholder={t('contract.salesOrder.selectWarehouse')}
              options={warehouses.map((w) => ({ label: w.name, value: w.id }))}
            />
          </Form.Item>
          <Form.Item name="order_date" label={t('contract.salesOrder.orderDate')} style={{ width: 180 }}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="remark" label={t('common.remark')} style={{ flex: 1 }}>
            <Input placeholder={t('contract.salesOrder.remarkPlaceholder')} maxLength={200} />
          </Form.Item>
        </Space>
      </Form>
      <div style={{ fontWeight: 600, margin: '8px 0' }}>{t('contract.salesOrder.itemsTitle')}</div>
      {items.map((it) => {
        const skus = it.product_id ? (skuMap[it.product_id] ?? []) : []
        const noSku = !!it.product_id && skus.length === 0
        const needSku = !!it.product_id && skus.length > 1
        return (
          <Space key={it.key} size={8} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
            <Tag color={it.product_id ? 'blue' : 'red'} style={{ minWidth: 110, maxWidth: 220, whiteSpace: 'normal' }}>
              {it.product_name || t('contract.salesOrder.unnamedProduct')}
            </Tag>
            {it.product_id ? (
              <Select
                size="small"
                style={{ width: 150 }}
                disabled={noSku}
                placeholder={noSku ? t('contract.salesOrder.noSku') : skus.length > 1 ? t('contract.salesOrder.selectSku') : skus.length === 1 ? t('common.defaultSpec') : t('contract.salesOrder.loadingSku')}
                value={it.sku_id ?? (skus.length === 1 ? skus[0].id : undefined)}
                options={skus.map((s) => ({ label: s.spec || t('common.defaultSpec'), value: s.id }))}
                onChange={(v) => updateItem(it.key, { sku_id: v })}
                status={noSku || (needSku && !it.sku_id) ? 'error' : undefined}
              />
            ) : (
              <Tag color="red">{t('contract.salesOrder.needProduct')}</Tag>
            )}
            <span>×{it.quantity}</span>
            <span style={{ color: 'var(--ant-color-text-secondary)' }}>{money(it.unit_price)}</span>
            <a onClick={() => removeItem(it.key)} style={{ color: 'var(--ant-color-error)', fontSize: 12 }}>
              {t('contract.salesOrder.remove')}
            </a>
          </Space>
        )
      })}
      {items.length === 0 && <div style={{ color: 'var(--ant-color-text-tertiary)' }}>{t('contract.salesOrder.noItems')}</div>}
    </Modal>
  )
}
