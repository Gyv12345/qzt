import { Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { FIELD_META, GROUPS } from './fieldMeta'

const { Text } = Typography

interface TypePaletteProps {
  loading: boolean
  onAdd: (type: string) => void
}

/** 左栏:字段类型面板(点击类型新增字段) */
export default function TypePalette({ loading, onAdd }: TypePaletteProps) {
  const { t } = useTranslation('crmCustomer')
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
      <Text strong style={{ display: 'block', marginBottom: 12 }}>
        {t('field.palette.title')}
      </Text>
      {GROUPS.map((g) => (
        <div key={g.key} style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
            {t('fieldMeta.groups.' + g.key, { defaultValue: g.title })}
          </Text>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            {g.types.map((type) => (
              <div
                key={type}
                className="field-type-tile"
                onClick={() => onAdd(type)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 10px',
                  border: '1px solid var(--ant-color-split)',
                  borderRadius: 6,
                  cursor: loading ? 'wait' : 'pointer',
                  fontSize: 13,
                  background: 'var(--ant-color-fill-quaternary)',
                  opacity: loading ? 0.6 : 1,
                }}
              >
                <span style={{ fontSize: 14 }}>{FIELD_META[type]?.icon || '▫'}</span>
                <span>{FIELD_META[type]?.label || type}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
