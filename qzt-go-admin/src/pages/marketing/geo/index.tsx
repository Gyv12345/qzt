import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ColumnsType } from 'antd/es/table'
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Drawer,
  Space,
  Statistic,
  Steps,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import { ProTable, type ProColumns } from '@ant-design/pro-components'
import { ReloadOutlined } from '@ant-design/icons'
import Chart, { lineOption } from '../../../components/Chart'
import Auth, { usePerm } from '../../../components/Auth'
import { exportRun, getGeoTrend, listPlatforms, listPrompts, listResults, listRuns, listSources, listTopics, startRun } from '../../../services/geo'
import { listAccounts } from '../../../services/mp'
import type { GeoResultRow, GeoRun } from '../../../types/geo'
import { pct, RUN_STATUS, useAsync } from './shared'

/** geo/index.tsx 监测看板:20 问 × N 平台打分表系统化(原单页大菜单的「监测看板」Tab 独立成页;
 *  提示词库/平台管理/选题池/稿件库各自独立子菜单)。 */

type SetupStatus = 'checking' | 'ready' | 'warning' | 'unknown'

const SETUP_STATUS: Record<SetupStatus, { color: string; label: string }> = {
  checking: { color: 'processing', label: '检查中' },
  ready: { color: 'success', label: '就绪' },
  warning: { color: 'warning', label: '待处理' },
  unknown: { color: 'default', label: '需管理员确认' },
}

async function fetchAllPages<T>(loadPage: (page: number, pageSize: number) => Promise<{ list: T[]; total: number }>) {
  const pageSize = 100
  const first = await loadPage(1, pageSize)
  const pageCount = Math.ceil(first.total / pageSize)
  if (pageCount <= 1) return first.list
  const remaining = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) => loadPage(index + 2, pageSize)),
  )
  return [first, ...remaining].flatMap((page) => page.list).slice(0, first.total)
}

