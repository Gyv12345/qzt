import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  App,
  Button,
  Checkbox,
  Drawer,
  Form,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tag,
  Tooltip,
} from 'antd'
import {
  ModalForm,
  ProForm,
  ProFormSelect,
  ProFormText,
  ProTable,
  type ProColumns,
} from '@ant-design/pro-components'
import { ReloadOutlined } from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import { resourceUrlTransform } from '../../../utils/resource'
import remarkGfm from 'remark-gfm'
import Auth from '../../../components/Auth'
import MarkdownEditor from '../../../components/MarkdownEditor'
import { listAccounts } from '../../../services/mp'
import { publishToAccounts, type PlatformPublishResult } from '../../../services/geo'
import {
  createSource,
  deleteSource,
  generateSource,
  listSources,
  publishSource,
  pushSource,
  qcSource,
  refreshPublish,
  runPipeline,
  updateSource,
} from '../../../services/geo'
import type {
  GeoSource,
  GeoSourceContentType,
  GeoSourcePlatform,
  GeoSourceStatus,
} from '../../../types/geo'

// sources.tsx 稿件库(原信源库):GEO 产线的稿件库与发布出口。公众号/服务号推入微信草稿箱;
// 抖音图文需授权并具备开放平台能力;小红书目前可配置账号,但笔记发布链路待开放。

const CONTENT_TYPE: Partial<Record<GeoSourceContentType, string>> = {
  article: '图文',
}

const PLATFORM: Partial<Record<GeoSourcePlatform, string>> = {
  wechat_mp: '公众号',
}

const SOURCE_STATUS: Record<GeoSourceStatus, { color: string; label: string }> = {
  generated: { color: 'gold', label: '待推送' },
  pushed: { color: 'processing', label: '已进草稿箱' },
  published: { color: 'success', label: '已发布' },
  failed: { color: 'error', label: '失败' },
  skipped: { color: 'default', label: '跳过' },
}

/** P18 AI 质检状态 */
const QC_STATUS: Record<string, { color: string; label: string }> = {
  none: { color: 'default', label: '未质检' },
  pass: { color: 'success', label: '质检通过' },
  warn: { color: 'gold', label: '带建议放行' },
  blocked: { color: 'error', label: '已阻断' },
}

/** P18 质检结果 JSON 解析形态（与后端 QCResult 对齐） */
interface QCResultView {
  dimensions: { key: string; name: string; score: number; issues: { quote: string; suggestion: string }[] }[]
  suggestions: string[]
  checked_at: string
  model: string
  local_ban?: string[]
}

interface SourceFormValues {
  title: string
  digest: string
  content_md: string
  platform: GeoSourcePlatform
}

