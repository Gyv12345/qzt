import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import dayjs from 'dayjs'
import { ModalForm, ProForm, ProFormDatePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createSealApplication, getSealApplication, listSeals, updateSealApplication } from '../../../services/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  seal_id: number
  document_name?: string
  copies?: number
  seal_date: unknown
  reason: string
}

/** DatePicker 提交值兼容 dayjs 与字符串两种形态,统一转 'YYYY-MM-DD' */
const fmtDate = (v: unknown) => {
  if (dayjs.isDayjs(v)) return (v as dayjs.Dayjs).format('YYYY-MM-DD')
  return v ? String(v) : ''
}

export default function SealApplicationEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()
  const [sealOptions, setSealOptions] = useState<{ label: string; value: number }[]>([])

  useEffect(() => {
    if (!open) return
    // 印章下拉:新建只列启用中的印章;编辑时把当前单据的印章并入,保证回显
    listSeals({ page: 1, page_size: 100 }).then((res) => {
      const enabled = res.list.filter((s) => s.status === 1)
      const options = enabled.map((s) => ({ label: s.name, value: s.id }))
      if (editingId) {
        getSealApplication(editingId).then((a) => {
          const cur = res.list.find((s) => s.id === a.seal_id)
          if (cur && !enabled.some((s) => s.id === cur.id)) {
            options.unshift({ label: `${cur.name}${t('seal.form.disabledSuffix')}`, value: cur.id })
          }
          setSealOptions(options)
        })
      } else {
        setSealOptions(options)
      }
    }).catch(() => {
      // 拦截器已提示
    })
    if (editingId) {
      getSealApplication(editingId).then((a) => {
        form.setFieldsValue({
          title: a.title,
          seal_id: a.seal_id,
          document_name: a.document_name,
          copies: a.copies,
          seal_date: a.seal_date?.slice(0, 10),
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
      seal_id: values.seal_id,
      reason: values.reason,
      document_name: values.document_name || '',
      copies: values.copies ?? 1,
      seal_date: fmtDate(values.seal_date),
    }
    if (editingId) {
      await updateSealApplication(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createSealApplication(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('seal.editApp') : t('seal.addApp')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText name="title" label={t('seal.form.appTitle')} rules={[{ required: true, message: t('seal.form.required') }]} colProps={{ span: 24 }} />
      <ProFormSelect
        name="seal_id"
        label={t('seal.form.sealLabel')}
        rules={[{ required: true, message: t('seal.form.sealRequired') }]}
        options={sealOptions}
        fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
        placeholder={t('seal.form.enabledOnly')}
        colProps={{ span: 12 }}
      />
      <ProFormDatePicker name="seal_date" label={t('seal.colSealDate')} rules={[{ required: true, message: t('seal.form.dateRequired') }]} fieldProps={{ format: 'YYYY-MM-DD' }} colProps={{ span: 12 }} />
      <ProFormText name="document_name" label={t('seal.colDocName')} colProps={{ span: 12 }} />
      <ProFormDigit name="copies" label={t('seal.colCopies')} min={1} precision={0} fieldProps={{ precision: 0 }} colProps={{ span: 12 }} />
      <ProFormTextArea name="reason" label={t('seal.form.reason')} rules={[{ required: true, message: t('seal.form.required') }]} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