function ReadinessItem({
  title,
  detail,
  status,
  actionLabel,
  onAction,
}: {
  title: string
  detail: string
  status: SetupStatus
  actionLabel?: string
  onAction?: () => void
}) {
  const meta = SETUP_STATUS[status]
  return (
    <div
      style={{
        border: '1px solid var(--ant-color-border-secondary)',
        borderRadius: 8,
        padding: 12,
        minHeight: 92,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <strong>{title}</strong>
        <Tag color={meta.color}>{meta.label}</Tag>
      </div>
      <div style={{ color: 'var(--ant-color-text-secondary)', fontSize: 12, marginTop: 6, lineHeight: 1.6 }}>
        {detail}
      </div>
      {actionLabel && onAction ? (
        <Button type="link" size="small" style={{ padding: 0, marginTop: 4 }} onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  )
}

function MarketingWorkbench({
  runs,
  onStartRun,
  onRefreshRuns,
  starting,
}: {
  runs: GeoRun[]
  onStartRun: () => void
  onRefreshRuns: () => void
  starting: boolean
}) {
  const navigate = useNavigate()
  const hasPerm = usePerm()
  const hasRunPermission = hasPerm('marketing:geo:run')
  const platforms = useAsync(() =>
    fetchAllPages((page, pageSize) => listPlatforms({ page, page_size: pageSize }, { silent: true })),
  )
  const prompts = useAsync(() =>
    fetchAllPages((page, pageSize) => listPrompts({ page, page_size: pageSize }, { silent: true })),
  )
  const accounts = useAsync(() => listAccounts({ silent: true }))
  const pendingTopics = useAsync(() => listTopics({ page: 1, page_size: 1, status: 'pending' }, { silent: true }))
  const pendingSources = useAsync(() => listSources({ page: 1, page_size: 1, status: 'generated' }, { silent: true }))

  const enabledPlatforms = platforms.data?.filter((item) => item.enabled) ?? []
  const platformsMissingKey = enabledPlatforms.filter((item) => !item.api_key_set)
  const enabledPromptCount = prompts.data?.filter((item) => item.enabled).length ?? 0
  const enabledWechatAccounts = accounts.data?.filter(
    (item) => item.enabled === 1 && (item.account_type === 'sub' || item.account_type === 'srv'),
  ).length ?? 0
  const activeRun = runs.find((run) => run.status === 'running')
  const latestDoneRun = runs.find((run) => run.status === 'done')
  const pendingTopicCount = pendingTopics.data?.total ?? 0
  const pendingSourceCount = pendingSources.data?.total ?? 0
  const monitorReady = Boolean(platforms.data && prompts.data && enabledPlatforms.length && enabledPromptCount)
  const latestIsFailed = !activeRun && runs[0]?.status === 'failed'

  let currentStep = 0
  if (monitorReady) {
    // 下游优先:已有待推送稿件时推进到「质检发布」,不被上游积压的待审批选题卡住
    currentStep = activeRun ? 1 : pendingSourceCount > 0 ? 3 : pendingTopicCount > 0 || latestDoneRun ? 2 : 1
  }

  let nextTitle = '先检查 GEO 配置'
  let nextDetail = '监测需要至少一个启用的平台和一条启用提示词。'
  let nextActionLabel = '配置平台'
  let nextActionPath = '/marketing/geo/platforms'
  let nextActionKind: 'link' | 'start' | 'refresh' = 'link'
  let nextType: 'info' | 'warning' | 'success' = 'warning'

  if (platforms.loading || prompts.loading) {
    nextTitle = '正在检查 GEO 配置'
    nextDetail = '读取平台和提示词状态，不会读取或展示密钥。'
    nextActionLabel = ''
  } else if (!platforms.data || !prompts.data) {
    nextTitle = '配置状态暂不可见'
    nextDetail = '当前账号可能没有读取部分配置的权限；请联系管理员确认平台和提示词已准备好。'
    nextActionLabel = ''
  } else if (enabledPlatforms.length === 0) {
    nextTitle = '下一步：启用一个监测平台'
    nextDetail = '平台管理中新增或启用一个 AI 平台，才能开始监测。'
    nextActionLabel = '去平台管理'
  } else if (platformsMissingKey.length > 0) {
    nextTitle = `下一步：检查 ${platformsMissingKey.length} 个平台的 API Key`
    nextDetail = 'API Key 只检查是否已配置，不会显示密钥内容；未配置的平台可能导致本轮失败。'
    nextActionLabel = '检查平台配置'
  } else if (enabledPromptCount === 0) {
    nextTitle = '下一步：启用一条监测问题'
    nextDetail = '提示词会作为本轮监测问题；没有启用提示词时无法开始。'
    nextActionLabel = '去提示词库'
    nextActionPath = '/marketing/geo/prompts'
  } else if (activeRun) {
    nextTitle = `监测轮次 #${activeRun.id} 正在执行`
    nextDetail = '轮次完成后可查看推荐率、引用率和逐条回答明细。'
    nextActionLabel = '刷新轮次状态'
    nextActionKind = 'refresh'
    nextType = 'info'
  } else if (pendingSourceCount > 0) {
    nextTitle = `下一步：处理 ${pendingSourceCount} 篇待推送稿件`
    nextDetail =
      pendingTopicCount > 0
        ? `先质检稿件，再推入公众号草稿箱；最终群发需在微信公众平台确认。选题池另有 ${pendingTopicCount} 条待审批选题，批准后会继续产稿，可稍后处理。`
        : '先质检稿件，再推入公众号草稿箱；最终群发需在微信公众平台确认。'
    nextActionLabel = '去稿件库'
    nextActionPath = '/marketing/geo/sources'
    nextType = 'info'
  } else if (pendingTopicCount > 0) {
    nextTitle = `下一步：审批 ${pendingTopicCount} 条选题`
    nextDetail = '批准选题后系统会异步产稿，完成后到稿件库质检与发布。'
    nextActionLabel = '去选题池审批'
    nextActionPath = '/marketing/geo/topics'
    nextType = 'info'
  } else if (latestIsFailed) {
    nextTitle = '最近一轮监测失败'
    nextDetail = '查看轮次明细确认失败原因；常见原因是平台 API Key 无效或平台接口不可用。'
    nextActionLabel = '重新检查配置'
    nextActionPath = '/marketing/geo/platforms'
    nextType = 'warning'
  } else if (latestDoneRun) {
    nextTitle = '监测已完成，下一步处理选题'
    nextDetail = '到选题池生成或审核问题；批准后会自动进入产稿队列。'
    nextActionLabel = '去选题池'
    nextActionPath = '/marketing/geo/topics'
    nextType = 'success'
  } else if (!hasRunPermission) {
    nextTitle = '配置已就绪，等待监测权限'
    nextDetail = '当前账号没有 GEO 监测权限，请联系管理员授权后再启动。'
    nextActionLabel = ''
    nextType = 'warning'
  } else {
    nextTitle = '配置已就绪，可以开始第一轮监测'
    nextDetail = '运行后系统会按启用的问题 × 平台逐项询问并记录结果。'
    nextActionLabel = '立即监测一轮'
    nextActionKind = 'start'
    nextType = 'success'
  }

  const refreshChecks = () => {
    platforms.reload()
    prompts.reload()
    accounts.reload()
    pendingTopics.reload()
    pendingSources.reload()
    onRefreshRuns()
  }

  const runButtonDisabled = Boolean(
    platforms.data && prompts.data && (enabledPlatforms.length === 0 || enabledPromptCount === 0),
  )

  return (
    <Card
      title="AI 营销工作台"
      extra={<Button onClick={refreshChecks}>重新检查</Button>}
      style={{ marginBottom: 16 }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 16,
        }}
      >
        <Card type="inner" title="内容获客 · GEO">
          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <div style={{ color: 'var(--ant-color-text-secondary)', lineHeight: 1.7 }}>
              从监测发现内容机会，审核选题后自动产稿，再质检并推送到发布账号。
            </div>
            <Steps
              size="small"
              current={currentStep}
              items={[
                { title: '准备配置' },
                { title: '运行监测' },
                { title: '审批选题' },
                { title: '质检发布' },
              ]}
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: 8,
              }}
            >
              <ReadinessItem
                title="监测平台"
                status={platforms.loading ? 'checking' : !platforms.data ? 'unknown' : enabledPlatforms.length && !platformsMissingKey.length ? 'ready' : 'warning'}
                detail={
                  platforms.loading
                    ? '正在读取平台状态'
                    : !platforms.data
                      ? '状态不可读取，可能需要管理员权限'
                      : enabledPlatforms.length === 0
                        ? '尚无启用平台'
                        : platformsMissingKey.length
                          ? `${enabledPlatforms.length} 个启用平台中有 ${platformsMissingKey.length} 个未配置 API Key`
                          : `${enabledPlatforms.length} 个启用平台已配置 Key(仅代表已保存，不代表密钥连通) `
                }
                actionLabel={platforms.data && (!enabledPlatforms.length || platformsMissingKey.length > 0) ? '去平台管理' : undefined}
                onAction={platforms.data && (!enabledPlatforms.length || platformsMissingKey.length > 0) ? () => navigate('/marketing/geo/platforms') : undefined}
              />
              <ReadinessItem
                title="监测问题"
                status={prompts.loading ? 'checking' : !prompts.data ? 'unknown' : enabledPromptCount > 0 ? 'ready' : 'warning'}
                detail={
                  prompts.loading
                    ? '正在读取提示词状态'
                    : !prompts.data
                      ? '状态不可读取，可能需要管理员权限'
                      : enabledPromptCount > 0
                        ? `${enabledPromptCount} 条启用的问题`
                        : '尚无启用问题'
                }
                actionLabel={prompts.data && enabledPromptCount === 0 ? '去提示词库' : undefined}
                onAction={prompts.data && enabledPromptCount === 0 ? () => navigate('/marketing/geo/prompts') : undefined}
              />
              <ReadinessItem
                title="发布账号"
                status={accounts.loading ? 'checking' : !accounts.data ? 'unknown' : enabledWechatAccounts > 0 ? 'ready' : 'warning'}
                detail={
                  accounts.loading
                    ? '正在检查发布账号'
                    : !accounts.data
                      ? '状态不可读取，可能需要管理员权限'
                      : enabledWechatAccounts > 0
                        ? `${enabledWechatAccounts} 个启用的公众号/服务号；发布时仍会校验微信凭据`
                        : '尚无启用的公众号/服务号；监测可先运行，发布前需补齐'
                }
                actionLabel={accounts.data && enabledWechatAccounts === 0 ? '去账号管理' : undefined}
                onAction={accounts.data && enabledWechatAccounts === 0 ? () => navigate('/mp') : undefined}
              />
            </div>
            <Alert
              type={nextType}
              showIcon
              message={nextTitle}
              description={nextDetail}
              action={
                nextActionLabel ? (
                  nextActionKind === 'start' ? (
                    <Auth perm="marketing:geo:run">
                      <Button type="primary" loading={starting} disabled={runButtonDisabled} onClick={onStartRun}>
                        {nextActionLabel}
                      </Button>
                    </Auth>
                  ) : nextActionKind === 'refresh' ? (
                    <Button onClick={onRefreshRuns}>{nextActionLabel}</Button>
                  ) : (
                    <Button type="primary" onClick={() => navigate(nextActionPath)}>
                      {nextActionLabel}
                    </Button>
                  )
                ) : null
              }
            />
            <Alert
              type="info"
              showIcon
              message="两种产稿方式"
              description="逐条审核：监测后到选题池审批，批准即异步产稿；自动产线：到稿件库启动，会自动生成选题、产稿并投递。公众号/服务号推送只进入微信草稿箱，群发仍需在微信公众平台人工确认。"
            />
          </Space>
        </Card>
        <Card type="inner" title="AI 客服 · 访客留资">
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <div style={{ color: 'var(--ant-color-text-secondary)', lineHeight: 1.7 }}>
              这是一条独立于 GEO 内容发布的流程：让访客在官网提问、获得知识库回答，并在需要时留下联系方式。
            </div>
            <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
              <li>配置聊天/嵌入模型，并在知识库上传产品资料。</li>
              <li>设置话术、红线和对话总开关。</li>
              <li>复制官网挂件脚本，粘贴到官网并发布。</li>
              <li>检查访客对话与留资；检索测试只验证资料召回，不是网站端到端测试。</li>
            </ol>
            <Space wrap>
              <Button onClick={() => navigate('/ai/models')}>AI 模型</Button>
              <Button onClick={() => navigate('/kb/document')}>知识库</Button>
              <Button onClick={() => navigate('/aibot/setting')}>话术与挂件</Button>
              <Button type="primary" onClick={() => navigate('/aibot')}>访客运营</Button>
            </Space>
          </Space>
        </Card>
      </div>
    </Card>
  )
}

function DashboardTab() {
  const { message } = App.useApp()
  const [detailRun, setDetailRun] = useState<GeoRun | null>(null)
  const [starting, setStarting] = useState(false)

  const trend = useAsync(() => getGeoTrend(12))
  const runs = useAsync(() => listRuns({ page: 1, page_size: 50 }))

  const latest = (runs.data?.list ?? []).find((r) => r.status === 'done') ?? null

  const handleStart = async () => {
    setStarting(true)
    try {
      const r = await startRun()
      message.success(`监测已启动:本轮 ${r.prompt_count} 问 × ${r.platform_count} 平台,执行中`)
      runs.reload()
    } finally {
      setStarting(false)
    }
  }

  const runColumns: ProColumns<GeoRun>[] = [
    { title: '轮次', dataIndex: 'id', width: 70 },
    {
      title: '触发',
      dataIndex: 'trigger',
      width: 80,
      render: (_, r) => (r.trigger === 'schedule' ? '定时' : '手动'),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (_, r) => <Tag color={RUN_STATUS[r.status]?.color}>{RUN_STATUS[r.status]?.label ?? r.status}</Tag>,
    },
    { title: '结果数', dataIndex: 'total_results', width: 100, render: (_, r) => `${r.total_results} (失败 ${r.error_count})` },
    { title: '得分', width: 90, render: (_, r) => `${r.total_score} / ${r.max_score}` },
    { title: 'AI 推荐率', dataIndex: 'recommend_rate', width: 110, render: (_, r) => pct(r.recommend_rate) },
    { title: '自有引用率', dataIndex: 'own_cite_rate', width: 110, render: (_, r) => pct(r.own_cite_rate) },
    { title: '开始时间', dataIndex: 'started_at', width: 170 },
    {
      title: '操作',
      width: 150,
      render: (_, r) => (
        <Space>
          <Button
            type="link"
            size="small"
            onClick={() => setDetailRun(r)}
            disabled={r.status === 'running' || r.total_results === 0}
          >
            明细
          </Button>
          <Button type="link" size="small" disabled={r.total_results === 0} onClick={() => exportRun(r.id)}>
            <Auth perm="marketing:geo:export">导出</Auth>
          </Button>
        </Space>
      ),
    },
  ]

  const trendReversed = [...(trend.data ?? [])].reverse()

  return (
    <>
      <MarketingWorkbench
        runs={runs.data?.list ?? []}
        onStartRun={handleStart}
        onRefreshRuns={runs.reload}
        starting={starting}
      />
      <Space style={{ marginBottom: 16 }} wrap>
        <Tooltip title="对启用的全部提示词 × 平台各提问一次并打分(20 问 × N 平台,约数分钟)">
          <span style={{ color: 'var(--ant-color-text-tertiary)' }}>每周一 09:00 自动执行(可在「定时任务」中调整)</span>
        </Tooltip>
      </Space>

      <div style={{ display: 'flex', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 200px', border: '1px solid #f0f0f0', borderRadius: 8, padding: '16px 24px' }}>
          <Statistic title="最新一轮 AI 推荐率" value={latest ? pct(latest.recommend_rate) : '—'} suffix="" />
          <div style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>
            得分 {latest ? `${latest.total_score}/${latest.max_score}` : '-'};提及 {latest?.mentioned_count ?? '-'} 条
          </div>
        </div>
        <div style={{ flex: '1 1 200px', border: '1px solid #f0f0f0', borderRadius: 8, padding: '16px 24px' }}>
          <Statistic title="最新一轮自有引用命中率" value={latest ? pct(latest.own_cite_rate) : '—'} suffix="" />
          <div style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>引用中来自官网域名的占比(周环比看下方趋势)</div>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Chart
          loading={trend.loading}
          height={280}
          option={lineOption(
            'GEO 指标趋势',
            trendReversed.map((r) => (r.finished_at ?? r.started_at).slice(5, 10)),
            [
              { name: 'AI 推荐率%', data: trendReversed.map((r) => Number((r.recommend_rate * 100).toFixed(1))) },
              { name: '自有引用率%', data: trendReversed.map((r) => Number((r.own_cite_rate * 100).toFixed(1))) },
            ],
          )}
        />
      </div>

      <ProTable<GeoRun>
        rowKey="id"
        headerTitle="监测轮次"
        search={false}
        options={false}
        pagination={false}
        loading={runs.loading}
        dataSource={runs.data?.list ?? []}
        columns={runColumns}
        toolBarRender={() => [
          <Button key="reload" icon={<ReloadOutlined />} onClick={runs.reload}>
            刷新
          </Button>,
        ]}
      />

      <RunDetailDrawer run={detailRun} onClose={() => setDetailRun(null)} />
    </>
  )
}

function RunDetailDrawer({ run, onClose }: { run: GeoRun | null; onClose: () => void }) {
  const [results, setResults] = useState<GeoResultRow[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!run) return
    setLoading(true)
    listResults(run.id)
      .then((d) => setResults(d.list))
      .catch(() => setResults([]))
      .finally(() => setLoading(false))
  }, [run])

  const columns: ColumnsType<GeoResultRow> = [
    { title: '平台', dataIndex: 'platform_name', width: 110 },
    { title: '问题', dataIndex: 'prompt_text', ellipsis: true },
    {
      title: '得分',
      dataIndex: 'score',
      width: 90,
      filters: [
        { text: '未提及(0)', value: 0 },
        { text: '提及行简(1)', value: 1 },
        { text: '提及+链接(2)', value: 2 },
      ],
      onFilter: (v, r) => r.score === v,
      render: (v: number, r) => {
        if (r.status !== 'ok') return <Tag color="error">失败</Tag>
        const map = ['未提及', '提及行简', '提及+链接']
        const color = ['default', 'gold', 'green'][v]
        return <Tag color={color}>{map[v] ?? v}</Tag>
      },
    },
    {
      title: '竞品',
      dataIndex: 'competitors',
      width: 160,
      ellipsis: true,
      render: (v: string) => v || '-',
    },
    {
      title: '引用',
      dataIndex: 'cited_urls',
      width: 200,
      ellipsis: true,
      render: (v: string, r) => {
        if (!v) return '-'
        let urls: string[] = []
        try {
          urls = JSON.parse(v)
        } catch {
          /* 忽略格式异常 */
        }
        return (
          <Tooltip title={urls.join('\n')}>
            <span>
              {urls.length} 条{r.own_cite ? '(含官网)' : ''}
            </span>
          </Tooltip>
        )
      },
    },
    { title: '耗时', dataIndex: 'latency_ms', width: 90, render: (v: number) => `${(v / 1000).toFixed(1)}s` },
  ]

  return (
    <Drawer
      title={`轮次 #${run?.id ?? ''} 明细`}
      width="min(1100px, 92vw)"
      open={!!run}
      onClose={onClose}
      destroyOnHidden
    >
      {run && (
        <Descriptions size="small" column={4} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="得分">
            {run.total_score} / {run.max_score}
          </Descriptions.Item>
          <Descriptions.Item label="AI 推荐率">{pct(run.recommend_rate)}</Descriptions.Item>
          <Descriptions.Item label="自有引用率">{pct(run.own_cite_rate)}</Descriptions.Item>
          <Descriptions.Item label="提及/带链接">
            {run.mentioned_count} / {run.with_link_count}
          </Descriptions.Item>
        </Descriptions>
      )}
      <Table<GeoResultRow>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={results}
        columns={columns}
        pagination={{ pageSize: 20, showSizeChanger: false }}
        expandable={{
          expandedRowRender: (r) =>
            r.status !== 'ok' ? (
              <div style={{ color: '#cf1322' }}>{r.error_msg || '调用失败'}</div>
            ) : (
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0, maxHeight: 320, overflow: 'auto' }}>
                {r.answer || '(无回答)'}
              </pre>
            ),
        }}
      />
    </Drawer>
  )
}

export default function GeoDashboard() {
  return <DashboardTab />
}
