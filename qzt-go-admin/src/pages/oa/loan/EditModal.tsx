import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDatePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createLoan, getLoan, updateLoan } from '../../../services/oa'
import { LOAN_TYPE_OPTIONS } from '../../../types/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  loan_type: string
  amount: number
  expected_date?: string
  reason?: string
}

export default function LoanEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getLoan(editingId).then((l) => {
        form.setFieldsValue({
          title: l.title,
          loan_type: l.loan_type,
          amount: Number(l.amount),
          expected_date: l.expected_date ? l.expected_date.slice(0, 10) : undefined,
          reason: l.reason,
        })
      })
    } else {
      form.resetFields()
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      loan_type: values.loan_type,
      amount: String(values.amount),
      expected_date: values.expected_date || '',
      reason: values.reason || '',
    }
    if (editingId) {
      await updateLoan(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createLoan(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('loan.editTitle') : t('loan.addTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={560}
      grid
    >
      <ProFormText name="title" label={t('loan.titleLabel')} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 24 }} />
      <ProFormSelect name="loan_type" label={t('loan.typeLabel')} options={LOAN_TYPE_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} />
      <ProFormDigit name="amount" label={t('loan.amountLabel')} min={0} precision={2} fieldProps={{ addonBefore: '¥' }} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 12 }} />
      <ProFormDatePicker name="expected_date" label={t('loan.expectedDate')} colProps={{ span: 12 }} />
      <ProFormTextArea name="reason" label={t('loan.reason')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
