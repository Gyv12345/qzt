import { useEffect, useState } from 'react'
import { Empty, Spin, Tag, Timeline, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import request from '../../../utils/request'
import { useUserStore } from '../../../stores/users'

interface FieldChange {
  id: number
  biz_type: string
  resource_id: number
  field: string
  field_label: string
  old_value: string
  new_value: string
  operator_id: number
  created_at: string
}

/** 按时间分组变更记录(同一次操作的多字段变更合并为一个时间线节点) */
function groupByTime(changes: FieldChange[]): FieldChange[][] {
  const groups: FieldChange[][] = []
  let current: FieldChange[] = []
  let lastTime = ''
  for (const c of changes) {
    // 同一秒内的变更归为一组
    const t = c.created_at.slice(0, 19)
    if (t !== lastTime && current.length > 0) {
      groups.push(current)
      current = []
    }
    current.push(c)
    lastTime = t
  }
  if (current.length > 0) groups.push(current)
  return groups
}

export default function ChangeLogPanel({
  bizType,
  resourceId,
}: {
  bizType: string
  resourceId: number
}) {
  const { t } = useTranslation('crmCustomer')
  const [loading, setLoading] = useState(true)
  const [changes, setChanges] = useState<FieldChange[]>([])
  const nickname = useUserStore((s) => s.nickname)

  useEffect(() => {
    if (!resourceId) return
    setLoading(true)
    request
      .get<unknown, FieldChange[]>('/crm/field-changes', {
        params: { biz_type: bizType, resource_id: resourceId },
      })
      .then((res) => setChanges(res || []))
      .catch(() => setChanges([]))
      .finally(() => setLoading(false))
  }, [bizType, resourceId])

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin />
      </div>
    )
  }

  if (changes.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('customer.changelog.empty')} />
  }

  const groups = groupByTime(changes)

  return (
    <Timeline
      items={groups.map((group) => {
        const first = group[0]
        return {
          color: 'blue',
          children: (
            <div>
              <div style={{ marginBottom: 8 }}>
                <Tag color="blue">{nickname(first.operator_id)}</Tag>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {first.created_at}
                </Typography.Text>
              </div>
              {group.map((c) => (
                <div key={c.id} style={{ marginBottom: 4, fontSize: 13 }}>
                  <Typography.Text strong>{c.field_label || c.field}</Typography.Text>
                  <span style={{ margin: '0 8px' }}>
                    <Typography.Text type="secondary" delete>
                      {c.old_value || t('customer.changelog.emptyValue')}
                    </Typography.Text>
                    <span style={{ margin: '0 4px', color: 'var(--ant-color-text-tertiary)' }}>→</span>
                    <Typography.Text>{c.new_value || t('customer.changelog.emptyValue')}</Typography.Text>
                  </span>
                </div>
              ))}
            </div>
          ),
        }
      })}
    />
  )
}
