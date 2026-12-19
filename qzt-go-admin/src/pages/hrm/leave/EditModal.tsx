import { useEffect, useState } from 'react'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDatePicker, ProFormDigit, ProFormSelect, ProFormTextArea } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import DictSelect from '../../../components/DictSelect'
import { applyLeave } from '../../../services/hrm'
import { listEmployees } from '../../../services/hrm'

interface EditModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  employee_id: number
  leave_type: string
  start_date: string
  end_date: string
  duration_days: number
  reason?: string
}

export default function LeaveEditModal({ open, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()
  const [employees, setEmployees] = useState<{ label: string; value: number }[]>([])

  useEffect(() => {
    if (open) {
      listEmployees({ page: 1, page_size: 100 }).then((res) => {
        setEmployees(
          res.list.map((e) => ({
            label: `${e.name}(${e.emp_no})`,
            value: e.id,
          })),
        )
      })
    }
  }, [open])

  const handleSubmit = async (values: FormValues) => {
    await applyLeave({
      employee_id: values.employee_id,
      leave_type: values.leave_type,
      start_date: values.start_date + ' 00:00:00',
      end_date: values.end_date + ' 23:59:59',
      duration_days: String(values.duration_days),
      reason: values.reason,
    })
    message.success(t('leave.applied'))
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={t('leave.apply')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={560}
      grid
    >
      <ProFormSelect
        name="employee_id"
        label={t('leave.applicant')}
        options={employees}
        rules={[{ required: true, message: t('leave.employeeRequired') }]}
        colProps={{ span: 24 }}
      />
      <ProForm.Item name="leave_type" label={t('leave.type')} rules={[{ required: true, message: t('leave.selectRequired') }]} colProps={{ span: 12 }}>
        <DictSelect code="LEAVE_TYPE" placeholder={t('leave.typePlaceholder')} />
      </ProForm.Item>
      <ProFormDigit
        name="duration_days"
        label={t('leave.daysLabel')}
        min={0.5}
        step={0.5}
        precision={1}
        rules={[{ required: true, message: t('leave.daysRequired') }]}
        colProps={{ span: 12 }}
      />
      <ProFormDatePicker
        name="start_date"
        label={t('leave.startDate')}
        rules={[{ required: true, message: t('leave.selectRequired') }]}
        colProps={{ span: 12 }}
      />
      <ProFormDatePicker
        name="end_date"
        label={t('leave.endDate')}
        rules={[{ required: true, message: t('leave.selectRequired') }]}
        colProps={{ span: 12 }}
      />
      <ProFormTextArea name="reason" label={t('leave.reasonLabel')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
