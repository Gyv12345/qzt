/** 字段类型 → i18n key(oa 命名空间 formTemplate.*)+ 图标 */
export const FIELD_META: Record<string, { label: string; icon: string }> = {
  text: { label: 'fieldType.text', icon: '📝' },
  textarea: { label: 'fieldType.textarea', icon: '📄' },
  number: { label: 'fieldType.number', icon: '🔢' },
  date: { label: 'fieldType.date', icon: '📅' },
  datetime: { label: 'fieldType.datetime', icon: '🕓' },
  select: { label: 'fieldType.select', icon: '📋' },
  radio: { label: 'fieldType.radio', icon: '🔘' },
  checkbox: { label: 'fieldType.checkbox', icon: '☑️' },
}

/** 分组(title 为 i18n key) */
export const GROUPS: { title: string; types: string[] }[] = [
  { title: 'group.common', types: ['text', 'textarea', 'number', 'date', 'datetime'] },
  { title: 'group.options', types: ['select', 'radio', 'checkbox'] },
]

/** 需要选项配置的类型 */
export const OPTION_TYPES = new Set(['select', 'radio', 'checkbox'])
