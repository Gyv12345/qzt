import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDatePicker, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import CustomerSelect from '../../components/CustomerSelect'
import UserSelect from '../../components/UserSelect'
import { createProject, getProject, updateProject } from '../../services/project'
import { PRIORITY_MAP } from '../../types/project'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  name: string
  description?: string
  customer_id?: number
  contract_id?: number
  manager_id?: number
  priority: number
  start_date?: string
  end_date?: string
  tags?: string
}

export default function ProjectEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('project')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getProject(editingId).then((detail) => {
        const p = detail.project
        form.setFieldsValue({
          name: p.name,
          description: p.description,
          customer_id: p.customer_id || undefined,
          contract_id: p.contract_id || undefined,
          manager_id: p.manager_id || undefined,
          priority: p.priority,
          start_date: p.start_date ? p.start_date.slice(0, 10) : undefined,
          end_date: p.end_date?.slice(0, 10),
          tags: p.tags,
        })
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ priority: 2 })
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      name: values.name,
      description: values.description || '',
      customer_id: values.customer_id,
      contract_id: values.contract_id,
      manager_id: values.manager_id,
      priority: values.priority,
      start_date: values.start_date || '',
      end_date: values.end_date || '',
      tags: values.tags || '',
    }
    if (editingId) {
      await updateProject(editingId, payload)
      message.success(t('edit.updated'))
    } else {
      await createProject(payload)
      message.success(t('edit.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('edit.editTitle') : t('edit.createTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={680}
      grid
    >
      <ProFormText name="name" label={t('edit.name')} rules={[{ required: true, message: t('edit.required') }]} colProps={{ span: 24 }} />
      <ProForm.Item name="customer_id" label={t('edit.customer')} colProps={{ span: 12 }}>
        <CustomerSelect placeholder={t('edit.customerPlaceholder')} />
      </ProForm.Item>
      <ProForm.Item name="manager_id" label={t('edit.manager')} colProps={{ span: 12 }}>
        <UserSelect placeholder={t('edit.managerPlaceholder')} />
      </ProForm.Item>
      <ProFormSelect
        name="priority"
        label={t('edit.priority')}
        options={Object.entries(PRIORITY_MAP).map(([k, v]) => ({ label: t(v.textKey), value: Number(k) }))}
        colProps={{ span: 12 }}
      />
      <ProFormDatePicker name="start_date" label={t('edit.startDate')} colProps={{ span: 12 }} />
      <ProFormDatePicker name="end_date" label={t('edit.endDate')} colProps={{ span: 12 }} />
      <ProFormText name="tags" label={t('edit.tags')} placeholder={t('edit.tagsPlaceholder')} colProps={{ span: 12 }} />
      <ProFormTextArea name="description" label={t('edit.description')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
