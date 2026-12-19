import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import dayjs from 'dayjs'
import { ModalForm, ProForm, ProFormDateTimeRangePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createVehicleApplication, getVehicleApplication, listVehicles, updateVehicleApplication } from '../../../services/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  vehicle_id: number
  time_range: [unknown, unknown]
  passengers?: number
  destination?: string
  reason: string
}

/** RangePicker 提交值兼容 dayjs 与字符串两种形态,统一转 'YYYY-MM-DD HH:mm:ss' */
const fmtTime = (v: unknown) => {
  if (dayjs.isDayjs(v)) return (v as dayjs.Dayjs).format('YYYY-MM-DD HH:mm:ss')
  return v ? String(v) : ''
}

export default function VehicleApplicationEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()
  const [vehicleOptions, setVehicleOptions] = useState<{ label: string; value: number }[]>([])

  useEffect(() => {
    if (!open) return
    // 车辆下拉:新建只列空闲车;编辑时把当前单据的车辆并入,保证回显
    listVehicles({ page: 1, page_size: 100 }).then((res) => {
      const idle = res.list.filter((v) => v.status === 'IDLE')
      const options = idle.map((v) => ({ label: v.vehicle_model ? `${v.plate_no}（${v.vehicle_model}）` : v.plate_no, value: v.id }))
      if (editingId) {
        getVehicleApplication(editingId).then((a) => {
          const cur = res.list.find((v) => v.id === a.vehicle_id)
          if (cur && !idle.some((v) => v.id === cur.id)) {
            options.unshift({ label: cur.vehicle_model ? `${cur.plate_no}（${cur.vehicle_model}${t('vehicle.currentlyOccupied')}）` : cur.plate_no, value: cur.id })
          }
          setVehicleOptions(options)
        })
      } else {
        setVehicleOptions(options)
      }
    }).catch(() => {
      // 拦截器已提示
    })
    if (editingId) {
      getVehicleApplication(editingId).then((a) => {
        form.setFieldsValue({
          title: a.title,
          vehicle_id: a.vehicle_id,
          time_range: [a.start_time?.slice(0, 19), a.end_time?.slice(0, 19)],
          passengers: a.passengers,
          destination: a.destination,
          reason: a.reason,
        })
      })
    } else {
      form.resetFields()
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      vehicle_id: values.vehicle_id,
      reason: values.reason,
      start_time: fmtTime(values.time_range?.[0]),
      end_time: fmtTime(values.time_range?.[1]),
      passengers: values.passengers ?? 1,
      destination: values.destination || '',
    }
    if (editingId) {
      await updateVehicleApplication(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createVehicleApplication(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('vehicle.editAppTitle') : t('vehicle.newApplication')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText name="title" label={t('vehicle.form.appTitle')} rules={[{ required: true, message: t('vehicle.form.required') }]} colProps={{ span: 24 }} />
      <ProFormSelect
        name="vehicle_id"
        label={t('vehicle.form.vehicleLabel')}
        rules={[{ required: true, message: t('vehicle.form.vehicleRequired') }]}
        options={vehicleOptions}
        fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
        placeholder={t('vehicle.form.idleOnly')}
        colProps={{ span: 12 }}
      />
      <ProFormDigit name="passengers" label={t('vehicle.col.passengers')} min={1} precision={0} fieldProps={{ precision: 0 }} colProps={{ span: 12 }} />
      <ProFormDateTimeRangePicker
        name="time_range"
        label={t('vehicle.form.timeRange')}
        rules={[
          { required: true, message: t('vehicle.form.timeRequired') },
          {
            validator: (_rule, value: [unknown, unknown] | undefined) => {
              if (!value?.[0] || !value?.[1]) return Promise.resolve()
              return fmtTime(value[0]) <= fmtTime(value[1])
                ? Promise.resolve()
                : Promise.reject(new Error(t('vehicle.form.returnBeforeStart')))
            },
          },
        ]}
        fieldProps={{ format: 'YYYY-MM-DD HH:mm:ss', showTime: { format: 'HH:mm' } }}
        colProps={{ span: 24 }}
      />
      <ProFormText name="destination" label={t('vehicle.col.destination')} colProps={{ span: 24 }} />
      <ProFormTextArea name="reason" label={t('vehicle.col.reason')} rules={[{ required: true, message: t('vehicle.form.required') }]} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
