import { useEffect, useMemo, useRef, useState } from 'react'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { listEnabledWarehouses, listStock } from '../../../services/psi'
import type { PsiStock, PsiWarehouse } from '../../../types/psi'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function StockPage() {
  const { t } = useTranslation('psi')
  const actionRef = useRef<ActionType>(null)
  const [warehouses, setWarehouses] = useState<PsiWarehouse[]>([])

  useEffect(() => {
    listEnabledWarehouses()
      .then(setWarehouses)
      .catch(() => {})
  }, [])

  const warehouseMap = useMemo(
    () => new Map(warehouses.map((w) => [w.id, w.name])),
    [warehouses],
  )

  const columns: ProColumns<PsiStock>[] = [
    pageIndexColumn(actionRef),
    {
      title: t('common.product'),
      dataIndex: 'product_name',
      width: 180,
      search: false,
      render: (_, record) => record.product_name || `#${record.product_id}`,
    },
    {
      title: t('common.spec'),
      dataIndex: 'sku_spec',
      width: 110,
      search: false,
      render: (_, record) => record.sku_spec || t('common.defaultSpec'),
    },
    { title: t('stock.col.productNo'), dataIndex: 'product_no', width: 140, search: false },
    { title: t('stock.col.category'), dataIndex: 'category', width: 120, search: false },
    { title: t('stock.col.unit'), dataIndex: 'unit', width: 80, search: false },
    {
      title: t('common.warehouse'),
      dataIndex: 'warehouse_id',
      width: 140,
      valueType: 'select',
      fieldProps: {
        allowClear: true,
        placeholder: t('common.warehousePlaceholder'),
        options: warehouses.map((w) => ({ label: w.name, value: w.id })),
      },
      render: (_, record) => record.warehouse_name || warehouseMap.get(record.warehouse_id) || `#${record.warehouse_id}`,
    },
    {
      title: t('common.quantity'),
      dataIndex: 'quantity',
      width: 110,
      search: false,
      render: (_, record) =>
        Number(record.quantity) < Number(record.safety_stock) ? (
          <span style={{ color: '#f5222d', fontWeight: 600 }}>{record.quantity}</span>
        ) : (
          record.quantity
        ),
    },
    { title: t('stock.col.safetyStock'), dataIndex: 'safety_stock', width: 100, search: false },
    {
      title: t('common.keyword'),
      dataIndex: 'keyword',
      hideInTable: true,
      fieldProps: { placeholder: t('stock.keywordPlaceholder') },
    },
    {
      title: t('stock.lowStockOnly'),
      dataIndex: 'low_stock',
      valueType: 'switch',
      hideInTable: true,
    },
  ]

  return (
    <ProTable<PsiStock>
      rowKey="id"
      actionRef={actionRef}
      columns={columns}
      scroll={{ x: 'max-content' }}
      request={async ({ current, pageSize, low_stock, ...rest }) => {
        const res = await listStock({
          page: current,
          page_size: pageSize,
          low_stock: low_stock ? true : undefined,
          ...rest,
        })
        return { data: res.list, total: res.total, success: true }
      }}
      pagination={{ defaultPageSize: 10, showSizeChanger: true }}
      headerTitle={t('stock.listTitle')}
    />
  )
}
