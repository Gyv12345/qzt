import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDatePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createTrip, getTrip, updateTrip } from '../../../services/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  destination: string
  start_date: string
  end_date: string
  purpose?: string
  transport?: string
  budget_amount?: number
  description?: string
}

const TRANSPORT_OPTIONS = [
  { labelKey: 'trip.transport.plane', value: '飞机' },
  { labelKey: 'trip.transport.highSpeed', value: '高铁' },
  { labelKey: 'trip.transport.train', value: '火车' },
  { labelKey: 'trip.transport.selfDrive', value: '自驾' },
  { labelKey: 'trip.transport.other', value: '其他' },
]

export default function TripEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getTrip(editingId).then((t) => {
        form.setFieldsValue({
          title: t.title,
          destination: t.destination,
          start_date: t.start_date?.slice(0, 10),
          end_date: t.end_date?.slice(0, 10),
          purpose: t.purpose,
          transport: t.transport,
          budget_amount: t.budget_amount ? Number(t.budget_amount) : undefined,
          description: t.description,
        })
      })
    } else {
      form.resetFields()
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      destination: values.destination,
      start_date: values.start_date,
      end_date: values.end_date,
      purpose: values.purpose || '',
      transport: values.transport || '',
      budget_amount: values.budget_amount ? String(values.budget_amount) : '',
      description: values.description || '',
    }
    if (editingId) {
      await updateTrip(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createTrip(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('trip.editTitle') : t('trip.addTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText name="title" label={t('trip.titleLabel')} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 24 }} />
      <ProFormText name="destination" label={t('trip.colDestination')} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 12 }} />
      <ProFormSelect name="transport" label={t('trip.transportLabel')} options={TRANSPORT_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 12 }} />
      <ProFormDatePicker name="start_date" label={t('trip.departDate')} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} />
      <ProFormDatePicker name="end_date" label={t('trip.returnDate')} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} />
      <ProFormDigit name="budget_amount" label={t('trip.budget')} min={0} precision={2} fieldProps={{ addonBefore: '¥' }} colProps={{ span: 12 }} />
      <ProFormTextArea name="purpose" label={t('trip.purpose')} colProps={{ span: 24 }} />
      <ProFormTextArea name="description" label={t('trip.description')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
