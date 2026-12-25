import { useEffect, useState } from 'react'
import { App, Button, Empty, Form, Input, Select, Space, Switch, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { listCustomFields, updateCustomField } from '../../../services/crm'
import type { CrmCustomField } from '../../../types/crm'
import { DEFAULT_LANGUAGE, LANGUAGES } from '../../../i18n/languages'
import { fieldName, parseFieldI18n } from '../../../components/CustomFields'
import { FIELD_META, OPTION_TYPES, optionsToText, textToOptions } from './fieldMeta'

/** 除默认语言外的界面可选语言(每语言一组字段名/选项文字输入) */
const I18N_LANGS = LANGUAGES.filter((l) => l.code !== DEFAULT_LANGUAGE)

export interface PropFormValues {
  name: string
  internal_key?: string
  placeholder?: string
  description?: string
  mobile: boolean
  readable: boolean
  editable: boolean
  showLabel: boolean
  fieldWidth: number
  optionsText?: string
  propRaw?: string
  convertTargetField?: string
  /** 多语言覆盖:lang -> { 字段名, 选项文字(值|显示名 每行一个) } */
  i18n?: Record<string, { label?: string; optionsText?: string }>
}

interface PropEditorProps {
  field?: CrmCustomField
  /** 当前表单 key(LEAD 时展示转化映射) */
  formKey: string
  onSaved: () => void
}

/**
 * 把多语言覆盖合并进 prop JSON(i18n.{lang}.label / i18n.{lang}.options)。
 * 覆盖全空时移除 i18n 键;prop 为空且无覆盖返回 undefined。
 */
function mergeI18nIntoProp(prop: string | undefined, i18n: PropFormValues['i18n']): string | undefined {
  let obj: Record<string, unknown> = {}
  if (prop) {
    try {
      const parsed = JSON.parse(prop) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed as Record<string, unknown>
      else obj = { options: parsed }
    } catch {
      obj = {}
    }
  }
  const overrides: Record<string, { label?: string; options?: Record<string, string> }> = {}
  for (const l of I18N_LANGS) {
    const v = i18n?.[l.code]
    const label = v?.label?.trim()
    const options = Object.fromEntries(
      (v?.optionsText ?? '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((line) => {
          const i = line.indexOf('|')
          return i > 0 ? [line.slice(0, i).trim(), line.slice(i + 1).trim()] : [line, line]
        }),
    )
    const entry: { label?: string; options?: Record<string, string> } = {}
    if (label) entry.label = label
    if (Object.keys(options).length) entry.options = options
    if (entry.label || entry.options) overrides[l.code] = entry
  }
  if (Object.keys(overrides).length) obj.i18n = overrides
  else delete obj.i18n
  return Object.keys(obj).length ? JSON.stringify(obj) : undefined
}

