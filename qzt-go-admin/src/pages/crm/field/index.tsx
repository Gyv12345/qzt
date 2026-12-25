import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { App, Col, Row, Tabs } from 'antd'
import { useTranslation } from 'react-i18next'
import {
  createCustomField,
  deleteCustomField,
  listCustomFields,
  updateCustomField,
} from '../../../services/crm'
import { CRM_FORM_KEYS, PSI_FORM_KEYS, type CrmCustomField } from '../../../types/crm'
import { FIELD_META } from './fieldMeta'
import TypePalette from './TypePalette'
import FieldPreview from './FieldPreview'
import PropEditor from './PropEditor'

/** 自定义字段配置:类型面板 + 表单预览 + 属性编辑三栏。同一页被两个菜单复用:/crm/field 管 CRM 表单,/psi/custom-field 管进销存表单 */
export default function CrmFieldPage() {
  const { t } = useTranslation('crmCustomer')
  const { message } = App.useApp()
  const { pathname } = useLocation()
  // 按路由分组:进销存菜单只显示进销存表单,CRM 菜单只显示 CRM 表单
  const formKeys: readonly { label: string; value: string }[] = pathname.startsWith('/psi')
    ? PSI_FORM_KEYS
    : CRM_FORM_KEYS
  const [currentKey, setCurrentKey] = useState<string>(formKeys[0].value)
  const [fields, setFields] = useState<CrmCustomField[]>([])
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  const [loading, setLoading] = useState(false)

  const selectedField = fields.find((f) => f.id === selectedId)
  const currentLabel = t('fieldMeta.formKeys.' + currentKey, {
    defaultValue: formKeys.find((f) => f.value === currentKey)?.label ?? currentKey,
  })

  const loadFields = async () => {
    setLoading(true)
    try {
      const data = await listCustomFields(currentKey)
      setFields(data.sort((a, b) => a.pos - b.pos))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // 两个菜单复用同一组件实例时,路由切换后重置到该分组第一个表单
    setCurrentKey(formKeys[0].value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  useEffect(() => {
    loadFields()
    setSelectedId(undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey])

  // 左栏点击类型 → 新增字段
  const handleAdd = async (type: string) => {
    const maxPos = fields.reduce((mx, f) => Math.max(mx, f.pos), 0)
    try {
      await createCustomField({
        form_key: currentKey,
        name: FIELD_META[type]?.label || '新字段',
        type,
        pos: maxPos + 10,
      })
      message.success(t('field.message.added'))
      await loadFields()
      // 选中新增的(最后一个)
      const data = await listCustomFields(currentKey)
      const sorted = data.sort((a, b) => a.pos - b.pos)
      setSelectedId(sorted[sorted.length - 1]?.id)
    } catch {
      // 拦截器已提示
    }
  }

  const handleDelete = async (id: string) => {
    await deleteCustomField(id)
    message.success(t('field.message.deleted'))
    if (selectedId === id) setSelectedId(undefined)
    await loadFields()
  }

  // 上移/下移:交换相邻字段的 pos
  const handleMove = async (idx: number, dir: 'up' | 'down') => {
    const target = dir === 'up' ? idx - 1 : idx + 1
    if (target < 0 || target >= fields.length) return
    const a = fields[idx]
    const b = fields[target]
    await Promise.all([
      updateCustomField(a.id, { name: a.name, type: a.type, pos: b.pos, mobile: a.mobile }),
      updateCustomField(b.id, { name: b.name, type: b.type, pos: a.pos, mobile: b.mobile }),
    ])
    await loadFields()
  }

  return (
    <div style={{ padding: 0 }}>
      <style>{`
        .field-preview-item .field-actions { opacity: 0; transition: opacity .15s; }
        .field-preview-item:hover .field-actions,
        .field-preview-item.is-selected .field-actions { opacity: 1; }
        .field-type-tile { transition: all .15s; }
        .field-type-tile:hover { border-color: var(--ant-color-primary) !important; color: var(--ant-color-primary) !important; background: var(--ant-color-primary-bg) !important; }
      `}</style>

      <Tabs
        activeKey={currentKey}
        onChange={setCurrentKey}
        items={formKeys.map((f) => ({
          key: f.value,
          label: t('fieldMeta.formKeys.' + f.value, { defaultValue: f.label }),
        }))}
        style={{ marginBottom: 16 }}
      />

      {/* 三栏随内容自然增高、由页面整体滚动;Col 用 flex 让三块面板高度对齐 */}
      <Row gutter={16}>
        {/* 左栏:字段类型面板 */}
        <Col span={6} style={{ display: 'flex' }}>
          <TypePalette loading={loading} onAdd={handleAdd} />
        </Col>

        {/* 中栏:表单预览 */}
        <Col span={11} style={{ display: 'flex' }}>
          <FieldPreview
            fields={fields}
            label={currentLabel}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={handleMove}
            onDelete={handleDelete}
          />
        </Col>

        {/* 右栏:属性编辑 */}
        <Col span={7} style={{ display: 'flex' }}>
          <PropEditor field={selectedField} formKey={currentKey} onSaved={loadFields} />
        </Col>
      </Row>
    </div>
  )
}
