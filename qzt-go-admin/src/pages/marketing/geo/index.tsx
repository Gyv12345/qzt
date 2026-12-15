import { useEffect, useState } from 'react'
import type { ColumnsType } from 'antd/es/table'
import {
  App,
  Button,
  Descriptions,
  Drawer,
  Space,
  Statistic,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import { ProTable, type ProColumns } from '@ant-design/pro-components'
import { ReloadOutlined } from '@ant-design/icons'
import Chart, { lineOption } from '../../../components/Chart'
import Auth from '../../../components/Auth'
import { exportRun, getGeoTrend, listResults, listRuns, startRun } from '../../../services/geo'
import type { GeoResultRow, GeoRun } from '../../../types/geo'
import { pct, RUN_STATUS, useAsync } from './shared'

/** geo/index.tsx 监测看板:20 问 × N 平台打分表系统化(原单页大菜单的「监测看板」Tab 独立成页;
 *  提示词库/平台管理/选题池/稿件库各自独立子菜单)。 */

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
      <Space style={{ marginBottom: 16 }} wrap>
        <Auth perm="marketing:geo:run">
          <Button type="primary" loading={starting} onClick={handleStart}>
            立即监测一轮
          </Button>
        </Auth>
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
