import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createVehicle, getVehicle, updateVehicle } from '../../../services/oa'
import { listUserOptions } from '../../../services/system'
import { VEHICLE_STATUS_OPTIONS } from '../../../types/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  plate_no: string
  vehicle_model?: string
  seats?: number
  status?: string
  owner_id?: number
  remark?: string
}

export default function VehicleEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()
  const [userOptions, setUserOptions] = useState<{ label: string; value: number }[]>([])

  useEffect(() => {
    if (!open) return
    listUserOptions().then((res) => {
      setUserOptions(res.list.map((u) => ({ label: u.nickname || u.username, value: u.id })))
    }).catch(() => {
      // 拦截器已提示
    })
    if (editingId) {
      getVehicle(editingId).then((v) => {
        form.setFieldsValue({
          plate_no: v.plate_no,
          vehicle_model: v.vehicle_model,
          seats: v.seats,
          status: v.status,
          owner_id: v.owner_id ?? undefined,
          remark: v.remark,
        })
      })
    } else {
      form.resetFields()
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      plate_no: values.plate_no,
      vehicle_model: values.vehicle_model || '',
      seats: values.seats ?? 5,
      status: values.status || 'IDLE',
      owner_id: values.owner_id ?? null,
      remark: values.remark || '',
    }
    if (editingId) {
      await updateVehicle(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createVehicle(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('vehicle.editVehicleTitle') : t('vehicle.addVehicle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={560}
      grid
    >
      <ProFormText name="plate_no" label={t('vehicle.col.plateNo')} rules={[{ required: true, message: t('vehicle.form.plateRequired') }]} placeholder={t('vehicle.form.platePlaceholder')} colProps={{ span: 12 }} />
      <ProFormText name="vehicle_model" label={t('vehicle.col.vehicleModel')} placeholder={t('vehicle.form.modelPlaceholder')} colProps={{ span: 12 }} />
      <ProFormDigit name="seats" label={t('vehicle.col.seats')} min={1} max={60} precision={0} fieldProps={{ precision: 0 }} colProps={{ span: 12 }} />
      <ProFormSelect name="status" label={t('vehicle.col.status')} options={VEHICLE_STATUS_OPTIONS.map((o) => ({ value: o.value, label: t(`vehicle.status.${o.value}`, { defaultValue: o.label }) }))} colProps={{ span: 12 }} />
      <ProFormSelect
        name="owner_id"
        label={t('vehicle.col.owner')}
        options={userOptions}
        fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
        allowClear
        colProps={{ span: 12 }}
      />
      <ProFormTextArea name="remark" label={t('vehicle.col.remark')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
