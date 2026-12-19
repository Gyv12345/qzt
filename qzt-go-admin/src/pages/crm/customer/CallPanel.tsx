import { useEffect, useState } from 'react'
import { App, Button, Spin, Table, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import type { ColumnsType } from 'antd/es/table'
import { listCalls, mockFinishCall } from '../../../services/scrm'
import { formatDateTime } from '../../../utils/datetime'
import type { ScrmCallRecord } from '../../../types/scrm'

/**
 * 通话记录面板(客户详情 Tab):云外呼回拨清单。
 * 通话完成后自动写跟进记录(type=PHONE),跟进 Tab 时间线同步可见。
 */

const STATUS_MAP: Record<number, { textKey: string; color: string }> = {
  1: { textKey: 'customer.call.status.calling', color: 'processing' },
  2: { textKey: 'customer.call.status.answered', color: 'gold' },
  3: { textKey: 'customer.call.status.finished', color: 'green' },
  4: { textKey: 'customer.call.status.missed', color: 'default' },
}

export default function CallPanel({ customerId }: { customerId: number }) {
  const { t } = useTranslation('crmCustomer')
  const { message } = App.useApp()
  const [list, setList] = useState<ScrmCallRecord[]>([])
  const [loading, setLoading] = useState(false)

  const fmtDuration = (sec: number) => {
    if (!sec) return '-'
    return t('customer.call.duration', { min: Math.floor(sec / 60), sec: sec % 60 })
  }

  const load = async () => {
    setLoading(true)
    try {
      const res = await listCalls({ customer_id: customerId, page: 1, page_size: 50 })
      setList(res.list)
    } catch {
      // 无 scrm 权限的用户静默
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId])

  const handleMockFinish = async (id: number) => {
    await mockFinishCall(id)
    message.success(t('customer.call.mockFinished'))
    load()
  }

  const columns: ColumnsType<ScrmCallRecord> = [
    { title: t('customer.call.col.callNo'), dataIndex: 'call_no', width: 130 },
    { title: t('customer.call.col.phone'), dataIndex: 'customer_phone', width: 130 },
    { title: t('common.status'), dataIndex: 'status', width: 90, render: (_, r) => {
      const m = STATUS_MAP[r.status]
      return <Tag color={m?.color}>{m ? t(m.textKey) : ''}</Tag>
    } },
    { title: t('customer.call.col.duration'), dataIndex: 'duration', width: 90, render: (_, r) => fmtDuration(r.duration) },
    { title: t('customer.call.col.startedAt'), dataIndex: 'started_at', width: 150, render: (_, r) => formatDateTime(r.started_at) },
    { title: t('customer.call.col.record'), dataIndex: 'record_url', width: 90, render: (_, r) => (r.record_url ? <a href={r.record_url} target="_blank" rel="noreferrer">{t('customer.call.play')}</a> : '-') },
    {
      title: t('common.operation'),
      width: 110,
      render: (_, r) =>
        r.provider === 'mock' && r.status !== 3 ? (
          <Button type="link" size="small" onClick={() => handleMockFinish(r.id)}>
            {t('customer.call.mockFinish')}
          </Button>
        ) : null,
    },
  ]

  return (
    <Spin spinning={loading}>
      <Table
        size="small"
        rowKey="id"
        columns={columns}
        dataSource={list}
        pagination={list.length > 10 ? { pageSize: 10, size: 'small' } : false}
        locale={{ emptyText: t('customer.call.empty') }}
      />
    </Spin>
  )
}

