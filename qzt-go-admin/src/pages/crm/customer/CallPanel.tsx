import { useEffect, useState } from 'react'
import { App, Button, Spin, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import { listCalls, mockFinishCall } from '../../../services/scrm'
import type { ScrmCallRecord } from '../../../types/scrm'

/**
 * 通话记录面板(客户详情 Tab):云外呼回拨清单。
 * 通话完成后自动写跟进记录(type=PHONE),跟进 Tab 时间线同步可见。
 */

const STATUS_MAP: Record<number, { text: string; color: string }> = {
  1: { text: '呼叫中', color: 'processing' },
  2: { text: '已接通', color: 'gold' },
  3: { text: '已完成', color: 'green' },
  4: { text: '未接通', color: 'default' },
}

function fmtDuration(sec: number) {
  if (!sec) return '-'
  return `${Math.floor(sec / 60)}分${sec % 60}秒`
}

export default function CallPanel({ customerId }: { customerId: number }) {
  const { message } = App.useApp()
  const [list, setList] = useState<ScrmCallRecord[]>([])
  const [loading, setLoading] = useState(false)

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
    message.success('通话已模拟完成,跟进记录已写入')
    load()
  }

  const columns: ColumnsType<ScrmCallRecord> = [
    { title: '通话编号', dataIndex: 'call_no', width: 130 },
    { title: '对方号码', dataIndex: 'customer_phone', width: 130 },
    { title: '状态', dataIndex: 'status', width: 90, render: (_, r) => {
      const m = STATUS_MAP[r.status]
      return <Tag color={m?.color}>{m?.text}</Tag>
    } },
    { title: '时长', dataIndex: 'duration', width: 90, render: (_, r) => fmtDuration(r.duration) },
    { title: '发起时间', dataIndex: 'started_at', width: 150, render: (_, r) => (r.started_at ? dayjs(r.started_at).format('YYYY-MM-DD HH:mm') : '-') },
    { title: '录音', dataIndex: 'record_url', width: 90, render: (_, r) => (r.record_url ? <a href={r.record_url} target="_blank" rel="noreferrer">播放</a> : '-') },
    {
      title: '操作',
      width: 110,
      render: (_, r) =>
        r.provider === 'mock' && r.status !== 3 ? (
          <Button type="link" size="small" onClick={() => handleMockFinish(r.id)}>
            模拟完成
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
        locale={{ emptyText: '暂无通话记录,点上方「拨打电话」发起' }}
      />
    </Spin>
  )
}

