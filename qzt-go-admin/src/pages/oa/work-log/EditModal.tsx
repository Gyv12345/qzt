import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDatePicker, ProFormSelect, ProFormTextArea } from '@ant-design/pro-components'
import { createWorkLog, getWorkLog, updateWorkLog } from '../../../services/oa'
import { LOG_TYPE_OPTIONS } from '../../../types/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  /** 新建时的预填内容(如 AI 日报拆出的「今日完成」「明日计划」),只在新建时生效 */
  prefill?: { content?: string; plan?: string }
}

interface FormValues {
  log_type?: string
  log_date: string
  content?: string
  plan?: string
  problems?: string
}

export default function WorkLogEditModal({ open, editingId, onOpenChange, onSuccess, prefill }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      getWorkLog(editingId).then((r) => {
        form.setFieldsValue({
          log_type: r.log_type,
          log_date: r.log_date?.slice(0, 10),
          content: r.content,
          plan: r.plan,
          problems: r.problems,
        })
      })
    } else {
      form.resetFields()
      // 默认填今天
      const today = new Date().toISOString().slice(0, 10)
      form.setFieldsValue({ log_type: 'DAILY', log_date: today })
      // 新建时带入了预填内容(如 AI 日报),覆盖到对应字段
      if (prefill) form.setFieldsValue({ content: prefill.content, plan: prefill.plan })
    }
  }, [open, editingId, form, prefill])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      log_type: values.log_type || 'DAILY',
      log_date: values.log_date,
      content: values.content || '',
      plan: values.plan || '',
      problems: values.problems || '',
    }
    if (editingId) {
      await updateWorkLog(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createWorkLog(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('workLog.editTitle') : t('workLog.addTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormSelect name="log_type" label={t('common.type')} options={LOG_TYPE_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 12 }} />
      <ProFormDatePicker name="log_date" label={t('common.date')} rules={[{ required: true, message: t('common.requiredSelect') }]} colProps={{ span: 12 }} />
      <ProFormTextArea name="content" label={t('workLog.colToday')} colProps={{ span: 24 }} fieldProps={{ autoSize: { minRows: 3 } }} />
      <ProFormTextArea name="plan" label={t('workLog.colPlan')} colProps={{ span: 24 }} fieldProps={{ autoSize: { minRows: 3 } }} />
      <ProFormTextArea name="problems" label={t('workLog.colProblems')} colProps={{ span: 24 }} fieldProps={{ autoSize: { minRows: 2 } }} />
    </ModalForm>
  )
}
