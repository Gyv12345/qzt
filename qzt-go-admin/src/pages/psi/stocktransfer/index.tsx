import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Drawer, Descriptions, Form, Space, Table, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormDatePicker,
  ProFormDependency,
  ProFormDigit,
  ProFormList,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { listProducts, listProductSkus } from '../../../services/crm'
import {
  cancelStockTransferOrder,
  createStockTransferOrder,
  deleteStockTransferOrder,
  executeStockTransferOrder,
  getStockTransferOrder,
  listEnabledWarehouses,
  listStockTransferOrders,
} from '../../../services/psi'
import type {
  PsiOrderItemPayload,
  PsiStockTransfer,
  PsiStockTransferDetail,
  PsiStockTransferItem,
  PsiWarehouse,
} from '../../../types/psi'
import type { CrmProductSku } from '../../../types/crm'
import { STOCK_TRANSFER_STATUS } from '../../../types/psi'
import { pageIndexColumn } from '../../../components/IndexTag'
import { formatDateTime, dateTimeRender } from '../../../utils/datetime'

const STATUS = STOCK_TRANSFER_STATUS

interface TransferFormItem {
  product_id: number
  sku_id?: number
  quantity: number
  remark?: string
}

interface TransferFormValues {
  from_warehouse_id: number
  to_warehouse_id: number
  order_date?: string
  remark?: string
  items: TransferFormItem[]
}

