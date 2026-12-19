import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  Card,
  Descriptions,
  Drawer,
  Input,
  App,
  Progress,
  Space,
  Spin,
  Tabs,
  Tag,
  theme,
  Typography,
} from 'antd'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import {
  clusterAibotUnknowns,
  getAibotClusters,
  getAibotVisitor,
  listAibotUnknowns,
  listAibotVisitors,
  testAibotRetrieval,
  type VisitorQuery,
} from '../../services/aibot'
import type {
  AibotClusterResult,
  AibotMessage,
  AibotRetrievalHit,
  AibotUnknownItem,
  AibotVisitor,
  AibotVisitorDetail,
} from '../../types/aibot'
import { pageIndexColumn } from '../../components/IndexTag'
import Auth from '../../components/Auth'

// aibot/index.tsx AI助手主页面。
// 三个 Tab:访客列表(官网挂件访客画像+三连问+对话记录)、未知问题(模板降级/知识库未命中明细+LLM聚类归因)、
// 检索测试(与机器人对话同链路的向量召回试查);留资线索自动入「CRM→线索公海」,人工再查重转客户。
// 渠道接入已下线(2026-12-15),公众号/企微客服渠道从访客与未知问题 UI 移除,仅保留官网挂件单渠道。

/** 意向等级:A红高意向/B橙培育/C蓝低意向/D灰非目标/空=未定级 */
const intentTag = (v: string) => {
  if (v === 'A') return <Tag color="red">A 高意向</Tag>
  if (v === 'B') return <Tag color="orange">B 培育</Tag>
  if (v === 'C') return <Tag color="blue">C 低意向</Tag>
  if (v === 'D') return <Tag color="default">D 非目标</Tag>
  return <Tag>-</Tag>
}

/** 三连问单项:已答绿/未答灰 */
const askTag = (answered: boolean) => (answered ? <Tag color="green">已答</Tag> : <Tag>未答</Tag>)

/** 聚类建议动作:补文档=orange/已有资料需优化=blue/产品缺口=red */
const ACTION_META: Record<string, { color: string; text: string }> = {
  补文档: { color: 'orange', text: '补文档' },
  已有资料需优化: { color: 'blue', text: '已有资料需优化' },
  产品缺口: { color: 'red', text: '产品缺口' },
}

const actionTag = (v: string) => {
  const meta = ACTION_META[v]
  return meta ? <Tag color={meta.color}>{meta.text}</Tag> : <Tag>{v || '-'}</Tag>
}

/** unix 时间戳(秒,兼容毫秒)转 yyyy-MM-dd HH:mm */
const fmtTs = (ts: number) => {
  const ms = ts > 1e12 ? ts : ts * 1000
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '-'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 聊天气泡:user 右侧蓝底,assistant 左侧白底灰边 */
function MessageBubble({ m }: { m: AibotMessage }) {
  const { token } = theme.useToken()
  const isUser = m.role === 'user'
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: isUser ? 'flex-end' : 'flex-start',
        marginBottom: 12,
      }}
    >
      <div
        style={{
          maxWidth: '78%',
          padding: '8px 12px',
          borderRadius: 8,
          lineHeight: 1.6,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          // 语义令牌取色(跟随明暗主题,深色下 AI 气泡不再白底):访客=主题色浅底,机器人=容器底
          background: isUser ? token.colorPrimaryBg : token.colorBgContainer,
          border: `1px solid ${isUser ? token.colorPrimaryBorder : token.colorBorderSecondary}`,
        }}
      >
        <div style={{ fontSize: 14 }}>{m.content}</div>
        <div
          style={{
            fontSize: 11,
            color: token.colorTextTertiary,
            marginTop: 4,
            textAlign: isUser ? 'right' : 'left',
          }}
        >
          {m.created_at}
        </div>
      </div>
    </div>
  )
}

// ---------- Tab1 访客列表 ----------

