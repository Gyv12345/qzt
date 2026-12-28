import { useEffect } from 'react'
import { App, Col, DatePicker, Form, Input, InputNumber } from 'antd'
import { ModalForm, ProForm, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import dayjs, { type Dayjs } from 'dayjs'
import CustomerSelect from '../../../components/CustomerSelect'
import UserSelect from '../../../components/UserSelect'
import { createOpportunity, updateOpportunity } from '../../../services/crm'
import type { CrmOpportunity, CrmOpportunityPayload } from '../../../types/crm'

export interface OpportunityFormValues {
  name: string
  opportunity_no?: string
  customer_id: number
  expected_amount?: number
  expected_close_date?: Dayjs
  stage?: string
  probability?: number
  owner_id?: number
  description?: string
}

interface EditModalProps {
  open: boolean
  editing: CrmOpportunity | null
  /** 阶段下拉选项 */
  stageOptions: { label: string; value: string }[]
  /** 新建时默认阶段(第一个阶段) */
  defaultStage?: string
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  /** 快捷入口预填客户:存在时新建客户锁定为该客户(只读展示),编辑场景忽略 */
  presetCustomer?: { id: number; name: string } | null
}

export default function OpportunityEditModal({
  open,
  editing,
  stageOptions,
  defaultStage,
  onOpenChange,
  onSuccess,
  presetCustomer,
}: EditModalProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const [form] = Form.useForm<OpportunityFormValues>()

  useEffect(() => {
    if (!open) return
    if (editing) {
      form.setFieldsValue({
        name: editing.name,
        opportunity_no: editing.opportunity_no || undefined,
        customer_id: editing.customer_id,
        expected_amount: editing.expected_amount ? Number(editing.expected_amount) : undefined,
        expected_close_date: editing.expected_close_date ? dayjs(editing.expected_close_date) : undefined,
        stage: editing.stage,
        probability: editing.probability ?? undefined,
        owner_id: editing.owner_id ?? undefined,
        description: editing.description,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({
        stage: defaultStage,
        // 快捷入口(客户详情商机面板):客户预填锁定
        ...(presetCustomer?.id ? { customer_id: presetCustomer.id } : {}),
      })
    }
  }, [open, editing, defaultStage, form, presetCustomer])

  const handleSubmit = async (values: OpportunityFormValues) => {
    const payload: CrmOpportunityPayload = {
      name: values.name,
      opportunity_no: values.opportunity_no,
      customer_id: values.customer_id ?? presetCustomer?.id,
      expected_amount: values.expected_amount,
      expected_close_date: values.expected_close_date
        ? values.expected_close_date.format('YYYY-MM-DD')
        : undefined,
      stage: editing ? undefined : values.stage,
      probability: values.probability,
      owner_id: values.owner_id,
      description: values.description,
    }
    if (editing) {
      await updateOpportunity(editing.id, payload)
      message.success(t('opp.edit.updated'))
    } else {
      await createOpportunity(payload)
      message.success(t('opp.edit.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<OpportunityFormValues>
      title={editing ? t('opp.edit.editTitle') : t('opp.edit.addTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText
        name="name"
        label={t('opp.fields.oppName')}
        rules={[{ required: true, message: t('opp.edit.nameRequired') }]}
        colProps={{ span: 12 }}
      />
      <ProFormText
        name="opportunity_no"
        label={t('opp.fields.oppNo')}
        placeholder={t('opp.edit.autoGenPlaceholder')}
        colProps={{ span: 12 }}
      />
      {presetCustomer && !editing ? (
        <Col span={12}>
          <Form.Item label={t('common.customer')}>
            <Input value={presetCustomer.name} disabled />
          </Form.Item>
        </Col>
      ) : (
        <Col span={12}>
          <ProForm.Item
            name="customer_id"
            label={t('common.customer')}
            rules={[{ required: true, message: t('opp.edit.customerRequired') }]}
          >
            <CustomerSelect />
          </ProForm.Item>
        </Col>
      )}
      <Col span={12}>
        <ProForm.Item name="expected_amount" label={t('opp.fields.expectedAmount')}>
          <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder={t('opp.edit.amountPlaceholder')} />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="expected_close_date" label={t('opp.fields.expectedCloseDate')}>
          <DatePicker style={{ width: '100%' }} />
        </ProForm.Item>
      </Col>
      {!editing && (
        <ProFormSelect
          name="stage"
          label={t('common.stage')}
          options={stageOptions}
          placeholder={t('common.selectStage')}
          colProps={{ span: 12 }}
        />
      )}
      <Col span={12}>
        <ProForm.Item name="probability" label={t('opp.edit.probability')}>
          <InputNumber min={0} max={100} style={{ width: '100%' }} placeholder="0-100" />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="owner_id" label={t('common.owner')}>
          <UserSelect />
        </ProForm.Item>
      </Col>
      <ProFormTextArea
        name="description"
        label={t('common.description')}
        fieldProps={{ rows: 3 }}
        colProps={{ span: 24 }}
      />
    </ModalForm>
  )
}
