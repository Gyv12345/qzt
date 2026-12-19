import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createSeal, getSeal, updateSeal } from '../../../services/oa'
import { listUserOptions } from '../../../services/system'
import { SEAL_STATUS_OPTIONS, SEAL_TYPE_OPTIONS } from '../../../types/oa'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  name: string
  type?: string
  keeper_id?: number
  status?: number
  remark?: string
}

export default function SealEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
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
      getSeal(editingId).then((s) => {
        form.setFieldsValue({
          name: s.name,
          type: s.type,
          keeper_id: s.keeper_id ?? undefined,
          status: s.status,
          remark: s.remark,
        })
      })
    } else {
      form.resetFields()
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      name: values.name,
      type: values.type || 'OFFICIAL',
      keeper_id: values.keeper_id ?? null,
      status: values.status ?? 1,
      remark: values.remark || '',
    }
    if (editingId) {
      await updateSeal(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createSeal(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('seal.editSeal') : t('seal.addSeal')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={560}
      grid
    >
      <ProFormText name="name" label={t('seal.colName')} rules={[{ required: true, message: t('seal.form.nameRequired') }]} colProps={{ span: 12 }} />
      <ProFormSelect name="type" label={t('seal.form.typeLabel')} options={SEAL_TYPE_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 12 }} />
      <ProFormSelect
        name="keeper_id"
        label={t('seal.colKeeper')}
        options={userOptions}
        fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
        allowClear
        colProps={{ span: 12 }}
      />
      <ProFormSelect name="status" label={t('common.status')} options={SEAL_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 12 }} />
      <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
