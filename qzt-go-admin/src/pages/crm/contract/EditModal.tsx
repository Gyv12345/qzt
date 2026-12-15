import { useEffect, useState } from 'react'
import { App, Button, Col, DatePicker, Form, InputNumber, Popconfirm, Select, Table } from 'antd'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormText,
  ProFormTextArea,
} from '@ant-design/pro-components'
import dayjs, { type Dayjs } from 'dayjs'
import CustomerSelect from '../../../components/CustomerSelect'
import DictSelect from '../../../components/DictSelect'
import OpportunitySelect from '../../../components/OpportunitySelect'
import UserSelect from '../../../components/UserSelect'
import { createContract, listProducts, updateContract } from '../../../services/crm'
import { useMoney } from '../../../utils/format'
import type { CrmContract, CrmContractPayload } from '../../../types/crm'

/** 明细行(创建/编辑合同内联编辑) */
interface InlineItem {
  key: string
  product_id?: number
  product_name: string
  quantity: number
  unit: string
  unit_price: number
  discount: number
}

export interface ContractFormValues {
  name: string
  contract_no?: string
  customer_id: number
  opportunity_id?: number
  total_amount?: number
  signed_date?: Dayjs
  start_date?: Dayjs
  end_date?: Dayjs
  stage?: string
  owner_id?: number
  content?: string
}

/** 新建时的预填值(如商机「转合同」带入客户/商机/金额) */
export interface ContractPreset {
  customer_id?: number
  opportunity_id?: number
  name?: string
  owner_id?: number
  total_amount?: number
  /** 预填值的显示 label(下拉远程列表可能不含对应项) */
  customer_name?: string
  owner_name?: string
}

const formatDate = (v: Dayjs | string | undefined | null) => {
  if (!v) return undefined
  const d = typeof v === 'string' ? dayjs(v) : v
  return d.isValid() ? d.format('YYYY-MM-DD') : undefined
}

interface EditModalProps {
  open: boolean
  editing: CrmContract | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  /** 新建预填(商机转合同等场景),仅 editing 为空时生效 */
  preset?: ContractPreset
}

