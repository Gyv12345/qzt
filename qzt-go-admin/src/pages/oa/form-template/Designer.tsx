import { useEffect, useState } from 'react'
import { App, Button, Col, Form, Input, Row, Select, Steps } from 'antd'
import { useTranslation } from 'react-i18next'
import { createFormTemplate, getFormTemplate, updateFormTemplate } from '../../../services/oa'
import type { FormField } from '../../../types/oa'
import FieldDesignPanel from './FieldDesignPanel'

interface DesignerProps {
  open: boolean
  editingId: number | null
  onClose: () => void
  onSuccess: () => void
}

interface BasicFormValues {
  form_key: string
  name: string
  category: string
  description?: string
}

/** OA 自定义表单模板设计器:步骤 1 基础信息 + 步骤 2 表单设计(三栏) */
export default function FormTemplateDesigner({ open, editingId, onClose, onSuccess }: DesignerProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [current, setCurrent] = useState(0)
  const [basicForm] = Form.useForm<BasicFormValues>()
  const [fields, setFields] = useState<FormField[]>([])
  const [saving, setSaving] = useState(false)

  // 加载数据
  useEffect(() => {
    if (!open) return
    setCurrent(0)
    if (editingId) {
      getFormTemplate(editingId).then((r) => {
        basicForm.setFieldsValue({
          form_key: r.form_key,
          name: r.name,
          category: r.category,
          description: r.description,
        })
        try {
          setFields(JSON.parse(r.fields_config || '[]'))
        } catch {
          setFields([])
        }
      })
    } else {
      basicForm.resetFields()
      basicForm.setFieldsValue({ category: 'non-business' })
      setFields([])
    }
  }, [open, editingId, basicForm])

  // ── 提交 ──

  const handleSave = async () => {
    const basic = await basicForm.validateFields().catch(() => {
      message.error(t('formTemplate.completeBasicFirst'))
      setCurrent(0)
      return null
    })
    if (!basic) return
    // 校验字段
    for (const f of fields) {
      if (!f.key?.trim() || !f.title?.trim()) {
        message.error(t('formTemplate.fieldMissing', { title: f.title || t('formTemplate.unnamed') }))
        setCurrent(1)
        return
      }
    }
    setSaving(true)
    try {
      const payload = {
        form_key: basic.form_key,
        name: basic.name,
        description: basic.description || '',
        fields_config: JSON.stringify(fields),
        category: basic.category || 'non-business',
        status: 1,
      }
      if (editingId) {
        await updateFormTemplate(editingId, payload)
        message.success(t('formTemplate.savedUpdate'))
      } else {
        await createFormTemplate(payload)
        message.success(t('formTemplate.savedCreate'))
      }
      onSuccess()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ padding: 24, minHeight: 'calc(100vh - 55px)' }}>
      <style>{`
        .oa-field-tile { transition: all .15s; cursor: pointer; }
        .oa-field-tile:hover { border-color: #1677ff !important; color: #1677ff !important; background: #e6f4ff !important; }
        .oa-preview-item .oa-field-actions { opacity: 0; transition: opacity .15s; pointer-events: none; }
        .oa-preview-item:hover .oa-field-actions,
        .oa-preview-item.is-selected .oa-field-actions { opacity: 1; pointer-events: auto; }
      `}</style>

      <Steps
        current={current}
        onChange={setCurrent}
        items={[{ title: t('formTemplate.stepBasic') }, { title: t('formTemplate.stepDesign') }]}
        style={{ marginBottom: 24 }}
      />

      {/* 基础信息表单始终挂载(切到第 2 步时仅隐藏),否则 Form 卸载后字段注销,保存时取不到值 */}
      <div style={{ maxWidth: 600, display: current === 0 ? 'block' : 'none' }}>
        <Form<BasicFormValues> form={basicForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="form_key"
                label={t('formTemplate.formKey')}
                rules={[{ required: true, message: t('formTemplate.formKeyRequired') }]}
              >
                <Input placeholder={t('formTemplate.formKeyPlaceholderDesigner')} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="name"
                label={t('formTemplate.formName')}
                rules={[{ required: true, message: t('formTemplate.formNameRequired') }]}
              >
                <Input placeholder={t('formTemplate.formNamePlaceholder')} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="category" label={t('formTemplate.category')}>
            <Select
              options={[
                { label: t('formTemplate.categoryNonBusiness'), value: 'non-business' },
                { label: t('formTemplate.categoryBusiness'), value: 'business' },
              ]}
            />
          </Form.Item>
          <Form.Item name="description" label={t('formTemplate.description')}>
            <Input.TextArea rows={3} placeholder={t('formTemplate.descriptionPlaceholder')} />
          </Form.Item>
        </Form>
      </div>

      {current === 1 && (
        <FieldDesignPanel
          fields={fields}
          onFieldsChange={setFields}
          formName={basicForm.getFieldValue('name')}
        />
      )}

      {/* 底部按钮 */}
      <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        {current > 0 && <Button onClick={() => setCurrent(current - 1)}>{t('formTemplate.prevStep')}</Button>}
        {current < 1 && (
          <Button type="primary" onClick={() => basicForm.validateFields().then(() => setCurrent(1))}>
            {t('formTemplate.nextStep')}
          </Button>
        )}
        {current === 1 && (
          <Button type="primary" loading={saving} onClick={handleSave}>
            {t('formTemplate.saveForm')}
          </Button>
        )}
        <Button onClick={onClose}>{t('formTemplate.cancel')}</Button>
      </div>
    </div>
  )
}
