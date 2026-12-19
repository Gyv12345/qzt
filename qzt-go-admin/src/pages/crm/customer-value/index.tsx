import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Input,
  message,
  Popconfirm,
  Select,
  Space,
  Statistic,
  Tag,
} from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import type { CrmCustomerValue, RfmThresholds } from '../../../types/crm'
import {
  getCustomerValueDistribution,
  listCustomerValues,
  refreshCustomerValues,
  type CustomerValueQuery,
} from '../../../services/crm'
import { listConfigs } from '../../../services/system'
import { useUserStore } from '../../../stores/users'
import Auth from '../../../components/Auth'
import { useMoney } from '../../../utils/format'

// customer-value/index.tsx P-F12 客户价值分析(RFM)。
// 数据源为物化表(job36 每日 03:10 刷新 / 手动重算),八象限分布卡点击即筛选。

// 八象限固定顺序与配色(与后端 SegmentFromLevels 一一对应)
const SEGMENTS: { key: string; color: string }[] = [
  { key: '重要价值客户', color: 'red' },
  { key: '重要保持客户', color: 'volcano' },
  { key: '重要发展客户', color: 'orange' },
  { key: '重要挽留客户', color: 'gold' },
  { key: '一般价值客户', color: 'green' },
  { key: '一般保持客户', color: 'cyan' },
  { key: '一般发展客户', color: 'blue' },
  { key: '一般挽留客户', color: 'default' },
]

const SEGMENT_OPTIONS = SEGMENTS.map((s) => ({ value: s.key, label: s.key }))

const segmentColor = (v: string) => SEGMENTS.find((s) => s.key === v)?.color ?? 'default'

export default function CustomerValuePage() {
  const { t } = useTranslation('crmLead')
  const [dist, setDist] = useState<Record<string, number>>({})
  const [segment, setSegment] = useState<string | undefined>()
  const [keyword, setKeyword] = useState<string>('')
  const [thresholds, setThresholds] = useState<RfmThresholds | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const actionRef = useRef<ActionType | undefined>(undefined)
  const nickname = useUserStore((s) => s.nickname)
  const money = useMoney()

  const load = async () => {
    const d = await getCustomerValueDistribution()
    setDist(d ?? {})
  }

  useEffect(() => {
    load()
    // 阈值只读展示(改阈值走 CRM 配置中心页面后续可加,当前用 sys_config 默认)
    listConfigs('crm')
      .then((configs) => {
        const raw = configs.find((c) => c.key === 'crm.rfm.thresholds')?.value
        if (raw) setThresholds(JSON.parse(raw) as RfmThresholds)
      })
      .catch(() => undefined)
  }, [])

  const onRefresh = async () => {
    setRefreshing(true)
    try {
      const res = await refreshCustomerValues()
      message.success(t('customerValue.recomputed', { count: res.computed }))
      await load()
      actionRef.current?.reload()
    } finally {
      setRefreshing(false)
    }
  }

  const columns: ProColumns<CrmCustomerValue>[] = [
    { title: t('shared.customerName'), dataIndex: 'customer_name', width: 200 },
    {
      title: t('customerValue.segment'),
      dataIndex: 'segment',
      width: 120,
      render: (_, r) => <Tag color={segmentColor(r.segment)}>{r.segment}</Tag>,
      renderFormItem: () => (
        <Select
          placeholder={t('customerValue.segmentFilter')}
          allowClear
          options={SEGMENT_OPTIONS}
          onChange={(v) => setSegment(v)}
          value={segment}
        />
      ),
    },
    {
      title: t('customerValue.rLabel'),
      dataIndex: 'r_days',
      width: 150,
      search: false,
      render: (_, r) =>
        r.r_days === null || r.r_days === undefined ? (
          <Tag>{t('customerValue.neverPaid')}</Tag>
        ) : (
          <span>{t('customerValue.daysAgo', { days: r.r_days })}</span>
        ),
    },
    {
      title: t('customerValue.fLabel'),
      dataIndex: 'contract_count',
      width: 100,
      search: false,
    },
    {
      title: t('customerValue.mLabel'),
      dataIndex: 'total_amount',
      width: 130,
      search: false,
      render: (_, r) => <span>{money(r.total_amount)}</span>,
    },
    { title: t('shared.owner'), dataIndex: 'owner_id', width: 100, search: false, render: (_, r) => nickname(r.owner_id) || '-' },
    { title: t('customerValue.computedAt'), dataIndex: 'computed_at', width: 160, search: false },
  ]

  return (
    <Card bordered={false}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={
          thresholds
            ? t('customerValue.alertWithThresholds', {
                rDays: thresholds.r_days,
                fCount: thresholds.f_count,
                mAmount: money(thresholds.m_amount),
              })
            : t('customerValue.alertDefault')
        }
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {SEGMENTS.map((s) => (
          <Card
            key={s.key}
            size="small"
            hoverable
            onClick={() => {
              setSegment(segment === s.key ? undefined : s.key)
              actionRef.current?.reload()
            }}
            style={{
              flex: '1 1 160px',
              minWidth: 150,
              borderColor: segment === s.key ? '#1677ff' : undefined,
            }}
          >
            <Statistic
              title={<span style={{ fontSize: 12 }}>{s.key}</span>}
              value={dist[s.key] ?? 0}
              valueStyle={{ color: s.color === 'default' ? undefined : s.color, fontSize: 22 }}
            />
          </Card>
        ))}
      </div>
      <ProTable<CrmCustomerValue, CustomerValueQuery>
        headerTitle={t('customerValue.title')}
        rowKey="customer_id"
        actionRef={actionRef}
        search={false}
        options={false}
        pagination={{ defaultPageSize: 20, showSizeChanger: true }}
        request={async (params) => {
          const res = await listCustomerValues({
            page: params.current ?? 1,
            page_size: params.pageSize ?? 20,
            segment,
            keyword: keyword || undefined,
          })
          return { data: res.list, total: res.total, success: true }
        }}
        toolBarRender={() => [
          <Input.Search
            key="kw"
            allowClear
            placeholder={t('customerValue.searchPlaceholder')}
            style={{ width: 220 }}
            onSearch={(v) => {
              setKeyword(v)
              actionRef.current?.reload()
            }}
          />,
          <Select
            key="seg"
            allowClear
            placeholder={t('customerValue.segmentFilter')}
            style={{ width: 160 }}
            options={SEGMENT_OPTIONS}
            value={segment}
            onChange={(v) => {
              setSegment(v)
              actionRef.current?.reload()
            }}
          />,
          <Auth key="refresh" perm="system:config:edit">
            <Popconfirm title={t('customerValue.recomputeConfirm')} onConfirm={onRefresh}>
              <Button icon={<ReloadOutlined />} loading={refreshing}>
                {t('customerValue.recomputeNow')}
              </Button>
            </Popconfirm>
          </Auth>,
        ]}
        columns={columns}
      />
      <Space style={{ marginTop: 8, color: '#888' }}>
        <span>{t('customerValue.thresholdNote')}</span>
      </Space>
    </Card>
  )
}
