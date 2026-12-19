import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  App,
  Button,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Tag,
} from 'antd'
import {
  ModalForm,
  ProForm,
  ProFormText,
  ProTable,
} from '@ant-design/pro-components'
import type { ProColumns } from '@ant-design/pro-components'
import { ReloadOutlined } from '@ant-design/icons'
import Auth from '../../../components/Auth'
import { createTopic, deleteTopic, generateTopics, listTopics, reviewTopic, updateTopic } from '../../../services/geo'
import type { GeoTopic, GeoTopicOrigin, GeoTopicStatus } from '../../../types/geo'

/** geo/topics.tsx 选题池:AI 生成/人工新增的监测选题,批准后进入产稿队列。 */

const TOPIC_ORIGIN: Record<GeoTopicOrigin, { color: string; label: string }> = {
  matrix: { color: 'cyan', label: '矩阵生成' },
  ai: { color: 'geekblue', label: 'AI 生成' },
  manual: { color: 'default', label: '人工' },
}

const TOPIC_STATUS: Record<GeoTopicStatus, { color: string; label: string }> = {
  pending: { color: 'gold', label: '待审批' },
  approved: { color: 'success', label: '已批准' },
  rejected: { color: 'error', label: '已驳回' },
  used: { color: 'default', label: '已产稿' },
}

interface TopicFormValues {
  question: string
  reason: string
}

export function TopicsTab() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [form] = Form.useForm<TopicFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [showApprovedNotice, setShowApprovedNotice] = useState(false)
  const [editing, setEditing] = useState<GeoTopic | null>(null)
  const [status, setStatus] = useState<string | undefined>()
  const [origin, setOrigin] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [generating, setGenerating] = useState(false)

  const [topics, setTopics] = useState<GeoTopic[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    listTopics({ page, page_size: pageSize, status, origin })
      .then((d) => {
        setTopics(d.list)
        setTotal(d.total)
      })
      .catch(() => setTopics([]))
      .finally(() => setLoading(false))
  }, [page, pageSize, status, origin])

  useEffect(() => load(), [load])

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue({ question: '', reason: '' })
    setModalOpen(true)
  }

  const openEdit = (r: GeoTopic) => {
    setEditing(r)
    form.setFieldsValue({ question: r.question, reason: r.reason })
    setModalOpen(true)
  }

  const handleSubmit = async (values: TopicFormValues) => {
    if (editing) {
      await updateTopic(editing.id, values)
      message.success('已更新')
    } else {
      await createTopic(values)
      message.success('已新增')
    }
    load()
    return true
  }

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const r = await generateTopics()
      message.success(`AI 已产出 ${r.inserted} 个新选题(待审批)`)
      load()
    } finally {
      setGenerating(false)
    }
  }

  const columns: ProColumns<GeoTopic>[] = [
    { title: '选题问题', dataIndex: 'question' },
    {
      title: '来源',
      dataIndex: 'origin',
      width: 100,
      render: (_, r) => <Tag color={TOPIC_ORIGIN[r.origin]?.color}>{TOPIC_ORIGIN[r.origin]?.label ?? r.origin}</Tag>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (_, r) => <Tag color={TOPIC_STATUS[r.status]?.color}>{TOPIC_STATUS[r.status]?.label ?? r.status}</Tag>,
    },
    { title: '选题依据', dataIndex: 'reason', ellipsis: true, render: (v) => v || '-' },
    { title: '创建时间', dataIndex: 'created_at', width: 170 },
    {
      title: '操作',
      width: 200,
      render: (_, r) => (
        <Space>
          {r.status === 'pending' && (
            <>
              <Auth perm="marketing:geo:topic:review">
                <Button
                  type="link"
                  size="small"
                  onClick={async () => {
                    await reviewTopic(r.id, true)
                    setShowApprovedNotice(true)
                    message.success('已批准，稿件正在异步生成')
                    load()
                  }}
                >
                  通过
                </Button>
                <Popconfirm
                  title="驳回后该选题不再进入产稿队列,确认?"
                  onConfirm={async () => {
                    await reviewTopic(r.id, false)
                    message.success('已驳回')
                    load()
                  }}
                >
                  <Button type="link" size="small" danger>
                    驳回
                  </Button>
                </Popconfirm>
              </Auth>
            </>
          )}
          <Auth perm="marketing:geo:topic:edit">
            <Button type="link" size="small" onClick={() => openEdit(r)}>
              编辑
            </Button>
          </Auth>
          <Auth perm="marketing:geo:topic:delete">
            <Popconfirm
              title="确认删除该选题?"
              onConfirm={async () => {
                await deleteTopic(r.id)
                message.success('已删除')
                load()
              }}
            >
              <Button type="link" size="small" danger>
                删除
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      {showApprovedNotice && (
        <Alert
          type="success"
          showIcon
          closable
          style={{ marginBottom: 16 }}
          message="选题已批准，稿件正在异步生成"
          description="无需再点一次“AI 生成选题”。稍后到稿件库刷新，查看新稿并进行质检、发布。"
          action={
            <Button type="link" onClick={() => navigate('/marketing/geo/sources')}>
              查看稿件库
            </Button>
          }
          onClose={() => setShowApprovedNotice(false)}
        />
      )}
      <ProTable<GeoTopic>
        rowKey="id"
        headerTitle="选题池(AI 监测回流 + 手册矩阵 + 手工)"
        search={false}
        options={false}
        loading={loading}
        dataSource={topics}
        columns={columns}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: false,
          onChange: (p) => setPage(p),
        }}
        toolBarRender={() => [
          <Select
            key="status"
            allowClear
            placeholder="全部状态"
            style={{ width: 120 }}
            value={status}
            onChange={(v) => setStatus(v)}
            options={Object.entries(TOPIC_STATUS).map(([value, s]) => ({ value, label: s.label }))}
          />,
          <Select
            key="origin"
            allowClear
            placeholder="全部来源"
            style={{ width: 120 }}
            value={origin}
            onChange={(v) => setOrigin(v)}
            options={Object.entries(TOPIC_ORIGIN).map(([value, o]) => ({ value, label: o.label }))}
          />,
          <Button key="reload" icon={<ReloadOutlined />} onClick={load}>
            刷新
          </Button>,
          <Button key="gen" loading={generating} onClick={handleGenerate}>
            <Auth perm="marketing:geo:topic:review">AI 生成选题</Auth>
          </Button>,
          <Button key="add" type="primary" onClick={openCreate}>
            <Auth perm="marketing:geo:topic:add">新增选题</Auth>
          </Button>,
        ]}
      />
      <ModalForm<TopicFormValues>
        title={editing ? '编辑选题' : '新增选题'}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onFinish={handleSubmit}
        modalProps={{ destroyOnHidden: true }}
      >
        <ProFormText
          name="question"
          label="选题问题"
          width="lg"
          rules={[{ required: true, message: '请输入完整问题(不是关键词)' }]}
          placeholder="如:没有IT人力的公司怎么私有化部署软件?"
        />
        <ProForm.Item name="reason" label="选题依据">
          <Input.TextArea rows={2} placeholder="监测低分/竞品提及/引用缺口等(可空)" />
        </ProForm.Item>
      </ModalForm>
    </>
  )
}

export default function GeoTopics() {
  return <TopicsTab />
}
