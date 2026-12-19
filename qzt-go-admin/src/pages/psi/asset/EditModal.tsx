import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDatePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { createAsset, listAssets, updateAsset } from '../../../services/psi'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

const CATEGORY_OPTIONS = [
  { labelKey: 'asset.category.computer', value: '电脑' },
  { labelKey: 'asset.category.equipment', value: '设备' },
  { labelKey: 'asset.category.furniture', value: '家具' },
  { labelKey: 'asset.category.vehicle', value: '车辆' },
  { labelKey: 'asset.category.other', value: '其他' },
]

const STATUS_OPTIONS = [
  { labelKey: 'asset.status.inUse', value: 1 },
  { labelKey: 'asset.status.idle', value: 2 },
  { labelKey: 'asset.status.repairing', value: 3 },
  { labelKey: 'asset.status.scrapped', value: 4 },
  { labelKey: 'asset.status.lost', value: 5 },
]

interface FormValues {
  name: string
  category?: string
  spec?: string
  serial_no?: string
  purchase_date?: string
  purchase_price?: number
  useful_life?: number
  status?: number
  location?: string
  remark?: string
}

export default function AssetEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('psi')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      listAssets({ page: 1, page_size: 200 }).then((res) => {
        const a = res.list.find((x: { id: number }) => x.id === editingId)
        if (a) {
          form.setFieldsValue({
            name: a.name,
            category: a.category,
            spec: a.spec,
            serial_no: a.serial_no,
            purchase_date: a.purchase_date?.slice(0, 10),
            purchase_price: a.purchase_price ? Number(a.purchase_price) : undefined,
            useful_life: a.useful_life,
            status: a.status,
            location: a.location,
            remark: a.remark,
          })
        }
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ status: 1, category: '电脑' })
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      name: values.name,
      category: values.category || '',
      spec: values.spec || '',
      serial_no: values.serial_no || '',
      purchase_date: values.purchase_date || '',
      purchase_price: values.purchase_price ? String(values.purchase_price) : '',
      useful_life: values.useful_life || 0,
      status: values.status,
      location: values.location || '',
      remark: values.remark || '',
    }
    if (editingId) {
      await updateAsset(editingId, payload)
      message.success(t('common.updated'))
    } else {
      await createAsset(payload)
      message.success(t('common.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('asset.editTitle') : t('asset.add')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText name="name" label={t('asset.edit.name')} rules={[{ required: true, message: t('asset.edit.nameRequired') }]} colProps={{ span: 12 }} />
      <ProFormSelect name="category" label={t('asset.col.category')} options={CATEGORY_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 12 }} />
      <ProFormText name="spec" label={t('asset.edit.specModel')} colProps={{ span: 12 }} />
      <ProFormText name="serial_no" label={t('asset.edit.serialNo')} colProps={{ span: 12 }} />
      <ProFormDatePicker name="purchase_date" label={t('asset.edit.purchaseDate')} colProps={{ span: 12 }} />
      <ProFormDigit name="purchase_price" label={t('asset.edit.purchasePrice')} min={0} precision={2} fieldProps={{ addonBefore: '¥' }} colProps={{ span: 12 }} />
      <ProFormDigit name="useful_life" label={t('asset.edit.usefulLife')} min={0} fieldProps={{ precision: 0 }} colProps={{ span: 12 }} />
      <ProFormSelect name="status" label={t('common.status')} options={STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 12 }} />
      <ProFormText name="location" label={t('asset.edit.location')} colProps={{ span: 24 }} />
      <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
