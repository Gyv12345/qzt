import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Badge, Button, Card, Col, DatePicker, Descriptions, Drawer, Row, Space, Spin, Statistic, Table, Tag, Typography } from 'antd'
import type { TableColumnsType } from 'antd'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import { ProTable } from '@ant-design/pro-components'
import { ReloadOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import { useTranslation } from 'react-i18next'
import Chart, { barOption, lineOption } from '../../../components/Chart'
import { pageIndexColumn } from '../../../components/IndexTag'
import { dateTimeRender, formatDateTime } from '../../../utils/datetime'
import { getAiProxyLog, getAiProxyStats, listAiProxyLogs } from '../../../services/system'
import type {
  AiProxyLog,
  AiProxyLogDetail,
  AiProxyLogQuery,
  AiProxyStats,
  AiProxyUserStat,
} from '../../../types/ai'

const { RangePicker } = DatePicker

/** 默认统计范围：近 7 天（含今天） */
const defaultRange = (): [Dayjs, Dayjs] => [dayjs().subtract(6, 'day').startOf('day'), dayjs().endOf('day')]

/** 日期范围 → 后端时间参数（起止日按整天处理） */
const rangeParams = (r: [Dayjs, Dayjs]): { start_time: string; end_time: string } => ({
  start_time: r[0].startOf('day').format('YYYY-MM-DD HH:mm:ss'),
  end_time: r[1].endOf('day').format('YYYY-MM-DD HH:mm:ss'),
})

interface PromptMessage {
  role?: string
  name?: string
  content?: string
  tool_call_id?: string
  tool_calls?: { id?: string; name?: string; arguments?: string }[]
  truncated?: boolean
}

/** 后端 prompt_json 为截断后的结构化消息数组；解析失败时回退原文展示 */
const parsePrompt = (raw?: string): PromptMessage[] | null => {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PromptMessage[]) : null
  } catch {
    return null
  }
}

const ROLE_COLOR: Record<string, string> = {
  system: 'purple',
  user: 'blue',
  assistant: 'green',
  tool: 'orange',
}

const preStyle: React.CSSProperties = {
  margin: '4px 0 0',
  padding: 8,
  background: 'var(--ant-color-fill-quaternary)',
  borderRadius: 6,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  maxHeight: 240,
  overflow: 'auto',
  fontSize: 12,
  lineHeight: 1.6,
}

const LongText = ({ text }: { text?: string }) =>
  text ? (
    <Typography.Paragraph
      copyable={{ text }}
      style={{
        maxHeight: 260,
        overflow: 'auto',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        marginBottom: 0,
        padding: 8,
        background: 'var(--ant-color-fill-quaternary)',
        borderRadius: 6,
        fontSize: 12,
      }}
    >
      {text}
    </Typography.Paragraph>
  ) : (
    <span>-</span>
  )