function VisitorTab() {
  const navigate = useNavigate()
  const actionRef = useRef<ActionType | undefined>(undefined)
  const [detailID, setDetailID] = useState<number | null>(null)
  const [detail, setDetail] = useState<AibotVisitorDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const openDetail = async (r: AibotVisitor) => {
    setDetailID(r.id)
    setDetail(null)
    setDetailLoading(true)
    try {
      setDetail(await getAibotVisitor(r.id))
    } finally {
      setDetailLoading(false)
    }
  }

  const closeDetail = () => {
    setDetailID(null)
    setDetail(null)
  }

  const columns: ProColumns<AibotVisitor>[] = [
    // 序号列(同其他列表惯例:IndexTag 跨页连续编号,不展示裸 ID)
    pageIndexColumn(actionRef, { title: '序号' }),
    // 渠道列已撤:渠道接入下线后仅剩官网挂件单一渠道,订阅号/服务号/企微客服从 UI 移除
    { title: '称呼', dataIndex: 'name', width: 110, search: false, render: (_, r) => r.name || '-' },
    {
      title: '公司',
      dataIndex: 'company',
      width: 140,
      search: false,
      ellipsis: true,
      render: (_, r) => r.company || '-',
    },
    {
      title: '联系方式',
      dataIndex: 'contact',
      width: 150,
      search: false,
      render: (_, r) => r.contact || '-',
    },
    {
      title: '意向等级',
      dataIndex: 'intent',
      width: 110,
      valueType: 'select',
      valueEnum: {
        A: { text: 'A 高意向' },
        B: { text: 'B 培育' },
        C: { text: 'C 低意向' },
        D: { text: 'D 非目标' },
      },
      render: (_, r) => intentTag(r.intent),
    },
    {
      title: '定级原因',
      dataIndex: 'intent_reason',
      search: false,
      ellipsis: true,
      render: (_, r) => r.intent_reason || '-',
    },
    {
      title: '红旗',
      dataIndex: 'red_flag',
      width: 160,
      search: false,
      ellipsis: true,
      render: (_, r) => (r.red_flag ? <Typography.Text type="danger">{r.red_flag}</Typography.Text> : '-'),
    },
    { title: '更新时间', dataIndex: 'updated_at', width: 160, search: false },
    {
      title: '关键词',
      dataIndex: 'keyword',
      hideInTable: true,
      fieldProps: { placeholder: '称呼/公司/联系方式' },
    },
  ]

  return (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="AI 客服首次配置顺序"
        description={
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <Typography.Text>1. 在「AI 模型」配置聊天模型；使用知识库时还需要配置嵌入模型。</Typography.Text>
            <Typography.Text>2. 在「知识库」上传并解析产品资料，再用本页「检索测试」检查召回。</Typography.Text>
            <Typography.Text>3. 在「AI助手设置」维护话术/红线并开启对话，再复制官网挂件脚本、发布官网。</Typography.Text>
            <Typography.Text>4. 官网访客对话和留资会出现在本页；线索自动进入「营销→线索池」。检索测试只验证资料召回，不等于真实网站端到端测试。</Typography.Text>
            <Space wrap>
              <Button size="small" onClick={() => navigate('/ai/models')}>配置 AI 模型</Button>
              <Button size="small" onClick={() => navigate('/kb/document')}>打开知识库</Button>
              <Button size="small" onClick={() => navigate('/aibot/setting')}>话术与挂件</Button>
            </Space>
          </Space>
        }
      />
      <ProTable<AibotVisitor, VisitorQuery>
        headerTitle="AI助手访客"
        rowKey="id"
        actionRef={actionRef}
        options={false}
        pagination={{ defaultPageSize: 20 }}
        request={async (params) => {
          const res = await listAibotVisitors({
            page: params.current ?? 1,
            page_size: params.pageSize ?? 20,
            channel: params.channel || undefined,
            intent: params.intent || undefined,
            keyword: params.keyword || undefined,
          })
          return { data: res.list, total: res.total, success: true }
        }}
        onRow={(r) => ({ onClick: () => openDetail(r) })}
        columns={columns}
      />
      <Drawer
        title={detail ? `访客 #${detail.visitor.id} ${detail.visitor.name || detail.visitor.channel_uid}` : `访客 #${detailID ?? ''}`}
        width={640}
        open={detailID !== null}
        onClose={closeDetail}
        destroyOnHidden
      >
        {detailLoading || !detail ? (
          <div style={{ textAlign: 'center', padding: 48 }}>
            <Spin />
          </div>
        ) : (
          <>
            <Typography.Title level={5} style={{ marginTop: 0 }}>
              画像
              {detail.takeover && (
                <Tag color="red" style={{ marginLeft: 8 }}>
                  人工接管中
                </Tag>
              )}
            </Typography.Title>
            <Descriptions
              size="small"
              column={2}
              bordered
              items={[
                { key: 'role', label: '角色', children: detail.profile.role || '-' },
                { key: 'industry', label: '行业', children: detail.profile.industry || '-' },
                { key: 'scale', label: '规模', children: detail.profile.scale || '-' },
                { key: 'need_type', label: '需求类型', children: detail.profile.need_type || '-' },
                { key: 'need_desc', label: '需求', children: detail.profile.need_desc || '-', span: 2 },
                { key: 'budget', label: '预算', children: detail.profile.budget || '-' },
                { key: 'timeline', label: '上线时间', children: detail.profile.timeline || '-' },
                {
                  key: 'red_flag',
                  label: '红旗',
                  span: 2,
                  children: detail.profile.red_flag ? (
                    <Typography.Text type="danger">{detail.profile.red_flag}</Typography.Text>
                  ) : (
                    '-'
                  ),
                },
              ]}
            />
            <div style={{ marginTop: 16, marginBottom: 8 }}>
              <Space size={12}>
                <span>三连问:</span>
                <span>形态 {askTag(detail.qualify.answered_form)}</span>
                <span>预算 {askTag(detail.qualify.answered_budget)}</span>
                <span>时间 {askTag(detail.qualify.answered_timeline)}</span>
              </Space>
            </div>
            <Typography.Title level={5}>对话记录</Typography.Title>
            {detail.messages.length === 0 ? (
              <Typography.Text type="secondary">暂无对话</Typography.Text>
            ) : (
              detail.messages.map((m) => <MessageBubble key={m.id} m={m} />)
            )}
          </>
        )}
      </Drawer>
    </>
  )
}

