import { useEffect, useState } from 'react'
import { App, Button, Form, InputNumber, Popconfirm, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ModalForm, ProFormDigit, ProFormText } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import {
  createContractItem,
  deleteContractItem,
  listProducts,
  updateContract,
  updateContractItem,
} from '../../../services/crm'
import { usePerm } from '../../../components/Auth'
import { useMoney } from '../../../utils/format'
import type { CrmContract, CrmContractItem, CrmContractPayload, CrmProduct } from '../../../types/crm'

interface ItemFormValues {
  product_id?: number
  product_name: string
  quantity: number
  unit: string
  unit_price: number
  discount: number
  remark: string
}

interface ItemsPanelProps {
  contract: CrmContract
  items: CrmContractItem[]
  loading: boolean
  /** 明细增删改或手改合同金额后:重拉明细与合同详情并刷新列表(两者金额会联动变化) */
  onChanged: () => void
}

/** 明细成交小计合计(按分累加,避免浮点误差) */
const sumItems = (list: CrmContractItem[]) =>
  Math.round(list.reduce((sum, it) => sum + Math.round(Number(it.amount || 0) * 100), 0)) / 100

/** 只改合同金额时沿用合同更新接口——该接口是全量覆盖语义,其余字段必须原样回传 */
const amountOnlyPayload = (c: CrmContract, totalAmount: number): CrmContractPayload => ({
  name: c.name,
  customer_id: c.customer_id,
  opportunity_id: c.opportunity_id ?? undefined,
  title_id: c.title_id ?? undefined,
  total_amount: totalAmount,
  signed_date: (c.signed_date ?? '').slice(0, 10) || undefined,
  start_date: (c.start_date ?? '').slice(0, 10) || undefined,
  end_date: (c.end_date ?? '').slice(0, 10) || undefined,
  stage: c.stage,
  owner_id: c.owner_id ?? undefined,
  content: c.content,
})