/** 库存调拨:列表 + 新增(在途) + 详情(执行/作废/删除) */
export default function StockTransferPage() {
  const { t } = useTranslation('psi')
  const { message, modal } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<TransferFormValues>()
  const [createOpen, setCreateOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [detail, setDetail] = useState<PsiStockTransferDetail | null>(null)
  const [warehouses, setWarehouses] = useState<PsiWarehouse[]>([])
  const [productOptions, setProductOptions] = useState<{ label: string; value: number }[]>([])
  // 商品 -> 规格 SKU 列表(懒加载缓存)
  const [skuMap, setSkuMap] = useState<Record<number, CrmProductSku[]>>({})

  const ensureSkus = (productId?: number) => {
    if (!productId || skuMap[productId]) return
    listProductSkus(productId)
      .then((res) => setSkuMap((prev) => ({ ...prev, [productId]: res.list ?? [] })))
      .catch(() => {})
  }

  useEffect(() => {
    listEnabledWarehouses().then(setWarehouses).catch(() => {})
    listProducts({ page: 1, page_size: 100 })
      .then((res) => setProductOptions(res.list.map((p) => ({ label: p.name, value: p.id }))))
      .catch(() => {})
  }, [])

  const productMap = useMemo(
    () => new Map(productOptions.map((o) => [o.value, o.label])),
    [productOptions],
  )

  const openCreate = () => {
    form.resetFields()
    form.setFieldsValue({ items: [{ quantity: 1 }] })
    setCreateOpen(true)
  }

  const handleSubmit = async (values: TransferFormValues) => {
    const items: PsiOrderItemPayload[] = (values.items ?? []).map((item) => {
      const skuValid = item.sku_id && skuMap[item.product_id]?.some((s) => s.id === item.sku_id)
      return {
        product_id: item.product_id,
        sku_id: skuValid ? item.sku_id : undefined,
        quantity: item.quantity,
        remark: item.remark || undefined,
      }
    })
    await createStockTransferOrder({
      from_warehouse_id: values.from_warehouse_id,
      to_warehouse_id: values.to_warehouse_id,
      order_date: values.order_date || undefined,
      remark: values.remark || undefined,
      items,
    })
    message.success(t('transfer.created'))
    actionRef.current?.reload()
    return true
  }

  const openDetail = async (record: PsiStockTransfer) => {
    const res = await getStockTransferOrder(record.id)
    setDetail(res)
    setDrawerOpen(true)
  }

  const withConfirm = (title: string, content: string, run: () => Promise<unknown>) => {
    modal.confirm({ title, content, okText: t('common.confirm'), cancelText: t('common.cancel'), onOk: run })
  }

  const handleExecute = (record: PsiStockTransfer) => {
    withConfirm(t('transfer.executeTitle'), t('transfer.executeDesc'), async () => {
      await executeStockTransferOrder(record.id)
      message.success(t('transfer.executed'))
      actionRef.current?.reload()
    })
  }

  const handleCancel = (record: PsiStockTransfer) => {
    withConfirm(t('transfer.cancelTitle'), t('transfer.cancelDesc'), async () => {
      await cancelStockTransferOrder(record.id)
      message.success(t('common.voided'))
      actionRef.current?.reload()
    })
  }

  const handleDelete = (record: PsiStockTransfer) => {
    withConfirm(t('transfer.deleteTitle'), t('transfer.deleteDesc'), async () => {
      await deleteStockTransferOrder(record.id)
      message.success(t('common.deleted'))
      actionRef.current?.reload()
    })
  }

  const columns: ProColumns<PsiStockTransfer>[] = [
    pageIndexColumn(actionRef),
    { title: t('transfer.col.transferNo'), dataIndex: 'transfer_no', width: 180, search: false },
    {
      title: t('transfer.col.fromWarehouse'),
      dataIndex: 'from_warehouse_id',
      width: 130,
      valueType: 'select',
      fieldProps: {
        allowClear: true,
        placeholder: t('transfer.fromPlaceholder'),
        options: warehouses.map((w) => ({ label: w.name, value: w.id })),
      },
      render: (_, r) => r.from_warehouse_name ?? `#${r.from_warehouse_id}`,
    },
    {
      title: t('transfer.col.toWarehouse'),
      dataIndex: 'to_warehouse_id',
      width: 130,
      valueType: 'select',
      fieldProps: {
        allowClear: true,
        placeholder: t('transfer.toPlaceholder'),
        options: warehouses.map((w) => ({ label: w.name, value: w.id })),
      },
      render: (_, r) => r.to_warehouse_name ?? `#${r.to_warehouse_id}`,
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 90,
      valueType: 'select',
      fieldProps: {
        allowClear: true,
        placeholder: t('common.statusPlaceholder'),
        options: Object.entries(STATUS).map(([v, s]) => ({ label: t(s.textKey, { defaultValue: s.text }), value: Number(v) })),
      },
      render: (_, r) => {
        const s = STATUS[r.status]
        return s ? <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> : r.status
      },
    },
    { title: t('transfer.col.transferDate'), dataIndex: 'transfer_date', valueType: 'date', width: 110, search: false },
    { title: t('transfer.col.executeTime'), dataIndex: 'execute_time', valueType: 'dateTime', render: dateTimeRender, width: 150, search: false },
    { title: t('common.remark'), dataIndex: 'remark', width: 140, search: false, ellipsis: true },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 210,
      fixed: 'right',
      render: (_, r) => (
        <Space>
          <Button type="link" size="small" onClick={() => openDetail(r)}>
            {t('common.detail')}
          </Button>
          {r.status === 1 && (
            <Auth perm="psi:stocktransfer:execute">
              <Button type="link" size="small" onClick={() => handleExecute(r)}>
                {t('common.execute')}
              </Button>
            </Auth>
          )}
          {r.status === 1 && (
            <Auth perm="psi:stocktransfer:cancel">
              <Button type="link" size="small" danger onClick={() => handleCancel(r)}>
                {t('common.voided')}
              </Button>
            </Auth>
          )}
          {r.status === 3 && (
            <Auth perm="psi:stocktransfer:delete">
              <Button type="link" size="small" danger onClick={() => handleDelete(r)}>
                {t('common.delete')}
              </Button>
            </Auth>
          )}
        </Space>
      ),
    },
  ]

  const detailItemColumns = [
    {
      title: t('common.product'),
      dataIndex: 'product_id',
      width: 160,
      render: (v: number) => productMap.get(v) ?? `#${v}`,
    },
    {
      title: t('common.spec'),
      dataIndex: 'sku_spec',
      width: 110,
      render: (v?: string) => v || t('common.defaultSpec'),
    },
    { title: t('common.quantity'), dataIndex: 'quantity', width: 100 },
    { title: t('common.remark'), dataIndex: 'remark' },
  ]

  return (
    <>
      <ProTable<PsiStockTransfer>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listStockTransferOrders({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="psi:stocktransfer:add" key="add">
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={openCreate}
            >
              {t('transfer.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('transfer.listTitle')}
      />
      <ModalForm<TransferFormValues>
        title={t('transfer.addModalTitle')}
        form={form}
        open={createOpen}
        onOpenChange={setCreateOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={860}
        grid
      >
        <ProFormSelect
          name="from_warehouse_id"
          label={t('transfer.col.fromWarehouse')}
          rules={[{ required: true, message: t('transfer.selectFromWarehouse') }]}
          options={warehouses.map((w) => ({ label: w.name, value: w.id }))}
          placeholder={t('transfer.fromPlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormSelect
          name="to_warehouse_id"
          label={t('transfer.col.toWarehouse')}
          rules={[{ required: true, message: t('transfer.selectToWarehouse') }]}
          options={warehouses.map((w) => ({ label: w.name, value: w.id }))}
          placeholder={t('transfer.toPlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormDatePicker name="order_date" label={t('transfer.col.transferDate')} colProps={{ span: 12 }} />
        <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 12 }} />
        <ProFormList
          name="items"
          label={t('common.items')}
          min={1}
          creatorRecord={{ quantity: 1 }}
          creatorButtonProps={{ creatorButtonText: t('common.addItem') }}
          colProps={{ span: 24 }}
        >
          <ProFormSelect
            name="product_id"
            label={t('common.product')}
            rules={[{ required: true, message: t('common.selectProduct') }]}
            options={productOptions}
            showSearch
            fieldProps={{ optionFilterProp: 'label', onChange: (v) => ensureSkus(v as number) }}
            width="md"
          />
          <ProFormDependency name={['product_id']}>
            {({ product_id }) => {
              const skus = product_id ? skuMap[product_id] : undefined
              if (!skus || skus.length <= 1) return null
              return (
                <ProFormSelect
                  name="sku_id"
                  label={t('common.spec')}
                  rules={[{ required: true, message: t('common.selectSpec') }]}
                  options={skus.map((s) => ({ label: s.spec || t('common.defaultSpec'), value: s.id }))}
                  placeholder={t('common.specPlaceholder')}
                  width="sm"
                />
              )
            }}
          </ProFormDependency>
          <ProFormDigit
            name="quantity"
            label={t('common.quantity')}
            rules={[{ required: true, message: t('common.inputQuantity') }]}
            min={1}
            fieldProps={{ precision: 0 }}
            width="sm"
          />
          <ProFormText name="remark" label={t('common.remark')} width="sm" />
        </ProFormList>
      </ModalForm>
      <Drawer
        width={720}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={detail ? t('transfer.detailTitle', { no: detail.transfer_no }) : t('transfer.detailTitlePlain')}
      >
        {detail && (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label={t('transfer.col.transferNo')}>{detail.transfer_no}</Descriptions.Item>
              <Descriptions.Item label={t('common.status')}>
                {(() => {
                  const s = STATUS[detail.status]
                  return s ? <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> : detail.status
                })()}
              </Descriptions.Item>
              <Descriptions.Item label={t('transfer.col.fromWarehouse')}>
                {detail.from_warehouse_name ?? `#${detail.from_warehouse_id}`}
              </Descriptions.Item>
              <Descriptions.Item label={t('transfer.col.toWarehouse')}>
                {detail.to_warehouse_name ?? `#${detail.to_warehouse_id}`}
              </Descriptions.Item>
              <Descriptions.Item label={t('transfer.col.transferDate')}>{formatDateTime(detail.transfer_date)}</Descriptions.Item>
              <Descriptions.Item label={t('transfer.col.executeTime')}>{formatDateTime(detail.execute_time)}</Descriptions.Item>
              <Descriptions.Item label={t('common.remark')} span={2}>
                {detail.remark || '-'}
              </Descriptions.Item>
            </Descriptions>
            <Table<PsiStockTransferItem>
              rowKey="id"
              size="small"
              columns={detailItemColumns}
              dataSource={detail.items ?? []}
              pagination={false}
            />
          </Space>
        )}
      </Drawer>
    </>
  )
}