// ---------- Tab2 未知问题 ----------

function UnknownTab() {
  const { message } = App.useApp()
  const { token } = theme.useToken()
  const [clusters, setClusters] = useState<AibotClusterResult | null>(null)
  const [clustersLoading, setClustersLoading] = useState(true)
  const [clustering, setClustering] = useState(false)

  // 首次进入 Tab 时自动拉取最近一次聚类结果(从未聚类时后端返回 null)
  useEffect(() => {
    getAibotClusters()
      .then(setClusters)
      .catch(() => {})
      .finally(() => setClustersLoading(false))
  }, [])

  const onCluster = async () => {
    setClustering(true)
    try {
      setClusters(await clusterAibotUnknowns())
      message.success('聚类完成')
    } finally {
      setClustering(false)
    }
  }

  const columns: ProColumns<AibotUnknownItem>[] = [
    { title: '时间', dataIndex: 'created_at', width: 170, search: false },
    {
      title: '问题内容',
      dataIndex: 'content',
      search: false,
      ellipsis: true,
    },
    {
      title: '信号',
      dataIndex: 'signal',
      width: 220,
      search: false,
      render: (_, r) =>
        r.unknown || r.rag_missed ? (
          <Space size={4} wrap>
            {r.unknown && <Tag color="red">未答上</Tag>}
            {r.rag_missed && <Tag color="orange">知识库无命中</Tag>}
          </Space>
        ) : (
          '-'
        ),
    },
  ]

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            聚类分析
          </Typography.Title>
          <Auth perm="aibot:unknown:cluster">
            <Button loading={clustering} onClick={onCluster}>
              重新聚类
            </Button>
          </Auth>
        </div>
        {clustersLoading ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin />
          </div>
        ) : clusters ? (
          <>
            <Typography.Paragraph strong style={{ marginTop: 12, marginBottom: 12 }}>
              {clusters.summary}
            </Typography.Paragraph>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 8 }}>
              {clusters.groups.map((g, i) => (
                <Card
                  key={i}
                  size="small"
                  style={{ width: 380 }}
                  title={
                    <Space size={8}>
                      <span>{g.topic}</span>
                      <Badge count={g.count} title={`${g.count} 条`} />
                      {actionTag(g.action)}
                    </Space>
                  }
                >
                  {g.examples.map((e, j) => (
                    <div key={j} style={{ fontSize: 12, color: token.colorTextSecondary, lineHeight: 1.9 }}>
                      “{e}”
                    </div>
                  ))}
                </Card>
              ))}
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              基于 {clusters.from} 条问题 · {fmtTs(clusters.at)}
            </Typography.Text>
          </>
        ) : (
          <Typography.Text type="secondary">尚未聚类,点右上按钮触发</Typography.Text>
        )}
      </div>
      <ProTable<AibotUnknownItem>
        headerTitle="未知问题明细"
        rowKey="id"
        options={false}
        search={false}
        pagination={{ defaultPageSize: 20 }}
        request={async (params) => {
          const res = await listAibotUnknowns({
            page: params.current ?? 1,
            page_size: params.pageSize ?? 20,
          })
          return { data: res.list, total: res.total, success: true }
        }}
        columns={columns}
      />
    </Space>
  )
}

