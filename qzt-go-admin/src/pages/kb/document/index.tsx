import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { App, Button, Input, Modal, Popconfirm, Select, Space, Spin, Switch, Tag, Tooltip, Upload, type UploadFile } from 'antd'
import { PlusOutlined, EditOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { listDocuments, deleteDocument, listCategories, reindexDocument, getDocument, uploadKbDocument } from '../../../services/kb'
import { listConfigs, updateConfig } from '../../../services/system'
import type { KbDocument, KbCategory } from '../../../types/kb'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useReloadOnReturn } from '../../../hooks/useReloadOnReturn'

/** 上传进度行 */
interface UploadRow {
  key: string
  name: string
  state: 'uploading' | 'polling' | 'done' | 'failed'
  reason?: string
}

const ACCEPT_EXTS = /\.(docx|pdf|txt|md|html)$/i
const MAX_FILE_SIZE = 50 * 1024 * 1024
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
/** 从失败文档 content 提取失败原因（后端写为「⚠️ 文件解析失败: 原因」） */
const parseFailReason = (content?: string) =>
  (content || '').replace(/^⚠️\s*文件解析失败[:：]\s*/, '').trim().slice(0, 200) || '解析失败'

export default function DocumentListPage() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const actionRef = useRef<ActionType>(null)
  // 编辑器改完返回列表时刷新(多标签 keep-alive 下页面不重挂载)
  useReloadOnReturn(actionRef, '/kb/document')
  const [categories, setCategories] = useState<KbCategory[]>([])
  const [reindexing, setReindexing] = useState<number | null>(null)
  // P17 RAG 总开关（sys_config kb.rag_enabled，界面可控）
  const [ragOn, setRagOn] = useState(false)
  const [ragConfigId, setRagConfigId] = useState<number | null>(null)
  const [ragSwitching, setRagSwitching] = useState(false)
  // 上传文档（Modal + Dragger，手动收集文件后 multipart 上传，服务端异步解析）
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([])
  const [uploadCategoryId, setUploadCategoryId] = useState<number | undefined>()
  const [uploadTitle, setUploadTitle] = useState('')
  const [uploadRows, setUploadRows] = useState<UploadRow[]>([])
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    listCategories().then((res) => setCategories(res.list || []))
  }, [])

  useEffect(() => {
    listConfigs('kb')
      .then((res) => {
        const cfg = (res || []).find((c) => c.key === 'kb.rag_enabled')
        if (cfg) {
          setRagConfigId(cfg.id)
          setRagOn(cfg.value === '1')
        }
      })
      .catch(() => {})
  }, [])

  const catMap = new Map(categories.map((c) => [c.id, c.name]))

  const handleDelete = async (id: number) => {
    await deleteDocument(id)
    message.success('已删除')
    actionRef.current?.reload()
  }

  // 重建向量切片：embedding 未配置或失败时后端会返回错误信息
  const handleReindex = async (id: number) => {
    setReindexing(id)
    try {
      const res = await reindexDocument(id)
      message.success(`已重建，共 ${res?.chunks ?? 0} 个切片`)
      actionRef.current?.reload()
    } finally {
      setReindexing(null)
    }
  }

  const toggleRAG = async (checked: boolean) => {
    if (!ragConfigId) return
    setRagSwitching(true)
    try {
      await updateConfig(ragConfigId, { value: checked ? '1' : '0' })
      setRagOn(checked)
      message.success(checked ? 'RAG 召回已开启（写稿将召回知识库事实依据）' : 'RAG 召回已关闭')
    } finally {
      setRagSwitching(false)
    }
  }

  const updateUploadRow = (key: string, patch: Partial<UploadRow>) =>
    setUploadRows((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const openUploadModal = () => {
    setUploadFiles([])
    setUploadTitle('')
    setUploadCategoryId(undefined)
    setUploadRows([])
    setUploadOpen(true)
  }

  // 轮询单个文档解析状态：3 秒间隔，最多 60 次
  const pollIngest = async (key: string, docId: number) => {
    for (let i = 0; i < 60; i++) {
      await sleep(3000)
      try {
        const doc = await getDocument(docId)
        if (doc.ingest_status === 'failed') {
          updateUploadRow(key, { state: 'failed', reason: parseFailReason(doc.content) })
          return
        }
        if (doc.ingest_status !== 'processing') {
          updateUploadRow(key, { state: 'done' })
          return
        }
      } catch {
        // 详情查询偶发失败，继续下一轮
      }
    }
    updateUploadRow(key, { state: 'failed', reason: '解析超时，请稍后刷新列表查看' })
  }

  const handleStartUpload = async () => {
    if (uploadFiles.length === 0) {
      message.warning('请先选择要上传的文件')
      return
    }
    const single = uploadFiles.length === 1
    const title = uploadTitle.trim()
    setUploading(true)
    setUploadRows(uploadFiles.map((f) => ({ key: f.uid, name: f.name, state: 'uploading' as const })))
    const created: { key: string; docId: number }[] = []
    // 多文件逐个上传（FormData 直传服务端解析，不走 STS）
    for (const f of uploadFiles) {
      const raw = f.originFileObj || (f as unknown as File)
      try {
        const doc = await uploadKbDocument(raw, {
          title: single && title ? title : undefined,
          category_id: uploadCategoryId,
        })
        created.push({ key: f.uid, docId: doc.id })
        updateUploadRow(f.uid, { state: 'polling' })
      } catch (e) {
        updateUploadRow(f.uid, { state: 'failed', reason: (e as Error)?.message || '上传失败' })
      }
    }
    // 全部上传完成后，对每个新文档并发轮询解析状态
    await Promise.all(created.map((c) => pollIngest(c.key, c.docId)))
    setUploading(false)
    setUploadOpen(false)
    message.success('上传完成')
    actionRef.current?.reload()
  }

  const columns: ProColumns<KbDocument>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    {
      title: '标题',
      dataIndex: 'title',
      width: 300,
      render: (_, r) => (
        <a onClick={() => navigate(`/kb/document/editor?id=${r.id}`)}>{r.title}</a>
      ),
    },
    {
      title: '分类',
      dataIndex: 'category_id',
      width: 120,
      valueType: 'select',
      valueEnum: Object.fromEntries(categories.map((c) => [c.id, { text: c.name }])),
      render: (_, r) => catMap.get(r.category_id) || '-',
    },
    {
      title: '来源',
      dataIndex: 'source_file',
      width: 200,
      search: false,
      render: (_, r) => (
        <Space size={4}>
          <span
            style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            title={r.source_file || undefined}
          >
            {r.source_file || '手动录入'}
          </span>
          {r.ingest_status === 'failed' && (
            <Tooltip title={parseFailReason(r.content)}>
              <Tag color="error">解析失败</Tag>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      valueType: 'select',
      valueEnum: { draft: { text: '草稿' }, published: { text: '已发布' } },
      render: (_, r) => (
        <Space size={4}>
          {r.ingest_status === 'processing' && <Spin size="small" />}
          <Tag color={r.status === 'published' ? 'success' : 'default'}>{r.status === 'published' ? '已发布' : '草稿'}</Tag>
        </Space>
      ),
    },
    { title: '浏览', dataIndex: 'view_count', width: 70, search: false },
    {
      title: '切片',
      dataIndex: 'chunk_count',
      width: 70,
      search: false,
      render: (_, r) =>
        r.chunk_count > 0 ? (
          <Tooltip title="已向量化，可被 GEO 写稿召回">
            <Tag color="success">{r.chunk_count}</Tag>
          </Tooltip>
        ) : (
          <Tooltip title="未向量化（embedding 未配置或待重建索引）">
            <Tag>0</Tag>
          </Tooltip>
        ),
    },
    { title: '更新时间', dataIndex: 'updated_at', valueType: 'dateTime', render: dateTimeRender, width: 160, search: false },
    {
      title: '操作',
      valueType: 'option',
      width: 200,
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => navigate(`/kb/document/editor?id=${record.id}`)}>编辑</Button>
          <Auth perm="kb:document:reindex">
            <Button type="link" size="small" icon={<ReloadOutlined />} loading={reindexing === record.id} onClick={() => handleReindex(record.id)}>重建索引</Button>
          </Auth>
          <Auth perm="kb:document:delete">
            <Popconfirm title="确认删除?" okText="删除" okButtonProps={{ danger: true }} cancelText="取消" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>删除</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<KbDocument>
        rowKey="id"
      actionRef={actionRef}
      columns={columns}
      scroll={{ x: 'max-content' }}
      request={async (params) => {
        const { current, pageSize, ...rest } = params
        const data = await listDocuments({ page: current || 1, page_size: pageSize || 10, ...rest })
        return { data: data.list, total: data.total, success: true }
      }}
      toolBarRender={() => [
        <Tooltip key="rag" title="开启后文档保存时自动切片向量化,GEO 写稿将召回知识库事实依据。需先在「系统管理 → AI 模型」配置并启用嵌入模型(嵌入档);未配置时开关不生效">
          <Space size={6}>
            <span style={{ fontSize: 13 }}>RAG 召回</span>
            <Switch size="small" checked={ragOn} loading={ragSwitching} disabled={!ragConfigId} onChange={toggleRAG} />
          </Space>
        </Tooltip>,
        <Auth perm="kb:document:add" key="upload">
          <Button type="primary" icon={<UploadOutlined />} onClick={openUploadModal}>上传文档</Button>
        </Auth>,
        <Auth perm="kb:document:add" key="add">
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/kb/document/editor')}>新建文档</Button>
        </Auth>,
      ]}
      headerTitle="知识库文档"
    />
    <Modal
      title="上传文档"
      open={uploadOpen}
      width={560}
      closable={!uploading}
      keyboard={!uploading}
      maskClosable={false}
      onCancel={() => setUploadOpen(false)}
      footer={
        uploading ? null : [
          <Button key="cancel" onClick={() => setUploadOpen(false)}>取消</Button>,
          <Button key="submit" type="primary" icon={<UploadOutlined />} disabled={uploadFiles.length === 0} onClick={handleStartUpload}>
            开始上传
          </Button>,
        ]
      }
    >
      {uploadRows.length > 0 ? (
        <div style={{ maxHeight: 320, overflowY: 'auto' }}>
          {uploadRows.map((r) => (
            <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.name}>
                {r.name}
              </span>
              {(r.state === 'uploading' || r.state === 'polling') && (
                <Space size={6}>
                  <Spin size="small" />
                  <span style={{ color: '#8c8c8c' }}>{r.state === 'uploading' ? '上传中' : '解析中'}</span>
                </Space>
              )}
              {r.state === 'done' && <Tag color="success">完成</Tag>}
              {r.state === 'failed' && (
                <Tooltip title={r.reason}>
                  <Tag color="error" style={{ maxWidth: 200, marginInlineEnd: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.reason}
                  </Tag>
                </Tooltip>
              )}
            </div>
          ))}
        </div>
      ) : (
        <>
          <Upload.Dragger
            accept=".docx,.pdf,.txt,.md,.html"
            multiple
            fileList={uploadFiles}
            beforeUpload={(file) => {
              if (!ACCEPT_EXTS.test(file.name)) {
                message.error(`不支持的文件类型：${file.name}（仅支持 .docx/.pdf/.txt/.md/.html）`)
                return Upload.LIST_IGNORE
              }
              if (file.size > MAX_FILE_SIZE) {
                message.error(`${file.name} 超过 50MB 上限`)
                return Upload.LIST_IGNORE
              }
              setUploadFiles((prev) => [...prev, file])
              return false
            }}
            onRemove={(file) => setUploadFiles((prev) => prev.filter((f) => f.uid !== file.uid))}
          >
            <p className="ant-upload-drag-icon">
              <UploadOutlined />
            </p>
            <p className="ant-upload-text">点击或拖拽文件到此处上传</p>
            <p className="ant-upload-hint">支持 .docx / .pdf / .txt / .md / .html，单文件不超过 50MB，内容由服务端异步解析</p>
          </Upload.Dragger>
          <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
            <div style={{ flex: 1 }}>
              <div style={{ marginBottom: 4 }}>分类（可选）</div>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="不选则不分类"
                style={{ width: '100%' }}
                value={uploadCategoryId}
                onChange={(v) => setUploadCategoryId(v)}
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ marginBottom: 4 }}>标题（可选）</div>
              <Input
                placeholder="留空默认取文件名"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                disabled={uploadFiles.length > 1}
              />
              {uploadFiles.length > 1 && <div style={{ color: '#999', fontSize: 12, marginTop: 2 }}>多文件时按文件名命名</div>}
            </div>
          </div>
        </>
      )}
    </Modal>
  </>
  )
}
