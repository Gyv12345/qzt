import { useEffect } from 'react'
import { App } from 'antd'
import { useTranslation } from 'react-i18next'
import { ModalForm, ProForm, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import CustomerSelect from '../../../components/CustomerSelect'
import { createTicket, getTicket, updateTicket } from '../../../services/crm'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

// 问题类型选项:value 为后端存储的中文字典值,不参与 i18n(见报告说明)
const CATEGORY_OPTIONS = [
  { label: '产品故障', value: '产品故障' },
  { label: '使用咨询', value: '使用咨询' },
  { label: '功能需求', value: '功能需求' },
  { label: '投诉', value: '投诉' },
  { label: '其他', value: '其他' },
]

interface FormValues {
  title: string
  description?: string
  customer_id?: number
  contact_name?: string
  contact_phone?: string
  category?: string
  priority: number
}

export default function TicketEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()
  // 优先级选项(组件内构造,接入 i18n)
  const PRIORITY_OPTIONS = [
    { label: t('ticket.priorityLow'), value: 1 },
    { label: t('ticket.priorityMedium'), value: 2 },
    { label: t('ticket.priorityHigh'), value: 3 },
    { label: t('ticket.priorityUrgent'), value: 4 },
  ]

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getTicket(editingId).then((detail) => {
        const t = detail.ticket
        form.setFieldsValue({
          title: t.title,
          description: t.description,
          customer_id: t.customer_id || undefined,
          contact_name: t.contact_name,
          contact_phone: t.contact_phone,
          category: t.category,
          priority: t.priority,
        })
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ priority: 2 })
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      description: values.description || '',
      customer_id: values.customer_id,
      contact_name: values.contact_name || '',
      contact_phone: values.contact_phone || '',
      category: values.category || '',
      priority: values.priority,
    }
    if (editingId) {
      await updateTicket(editingId, payload)
      message.success(t('ticket.edit.updated'))
    } else {
      await createTicket(payload)
      message.success(t('ticket.edit.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('ticket.edit.titleEdit') : t('ticket.edit.titleAdd')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={600}
      grid
    >
      <ProFormText name="title" label={t('shared.title')} rules={[{ required: true, message: t('ticket.edit.titleRequired') }]} colProps={{ span: 24 }} />
      <ProForm.Item name="customer_id" label={t('shared.customer')} colProps={{ span: 12 }}>
        <CustomerSelect placeholder={t('ticket.edit.customerPlaceholder')} />
      </ProForm.Item>
      <ProFormSelect name="category" label={t('ticket.edit.category')} options={CATEGORY_OPTIONS} colProps={{ span: 12 }} />
      <ProFormText name="contact_name" label={t('shared.contact')} colProps={{ span: 12 }} />
      <ProFormText name="contact_phone" label={t('ticket.edit.contactPhone')} colProps={{ span: 12 }} />
      <ProFormSelect name="priority" label={t('shared.priority')} options={PRIORITY_OPTIONS} colProps={{ span: 12 }} />
      <ProFormTextArea name="description" label={t('ticket.edit.description')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