export default function ContractEditModal({ open, editing, onOpenChange, onSuccess, preset }: EditModalProps) {
  const { message } = App.useApp()
  const money = useMoney()
  const [form] = Form.useForm<ContractFormValues>()
  // 表单内已选客户(联动商机下拉过滤)
  const selectedCustomerId = Form.useWatch('customer_id', form)

  // 内联产品明细(创建/编辑时一并提交;金额=Σ成交小计,合同金额字段自动只读)
  const [inlineItems, setInlineItems] = useState<InlineItem[]>([])
  const [products, setProducts] = useState<{ id: number; name: string; unit: string; standard_price: string }[]>([])
  const [productLoading, setProductLoading] = useState(false)
  const loadProducts = () => {
    if (products.length || productLoading) return
    setProductLoading(true)
    listProducts({ page: 1, page_size: 200, status: 1 })
      .then((res) => setProducts(res.list ?? []))
      .catch(() => setProducts([]))
      .finally(() => setProductLoading(false))
  }

  const itemTotal = inlineItems.reduce(
    (sum, it) => sum + Number(it.quantity || 0) * Number(it.unit_price || 0) * (it.discount ?? 1),
    0,
  )

  const updateItem = (key: string, patch: Partial<InlineItem>) => {
    setInlineItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)))
  }
  const addItem = () => {
    setInlineItems((list) => [
      ...list,
      { key: `it_${Date.now()}_${list.length}`, product_name: '', quantity: 1, unit: '', unit_price: 0, discount: 1 },
    ])
  }
  const removeItem = (key: string) => setInlineItems((list) => list.filter((it) => it.key !== key))

  useEffect(() => {
    if (!open) return
    if (editing) {
      form.setFieldsValue({
        name: editing.name,
        contract_no: editing.contract_no || undefined,
        customer_id: editing.customer_id,
        opportunity_id: editing.opportunity_id ?? undefined,
        total_amount: Number(editing.total_amount),
        signed_date: editing.signed_date ? dayjs(editing.signed_date) : undefined,
        start_date: editing.start_date ? dayjs(editing.start_date) : undefined,
        end_date: editing.end_date ? dayjs(editing.end_date) : undefined,
        stage: editing.stage || undefined,
        owner_id: editing.owner_id ?? undefined,
        content: editing.content,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ stage: 'DRAFT' } as Partial<ContractFormValues>)
      // 商机「转合同」等入口的预填(客户/商机/名称/负责人/金额)
      if (preset) form.setFieldsValue(preset as Partial<ContractFormValues>)
      setInlineItems([]) // 新建从空明细开始
      loadProducts()
    }
  }, [open, editing, form, preset])

  const handleSubmit = async (values: ContractFormValues) => {
    // 明细口径:有明细行时金额=Σ成交小计(后端同样强制);无明细时用手填金额
    const items = inlineItems.filter((it) => it.product_name.trim())
    const payload: CrmContractPayload = {
      name: values.name,
      contract_no: values.contract_no,
      customer_id: values.customer_id,
      opportunity_id: values.opportunity_id,
      total_amount: items.length ? Number(itemTotal.toFixed(2)) : values.total_amount,
      signed_date: formatDate(values.signed_date),
      start_date: formatDate(values.start_date),
      end_date: formatDate(values.end_date),
      stage: values.stage,
      owner_id: values.owner_id,
      content: values.content,
      ...(items.length
        ? {
            items: items.map((it) => ({
              product_id: it.product_id,
              product_name: it.product_name.trim(),
              quantity: it.quantity || 1,
              unit: it.unit,
              unit_price: it.unit_price || 0,
              discount: it.discount ?? 1,
            })),
          }
        : {}),
    }
    if (editing) {
      await updateContract(editing.id, payload)
      message.success('合同已更新')
    } else {
      await createContract(payload)
      message.success('合同已创建')
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<ContractFormValues>
      title={editing ? '编辑合同' : '新增合同'}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      onValuesChange={(changed) => {
        // 换客户后清空已选商机(商机下拉按客户过滤)
        if ('customer_id' in changed) form.setFieldsValue({ opportunity_id: undefined })
      }}
      width={1000}
      grid
    >
      <ProFormText
        name="name"
        label="合同名称"
        rules={[{ required: true, message: '请输入合同名称' }]}
        placeholder="合同名称"
        colProps={{ span: 12 }}
      />
      <ProFormText
        name="contract_no"
        label="合同编号"
        placeholder="留空则自动生成"
        colProps={{ span: 12 }}
      />
      <Col span={12}>
        <ProForm.Item
          name="customer_id"
          label="客户"
          extra="或直接选下方商机,客户自动带入"
          dependencies={['opportunity_id']}
          rules={[
            ({ getFieldValue }: { getFieldValue: (name: string) => unknown }) => ({
              validator: (_: unknown, value?: number) =>
                value || getFieldValue('opportunity_id')
                  ? Promise.resolve()
                  : Promise.reject(new Error('请选择客户(或直接选商机自动带入)')),
            }),
          ]}
        >
          <CustomerSelect
            extraOptions={preset?.customer_id && preset.customer_name ? [{ label: preset.customer_name, value: preset.customer_id }] : undefined}
          />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item
          name="opportunity_id"
          label="关联商机"
          tooltip="推荐顺序:先选客户再选该客户的商机;也可只选商机,客户将自动带入"
          extra={!selectedCustomerId && !editing ? '未选客户时商机列表不可选,请先选客户' : undefined}
        >
          <OpportunitySelect
            customerId={selectedCustomerId}
            disabled={!selectedCustomerId}
            placeholder={selectedCustomerId ? '选择该客户的商机' : '请先选择客户'}
            extraOptions={preset?.opportunity_id && preset.customer_name ? [{ label: preset.customer_name ? `${preset.name ?? '商机'}` : '商机', value: preset.opportunity_id }] : undefined}
          />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item
          name="total_amount"
          label="合同金额"
          extra={inlineItems.some((it) => it.product_name.trim()) ? '已按产品明细成交小计自动汇总(明细驱动)' : '未填明细时手动输入'}
        >
          <InputNumber
            min={0}
            precision={2}
            style={{ width: '100%' }}
            placeholder="合同金额"
            disabled={inlineItems.some((it) => it.product_name.trim())}
          />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="signed_date" label="签订日期">
          <DatePicker style={{ width: '100%' }} placeholder="选择日期" />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="start_date" label="开始日期">
          <DatePicker style={{ width: '100%' }} placeholder="选择日期" />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="end_date" label="结束日期">
          <DatePicker style={{ width: '100%' }} placeholder="选择日期" />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="stage" label="阶段">
          <DictSelect code="CONTRACT_STAGE" placeholder="选择阶段" />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="owner_id" label="负责人">
          <UserSelect
            extraOptions={preset?.owner_id && preset.owner_name ? [{ label: preset.owner_name, value: preset.owner_id }] : undefined}
          />
        </ProForm.Item>
      </Col>
      <ProFormTextArea
        name="content"
        label="合同内容"
        placeholder="合同内容"
        colProps={{ span: 24 }}
      />

      {/* 产品明细(内联编辑;提交时随合同同事务落库,合同金额=Σ成交小计) */}
      <Col span={24}>
        <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--ant-color-text-secondary)' }}>
            产品明细{inlineItems.length ? `(成交合计 ${money(itemTotal)})` : '(可选;填写后合同金额自动按明细汇总)'}
          </span>
          <Button size="small" icon={<PlusOutlined />} onClick={addItem}>
            添加产品
          </Button>
        </div>
        {inlineItems.length > 0 && (
          <Table<InlineItem>
            rowKey="key"
            size="small"
            dataSource={inlineItems}
            pagination={false}
            scroll={{ x: 940 }}
            locale={{ emptyText: ' ' }}
            columns={[
              {
                title: '产品',
                width: 280,
                render: (_: unknown, it: InlineItem) => (
                  <Select
                    showSearch
                    optionFilterProp="label"
                    placeholder="从产品库选择或下方手填"
                    style={{ width: '100%' }}
                    value={it.product_id}
                    loading={productLoading}
                    options={products.map((p) => ({
                      label: `${p.name}(${money(p.standard_price)}/${p.unit || '件'})`,
                      value: p.id,
                    }))}
                    onChange={(value?: number) => {
                      const p = products.find((x) => x.id === value)
                      if (p) {
                        updateItem(it.key, {
                          product_id: p.id,
                          product_name: p.name,
                          unit: p.unit || '件',
                          unit_price: Number(p.standard_price) || 0,
                        })
                      }
                    }}
                    allowClear
                    onClear={() => updateItem(it.key, { product_id: undefined })}
                  />
                ),
              },
              {
                title: '产品名称',
                width: 170,
                render: (_: unknown, it: InlineItem) => (
                  <input
                    value={it.product_name}
                    onChange={(e) => updateItem(it.key, { product_name: e.target.value, product_id: undefined })}
                    placeholder="产品名称"
                    style={{ width: '100%', border: '1px solid var(--ant-color-border)', borderRadius: 6, padding: '4px 8px' }}
                  />
                ),
              },
              {
                title: '数量',
                width: 85,
                render: (_: unknown, it: InlineItem) => (
                  <InputNumber
                    min={0.01}
                    precision={2}
                    value={it.quantity}
                    onChange={(v) => updateItem(it.key, { quantity: Number(v) || 1 })}
                    style={{ width: '100%' }}
                  />
                ),
              },
              {
                title: '单位',
                width: 75,
                render: (_: unknown, it: InlineItem) => (
                  <input
                    value={it.unit}
                    onChange={(e) => updateItem(it.key, { unit: e.target.value })}
                    placeholder="套"
                    style={{ width: '100%', border: '1px solid var(--ant-color-border)', borderRadius: 6, padding: '4px 8px' }}
                  />
                ),
              },
              {
                title: '单价',
                width: 100,
                render: (_: unknown, it: InlineItem) => (
                  <InputNumber
                    min={0}
                    precision={2}
                    value={it.unit_price}
                    onChange={(v) => updateItem(it.key, { unit_price: Number(v) || 0 })}
                    style={{ width: '100%' }}
                  />
                ),
              },
              {
                title: '折扣',
                width: 80,
                render: (_: unknown, it: InlineItem) => (
                  <InputNumber
                    min={0.01}
                    max={1}
                    step={0.05}
                    precision={2}
                    value={it.discount}
                    onChange={(v) => updateItem(it.key, { discount: Number(v) || 1 })}
                    style={{ width: '100%' }}
                  />
                ),
              },
              {
                title: '成交小计',
                width: 110,
                align: 'right' as const,
                render: (_: unknown, it: InlineItem) => (
                  <span>{money(Number(it.quantity || 0) * Number(it.unit_price || 0) * (it.discount ?? 1))}</span>
                ),
              },
              {
                title: '',
                width: 45,
                render: (_: unknown, it: InlineItem) => (
                  <Popconfirm title="删除该明细?" onConfirm={() => removeItem(it.key)}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                ),
              },
            ]}
          />
        )}
      </Col>
    </ModalForm>
  )
}
