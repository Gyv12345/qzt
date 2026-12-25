import { Button, Col, Empty, Popconfirm, Row, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined } from '@ant-design/icons'
import Auth from '../../../components/Auth'
import type { CrmCustomField } from '../../../types/crm'
import CustomFieldItem, { fieldName } from '../../../components/CustomFields'
import { FIELD_META } from './fieldMeta'

interface FieldPreviewProps {
  fields: CrmCustomField[]
  label: string
  selectedId?: string
  onSelect: (id: string) => void
  onMove: (idx: number, dir: 'up' | 'down') => void
  onDelete: (id: string) => void
}

/** 中栏:表单预览(点击选中,悬浮上移/下移/删除) */
export default function FieldPreview({ fields, label, selectedId, onSelect, onMove, onDelete }: FieldPreviewProps) {
  const { t } = useTranslation('crmCustomer')
  return (
    <div
      style={{
        flex: 1,
        background: 'var(--ant-color-bg-container)',
        borderRadius: 8,
        padding: 16,
        minHeight: 320,
        border: '1px solid var(--ant-color-split)',
      }}
    >
      <strong style={{ display: 'block', marginBottom: 12 }}>
        {t('field.preview.title', { form: label })}
      </strong>
      {fields.length === 0 ? (
        <Empty description={t('field.preview.empty')} style={{ marginTop: 100 }} />
      ) : (
        <Row gutter={[12, 12]}>
          {fields.map((f, idx) => {
            const selected = selectedId === f.id
            return (
              <Col span={f.type === 'DIVIDER' ? 24 : 12} key={f.id}>
                <div
                  className={`field-preview-item${selected ? ' is-selected' : ''}`}
                  onClick={() => onSelect(f.id)}
                  style={{
                    position: 'relative',
                    padding: '12px 12px 4px',
                    border: selected ? '1px solid var(--ant-color-primary)' : '1px solid transparent',
                    background: selected ? 'var(--ant-color-primary-bg)' : 'var(--ant-color-fill-quaternary)',
                    borderRadius: 6,
                    cursor: 'pointer',
                    minHeight: 48,
                    transition: 'border-color .15s',
                  }}
                >
                  {/* 操作按钮 */}
                  <div
                    className="field-actions"
                    style={{
                      position: 'absolute',
                      top: -10,
                      right: 6,
                      display: 'flex',
                      gap: 4,
                      zIndex: 2,
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      size="small"
                      icon={<ArrowUpOutlined />}
                      disabled={idx <= 0}
                      onClick={() => onMove(idx, 'up')}
                    />
                    <Button
                      size="small"
                      icon={<ArrowDownOutlined />}
                      disabled={idx >= fields.length - 1}
                      onClick={() => onMove(idx, 'down')}
                    />
                    <Auth perm="crm:field:delete">
                      <Popconfirm
                        title={t('field.preview.deleteConfirm')}
                        okText={t('common.delete')}
                        okButtonProps={{ danger: true }}
                        cancelText={t('common.cancel')}
                        onConfirm={() => onDelete(f.id)}
                      >
                        <Button size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </Auth>
                  </div>
                  {/* 字段名 + 类型 */}
                  <div style={{ marginBottom: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{fieldName(f)}</span>
                    <Tag style={{ marginLeft: 8, fontSize: 12 }}>
                      {FIELD_META[f.type]?.label || f.type}
                    </Tag>
                  </div>
                  {/* 预览控件 */}
                  <CustomFieldItem field={f} />
                </div>
              </Col>
            )
          })}
        </Row>
      )}
    </div>
  )
}
