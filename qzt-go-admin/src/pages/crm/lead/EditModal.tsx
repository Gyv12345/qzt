import { useEffect, useState } from 'react'
import { App, Col, Form, Select } from 'antd'
import { useTranslation } from 'react-i18next'
import { ModalForm, ProForm, ProFormText } from '@ant-design/pro-components'
import DedupAlert from '../../../components/DedupAlert'
import DictSelect from '../../../components/DictSelect'
import UserSelect from '../../../components/UserSelect'
import CustomFieldItem, { buildFieldValueMap, fieldName, serializeFieldValues } from '../../../components/CustomFields'
import { createLead, getLead, updateLead } from '../../../services/lead'
import { listCustomFields } from '../../../services/crm'
import type { CrmCustomField } from '../../../types/crm'
import type { CrmLead, CrmLeadPayload } from '../../../types/lead'

export interface LeadFormValues {
  name: string
  lead_no?: string
  contact_name?: string
  phone?: string
  email?: string
  company?: string
  level?: string
  source?: string
  industry?: string
  status?: number
  owner_id?: number
}

interface EditModalProps {
  open: boolean
  editing: CrmLead | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

/** 线索新增/编辑表单:基础字段 + LEAD 自定义字段 + 名称/电话查重提示 */
export default function LeadEditModal({ open, editing, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const [form] = Form.useForm<LeadFormValues>()
  // 状态选项(组件内构造,接入 i18n)
  const STATUS_OPTIONS = [
    { label: t('lead.status.new'), value: 1 },
    { label: t('lead.status.following'), value: 2 },
    { label: t('lead.status.converted'), value: 3 },
    { label: t('lead.status.invalid'), value: 4 },
  ]
  // 表单内名称/电话(查重提示联动)
  const watchName = Form.useWatch('name', form)
  const watchPhone = Form.useWatch('phone', form)
  // 自定义字段定义与值(field_id -> value)
  const [customFields, setCustomFields] = useState<CrmCustomField[]>([])
  const [fieldValues, setFieldValues] = useState<Map<string, unknown>>(new Map())

  const ensureCustomFields = async () => {
    if (customFields.length) return customFields
    const defs = await listCustomFields('LEAD')
    setCustomFields(defs)
    return defs
  }

  // 弹窗打开即拉取字段定义(新增时 editing 为空,不走下方回填逻辑,也必须展示自定义字段);
  // 每次打开重新拉,保证配置页新增/删除的字段即时生效
  useEffect(() => {
    if (!open) return
    listCustomFields('LEAD')
      .then(setCustomFields)
      .catch(() => {})
  }, [open])

  // 打开编辑时拉详情(含自定义字段值)回填
  useEffect(() => {
    if (!open || !editing) return
    let cancelled = false
    ;(async () => {
      const defs = await ensureCustomFields()
      const detail = await getLead(editing.id)
      if (cancelled) return
      form.setFieldsValue({
        name: detail.lead.name,
        lead_no: detail.lead.lead_no || undefined,
        contact_name: detail.lead.contact_name || undefined,
        phone: detail.lead.phone || undefined,
        email: detail.lead.email || undefined,
        company: detail.lead.company || undefined,
        level: detail.lead.level || undefined,
        source: detail.lead.source || undefined,
        industry: detail.lead.industry || undefined,
        status: detail.lead.status,
      })
      setFieldValues(buildFieldValueMap(defs, detail.fields ?? {}))
    })().catch(() => {})
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing])

  const handleOpenChange = (next: boolean) => {
    // 关闭时清空表单与自定义字段值,下次新增从空白开始
    if (!next) {
      setFieldValues(new Map())
      form.resetFields()
    }
    onOpenChange(next)
  }

  const handleSubmit = async (values: LeadFormValues) => {
    const payload: CrmLeadPayload = {
      name: values.name,
      lead_no: values.lead_no || undefined,
      contact_name: values.contact_name || undefined,
      phone: values.phone || undefined,
      email: values.email || undefined,
      company: values.company || undefined,
      level: values.level,
      source: values.source,
      industry: values.industry,
      fields: serializeFieldValues(fieldValues),
    }
    if (editing) {
      await updateLead(editing.id, { ...payload, status: values.status })
      message.success(t('lead.edit.updated'))
    } else {
      await createLead({ ...payload, owner_id: values.owner_id })
      message.success(t('lead.edit.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<LeadFormValues>
      title={editing ? t('lead.edit.titleEdit') : t('lead.edit.titleAdd')}
      form={form}
      open={open}
      onOpenChange={handleOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <Col span={24}>
        <DedupAlert
          name={watchName}
          phone={watchPhone}
          excludeType="LEAD"
          excludeId={editing?.id}
          excludeCustomerIds={editing?.converted_customer_id ? [editing.converted_customer_id] : undefined}
        />
      </Col>
      <ProFormText
        name="name"
        label={t('shared.leadName')}
        rules={[{ required: true, message: t('lead.edit.nameRequired') }]}
        colProps={{ span: 12 }}
      />
      <ProFormText name="lead_no" label={t('shared.leadNo')} placeholder={t('lead.edit.noPlaceholder')} colProps={{ span: 12 }} />
      <ProFormText name="contact_name" label={t('shared.contact')} colProps={{ span: 12 }} />
      <ProFormText name="phone" label={t('shared.phone')} colProps={{ span: 12 }} />
      <ProFormText name="email" label={t('shared.email')} colProps={{ span: 12 }} />
      <ProFormText name="company" label={t('shared.company')} colProps={{ span: 12 }} />
      <Col span={12}>
        <ProForm.Item name="level" label={t('shared.level')}>
          <DictSelect code="LEAD_LEVEL" placeholder={t('lead.edit.levelPlaceholder')} />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="source" label={t('shared.source')}>
          <DictSelect code="LEAD_SOURCE" placeholder={t('lead.edit.sourcePlaceholder')} />
        </ProForm.Item>
      </Col>
      <Col span={12}>
        <ProForm.Item name="industry" label={t('shared.industry')}>
          <DictSelect code="INDUSTRY" placeholder={t('lead.edit.industryPlaceholder')} />
        </ProForm.Item>
      </Col>
      {editing && (
        <Col span={12}>
          <ProForm.Item name="status" label={t('shared.status')}>
            <Select options={STATUS_OPTIONS} placeholder={t('lead.edit.statusPlaceholder')} />
          </ProForm.Item>
        </Col>
      )}
      {!editing && (
        <Col span={12}>
          <ProForm.Item name="owner_id" label={t('shared.owner')}>
            <UserSelect placeholder={t('lead.edit.ownerPlaceholder')} />
          </ProForm.Item>
        </Col>
      )}
      {customFields.map((f) => (
        <Col span={12} key={f.id}>
          <ProForm.Item label={fieldName(f)}>
            <CustomFieldItem
              field={f}
              value={fieldValues.get(f.id)}
              onChange={(v) => {
                const next = new Map(fieldValues)
                if (v === undefined || v === null || v === '') next.delete(f.id)
                else next.set(f.id, v)
                setFieldValues(next)
              }}
            />
          </ProForm.Item>
        </Col>
      ))}
    </ModalForm>
  )
}
