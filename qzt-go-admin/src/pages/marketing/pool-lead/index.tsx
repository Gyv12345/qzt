import { useRef, useState } from 'react'
import {
  Button,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import {
  convertPoolLead,
  ignorePoolLead,
  listFormChannels,
  listPoolLeads,
  type PoolLeadQuery,
} from '../../../services/marketing'
import type { MarketingFormChannel, MarketingPoolLeadRow } from '../../../types/marketing'

// pool-lead/index.tsx P3 线索池。
// 渠道提交的原始线索在此人工把关:待处理行自动标注查重(同电话已有 CRM 线索),
// 一键转 CRM(入公海,联动评分+自动分配);误投可忽略。

const STATUS_OPTIONS = [
  { value: 0, label: '待处理' },
  { value: 1, label: '已转CRM' },
  { value: 2, label: '已忽略' },
]

const statusTag = (v: number) => {
  if (v === 1) return <Tag color="green">已转CRM</Tag>
  if (v === 2) return <Tag>已忽略</Tag>
  return <Tag color="processing">待处理</Tag>
}

export default function MarketingPoolLeadPage() {
  const actionRef = useRef<ActionType | undefined>(undefined)
  const [channels, setChannels] = useState<MarketingFormChannel[]>([])
  const [channelID, setChannelID] = useState<number | undefined>()
  const [status, setStatus] = useState<number | undefined>(0)
  const [keyword, setKeyword] = useState('')
  const [convert, setConvert] = useState<MarketingPoolLeadRow | undefined>()
  const [force, setForce] = useState(false)
  const [converting, setConverting] = useState(false)

  const reload = () => actionRef.current?.reload()

  const loadChannels = async () => {
    const list = await listFormChannels()
    setChannels(Array.isArray(list) ? list : [])
  }
  loadChannels()

  const onConvert = async () => {
    if (!convert) return
    setConverting(true)
    try {
      const res = await convertPoolLead(convert.item.id, force)
      message.success(`已转 CRM 线索:${res.lead_no}(入公海,已联动评分与自动分配)`)
      setConvert(undefined)
      setForce(false)
      reload()
    } finally {
      setConverting(false)
    }
  }

  const columns: ProColumns<MarketingPoolLeadRow>[] = [
    { title: 'ID', dataIndex: ['item', 'id'], width: 70, search: false },
    {
      title: '渠道',
      dataIndex: ['item', 'channel_name'],
      width: 120,
      search: false,
    },
    { title: '姓名', dataIndex: ['item', 'name'], width: 100, search: false },
    {
      title: '电话',
      dataIndex: ['item', 'phone'],
      width: 150,
      search: false,
      render: (_, r) => (
        <Space size={4}>
          <span>{r.item.phone || '-'}</span>
          {r.dup?.dup && (
            <Tag color="orange" title={`已存在 CRM 线索 ${r.dup.lead_no}`}>
              重复
            </Tag>
          )}
        </Space>
      ),
    },
    { title: '公司', dataIndex: ['item', 'company'], width: 150, search: false, ellipsis: true },
    {
      title: '留言',
      dataIndex: ['item', 'message'],
      search: false,
      ellipsis: true,
      render: (_, r) => (
        <Typography.Text ellipsis={{ tooltip: r.item.message }} style={{ maxWidth: 260 }}>
          {r.item.message || '-'}
        </Typography.Text>
      ),
    },
    {
      title: '状态',
      dataIndex: ['item', 'status'],
      width: 100,
      search: false,
      render: (_, r) => statusTag(r.item.status),
    },
    { title: '提交时间', dataIndex: ['item', 'created_at'], width: 160, search: false },
    {
      title: '操作',
      valueType: 'option',
      width: 140,
      render: (_, r) =>
        r.item.status === 0 ? (
          <Space size={0}>
            <Button
              type="link"
              size="small"
              onClick={() => {
                setForce(!!r.dup?.dup)
                setConvert(r)
              }}
            >
              转 CRM
            </Button>
            <Popconfirm
              title="忽略后该线索不再出现在待处理列表。确认忽略?"
              onConfirm={async () => {
                await ignorePoolLead(r.item.id)
                message.success('已忽略')
                reload()
              }}
            >
              <Button type="link" size="small" danger>
                忽略
              </Button>
            </Popconfirm>
          </Space>
        ) : (
          <Button type="link" size="small" disabled>
            {r.item.status === 1 ? `线索 #${r.item.crm_lead_id}` : '-'}
          </Button>
        ),
    },
  ]

  return (
    <>
      <ProTable<MarketingPoolLeadRow, PoolLeadQuery>
        headerTitle="线索池"
        rowKey={(r) => r.item.id}
        actionRef={actionRef}
        search={false}
        options={false}
        pagination={{ defaultPageSize: 20, showSizeChanger: true }}
        request={async (params) => {
          const res = await listPoolLeads({
            page: params.current ?? 1,
            page_size: params.pageSize ?? 20,
            channel_id: channelID,
            status,
            keyword: keyword || undefined,
          })
          return { data: res.list, total: res.total, success: true }
        }}
        toolBarRender={() => [
          <Select
            key="ch"
            allowClear
            placeholder="按渠道筛选"
            style={{ width: 160 }}
            options={channels.map((c) => ({ value: c.id, label: c.name }))}
            onDropdownVisibleChange={(open) => open && loadChannels()}
            onChange={(v) => {
              setChannelID(v)
              reload()
            }}
          />,
          <Select
            key="st"
            allowClear
            placeholder="按状态筛选"
            style={{ width: 130 }}
            options={STATUS_OPTIONS}
            value={status}
            onChange={(v) => {
              setStatus(v)
              reload()
            }}
          />,
          <Input.Search
            key="kw"
            allowClear
            placeholder="电话/姓名/公司"
            style={{ width: 200 }}
            onSearch={(v) => {
              setKeyword(v)
              reload()
            }}
          />,
        ]}
        columns={columns}
      />
      <Modal
        title="转 CRM 线索"
        open={!!convert}
        onCancel={() => {
          setConvert(undefined)
          setForce(false)
        }}
        onOk={onConvert}
        confirmLoading={converting}
        okText="确认转化"
      >
        {convert && (
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <Typography.Text>
              将创建 CRM 线索并进入公海:{convert.item.name}({convert.item.phone}),来源=渠道「{convert.item.channel_name}」。
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              转化后自动联动:线索评分定级(P-F9)→ 自动分配规则(P-F5)→ 工作流事件(P27)。
            </Typography.Text>
            <Space>
              <Typography.Text type={force ? 'warning' : 'secondary'} style={{ fontSize: 12 }}>
                {force ? '该电话已存在 CRM 线索,强制转化将创建第二条线索。' : '电话查重:未发现重复。'}
              </Typography.Text>
            </Space>
          </Space>
        )}
      </Modal>
    </>
  )
}
