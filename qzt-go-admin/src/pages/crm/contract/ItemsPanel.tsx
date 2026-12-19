import { useEffect, useState } from 'react'
import { App, Button, Form, Popconfirm, Select, Space, Table } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ModalForm, ProFormDigit, ProFormText } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import {
  createContractItem,
  deleteContractItem,
  listProducts,
  updateContractItem,
} from '../../../services/crm'
import { useMoney } from '../../../utils/format'
import type { CrmContract, CrmContractItem, CrmProduct } from '../../../types/crm'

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
  /** 明细增删改后重新拉取明细列表 */
  onReload: () => void
}

/** 合同详情抽屉的「产品明细」Tab:明细表格 + 新增/编辑明细弹窗 */
export default function ItemsPanel({ contract, items, loading, onReload }: ItemsPanelProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const [itemForm] = Form.useForm<ItemFormValues>()
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<CrmContractItem | null>(null)
  // 产品库选项(打开新增弹窗时拉一次;选中自动带出名称/单位/单价)
  const [products, setProducts] = useState<CrmProduct[]>([])
  const [productLoading, setProductLoading] = useState(false)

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
    onReload()
    return true
  }

  return (
    <>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <div style={{ textAlign: 'right' }}>
          <Button type="primary" size="small" icon={<PlusOutlined />}
            onClick={() => { setEditingItem(null); itemForm.resetFields(); setItemModalOpen(true) }}>
            {t('contract.items.add')}
          </Button>
        </div>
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
                  <Popconfirm title={t('common.confirmDelete')} onConfirm={async () => { await deleteContractItem(r.id); message.success(t('common.deleted')); onReload() }}>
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
