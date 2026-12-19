import { useEffect, useState } from 'react'
import { App, Button, Col, DatePicker, Form, InputNumber, Popconfirm, Select, Table, Typography } from 'antd'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormText,
  ProFormTextArea,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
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
  /** 工商抬头(表单无控件,编辑时原样回传防被清空) */
  title_id?: number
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
  const { t } = useTranslation('crmDeal')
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
        // 编辑接口全量覆盖语义:表单没有抬头控件,原样带回防清空
        title_id: editing.title_id ?? undefined,
        total_amount: Number(editing.total_amount),
        signed_date: editing.signed_date ? dayjs(editing.signed_date) : undefined,
        start_date: editing.start_date ? dayjs(editing.start_date) : undefined,
        end_date: editing.end_date ? dayjs(editing.end_date) : undefined,
        stage: editing.stage || undefined,
        owner_id: editing.owner_id ?? undefined,
        content: editing.content,
      })
      // 编辑模式不展示内联明细:更新接口不接收明细(明细在详情抽屉「产品明细」页维护),
      // 残留上次新建时的明细行会在提交时把合同金额覆盖成它们的合计
      setInlineItems([])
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
      title_id: values.title_id,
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
      message.success(t('contract.edit.updated'))
    } else {
      await createContract(payload)
      message.success(t('contract.edit.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<ContractFormValues>
      title={editing ? t('contract.edit.editTitle') : t('contract.edit.addTitle')}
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
        label={t('common.contractName')}
        rules={[{ required: true, message: t('contract.edit.nameRequired') }]}
        placeholder={t('common.contractName')}
        colProps={{ span: 12 }}
      />
      <ProFormText
        name="contract_no"
        label={t('common.contractNo')}
        placeholder={t('contract.edit.autoGenPlaceholder')}
        colProps={{ span: 12 }}
      />
      <Col span={12}>
        <ProForm.Item
          name="customer_id"
          label={t('common.customer')}
          extra={t('contract.edit.customerExtra')}
          dependencies={['opportunity_id']}
          rules={[
            ({ getFieldValue }: { getFieldValue: (name: string) => unknown }) => ({
              validator: (_: unknown, value?: number) =>
                value || getFieldValue('opportunity_id')
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('contract.edit.customerRequired'))),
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
          label={t('contract.edit.oppLabel')}
          tooltip={t('contract.edit.oppTooltip')}
          extra={!selectedCustomerId && !editing ? t('contract.edit.oppExtra') : undefined}
        >
          <OpportunitySelect
            customerId={selectedCustomerId}
            disabled={!selectedCustomerId}
            placeholder={selectedCustomerId ? t('contract.edit.oppPlaceholder') : t('contract.edit.customerFirstPlaceholder')}
            extraOptions={preset?.opportunity_id && preset.customer_name ? [{ label: preset.customer_name ? `${preset.name ?? t('contract.edit.oppFallback')}` : t('contract.edit.oppFallback'), value: preset.opportunity_id }] : undefined}
          />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item
          name="total_amount"
          label={t('common.contractAmount')}
          extra={editing
            ? t('contract.edit.amountEditExtra')
            : inlineItems.some((it) => it.product_name.trim()) ? t('contract.edit.amountAutoExtra') : t('contract.edit.amountManualExtra')}
        >
          <InputNumber
            min={0}
            precision={2}
            style={{ width: '100%' }}
            placeholder={t('common.contractAmount')}
            disabled={inlineItems.some((it) => it.product_name.trim())}
          />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="signed_date" label={t('common.signedDate')}>
          <DatePicker style={{ width: '100%' }} placeholder={t('contract.edit.selectDate')} />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="start_date" label={t('common.startDate')}>
          <DatePicker style={{ width: '100%' }} placeholder={t('contract.edit.selectDate')} />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="end_date" label={t('common.endDate')}>
          <DatePicker style={{ width: '100%' }} placeholder={t('contract.edit.selectDate')} />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="stage" label={t('common.stage')}>
          <DictSelect code="CONTRACT_STAGE" placeholder={t('common.selectStage')} />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="owner_id" label={t('common.owner')}>
          <UserSelect
            extraOptions={preset?.owner_id && preset.owner_name ? [{ label: preset.owner_name, value: preset.owner_id }] : undefined}
          />
        </ProForm.Item>
      </Col>
      <ProFormTextArea
        name="content"
        label={t('contract.edit.content')}
        placeholder={t('contract.edit.content')}
        colProps={{ span: 24 }}
      />

      {/* 产品明细(内联编辑;仅创建时随合同同事务落库,合同金额=Σ成交小计)。
          编辑模式只给指引:明细在详情抽屉维护,合同金额随明细自动更新 */}
      {editing && (
        <Col span={24}>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {t('contract.edit.itemsManagedInDetail')}
          </Typography.Text>
        </Col>
      )}
      {!editing && (
      <Col span={24}>
        <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--ant-color-text-secondary)' }}>
            {t('contract.edit.itemsTitle')}
            {inlineItems.length ? t('contract.edit.itemsTotal', { amount: money(itemTotal) }) : t('contract.edit.itemsOptional')}
          </span>
          <Button size="small" icon={<PlusOutlined />} onClick={addItem}>
            {t('contract.edit.addProduct')}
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
                title: t('common.productName'),
                width: 280,
                render: (_: unknown, it: InlineItem) => (
                  <Select
                    showSearch
                    optionFilterProp="label"
                    placeholder={t('contract.edit.selectFromLibrary')}
                    style={{ width: '100%' }}
                    value={it.product_id}
                    loading={productLoading}
                    options={products.map((p) => ({
                      label: `${p.name}(${money(p.standard_price)}/${p.unit || t('common.unitPiece')})`,
                      value: p.id,
                    }))}
                    onChange={(value?: number) => {
                      const p = products.find((x) => x.id === value)
                      if (p) {
                        updateItem(it.key, {
                          product_id: p.id,
                          product_name: p.name,
                          unit: p.unit || t('common.unitPiece'),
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
                title: t('common.productName'),
                width: 170,
                render: (_: unknown, it: InlineItem) => (
                  <input
                    value={it.product_name}
                    onChange={(e) => updateItem(it.key, { product_name: e.target.value, product_id: undefined })}
                    placeholder={t('common.productName')}
                    style={{ width: '100%', border: '1px solid var(--ant-color-border)', borderRadius: 6, padding: '4px 8px' }}
                  />
                ),
              },
              {
                title: t('common.quantity'),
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
                title: t('common.unit'),
                width: 75,
                render: (_: unknown, it: InlineItem) => (
                  <input
                    value={it.unit}
                    onChange={(e) => updateItem(it.key, { unit: e.target.value })}
                    placeholder={t('contract.edit.unitPlaceholder')}
                    style={{ width: '100%', border: '1px solid var(--ant-color-border)', borderRadius: 6, padding: '4px 8px' }}
                  />
                ),
              },
              {
                title: t('common.unitPrice'),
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
                title: t('common.discount'),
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
                title: t('common.subtotal'),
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
                  <Popconfirm title={t('contract.edit.deleteItemConfirm')} onConfirm={() => removeItem(it.key)}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                ),
              },
            ]}
          />
        )}
      </Col>
      )}
    </ModalForm>
  )
}