/** 合同详情抽屉的「产品明细」Tab:明细表格 + 金额汇总栏 + 新增/编辑明细弹窗 */
export default function ItemsPanel({ contract, items, loading, onChanged }: ItemsPanelProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const hasPerm = usePerm()
  const canEdit = hasPerm('crm:contract:edit')
  const [itemForm] = Form.useForm<ItemFormValues>()
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<CrmContractItem | null>(null)
  // 产品库选项(打开新增弹窗时拉一次;选中自动带出名称/单位/单价)
  const [products, setProducts] = useState<CrmProduct[]>([])
  const [productLoading, setProductLoading] = useState(false)

  // 合同金额汇总栏:明细合计随明细实时计算;合同金额可直接改,保存后生效
  const itemsTotal = sumItems(items)
  const contractTotal = Number(contract.total_amount || 0)
  // 金额草稿连同编辑时的基准(合同当前金额)一起存:基准一变(明细联动刷新/保存成功)草稿即失效,
  // 无需用 effect 去清。totalDraft 为 null = 未编辑,展示合同当前金额
  const [totalEdit, setTotalEdit] = useState<{ base: number; value: number } | null>(null)
  const [savingTotal, setSavingTotal] = useState(false)
  const totalDraft =
    totalEdit && totalEdit.base === contractTotal && totalEdit.value !== contractTotal ? totalEdit.value : null
  const dirty = totalDraft !== null
  // 有明细但合同金额 ≠ 明细合计 = 被手动调整过;下次增删改明细会重新按合计计算
  const manual = items.length > 0 && itemsTotal !== contractTotal
  const editTotal = (value: number | null) => setTotalEdit({ base: contractTotal, value: value ?? contractTotal })

  useEffect(() => {
    if (!itemModalOpen || products.length) return
    setProductLoading(true)
    listProducts({ page: 1, page_size: 200, status: 1 })
      .then((res) => setProducts(res.list ?? []))
      .catch(() => setProducts([]))
      .finally(() => setProductLoading(false))
  }, [itemModalOpen, products.length])

  const handleItemSubmit = async (values: ItemFormValues) => {
    // 编辑时未选产品库(或清空了选择)显式传 0:让后端把关联清成 NULL,
    // 否则改名换品后 product_id 仍指向旧产品
    const payload = { product_id: editingItem ? values.product_id ?? 0 : values.product_id, product_name: values.product_name, quantity: values.quantity || 1, unit: values.unit, unit_price: values.unit_price || 0, discount: values.discount ?? 1, remark: values.remark }
    if (editingItem) {
      await updateContractItem(editingItem.id, payload)
      message.success(t('contract.items.updated'))
    } else {
      await createContractItem(contract.id, payload)
      message.success(t('contract.items.added'))
    }
    onChanged()
    return true
  }

  const saveTotal = async () => {
    if (totalDraft === null || totalDraft <= 0) {
      message.warning(t('contract.items.totalInvalid'))
      return
    }
    setSavingTotal(true)
    try {
      await updateContract(contract.id, amountOnlyPayload(contract, totalDraft))
      message.success(t('contract.items.totalUpdated'))
      onChanged()
    } finally {
      setSavingTotal(false)
    }
  }

  return (
    <>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Space wrap size={24}>
            <span>
              <Typography.Text type="secondary">{t('contract.items.itemsTotal')}</Typography.Text>{' '}
              <Typography.Text strong data-testid="contract-items-total">{money(itemsTotal)}</Typography.Text>
            </span>
            <span>
              <Typography.Text type="secondary">{t('contract.items.totalAmount')}</Typography.Text>{' '}
              {canEdit ? (
                <InputNumber
                  aria-label={t('contract.items.totalAmount')}
                  min={0.01}
                  precision={2}
                  step={100}
                  style={{ width: 150 }}
                  status={totalDraft !== null && totalDraft <= 0 ? 'error' : undefined}
                  value={totalDraft ?? contractTotal}
                  disabled={savingTotal}
                  onChange={(v) => editTotal(v)}
                  onPressEnter={saveTotal}
                />
              ) : (
                <Typography.Text strong>{money(contractTotal)}</Typography.Text>
              )}
              {canEdit && dirty && (
                <Space size={4} style={{ marginLeft: 8 }}>
                  <Button type="link" size="small" loading={savingTotal} onClick={saveTotal}>
                    {t('contract.items.totalSave')}
                  </Button>
                  <Button type="link" size="small" disabled={savingTotal} onClick={() => setTotalEdit(null)}>
                    {t('contract.items.totalRevert')}
                  </Button>
                </Space>
              )}
            </span>
            {!items.length ? (
              <Tooltip title={t('contract.items.totalNoItemsTip')}>
                <Tag>{t('contract.items.totalNoItems')}</Tag>
              </Tooltip>
            ) : manual ? (
              <Tooltip title={t('contract.items.totalManualTip')}>
                <Tag color="warning" style={{ cursor: canEdit ? 'pointer' : undefined }}
                  onClick={() => canEdit && editTotal(itemsTotal)}>
                  {t('contract.items.totalManual')}
                  {canEdit && ` · ${t('contract.items.totalUseItems')}`}
                </Tag>
              </Tooltip>
            ) : (
              <Tag color="success">{t('contract.items.totalInSync')}</Tag>
            )}
          </Space>
          <Button type="primary" size="small" icon={<PlusOutlined />}
            onClick={() => { setEditingItem(null); itemForm.resetFields(); setItemModalOpen(true) }}>
            {t('contract.items.add')}
          </Button>
        </div>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t('contract.items.totalLinkTip')}
        </Typography.Text>
        <Table<CrmContractItem>
          rowKey="id"
          size="small"
          loading={loading}
          dataSource={items}
          pagination={false}
          columns={[
            { title: t('common.productName'), dataIndex: 'product_name' },
            { title: t('common.quantity'), dataIndex: 'quantity', width: 80, align: 'right' },
            { title: t('common.unit'), dataIndex: 'unit', width: 70 },
            { title: t('common.unitPrice'), dataIndex: 'unit_price', width: 100, align: 'right', render: (v: string) => money(v) },
            { title: t('common.discount'), dataIndex: 'discount', width: 70, align: 'right', render: (v: string) => (v && Number(v) !== 1 ? t('contract.items.discountOff', { value: (Number(v) * 100).toFixed(0) }) : '-') },
            { title: t('common.subtotal'), dataIndex: 'amount', width: 110, align: 'right', render: (v: string) => money(v) },
            { title: t('common.remark'), dataIndex: 'remark', ellipsis: true },
            {
              title: t('common.actions'), width: 120, render: (_: unknown, r: CrmContractItem) => (
                <Space>
                  <Button type="link" size="small" onClick={() => {
                    setEditingItem(r)
                    itemForm.setFieldsValue({ product_id: r.product_id ?? undefined, product_name: r.product_name, quantity: Number(r.quantity), unit: r.unit, unit_price: Number(r.unit_price), discount: r.discount !== undefined && r.discount !== null ? Number(r.discount) : 1, remark: r.remark })
                    setItemModalOpen(true)
                  }}>{t('common.edit')}</Button>
                  <Popconfirm title={t('common.confirmDelete')} onConfirm={async () => { await deleteContractItem(r.id); message.success(t('common.deleted')); onChanged() }}>
                    <Button type="link" size="small" danger>{t('common.delete')}</Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Space>

      {/* 新增/编辑产品明细 */}
      <ModalForm<ItemFormValues>
        title={editingItem ? t('contract.items.editTitle') : t('contract.items.addTitle')}
        form={itemForm}
        open={itemModalOpen}
        onOpenChange={setItemModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleItemSubmit}
        width={640}
        grid
      >
        <Form.Item name="product_id" label={t('contract.items.selectFromLibrary')} style={{ marginBottom: 8 }}>
          <Select
            showSearch
            allowClear
            placeholder={t('contract.items.selectPlaceholder')}
            options={products.map((p) => ({
              label: `${p.name}(${money(p.standard_price)}/${p.unit || t('common.unitPiece')})`,
              value: p.id,
            }))}
            optionFilterProp="label"
            loading={productLoading}
            onChange={(value?: number) => {
              if (!value) return
              const p = products.find((x) => x.id === value)
              if (p) {
                itemForm.setFieldsValue({
                  product_name: p.name,
                  unit: p.unit || t('common.unitPiece'),
                  unit_price: Number(p.standard_price) || 0,
                })
              }
            }}
          />
        </Form.Item>
        <ProFormText name="product_name" label={t('common.productName')} rules={[{ required: true, message: t('contract.items.nameRequired') }]} colProps={{ span: 12 }} />
        <ProFormDigit name="quantity" label={t('common.quantity')} min={0} fieldProps={{ precision: 2 }} colProps={{ span: 6 }} />
        <ProFormText name="unit" label={t('common.unit')} placeholder={t('contract.items.unitPlaceholder')} colProps={{ span: 6 }} />
        <ProFormDigit name="unit_price" label={t('common.unitPrice')} min={0} fieldProps={{ precision: 2 }} colProps={{ span: 5 }} />
        <ProFormDigit
          name="discount"
          label={t('common.discount')}
          min={0.01}
          max={1}
          step={0.05}
          fieldProps={{ precision: 2 }}
          tooltip={t('contract.items.discountTooltip')}
          colProps={{ span: 5 }}
        />
        <ProFormText name="remark" label={t('common.remark')} colProps={{ span: 8 }} />
      </ModalForm>
    </>
  )
}
