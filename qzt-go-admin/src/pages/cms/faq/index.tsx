import { useEffect, useMemo, useState } from 'react'
import { App, Button, Card, Form, Input, Modal, Popconfirm, Space, Table, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { PlusOutlined } from '@ant-design/icons'
import Auth from '../../../components/Auth'
import IndexTag from '../../../components/IndexTag'
import { getSiteConfig, updateSiteConfig } from '../../../services/system'

interface FaqItem {
  q: string
  a: string
}

interface FaqRow extends FaqItem {
  /** 原始列表下标(搜索过滤后仍按下标操作) */
  _idx: number
}

function parseFaq(json?: string): FaqItem[] {
  if (!json) return []
  try {
    const arr = JSON.parse(json) as FaqItem[]
    if (!Array.isArray(arr)) return []
    return arr
      .filter((f) => f && typeof f.q === 'string' && typeof f.a === 'string' && f.q && f.a)
      .map((f) => ({ q: f.q, a: f.a }))
  } catch {
    return []
  }
}

export default function CmsFaqPage() {
  const { message } = App.useApp()
  const [list, setList] = useState<FaqItem[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editIdx, setEditIdx] = useState<number | null>(null)
  const [modalForm] = Form.useForm<FaqItem>()

  const loadConfig = async () => {
    setLoading(true)
    try {
      const res = await getSiteConfig()
      setList(parseFaq(res.faq_json))
      setDirty(false)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfig()
  }, [])

  const rows: FaqRow[] = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return list
      .map((item, idx) => ({ ...item, _idx: idx }))
      .filter((item) => !kw || item.q.toLowerCase().includes(kw) || item.a.toLowerCase().includes(kw))
  }, [list, keyword])

  const openAdd = () => {
    setEditIdx(null)
    modalForm.resetFields()
    setModalOpen(true)
  }

  const openEdit = (idx: number) => {
    setEditIdx(idx)
    modalForm.setFieldsValue(list[idx])
    setModalOpen(true)
  }

  const handleModalOk = async () => {
    const vals = await modalForm.validateFields()
    const item: FaqItem = { q: vals.q.trim(), a: vals.a.trim() }
    if (editIdx === null) {
      setList((prev) => [...prev, item])
    } else {
      setList((prev) => prev.map((x, i) => (i === editIdx ? item : x)))
    }
    setDirty(true)
    setModalOpen(false)
  }

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir
    if (j < 0 || j >= list.length) return
    setList((prev) => {
      const next = [...prev]
      ;[next[idx], next[j]] = [next[j], next[idx]]
      return next
    })
    setDirty(true)
  }

  const remove = (idx: number) => {
    setList((prev) => prev.filter((_, i) => i !== idx))
    setDirty(true)
    message.success('已删除, 记得点击「保存」')
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await updateSiteConfig({ faq_json: JSON.stringify(list) })
      setDirty(false)
      message.success(`已保存 ${list.length} 条常见问题`)
    } finally {
      setSaving(false)
    }
  }

  const columns: ColumnsType<FaqRow> = [
    { title: '序号', width: 64, render: (_, __, index) => <IndexTag index={index} /> },
    { title: '问题', dataIndex: 'q', width: 280, ellipsis: true },
    {
      title: '答案',
      dataIndex: 'a',
      render: (text: string) => (
        <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 0 }} title={text}>
          {text}
        </Typography.Paragraph>
      ),
    },
    {
      title: '操作',
      width: 220,
      render: (_, record) => (
        <Auth perm="cms:faq:save">
          <Space size={4}>
            <Button type="link" size="small" onClick={() => openEdit(record._idx)}>
              编辑
            </Button>
            <Button type="link" size="small" disabled={record._idx === 0} onClick={() => move(record._idx, -1)}>
              上移
            </Button>
            <Button
              type="link"
              size="small"
              disabled={record._idx === list.length - 1}
              onClick={() => move(record._idx, 1)}
            >
              下移
            </Button>
            <Popconfirm title="确认删除该条常见问题?" okText="删除" cancelText="取消" onConfirm={() => remove(record._idx)}>
              <Button type="link" size="small" danger>
                删除
              </Button>
            </Popconfirm>
          </Space>
        </Auth>
      ),
    },
  ]

  return (
    <Space direction="vertical" size={16} style={{ display: 'flex' }}>
      <Card
        loading={loading}
        title="常见问题 (FAQ)"
        extra={
          <Space wrap>
            <Input.Search
              allowClear
              placeholder="搜索问题/答案"
              style={{ width: 220 }}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <Auth perm="cms:faq:save">
              <Button icon={<PlusOutlined />} onClick={openAdd}>
                新增问题
              </Button>
            </Auth>
            <Auth perm="cms:faq:save">
              <Button type="primary" loading={saving} disabled={!dirty} onClick={handleSave}>
                保存{dirty ? ' *' : ''}
              </Button>
            </Auth>
          </Space>
        }
      >
        <Table<FaqRow>
          rowKey="_idx"
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={{ pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
          size="middle"
          locale={{ emptyText: '暂无常见问题, 点击右上角「新增问题」添加' }}
        />
        <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 12 }}>
          共 {list.length} 条 · 官网 /faq 页与首页 FAQ 精选读取此处内容, 同时输出 FAQPage 结构化数据(供 AI 搜索引擎引用)。
          排序即展示顺序; 修改后需到「官网首页」底部「静态站发布」重新生成官网生效。
        </Typography.Text>
      </Card>

      <Modal
        title={editIdx === null ? '新增问题' : '编辑问题'}
        open={modalOpen}
        onOk={handleModalOk}
        onCancel={() => setModalOpen(false)}
        okText="确定"
        cancelText="取消"
        width={720}
        forceRender
      >
        <Form form={modalForm} layout="vertical" preserve={false}>
          <Form.Item
            name="q"
            label="问题"
            rules={[{ required: true, whitespace: true, message: '请填写问题' }]}
          >
            <Input placeholder="如 行简收费吗?价格是多少?" maxLength={200} showCount />
          </Form.Item>
          <Form.Item
            name="a"
            label="答案"
            rules={[{ required: true, whitespace: true, message: '请填写答案' }]}
            extra="事实性描述, 含价格/数字等具体信息更易被 AI 引用"
          >
            <Input.TextArea placeholder="填写官方解答" autoSize={{ minRows: 4, maxRows: 12 }} maxLength={4000} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  )
}