export function SourcesTab() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [form] = Form.useForm<SourceFormValues>()
  const [status, setStatus] = useState<string | undefined>()
  const [qcStatus, setQcStatus] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [list, setList] = useState<GeoSource[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<GeoSource | null>(null)
  const [preview, setPreview] = useState<GeoSource | null>(null)
  const [running, setRunning] = useState(false)
  const [qcLoading, setQcLoading] = useState<number | null>(null)
  // 多账号发布:发布弹窗(账号多选,可跨渠道)+逐账号结果
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishRow, setPublishSource] = useState<GeoSource | null>(null)
  const [publishTargets, setPublishTargets] = useState<number[]>([])
  const [publishResults, setPublishResults] = useState<PlatformPublishResult[] | null>(null)
  const [publishSubmitting, setPublishSubmitting] = useState(false)
  const [accounts, setAccounts] = useState<{ id: number; name: string; account_type: string; enabled: number; app_id: string }[]>([])

  const ACCOUNT_TYPE_LABEL: Record<string, string> = {
    sub: '公众号',
    srv: '服务号',
    douyin: '抖音企业应用',
    xhs: '小红书应用',
  }

  const openPublish = (r: GeoSource) => {
    setPublishSource(r)
    setPublishTargets([])
    setPublishResults(null)
    listAccounts()
      .then((l) => setAccounts(l.filter((a) => a.enabled === 1)))
      .catch(() => setAccounts([]))
    setPublishOpen(true)
  }

  const submitPublish = async () => {
    if (!publishRow) return
    setPublishSubmitting(true)
    try {
      const results = await publishToAccounts(publishRow.id, publishTargets)
      setPublishResults(results)
      load()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '发布请求失败')
    } finally {
      setPublishSubmitting(false)
    }
  }

  // P18 手动质检：AI 分维度评分，blocked 稿件推送入口会被后端拦截
  const handleQC = async (id: number) => {
    setQcLoading(id)
    try {
      const r = await qcSource(id)
      if (r?.skipped) {
        message.info(r.message || '质检跳过（LLM 不可用），稿件按未质检放行')
      } else {
        message.success(`质检完成：${QC_STATUS[r.qc_status]?.label ?? r.qc_status}`)
      }
      load()
    } finally {
      setQcLoading(null)
    }
  }

  const load = useCallback(() => {
    setLoading(true)
    listSources({ page, page_size: pageSize, content_type: '', platform: '', status, qc_status: qcStatus })
      .then((d) => {
        setList(d.list)
        setTotal(d.total)
      })
      .catch(() => setList([]))
      .finally(() => setLoading(false))
  }, [page, pageSize, status, qcStatus])

  useEffect(() => load(), [load])

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue({ title: '', digest: '', content_md: '', platform: 'wechat_mp' })
    setModalOpen(true)
  }

  const openEdit = (r: GeoSource) => {
    setEditing(r)
    form.setFieldsValue({ title: r.title, digest: r.digest, content_md: r.content_md, platform: r.platform })
    setModalOpen(true)
  }

  const handleSubmit = async (values: SourceFormValues) => {
    if (editing) {
      await updateSource(editing.id, {
        topic_id: editing.topic_id,
        content_type: editing.content_type,
        platform: values.platform,
        genre: editing.genre,
        title: values.title,
        digest: values.digest,
        content_md: values.content_md,
      })
      message.success('已更新')
    } else {
      await createSource({
        topic_id: 0,
        content_type: 'article',
        platform: values.platform,
        genre: '',
        title: values.title,
        digest: values.digest,
        content_md: values.content_md,
      })
      message.success('已新增')
    }
    load()
    return true
  }

  const handleRun = async () => {
    setRunning(true)
    message.info('自动产线执行中：生成选题、产稿并尝试投递，预计数分钟')
    try {
      const r = await runPipeline()
      message.success(`自动产线结束：新增选题 ${r.topics_generated} 条，稿件 #${r.article_id}，${r.article_pushed ? '已推送草稿箱' : '未完成投递'}。${r.notes}`)
      load()
    } catch {
      message.error('产线执行失败,详见后端日志')
    } finally {
      setRunning(false)
    }
  }

  const handleQuickGenerate = async () => {
    const article = await generateSource()
    message.success(`已产一篇图文:《${article.title}》(#${article.id})`)
    load()
  }

  const columns: ProColumns<GeoSource>[] = [
    { title: '标题', dataIndex: 'title', ellipsis: true },
    { title: '类型', dataIndex: 'content_type', width: 90, render: (_, r) => CONTENT_TYPE[r.content_type] ?? r.content_type },
    { title: '平台', dataIndex: 'platform', width: 90, render: (_, r) => PLATFORM[r.platform] ?? r.platform },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (_, r) => (
        <Tooltip title={r.error || undefined}>
          <Tag color={SOURCE_STATUS[r.status]?.color}>{SOURCE_STATUS[r.status]?.label ?? r.status}</Tag>
        </Tooltip>
      ),
    },
    {
      title: '质检',
      dataIndex: 'qc_status',
      width: 100,
      render: (_, r) => (
        <Tooltip
          title={
            r.qc_status === 'blocked' && r.qc_result
              ? `阻断原因：${(() => {
                  try {
                    const q = JSON.parse(r.qc_result) as QCResultView
                    if (q.local_ban?.length) return `广告法极限词：${q.local_ban.join('、')}`
                    const low = q.dimensions?.filter((d) => d.score < 60)
                    return low?.length ? low.map((d) => `${d.name} ${d.score} 分`).join('；') : '质检未达标'
                  } catch {
                    return '质检未达标'
                  }
                })()}`
              : undefined
          }
        >
          <Tag color={QC_STATUS[r.qc_status]?.color}>{QC_STATUS[r.qc_status]?.label ?? r.qc_status}</Tag>
        </Tooltip>
      ),
    },
    {
      title: '发布地址',
      dataIndex: 'publish_url',
      width: 150,
      ellipsis: true,
      render: (_, r) =>
        r.publish_url ? (
          <a href={r.publish_url} target="_blank" rel="noreferrer">
            查看
          </a>
        ) : (
          '-'
        ),
    },
    { title: '选题', dataIndex: 'topic_question', ellipsis: true, render: (v) => v || '-' },
    { title: '创建时间', dataIndex: 'created_at', width: 170 },
    {
      title: '操作',
      width: 300,
      render: (_, r) => (
        <Space size={0} wrap>
          <Button type="link" size="small" onClick={() => setPreview(r)}>
            预览
          </Button>
          <Auth perm="marketing:geo:source:edit">
            <Button type="link" size="small" onClick={() => openEdit(r)}>
              编辑
            </Button>
          </Auth>
          <Auth perm="marketing:geo:source:qc">
            <Button
              type="link"
              size="small"
              loading={qcLoading === r.id}
              onClick={() => handleQC(r.id)}
            >
              质检
            </Button>
          </Auth>
          {r.content_type === 'article' && (
            <Auth perm="marketing:geo:source:push">
              <Tooltip title="可选择公众号/服务号或已授权抖音账号；小红书发布能力待接入">
                <Button type="link" size="small" onClick={() => openPublish(r)}>
                  发布…
                </Button>
              </Tooltip>
            </Auth>
          )}
          {r.content_type === 'article' && r.variant_of === 0 && r.status !== 'published' && (
            <Auth perm="marketing:geo:source:push">
              <Tooltip title={r.qc_status === 'blocked' ? '质检未通过（blocked），不可推送；请改稿后重新质检' : '快速推送:进第一个启用的微信账号草稿箱'}>
                <Popconfirm
                  title="快速推送进第一个启用的微信账号草稿箱?(跨渠道多选请用「发布…」)"
                  onConfirm={async () => {
                    await pushSource(r.id)
                    message.success('已推入微信公众平台草稿箱；最终群发需登录微信公众平台人工确认')
                    load()
                  }}
                >
                  <Button type="link" size="small" disabled={r.qc_status === 'blocked'}>
                    推草稿箱
                  </Button>
                </Popconfirm>
              </Tooltip>
            </Auth>
          )}
          {r.content_type === 'article' && r.status === 'pushed' && (
            <Auth perm="marketing:geo:source:publish">
              <Button
                type="link"
                size="small"
                onClick={async () => {
                  await publishSource(r.id)
                  message.success('已提交发布,稍后点「查状态」回填 URL')
                  load()
                }}
              >
                直接发布
              </Button>
              <Button
                type="link"
                size="small"
                onClick={async () => {
                  const s = await refreshPublish(r.id)
                  message.success(s.publish_url ? `发布成功:${s.publish_url}` : '仍在发布中,稍后再查')
                  load()
                }}
              >
                查状态
              </Button>
            </Auth>
          )}
          <Auth perm="marketing:geo:source:delete">
            <Popconfirm
              title="确认删除该稿件?"
              onConfirm={async () => {
                await deleteSource(r.id)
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
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="内容生产有两种模式"
        description="逐条审核：监测后到选题池审批，批准后异步产稿；自动产线：点击“自动跑一轮”会自动生成选题、产稿并尝试投递。公众号/服务号只会进入微信草稿箱，最终群发需到微信公众平台人工确认。"
        action={
          <Button type="link" onClick={() => navigate('/marketing/geo/topics')}>
            去选题池
          </Button>
        }
      />
      <ProTable<GeoSource>
        rowKey="id"
        headerTitle="稿件库(公众号图文)"
        search={false}
        options={false}
        loading={loading}
        dataSource={list}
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
            key="st"
            allowClear
            placeholder="全部状态"
            style={{ width: 120 }}
            value={status}
            onChange={(v) => setStatus(v)}
            options={Object.entries(SOURCE_STATUS).map(([value, s]) => ({ value, label: s.label }))}
          />,
          <Select
            key="qc"
            allowClear
            placeholder="全部质检"
            style={{ width: 120 }}
            value={qcStatus}
            onChange={(v) => setQcStatus(v)}
            options={Object.entries(QC_STATUS).map(([value, s]) => ({ value, label: s.label }))}
          />,
          <Button key="reload" icon={<ReloadOutlined />} onClick={load}>
            刷新
          </Button>,
          <Button key="quick" onClick={handleQuickGenerate}>
            <Auth perm="marketing:geo:source:generate">手动产一篇</Auth>
          </Button>,
          <Tooltip key="run" title="自动生成选题、产稿并尝试投递；如需逐条审批，请走监测看板→选题池">
            <Button type="primary" loading={running} onClick={handleRun}>
              <Auth perm="marketing:geo:source:generate">自动跑一轮</Auth>
            </Button>
          </Tooltip>,
          <Button key="add" onClick={openCreate}>
            <Auth perm="marketing:geo:source:add">新增稿件</Auth>
          </Button>,
        ]}
      />

      {/* 预览 */}
      <Drawer
        title={preview?.title}
        width="min(760px, 92vw)"
        open={!!preview}
        onClose={() => setPreview(null)}
        destroyOnHidden
      >
        {preview?.digest ? <p style={{ color: 'var(--ant-color-text-secondary)' }}>{preview.digest}</p> : null}
        {/* P18 质检结果（分维度得分 + 修改建议） */}
        {preview?.qc_result ? (
          <div style={{ background: 'var(--ant-color-fill-quaternary)', borderRadius: 8, padding: 12, marginBottom: 16 }}>
            {(() => {
              let q: QCResultView | null = null
              try {
                q = JSON.parse(preview.qc_result) as QCResultView
              } catch {
                return <span style={{ color: 'var(--ant-color-text-tertiary)' }}>质检结果解析失败</span>
              }
              if (!q) return null
              return (
                <>
                  <div style={{ marginBottom: 8 }}>
                    <Space size={8} wrap>
                      <Tag color={QC_STATUS[preview.qc_status]?.color}>
                        {QC_STATUS[preview.qc_status]?.label ?? preview.qc_status}
                      </Tag>
                      <span style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>
                        {q.model} · {q.checked_at}
                      </span>
                    </Space>
                  </div>
                  {q.local_ban?.length ? (
                    <p style={{ color: '#cf1322', margin: '4px 0' }}>
                      广告法极限词命中：{q.local_ban.join('、')}
                    </p>
                  ) : null}
                  {q.dimensions?.map((d) => (
                    <div key={d.key} style={{ marginBottom: 4 }}>
                      <Space size={8}>
                        <span style={{ fontWeight: 500 }}>{d.name}</span>
                        <Tag color={d.score >= 80 ? 'success' : d.score >= 60 ? 'gold' : 'error'}>{d.score}</Tag>
                      </Space>
                      {d.issues?.map((iss, i) => (
                        <div key={i} style={{ color: 'var(--ant-color-text-secondary)', fontSize: 12, paddingLeft: 8 }}>
                          「{iss.quote}」→ {iss.suggestion}
                        </div>
                      ))}
                    </div>
                  ))}
                  {q.suggestions?.length ? (
                    <div style={{ marginTop: 8, color: 'var(--ant-color-text-secondary)', fontSize: 12 }}>
                      全局建议：
                      <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                        {q.suggestions.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              )
            })()}
          </div>
        ) : null}
        <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={resourceUrlTransform}>{preview?.content_md ?? ''}</ReactMarkdown>
      </Drawer>

      {/* 新增/编辑 */}
      <ModalForm<SourceFormValues>
        title={editing ? '编辑稿件' : '新增稿件'}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onFinish={handleSubmit}
        modalProps={{ destroyOnHidden: true }}
        width={720}
      >
        <ProFormText
          name="title"
          label="标题"
          width="lg"
          rules={[{ required: true, message: '请输入标题' }]}
          placeholder="公众号标题(64 字内)"
        />
        <ProFormText name="digest" label="摘要" width="lg" placeholder="留空则由首段生成" />
        <ProFormSelect
          name="platform"
          label="归属平台"
          width="sm"
          extra="稿件归属渠道;发布时在「发布…」里按账号多选(可跨渠道)"
          options={Object.entries(PLATFORM).map(([value, label]) => ({ value, label }))}
        />
        <ProForm.Item
          name="content_md"
          label="正文 Markdown"
          rules={[{ required: true, message: '请输入正文' }]}
        >
          <MarkdownEditor height={320} />
        </ProForm.Item>
      </ModalForm>

      {/* 多账号发布:公众号/服务号真发草稿箱,抖音图文走授权账号(封面=内置默认封面),可跨渠道多选 */}
      <Modal
        title={publishRow ? `发布稿件 #${publishRow.id} ${publishRow.title}` : '发布稿件'}
        open={publishOpen}
        onCancel={() => setPublishOpen(false)}
        width={560}
        footer={
          publishResults ? (
            <Button onClick={() => setPublishOpen(false)}>关闭</Button>
          ) : (
            <Button type="primary" loading={publishSubmitting} disabled={publishTargets.length === 0} onClick={submitPublish}>
              发布到 {publishTargets.length} 个账号
            </Button>
          )
        }
      >
        {!publishResults ? (
          <>
            <p style={{ color: 'var(--ant-color-text-tertiary)', marginTop: 0 }}>
              公众号/服务号:推入微信公众平台草稿箱,最终群发需登录微信公众平台人工确认;GEO 稿件不会自动出现在「信源管理→文章创作」列表。抖音:按抖音体裁生成变体稿后用授权账号发布图文(封面为内置默认封面,需已授权抖音账号且开放平台已申请图文能力);小红书发布能力待接入。
            </p>
            {accounts.length === 0 ? (
              <p>暂无启用账号,请先到「信源管理 → 账号管理」新建并启用。</p>
            ) : (
              <Checkbox.Group
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                value={publishTargets}
                onChange={(v) => setPublishTargets(v as number[])}
              >
                {accounts.map((a) => (
                  <Checkbox key={a.id} value={a.id} disabled={a.account_type === 'xhs'}>
                    <Tag>{ACCOUNT_TYPE_LABEL[a.account_type] ?? a.account_type}</Tag>
                    {a.name}
                    {a.account_type === 'xhs' ? <Tag color="warning">发布待接入</Tag> : null}
                    <span style={{ color: 'var(--ant-color-text-tertiary)', marginLeft: 8 }}>({a.app_id})</span>
                  </Checkbox>
                ))}
              </Checkbox.Group>
            )}
          </>
        ) : (
          <Space direction="vertical" style={{ width: '100%' }}>
            {publishResults.map((r, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {r.ok ? <Tag color="success">成功</Tag> : <Tag color="error">失败</Tag>}
                <span>{r.account_name}</span>
                <Tag>{ACCOUNT_TYPE_LABEL[r.platform] ?? r.platform}</Tag>
                {r.ok && r.source_id ? <span style={{ color: 'var(--ant-color-text-tertiary)' }}>稿件 #{r.source_id}</span> : null}
                {r.error ? <span style={{ color: 'var(--ant-color-text-tertiary)' }}>{r.error}</span> : null}
              </div>
            ))}
            {publishResults.some((r) => r.ok && (r.platform === 'sub' || r.platform === 'srv')) ? (
              <Alert
                type="info"
                showIcon
                message="微信稿件已进入草稿箱，尚未群发"
                description="GEO 稿件仍在本页稿件库记录，不会同步到“信源管理→文章创作”列表。请到微信公众平台检查并手动群发。"
                action={<a href="https://mp.weixin.qq.com/" target="_blank" rel="noreferrer">打开微信公众平台</a>}
              />
            ) : null}
            <Button type="link" onClick={() => setPublishResults(null)}>
              再发一轮
            </Button>
          </Space>
        )}
      </Modal>
    </>
  )
}

export default function GeoSources() {
  return <SourcesTab />
}
