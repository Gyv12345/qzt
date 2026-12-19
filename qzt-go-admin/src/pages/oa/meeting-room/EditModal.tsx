import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createMeetingRoom, getMeetingRoom, updateMeetingRoom } from '../../../services/oa'
import { MEETING_ROOM_STATUS_OPTIONS, EQUIPMENT_OPTIONS } from '../../../types/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  name: string
  location?: string
  capacity?: number
  equipment?: string[]
  status?: string
  remark?: string
}

export default function MeetingRoomEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getMeetingRoom(editingId).then((r) => {
        form.setFieldsValue({
          name: r.name,
          location: r.location,
          capacity: r.capacity || 10,
          equipment: r.equipment ? r.equipment.split(',').filter(Boolean) : [],
          status: r.status,
          remark: r.remark,
        })
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ status: 'ENABLED', capacity: 10 })
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      name: values.name,
      location: values.location || '',
      capacity: values.capacity || 0,
      equipment: Array.isArray(values.equipment) ? values.equipment.join(',') : '',
      status: values.status || 'ENABLED',
      remark: values.remark || '',
    }
    if (editingId) {
      await updateMeetingRoom(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createMeetingRoom(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('meeting.editTitle') : t('meeting.addTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={560}
      grid
    >
      <ProFormText name="name" label={t('meeting.nameLabel')} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 12 }} />
      <ProFormText name="location" label={t('meeting.colLocation')} colProps={{ span: 12 }} />
      <ProFormDigit name="capacity" label={t('meeting.capacity')} min={1} colProps={{ span: 12 }} />
      <ProFormSelect name="status" label={t('common.status')} options={MEETING_ROOM_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 12 }} />
      <ProFormSelect name="equipment" label={t('meeting.colEquipment')} mode="multiple" options={EQUIPMENT_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 24 }} />
      <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 24 }} fieldProps={{ autoSize: { minRows: 2 } }} />
    </ModalForm>
  )
}
