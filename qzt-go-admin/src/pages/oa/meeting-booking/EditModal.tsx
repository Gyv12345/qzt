import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDateTimePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createMeetingBooking, getMeetingBooking, updateMeetingBooking, listMeetingRooms } from '../../../services/oa'
import type { OaMeetingRoom } from '../../../types/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  room_id: number
  start_time: string
  end_time: string
  attendees?: number
  topic?: string
  remark?: string
}

const defaultTime = (offsetHours: number) => {
  const d = new Date()
  d.setHours(d.getHours() + offsetHours, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export default function MeetingBookingEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()
  const [rooms, setRooms] = useState<OaMeetingRoom[]>([])

  useEffect(() => {
    if (open) {
      listMeetingRooms({ page: 1, page_size: 100 }).then((res) => setRooms(res.list || []))
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getMeetingBooking(editingId).then((r) => {
        form.setFieldsValue({
          title: r.title,
          room_id: r.room_id,
          start_time: r.start_time,
          end_time: r.end_time,
          attendees: r.attendees,
          topic: r.topic,
          remark: r.remark,
        })
      })
    } else {
      form.resetFields()
      form.setFieldsValue({
        start_time: defaultTime(1),
        end_time: defaultTime(2),
        attendees: 5,
      })
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      room_id: values.room_id,
      start_time: values.start_time,
      end_time: values.end_time,
      attendees: values.attendees || 0,
      topic: values.topic || '',
      remark: values.remark || '',
    }
    if (editingId) {
      await updateMeetingBooking(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createMeetingBooking(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  const roomOptions = rooms
    .filter((r) => r.status === 'ENABLED')
    .map((r) => ({
      label: `${r.name} (${r.capacity}${t('meetingBooking.peopleSuffix')}${r.location ? '·' + r.location : ''})`,
      value: r.id,
    }))

  return (
    <ModalForm<FormValues>
      title={editingId ? t('meetingBooking.editTitle') : t('meetingBooking.addTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText name="title" label={t('meetingBooking.titleLabel')} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 24 }} />
      <ProFormSelect
        name="room_id"
        label={t('meetingBooking.colRoom')}
        options={roomOptions}
        rules={[{ required: true, message: t('common.requiredSelect') }]}
        colProps={{ span: 24 }}
        placeholder={rooms.length === 0 ? t('meetingBooking.addRoomFirst') : t('common.requiredSelect')}
      />
      <ProFormDateTimePicker name="start_time" label={t('meetingBooking.colStart')} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} fieldProps={{ style: { width: '100%' }, format: 'YYYY-MM-DD HH:mm:ss' }} />
      <ProFormDateTimePicker name="end_time" label={t('meetingBooking.colEnd')} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} fieldProps={{ style: { width: '100%' }, format: 'YYYY-MM-DD HH:mm:ss' }} />
      <ProFormDigit name="attendees" label={t('meetingBooking.attendeesLabel')} min={1} colProps={{ span: 12 }} />
      <ProFormTextArea name="topic" label={t('meetingBooking.topic')} colProps={{ span: 24 }} fieldProps={{ autoSize: { minRows: 2 } }} />
      <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 24 }} fieldProps={{ autoSize: { minRows: 2 } }} />
    </ModalForm>
  )
}