/** 右栏:选中字段的属性编辑(名称/标识/选项配置/开关组) */
export default function PropEditor({ field, formKey, onSaved }: PropEditorProps) {
  const { t } = useTranslation('crmCustomer')
  const { message } = App.useApp()
  const [form] = Form.useForm<PropFormValues>()
  const [saving, setSaving] = useState(false)
  // 线索模块需要客户字段定义作为「转化映射」下拉选项
  const [customerFields, setCustomerFields] = useState<CrmCustomField[]>([])

  useEffect(() => {
    if (formKey !== 'LEAD') return
    listCustomFields('CUSTOMER')
      .then(setCustomerFields)
      .catch(() => {})
  }, [formKey])

  // 跟随选中字段回填
  useEffect(() => {
    if (!field) {
      form.resetFields()
      return
    }
    form.setFieldsValue({
      name: field.name,
      internal_key: field.internal_key || undefined,
      mobile: field.mobile === 1,
      readable: field.readable === 1,
      editable: field.editable === 1,
      showLabel: true,
      fieldWidth: 0.5,
      optionsText: OPTION_TYPES.has(field.type) ? optionsToText(field.prop) : '',
      propRaw: !OPTION_TYPES.has(field.type) ? field.prop || '' : '',
      convertTargetField: field.convert_target_field || undefined,
      i18n: Object.fromEntries(
        I18N_LANGS.map((l) => {
          const ov = parseFieldI18n(field.prop)[l.code]
          return [
            l.code,
            {
              label: ov?.label ?? '',
              optionsText: ov?.options
                ? Object.entries(ov.options)
                    .map(([v, lb]) => (v === lb ? v : `${v}|${lb}`))
                    .join('\n')
                : '',
            },
          ]
        }),
      ),
    })
  }, [field, form])

  const handleSave = async () => {
    if (!field) return
    const values = await form.validateFields()
    setSaving(true)
    try {
      const baseProp = OPTION_TYPES.has(field.type)
        ? textToOptions(values.optionsText || '') || undefined
        : values.propRaw || undefined
      const prop = mergeI18nIntoProp(baseProp, values.i18n)
      await updateCustomField(field.id, {
        name: values.name,
        internal_key: values.internal_key || undefined,
        type: field.type,
        prop,
        mobile: values.mobile ? 1 : 0,
        pos: field.pos,
        convert_target_field: values.convertTargetField || undefined,
      })
      message.success(t('field.propEditor.saved'))
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      style={{
        flex: 1,
        background: 'var(--ant-color-bg-container)',
        borderRadius: 8,
        padding: 16,
        border: '1px solid var(--ant-color-split)',
      }}
    >
      <strong style={{ display: 'block', marginBottom: 12 }}>
        {t('field.propEditor.title')}
      </strong>
      {!field ? (
        <Empty description={t('field.propEditor.empty')} style={{ marginTop: 60 }} />
      ) : (
        <Form<PropFormValues> form={form} layout="vertical" requiredMark={false}>
          <Form.Item label={t('field.propEditor.typeLabel')}>
            <Tag color="blue">{FIELD_META[field.type]?.label || field.type}</Tag>
          </Form.Item>
          <Form.Item name="name" label={t('field.propEditor.name')} rules={[{ required: true, message: t('field.propEditor.nameRequired') }]}>
            <Input placeholder={t('field.propEditor.namePlaceholder')} />
          </Form.Item>
          <Form.Item name="internal_key" label={t('field.propEditor.internalKey')}>
            <Input placeholder={t('field.propEditor.internalKeyPlaceholder')} />
          </Form.Item>
          {formKey === 'LEAD' && (
            <Form.Item
              name="convertTargetField"
              label={t('field.propEditor.convertTarget')}
              tooltip={t('field.propEditor.convertTooltip')}
            >
              <Select
                options={customerFields.map((f) => ({ label: fieldName(f), value: f.id }))}
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder={t('field.propEditor.noMapping')}
              />
            </Form.Item>
          )}
          <Form.Item name="placeholder" label={t('field.propEditor.placeholderLabel')}>
            <Input placeholder={t('field.propEditor.placeholderTip')} />
          </Form.Item>
          <Form.Item name="description" label={t('field.propEditor.descLabel')}>
            <Input.TextArea rows={2} placeholder={t('field.propEditor.descPlaceholder')} />
          </Form.Item>
          <Form.Item name="fieldWidth" label={t('field.propEditor.width')}>
            <Select
              options={[
                { label: t('field.propEditor.widthHalf'), value: 0.5 },
                { label: t('field.propEditor.widthFull'), value: 1 },
              ]}
            />
          </Form.Item>

          {/* 开关组 */}
          <Space wrap size={[12, 8]} style={{ marginBottom: 16 }}>
            <Form.Item name="mobile" label={t('field.propEditor.mobile')} valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch size="small" />
            </Form.Item>
            <Form.Item name="readable" label={t('field.propEditor.readable')} valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch size="small" />
            </Form.Item>
            <Form.Item name="editable" label={t('field.propEditor.editable')} valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch size="small" />
            </Form.Item>
            <Form.Item name="showLabel" label={t('field.propEditor.showLabel')} valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch size="small" />
            </Form.Item>
          </Space>

          {/* 选项编辑器(仅选项类) */}
          {OPTION_TYPES.has(field.type) && (
            <Form.Item
              name="optionsText"
              label={t('field.propEditor.optionsLabel')}
              tooltip={t('field.propEditor.optionsTooltip')}
            >
              <Input.TextArea
                rows={5}
                placeholder={t('field.propEditor.optionsPlaceholder')}
              />
            </Form.Item>
          )}

          {/* 高级 JSON(非选项类的 BLOB 类型) */}
          {!OPTION_TYPES.has(field.type) && (
            <Form.Item name="propRaw" label={t('field.propEditor.propRawLabel')}>
              <Input.TextArea rows={3} placeholder={t('field.propEditor.propRawPlaceholder')} />
            </Form.Item>
          )}

          {/* 多语言覆盖(字段名 + 选项显示名;缺失语言回落中文基础值) */}
          {I18N_LANGS.map((l) => (
            <div
              key={l.code}
              style={{ borderTop: '1px dashed var(--ant-color-split)', paddingTop: 8, marginBottom: 8 }}
            >
              <strong style={{ display: 'block', marginBottom: 8 }}>{l.label}</strong>
              <Form.Item name={['i18n', l.code, 'label']} label={t('field.propEditor.i18nName', { lang: l.label })}>
                <Input placeholder={field.name} />
              </Form.Item>
              {OPTION_TYPES.has(field.type) && (
                <Form.Item
                  name={['i18n', l.code, 'optionsText']}
                  label={t('field.propEditor.i18nOptions', { lang: l.label })}
                >
                  <Input.TextArea rows={3} placeholder={t('field.propEditor.optionsPlaceholder')} />
                </Form.Item>
              )}
            </div>
          ))}

          <Auth perm="crm:field:edit">
            <Button type="primary" block loading={saving} onClick={handleSave}>
              {t('field.propEditor.save')}
            </Button>
          </Auth>
        </Form>
      )}
    </div>
  )
}