// ---------- Tab3 检索测试 ----------

function RetrievalTab() {
  const { message } = App.useApp()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<AibotRetrievalHit[] | null>(null)
  const [testing, setTesting] = useState(false)

  const onSearch = async (q: string) => {
    if (!q.trim()) {
      message.warning('请输入要测试的问题')
      return
    }
    setTesting(true)
    try {
      setHits((await testAibotRetrieval(q.trim())).hits)
    } finally {
      setTesting(false)
    }
  }

  return (
    <Space direction="vertical" size={16} style={{ width: '100%', maxWidth: 860 }}>
      <Typography.Text type="secondary">
        与 AI 助手对话完全相同的检索链路(向量召回 top5、相似度阈值 0.3),所见即机器人所得。
      </Typography.Text>
      <Auth perm="aibot:retrieval:test">
        <Input.Search
          placeholder="输入访客可能会问的问题,如「你们支持私有化部署吗」"
          enterButton="测试检索"
          allowClear
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onSearch={onSearch}
          loading={testing}
        />
      </Auth>
      {hits === null ? null : hits.length === 0 ? (
        <Alert type="warning" showIcon message="无命中——这条问题机器人答不准,建议补充相关文档到知识库" />
      ) : (
        hits.map((h, i) => (
          <Card
            key={i}
            size="small"
            title={
              <Space size={12}>
                <span style={{ fontWeight: 600 }}>{h.title || '-'}</span>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  相似度 {h.score.toFixed(3)}
                </Typography.Text>
              </Space>
            }
            extra={
              <Progress
                percent={Math.min(100, Math.round(h.score * 1000) / 10)}
                size="small"
                style={{ width: 120, marginBottom: 0 }}
              />
            }
          >
            <Typography.Paragraph
              type="secondary"
              style={{ marginBottom: 0 }}
              ellipsis={{ rows: 3, expandable: true, symbol: '展开' }}
            >
              {h.content}
            </Typography.Paragraph>
          </Card>
        ))
      )}
    </Space>
  )
}

// ---------- 页面 ----------

export default function AibotVisitorPage() {
  return (
    <Card>
      <Tabs
        items={[
          { key: 'visitors', label: '访客列表', children: <VisitorTab /> },
          { key: 'unknowns', label: '未知问题', children: <UnknownTab /> },
          { key: 'retrieval', label: '检索测试', children: <RetrievalTab /> },
        ]}
      />
    </Card>
  )
}