/** 模型代理日志：/open/v1/ai/chat/completions 逐次调用的员工用量统计与明细（含提示词/回复）。 */
export default function AiProxyLogPage() {
  const { t } = useTranslation('sysCore')
  const actionRef = useRef<ActionType>(null)
  const [range, setRange] = useState<[Dayjs, Dayjs]>(defaultRange)
  const [stats, setStats] = useState<AiProxyStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState<AiProxyLogDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const listRangeParams = useMemo(() => rangeParams(range), [range])

  const loadStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      setStats(await getAiProxyStats(rangeParams(range)))
    } finally {
      setStatsLoading(false)
    }
  }, [range])

  useEffect(() => {
    loadStats()
  }, [loadStats])

  const refresh = () => {
    loadStats()
    actionRef.current?.reload()
  }

  const openDetail = async (record: AiProxyLog) => {
    setDetailOpen(true)
    setDetail(null)
    setDetailLoading(true)
    try {
      setDetail(await getAiProxyLog(record.id))
    } finally {
      setDetailLoading(false)
    }
  }

  const columns: ProColumns<AiProxyLog>[] = [
    pageIndexColumn(actionRef),
    { title: t('aiProxyLog.employee'), dataIndex: 'username', hideInTable: true },
    {
      title: t('aiProxyLog.status'),
      dataIndex: 'status',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        ok: { text: t('aiProxyLog.statusOk') },
        error: { text: t('aiProxyLog.statusError') },
      },
    },
    {
      title: t('aiProxyLog.createdAt'),
      dataIndex: 'created_at',
      width: 170,
      search: false,
      render: dateTimeRender,
    },
    {
      title: t('aiProxyLog.employee'),
      dataIndex: 'username',
      width: 150,
      search: false,
      render: (_, r) => (
        <span>
          {r.username || '-'}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {' '}
            #{r.user_id}
          </Typography.Text>
        </span>
      ),
    },
    {
      title: t('aiProxyLog.auth'),
      dataIndex: 'auth_method',
      width: 170,
      search: false,
      render: (_, r) =>
        r.auth_method === 'api_key' ? (
          <span>
            <Tag color="geekblue">{t('aiProxyLog.authApiKey')}</Tag>
            {r.api_key_name || `#${r.api_key_id}`}
          </span>
        ) : (
          <Tag>JWT</Tag>
        ),
    },
    { title: t('aiProxyLog.model'), dataIndex: 'model', width: 150, search: false, ellipsis: true },
    {
      title: t('aiProxyLog.stream'),
      dataIndex: 'stream',
      width: 90,
      search: false,
      render: (_, r) => (r.stream ? <Tag color="cyan">SSE</Tag> : <Tag>{t('aiProxyLog.nonStream')}</Tag>),
    },
    { title: t('aiProxyLog.promptTokens'), dataIndex: 'prompt_tokens', width: 100, search: false },
    { title: t('aiProxyLog.completionTokens'), dataIndex: 'completion_tokens', width: 100, search: false },
    {
      title: t('aiProxyLog.totalTokens'),
      dataIndex: 'total_tokens',
      width: 100,
      search: false,
      render: (_, r) => <strong>{r.total_tokens ?? 0}</strong>,
    },
    {
      title: t('aiProxyLog.latency'),
      dataIndex: 'latency_ms',
      width: 90,
      search: false,
      render: (_, r) => `${r.latency_ms} ms`,
    },
    {
      title: t('aiProxyLog.status'),
      dataIndex: 'status',
      width: 90,
      search: false,
      render: (_, r) =>
        r.status === 'ok' ? (
          <Badge status="success" text={t('aiProxyLog.statusOk')} />
        ) : (
          <Badge status="error" text={t('aiProxyLog.statusError')} />
        ),
    },
    {
      title: t('aiProxyLog.ip'),
      dataIndex: 'client_ip',
      width: 170,
      search: false,
      render: (_, r) => (r.region ? `${r.client_ip} (${r.region})` : r.client_ip || '-'),
    },
    {
      title: t('aiProxyLog.action'),
      valueType: 'option',
      width: 90,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" onClick={() => openDetail(record)}>
          {t('aiProxyLog.detail')}
        </Button>
      ),
    },
  ]

  const userColumns: TableColumnsType<AiProxyUserStat> = [
    {
      title: t('aiProxyLog.employee'),
      dataIndex: 'username',
      width: 200,
      render: (_, r) => (
        <span>
          {r.nickname ? `${r.nickname} (${r.username})` : r.username || '-'}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {' '}
            #{r.user_id}
          </Typography.Text>
        </span>
      ),
    },
    { title: t('aiProxyLog.requests'), dataIndex: 'requests', width: 110, align: 'right' },
    {
      title: t('aiProxyLog.promptTokens'),
      dataIndex: 'prompt_tokens',
      width: 120,
      align: 'right',
      render: (_, r) => (r.prompt_tokens ?? 0).toLocaleString(),
    },
    {
      title: t('aiProxyLog.completionTokens'),
      dataIndex: 'completion_tokens',
      width: 120,
      align: 'right',
      render: (_, r) => (r.completion_tokens ?? 0).toLocaleString(),
    },
    {
      title: t('aiProxyLog.totalTokens'),
      dataIndex: 'total_tokens',
      width: 130,
      align: 'right',
      render: (_, r) => <strong>{(r.total_tokens ?? 0).toLocaleString()}</strong>,
    },
    {
      title: t('aiProxyLog.lastUsedAt'),
      dataIndex: 'last_used_at',
      width: 170,
      render: (_, r) => formatDateTime(r.last_used_at),
    },
  ]

  const users = stats?.users ?? []
  const daily = stats?.daily ?? []
  const topUsers = users.slice(0, 10)
  const summary = stats?.summary

  const trendOption = useMemo(
    () =>
      lineOption(t('aiProxyLog.trendTitle'), daily.map((d) => d.date.slice(5)), [
        { name: t('aiProxyLog.promptTokens'), data: daily.map((d) => Number(d.prompt_tokens)) },
        { name: t('aiProxyLog.completionTokens'), data: daily.map((d) => Number(d.completion_tokens)) },
      ]),
    [daily, t],
  )

  const rankingOption = useMemo(
    () =>
      barOption(
        t('aiProxyLog.rankingTitle'),
        topUsers.map((u) => (u.nickname ? `${u.nickname}(${u.username})` : u.username)),
        [{ name: t('aiProxyLog.totalTokens'), data: topUsers.map((u) => Number(u.total_tokens)) }],
        true,
      ),
    [topUsers, t],
  )

  const promptMessages = detail ? parsePrompt(detail.prompt_json) : null

  return (
    <div style={{ padding: 16 }}>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space wrap size={12}>
          <Typography.Text type="secondary">{t('aiProxyLog.rangeHint')}</Typography.Text>
          <RangePicker
            allowClear={false}
            value={range}
            onChange={(dates) => {
              if (dates && dates[0] && dates[1]) {
                setRange([dates[0], dates[1]])
              }
            }}
          />
          <Button icon={<ReloadOutlined />} onClick={refresh}>
            {t('aiProxyLog.refresh')}
          </Button>
        </Space>
      </Card>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title={t('aiProxyLog.totalRequests')} value={summary?.requests ?? 0} loading={statsLoading} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title={t('aiProxyLog.activeUsers')} value={summary?.active_users ?? 0} loading={statsLoading} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title={t('aiProxyLog.errorCount')} value={summary?.error_count ?? 0} loading={statsLoading} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title={t('aiProxyLog.promptTokens')} value={summary?.prompt_tokens ?? 0} loading={statsLoading} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title={t('aiProxyLog.completionTokens')} value={summary?.completion_tokens ?? 0} loading={statsLoading} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title={t('aiProxyLog.totalTokens')} value={summary?.total_tokens ?? 0} loading={statsLoading} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={12}>
          <Card size="small" title={t('aiProxyLog.trendTitle')} loading={statsLoading}>
            <Chart option={trendOption} height={260} loading={statsLoading} />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card size="small" title={t('aiProxyLog.rankingTitle')} loading={statsLoading}>
            <Chart option={rankingOption} height={260} loading={statsLoading} />
          </Card>
        </Col>
      </Row>

      <Card size="small" title={t('aiProxyLog.employeeTitle')} style={{ marginBottom: 16 }}>
        <Table<AiProxyUserStat>
          rowKey="user_id"
          size="small"
          loading={statsLoading}
          columns={userColumns}
          dataSource={users}
          pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
          scroll={{ x: 'max-content' }}
        />
      </Card>

      <ProTable<AiProxyLog, AiProxyLogQuery>
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        params={listRangeParams}
        scroll={{ x: 'max-content' }}
        search={{ labelWidth: 'auto' }}
        request={async ({ current: page, pageSize, ...rest }) => {
          const res = await listAiProxyLogs({ page, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        headerTitle={t('aiProxyLog.logTitle')}
        options={false}
      />

      <Drawer
        title={t('aiProxyLog.detailTitle')}
        width={760}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        <Spin spinning={detailLoading}>
          {detail && (
            <>
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="ID">{detail.id}</Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.createdAt')}>
                  {formatDateTime(detail.created_at)}
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.employee')}>
                  {detail.username || '-'} (ID: {detail.user_id})
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.auth')}>
                  {detail.auth_method === 'api_key'
                    ? `${t('aiProxyLog.authApiKey')} · ${detail.api_key_name || `#${detail.api_key_id}`}`
                    : 'JWT'}
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.model')}>{detail.model || '-'}</Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.stream')}>
                  {detail.stream ? 'SSE' : t('aiProxyLog.nonStream')}
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.promptTokens')}>{detail.prompt_tokens}</Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.completionTokens')}>
                  {detail.completion_tokens}
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.totalTokens')}>
                  <strong>{detail.total_tokens}</strong>
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.latency')}>{detail.latency_ms} ms</Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.httpStatus')}>{detail.http_status}</Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.status')}>
                  {detail.status === 'ok' ? (
                    <Badge status="success" text={t('aiProxyLog.statusOk')} />
                  ) : (
                    <Badge status="error" text={t('aiProxyLog.statusError')} />
                  )}
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.requestBytes')}>
                  {detail.request_bytes.toLocaleString()} B
                </Descriptions.Item>
                <Descriptions.Item label={t('aiProxyLog.ip')}>
                  {detail.client_ip || '-'}
                  {detail.region ? ` (${detail.region})` : ''}
                </Descriptions.Item>
              </Descriptions>

              <Typography.Title level={5} style={{ marginTop: 16 }}>
                {t('aiProxyLog.prompt')}
              </Typography.Title>
              {promptMessages && promptMessages.length > 0 ? (
                promptMessages.map((m, i) => (
                  <div key={i} style={{ marginBottom: 12 }}>
                    <Space size={6} wrap>
                      <Tag color={ROLE_COLOR[m.role ?? ''] ?? 'default'}>{m.role || 'unknown'}</Tag>
                      {m.name && <Typography.Text type="secondary">{m.name}</Typography.Text>}
                      {m.tool_call_id && (
                        <Typography.Text type="secondary">
                          {t('aiProxyLog.toolCallId')}: {m.tool_call_id}
                        </Typography.Text>
                      )}
                      {m.truncated && <Tag color="warning">{t('aiProxyLog.truncated')}</Tag>}
                    </Space>
                    {m.content ? <pre style={preStyle}>{m.content}</pre> : null}
                    {m.tool_calls?.map((tc, j) => (
                      <pre key={j} style={preStyle}>
                        {`[tool_call] ${tc.name || 'tool'} ${tc.arguments || '{}'}`}
                      </pre>
                    ))}
                  </div>
                ))
              ) : (
                <LongText text={detail.prompt_json} />
              )}

              <Typography.Title level={5} style={{ marginTop: 16 }}>
                {t('aiProxyLog.response')}
              </Typography.Title>
              <LongText text={detail.response_text} />

              {detail.err_msg && (
                <>
                  <Typography.Title level={5} style={{ marginTop: 16 }}>
                    {t('aiProxyLog.errorMsg')}
                  </Typography.Title>
                  <LongText text={detail.err_msg} />
                </>
              )}
            </>
          )}
        </Spin>
      </Drawer>
    </div>
  )
}
