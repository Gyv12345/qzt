import { dateTimeRender } from '../../../utils/datetime'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Tag } from 'antd'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { listEnabledWarehouses, listStockMovements } from '../../../services/psi'
import type { PsiStockMovement, PsiWarehouse } from '../../../types/psi'
import { pageIndexColumn } from '../../../components/IndexTag'

// 与后端 psimodel.StockBizType 常量一一对应(内部文档 PSI 单据全链)
const BIZ_TYPE_MAP: Record<string, { labelKey: string; color: string }> = {
  PURCHASE_IN: { labelKey: 'movement.bizType.PURCHASE_IN', color: 'green' },
  SALES_OUT: { labelKey: 'movement.bizType.SALES_OUT', color: 'red' },
  PURCHASE_RETURN_OUT: { labelKey: 'movement.bizType.PURCHASE_RETURN_OUT', color: 'orange' },
  SALES_RETURN_IN: { labelKey: 'movement.bizType.SALES_RETURN_IN', color: 'blue' },
  STOCK_IN: { labelKey: 'movement.bizType.STOCK_IN', color: 'cyan' },
  STOCK_OUT: { labelKey: 'movement.bizType.STOCK_OUT', color: 'purple' },
  INIT: { labelKey: 'movement.bizType.INIT', color: 'default' },
}

export default function MovementPage() {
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

  const columns: ProColumns<PsiStockMovement>[] = [
    pageIndexColumn(actionRef),
    { title: t('common.orderNo'), dataIndex: 'biz_order_no', width: 180, search: false },
    {
      title: t('common.bizType'),
      dataIndex: 'biz_type',
      width: 110,
      valueType: 'select',
      fieldProps: {
        allowClear: true,
        placeholder: t('common.selectBizType'),
        options: Object.entries(BIZ_TYPE_MAP).map(([value, v]) => ({
          label: t(v.labelKey),
          value,
        })),
      },
      render: (_, record) => {
        const conf = BIZ_TYPE_MAP[record.biz_type]
        return conf ? <Tag color={conf.color}>{t(conf.labelKey)}</Tag> : record.biz_type
      },
    },
    {
      title: t('common.product'),
      dataIndex: 'product_id',
      width: 160,
      search: false,
      render: (_, record) =>
        record.product_name
          ? `${record.product_name}${record.sku_spec ? `(${record.sku_spec})` : ''}`
          : `#${record.product_id}`,
    },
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
      title: t('movement.col.in'),
      dataIndex: 'in_qty',
      width: 100,
      search: false,
      render: (_, record) =>
        Number(record.in_qty) > 0 ? (
          <span style={{ color: '#52c41a' }}>+{record.in_qty}</span>
        ) : (
          '-'
        ),
    },
    {
      title: t('movement.col.out'),
      dataIndex: 'out_qty',
      width: 100,
      search: false,
      render: (_, record) =>
        Number(record.out_qty) > 0 ? (
          <span style={{ color: '#f5222d' }}>-{record.out_qty}</span>
        ) : (
          '-'
        ),
    },
    { title: t('movement.col.balance'), dataIndex: 'balance_after', width: 100, search: false },
    { title: t('common.unitPrice'), dataIndex: 'unit_cost', width: 100, search: false },
    { title: t('common.remark'), dataIndex: 'remark', width: 160, search: false },
    {
      title: t('movement.col.time'),
      dataIndex: 'created_at',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
  ]

  return (
    <ProTable<PsiStockMovement>
      rowKey="id"
      actionRef={actionRef}
      columns={columns}
      scroll={{ x: 'max-content' }}
      request={async ({ current, pageSize, ...rest }) => {
        const res = await listStockMovements({ page: current, page_size: pageSize, ...rest })
        return { data: res.list, total: res.total, success: true }
      }}
      pagination={{ defaultPageSize: 10, showSizeChanger: true }}
      headerTitle={t('movement.listTitle')}
    />
  )
}
