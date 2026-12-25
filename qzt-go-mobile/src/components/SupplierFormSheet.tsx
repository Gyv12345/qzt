import { Form, Input, Popup, TextArea, Button, Toast } from 'antd-mobile'
import { useRef, useState } from 'react'
import { createSupplier, updateSupplier } from '../services/psi'
import type { PsiSupplier } from '../types/psi'
import CustomFieldEditor, { type CustomFieldEditorHandle } from './CustomFieldEditor'

interface Props {
  visible: boolean
  onClose: () => void
  /** 编辑时传入供应商详情(含自定义字段值);不传为新建 */
  detail?: PsiSupplier | null
  onSubmitted?: () => void
}

/** 供应商新建/编辑表单(基本字段 + 移动端可见的自定义字段) */
export default function SupplierFormSheet({ visible, onClose, detail, onSubmitted }: Props) {
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const editorRef = useRef<CustomFieldEditorHandle>(null)
  const isEdit = !!detail

  const handleFinish = async (vals: Record<string, any>) => {
    const fields = editorRef.current?.getValues() || []
    const payload: Record<string, any> = {
      name: vals.name,
      contact_person: vals.contact_person || undefined,
      phone: vals.phone || undefined,
      address: vals.address || undefined,
      remark: vals.remark || undefined,
    }
    // 空数组时不带 fields 键(后端空数组即不改动存量值)
    if (fields.length > 0) payload.fields = fields
    setSubmitting(true)
    try {
      if (isEdit && detail) await updateSupplier(detail.id, payload)
      else await createSupplier(payload as Parameters<typeof createSupplier>[0])
      Toast.show({ icon: 'success', content: isEdit ? '已保存' : '已创建' })
      onSubmitted?.()
      onClose()
    } catch {
      // 拦截器已 toast
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Popup
      visible={visible}
      onMaskClick={onClose}
      position="bottom"
      destroyOnClose
      bodyStyle={{ borderTopLeftRadius: 12, borderTopRightRadius: 12, maxHeight: '85vh', overflowY: 'auto' }}
    >
      <div style={{ padding: '16px 16px 24px' }}>
        <div style={{ fontSize: 17, fontWeight: 600, textAlign: 'center', marginBottom: 16 }}>
          {isEdit ? '编辑供应商' : '新建供应商'}
        </div>
        <Form
          form={form}
          layout="horizontal"
          onFinish={handleFinish}
          initialValues={
            isEdit
              ? {
                  name: detail?.name,
                  contact_person: detail?.contact_person || '',
                  phone: detail?.phone || '',
                  address: detail?.address || '',
                  remark: detail?.remark || '',
                }
              : undefined
          }
          footer={
            <Button block color="primary" size="large" loading={submitting} onClick={() => form.submit()}>
              {isEdit ? '保存' : '创建'}
            </Button>
          }
        >
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="请输入供应商名称" />
          </Form.Item>
          <Form.Item name="contact_person" label="联系人">
            <Input placeholder="选填" />
          </Form.Item>
          <Form.Item name="phone" label="电话">
            <Input placeholder="选填" />
          </Form.Item>
          <Form.Item name="address" label="地址">
            <Input placeholder="选填" />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <TextArea placeholder="选填" rows={2} />
          </Form.Item>
          <CustomFieldEditor ref={editorRef} formKey="SUPPLIER" values={detail?.fields} />
        </Form>
      </div>
    </Popup>
  )
}
