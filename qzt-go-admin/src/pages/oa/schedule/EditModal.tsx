import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormSelect, ProFormText, ProFormTextArea, ProFormDateTimePicker } from '@ant-design/pro-components'
import { createSchedule, getSchedule, updateSchedule } from '../../../services/oa'
import { SCHEDULE_TYPE_OPTIONS, REMIND_TYPE_OPTIONS, SCHEDULE_STATUS_OPTIONS } from '../../../types/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  event_type?: string
  start_time: string
  end_time: string
  location?: string
  content?: string
  remind_type?: string
  status?: string
}

const today = (offsetHours = 0) => {
  const d = new Date()
  d.setHours(d.getHours() + offsetHours, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export default function ScheduleEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getSchedule(editingId).then((r) => {
        form.setFieldsValue({
          title: r.title,
          event_type: r.event_type,
          start_time: r.start_time,
          end_time: r.end_time,
          location: r.location,
          content: r.content,
          remind_type: r.remind_type,
          status: r.status,
        })
      })
    } else {
      form.resetFields()
      form.setFieldsValue({
        event_type: 'OTHER',
        start_time: today(0),
        end_time: today(1),
        remind_type: 'NONE',
        status: 'PENDING',
      })
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      event_type: values.event_type || 'OTHER',
      start_time: values.start_time,
      end_time: values.end_time,
      location: values.location || '',
      content: values.content || '',
      remind_type: values.remind_type || 'NONE',
      status: values.status || 'PENDING',
    }
    if (editingId) {
      await updateSchedule(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createSchedule(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('schedule.editTitle') : t('schedule.addTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText name="title" label={t('common.title')} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 24 }} />
      <ProFormSelect name="event_type" label={t('common.type')} options={SCHEDULE_TYPE_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 8 }} />
      <ProFormSelect name="remind_type" label={t('schedule.remindLabel')} options={REMIND_TYPE_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 8 }} />
      <ProFormSelect name="status" label={t('common.status')} options={SCHEDULE_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 8 }} />
      <ProFormDateTimePicker name="start_time" label={t('schedule.colStart')} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} fieldProps={{ style: { width: '100%' }, format: 'YYYY-MM-DD HH:mm:ss' }} />
      <ProFormDateTimePicker name="end_time" label={t('schedule.colEnd')} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} fieldProps={{ style: { width: '100%' }, format: 'YYYY-MM-DD HH:mm:ss' }} />
      <ProFormText name="location" label={t('schedule.colLocation')} colProps={{ span: 24 }} />
      <ProFormTextArea name="content" label={t('common.content')} colProps={{ span: 24 }} fieldProps={{ autoSize: { minRows: 2 } }} />
    </ModalForm>
  )
}
