import { App } from 'antd'
import { ModalForm, ProForm, ProFormDatePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { createPerformance } from '../../../services/hrm'
import { listEmployees } from '../../../services/hrm'
import { useEffect, useState } from 'react'

interface EditModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  employee_id: number
  employee_name?: string
  dept_name?: string
  period: string
  start_date: string
  end_date: string
  reviewer_id?: number
  items: { item_name: string; weight?: string; target_desc?: string }[]
}

export default function PerfEditModal({ open, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()
  const [employees, setEmployees] = useState<{ label: string; value: number }[]>([])

  useEffect(() => {
    if (open) {
      form.resetFields()
      listEmployees({ page: 1, page_size: 100 }).then((res) => {
        setEmployees(res.list.map((e) => ({ label: `${e.name}(${e.emp_no})`, value: e.id })))
      })
    }
  }, [open, form])

  const handleSubmit = async (values: FormValues) => {
    await createPerformance({
      title: values.title,
      employee_id: values.employee_id,
      period: values.period || '',
      start_date: values.start_date,
      end_date: values.end_date,
      reviewer_id: values.reviewer_id,
      items: values.items || [],
    })
    message.success(t('performance.created'))
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={t('performance.modalTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={680}
      initialValues={{ items: [{ item_name: '', weight: '100' }] }}
      grid
    >
      <ProFormText name="title" label={t('performance.perfTitleLabel')} rules={[{ required: true, message: t('performance.inputRequired') }]} colProps={{ span: 24 }} />
      <ProFormSelect name="employee_id" label={t('performance.reviewee')} options={employees} rules={[{ required: true, message: t('performance.selectRequired') }]} colProps={{ span: 12 }} />
      <ProFormText name="period" label={t('performance.periodLabel')} placeholder={t('performance.periodPlaceholder')} colProps={{ span: 12 }} />
      <ProFormDatePicker name="start_date" label={t('performance.startDate')} rules={[{ required: true, message: t('performance.selectRequired') }]} colProps={{ span: 12 }} />
      <ProFormDatePicker name="end_date" label={t('performance.endDate')} rules={[{ required: true, message: t('performance.selectRequired') }]} colProps={{ span: 12 }} />
      <ProForm.Group>
        <ProFormText name="items[0].item_name" label={t('performance.itemName1')} rules={[{ required: true, message: t('performance.inputRequired') }]} colProps={{ span: 16 }} />
        <ProFormDigit name="items[0].weight" label={t('performance.weight')} min={0} max={100} fieldProps={{ precision: 0 }} colProps={{ span: 8 }} />
      </ProForm.Group>
      <ProFormTextArea name="items[0].target_desc" label={t('performance.targetDesc')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
