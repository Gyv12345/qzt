import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Drawer, Descriptions, Form, InputNumber, Space, Table, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormSelect,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { listProducts } from '../../../services/crm'
import {
  cancelStocktakeOrder,
  confirmStocktakeOrder,
  createStocktakeOrder,
  deleteStocktakeOrder,
  getStocktakeOrder,
  listEnabledWarehouses,
  listStocktakeOrders,
  updateStocktakeActual,
} from '../../../services/psi'
import type {
  PsiStocktake,
  PsiStocktakeDetail,
  PsiStocktakeItem,
} from '../../../types/psi'
import { STOCKTAKE_STATUS } from '../../../types/psi'
import { pageIndexColumn } from '../../../components/IndexTag'
import { formatDateTime, dateTimeRender } from '../../../utils/datetime'

const STATUS = STOCKTAKE_STATUS

interface CreateFormValues {
  warehouse_id: number
  remark?: string
}

/** 库存盘点:列表 + 新增(冻结快照) + 详情(录实盘/确认/作废/删除) */
export default function StocktakePage() {
  const { t } = useTranslation('psi')
  const { message, modal } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<CreateFormValues>()
  const [createOpen, setCreateOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [detail, setDetail] = useState<PsiStocktakeDetail | null>(null)
  // 实盘录入行缓存(item_id -> 实盘数)
  const [actualDraft, setActualDraft] = useState<Record<number, number | null>>({})
  const [warehouses, setWarehouses] = useState<{ label: string; value: number }[]>([])
  const [productMap, setProductMap] = useState<Map<number, string>>(new Map())

  useEffect(() => {
    listEnabledWarehouses().then((ws) =>
      setWarehouses(ws.map((w) => ({ label: w.name, value: w.id }))),
    )
    listProducts({ page: 1, page_size: 100 }).then((res) =>
      setProductMap(new Map(res.list.map((p) => [p.id, p.name]))),
    )
  }, [])

  const reloadDetail = (id: number) =>
    getStocktakeOrder(id).then((d) => {
      setDetail(d)
      const draft: Record<number, number | null> = {}
      for (const it of d.items ?? []) {
        draft[it.id] = it.actual_qty != null ? Number(it.actual_qty) : null
      }
      setActualDraft(draft)
    })

  const openDetail = (record: PsiStocktake) => {
    setDrawerOpen(true)
    reloadDetail(record.id).catch(() => {})
  }

  const handleCreate = async (values: CreateFormValues) => {
    await createStocktakeOrder({ warehouse_id: values.warehouse_id, remark: values.remark || undefined })
    message.success(t('stocktake.created'))
    actionRef.current?.reload()
    return true
  }

  const withConfirm = (title: string, content: string, run: () => Promise<unknown>) => {
    modal.confirm({
      title,
      content,
      okText: t('common.confirm'),
      cancelText: t('common.cancel'),
      onOk: run,
    })
  }

  const handleConfirmStocktake = (record: PsiStocktake) => {
    withConfirm(t('stocktake.confirmTitle'), t('stocktake.confirmDesc'), async () => {
      await confirmStocktakeOrder(record.id)
      message.success(t('stocktake.confirmed'))
      actionRef.current?.reload()
      if (drawerOpen && detail?.id === record.id) await reloadDetail(record.id)
    })
  }

  const handleCancel = (record: PsiStocktake) => {
    withConfirm(t('stocktake.cancelTitle'), t('stocktake.cancelDesc'), async () => {
      await cancelStocktakeOrder(record.id)
      message.success(t('common.voided'))
      actionRef.current?.reload()
    })
  }

  const handleDelete = (record: PsiStocktake) => {
    withConfirm(t('stocktake.deleteTitle'), t('stocktake.deleteDesc'), async () => {
      await deleteStocktakeOrder(record.id)
      message.success(t('common.deleted'))
      actionRef.current?.reload()
    })
  }

  const handleSaveActual = async () => {
    if (!detail) return
    const items = (detail.items ?? [])
      .filter((it) => actualDraft[it.id] != null)
      .map((it) => ({ item_id: it.id, actual_qty: Number(actualDraft[it.id]) }))
    if (items.length === 0) {
      message.warning(t('stocktake.actualRequired'))
      return
    }
    await updateStocktakeActual(detail.id, { items })
    message.success(t('stocktake.actualSaved'))
    await reloadDetail(detail.id)
  }

  const columns: ProColumns<PsiStocktake>[] = [
    pageIndexColumn(actionRef),
    { title: t('stocktake.col.stocktakeNo'), dataIndex: 'stocktake_no', width: 180, search: false },
    {
      title: t('common.warehouse'),
      dataIndex: 'warehouse_id',
      width: 130,
      valueType: 'select',
      fieldProps: { allowClear: true, placeholder: t('common.warehousePlaceholder'), options: warehouses },
      render: (_, r) => r.warehouse_name ?? `#${r.warehouse_id}`,
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 100,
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
    { title: t('stocktake.col.takeDate'), dataIndex: 'take_date', valueType: 'dateTime', render: dateTimeRender, width: 150, search: false },
    { title: t('stocktake.col.confirmTime'), dataIndex: 'confirm_time', valueType: 'dateTime', render: dateTimeRender, width: 150, search: false },
    { title: t('common.remark'), dataIndex: 'remark', width: 150, search: false, ellipsis: true },
    { title: t('common.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170, search: false },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 200,
      fixed: 'right',
      render: (_, r) => (
        <Space>
          <Button type="link" size="small" onClick={() => openDetail(r)}>
            {t('common.detail')}
          </Button>
          {r.status === 1 && (
            <Auth perm="psi:stocktake:confirm">
              <Button type="link" size="small" onClick={() => handleConfirmStocktake(r)}>
                {t('common.confirm')}
              </Button>
            </Auth>
          )}
          {r.status === 1 && (
            <Auth perm="psi:stocktake:cancel">
              <Button type="link" size="small" danger onClick={() => handleCancel(r)}>
                {t('common.voided')}
              </Button>
            </Auth>
          )}
          {r.status === 3 && (
            <Auth perm="psi:stocktake:delete">
              <Button type="link" size="small" danger onClick={() => handleDelete(r)}>
                {t('common.delete')}
              </Button>
            </Auth>
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<PsiStocktake>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listStocktakeOrders({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="psi:stocktake:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => {
              form.resetFields()
              setCreateOpen(true)
            }}>
              {t('stocktake.launch')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('stocktake.listTitle')}
      />
      <ModalForm<CreateFormValues>
        title={t('stocktake.addModalTitle')}
        form={form}
        open={createOpen}
        onOpenChange={setCreateOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleCreate}
        width={480}
      >
        <ProFormSelect
          name="warehouse_id"
          label={t('stocktake.warehouseLabel')}
          rules={[{ required: true, message: t('common.selectWarehouse') }]}
          options={warehouses}
          placeholder={t('stocktake.warehousePlaceholder')}
        />
        <ProFormTextArea name="remark" label={t('common.remark')} fieldProps={{ rows: 3 }} />
      </ModalForm>
      <StocktakeDetailDrawer
        open={drawerOpen}
        detail={detail}
        actualDraft={actualDraft}
        setActualDraft={setActualDraft}
        productMap={productMap}
        onClose={() => setDrawerOpen(false)}
        onSaveActual={handleSaveActual}
      />
    </>
  )
}

/** 详情抽屉:基本信息 + 明细(盘点中可录实盘,已确认展示差异) */
function StocktakeDetailDrawer({
  open,
  detail,
  actualDraft,
  setActualDraft,
  productMap,
  onClose,
  onSaveActual,
}: {
  open: boolean
  detail: PsiStocktakeDetail | null
  actualDraft: Record<number, number | null>
  setActualDraft: (v: Record<number, number | null>) => void
  productMap: Map<number, string>
  onClose: () => void
  onSaveActual: () => Promise<void>
}) {
  const { t } = useTranslation('psi')
  const s = detail ? STOCKTAKE_STATUS[detail.status] : undefined
  const ongoing = detail?.status === 1
  const itemColumns = [
    { title: t('common.product'), dataIndex: 'product_id', width: 160, render: (v: number) => productMap.get(v) ?? `#${v}` },
    { title: t('common.spec'), dataIndex: 'sku_spec', width: 110, render: (v?: string) => v || t('common.defaultSpec') },
    { title: t('stocktake.col.expectedQty'), dataIndex: 'expected_qty', width: 100 },
    {
      title: t('stocktake.col.actualQty'),
      dataIndex: 'actual_qty',
      width: 120,
      render: (_: unknown, it: PsiStocktakeItem) =>
        ongoing ? (
          <InputNumber
            min={0}
            value={actualDraft[it.id] ?? undefined}
            onChange={(v) => setActualDraft({ ...actualDraft, [it.id]: v })}
            placeholder={t('stocktake.unchecked')}
            style={{ width: '100%' }}
          />
        ) : (
          it.actual_qty ?? <span style={{ color: 'var(--ant-color-text-tertiary)' }}>{t('stocktake.unchecked')}</span>
        ),
    },
    { title: t('stocktake.col.diff'), dataIndex: 'diff_qty', width: 90 },
    { title: t('common.remark'), dataIndex: 'remark' },
  ]
  return (
    <Drawer
      width={860}
      open={open}
      onClose={onClose}
      title={detail ? t('stocktake.detailTitle', { no: detail.stocktake_no }) : t('stocktake.detailTitlePlain')}
    >
      {detail && (
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <Descriptions column={2} size="small" bordered>
            <Descriptions.Item label={t('stocktake.col.stocktakeNo')}>{detail.stocktake_no}</Descriptions.Item>
            <Descriptions.Item label={t('common.warehouse')}>
              {detail.warehouse_name ?? `#${detail.warehouse_id}`}
            </Descriptions.Item>
            <Descriptions.Item label={t('common.status')}>
              {s ? <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> : detail.status}
            </Descriptions.Item>
            <Descriptions.Item label={t('stocktake.col.takeDate')}>{formatDateTime(detail.take_date)}</Descriptions.Item>
            <Descriptions.Item label={t('stocktake.col.confirmTime')}>{formatDateTime(detail.confirm_time)}</Descriptions.Item>
            <Descriptions.Item label={t('common.remark')}>{detail.remark || '-'}</Descriptions.Item>
          </Descriptions>
          <Table<PsiStocktakeItem>
            rowKey="id"
            size="small"
            columns={itemColumns}
            dataSource={detail.items ?? []}
            pagination={false}
          />
          {ongoing && (
            <Button type="primary" onClick={() => void onSaveActual()}>
              {t('stocktake.saveActual')}
            </Button>
          )}
        </Space>
      )}
    </Drawer>
  )
}
