import { Input, Select, Space, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import type { FormField } from '../../../types/oa'

const { Text } = Typography

/** 字段预览控件(轻量渲染,不绑定值) */
export default function FieldPreview({ field }: { field: FormField }) {
  const { t } = useTranslation('oa')
  switch (field.type) {
    case 'textarea':
      return <Input.TextArea rows={2} placeholder={field.placeholder} disabled size="small" />
    case 'number':
      return <Input type="number" placeholder={field.placeholder} disabled size="small" />
    case 'date':
      return <Input placeholder={t('formTemplate.pickDate')} disabled size="small" />
    case 'datetime':
      return <Input placeholder={t('formTemplate.pickDatetime')} disabled size="small" />
    case 'select':
      return (
        <Select
          size="small"
          disabled
          placeholder={field.placeholder || t('formTemplate.pleaseSelect')}
          style={{ width: '100%' }}
          options={field.options}
        />
      )
    case 'radio':
      return (
        <Space size={4} wrap>
          {(field.options || []).map((o, i) => (
            <Tag key={i} style={{ fontSize: 11 }}>
              ⊙ {o.label}
            </Tag>
          ))}
          {(!field.options || field.options.length === 0) && <Text type="secondary" style={{ fontSize: 12 }}>{t('formTemplate.optionsHint')}</Text>}
        </Space>
      )
    case 'checkbox':
      return (
        <Space size={4} wrap>
          {(field.options || []).map((o, i) => (
            <Tag key={i} style={{ fontSize: 11 }}>
              ☑ {o.label}
            </Tag>
          ))}
          {(!field.options || field.options.length === 0) && <Text type="secondary" style={{ fontSize: 12 }}>{t('formTemplate.optionsHint')}</Text>}
        </Space>
      )
    default:
      return <Input placeholder={field.placeholder} disabled size="small" />
  }
}
