import { useEffect, useState } from 'react'
import { App, Button, Card, Input, InputNumber, Select, Space, Switch, Table, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { listConfigs, batchUpdateConfigs } from '../../../services/system'
import type { SysConfig } from '../../../types'

/** 编号模块定义(与后端各模块 init() 里 numbergen.Register 对应,共 25 个) */
const MODULES = [
  // CRM
  { key: 'customer', name: '客户', defaultPrefix: 'KH', group: 'CRM' },
  { key: 'lead', name: '线索', defaultPrefix: 'XS', group: 'CRM' },
  { key: 'contract', name: '合同', defaultPrefix: 'HT', group: 'CRM' },
  { key: 'opportunity', name: '商机', defaultPrefix: 'SJ', group: 'CRM' },
  { key: 'product', name: '产品', defaultPrefix: 'CP', group: 'CRM' },
  { key: 'contact', name: '联系人', defaultPrefix: 'LXR', group: 'CRM' },
  { key: 'follow', name: '跟进记录', defaultPrefix: 'GJ', group: 'CRM' },
  { key: 'ticket', name: '售后工单', defaultPrefix: 'GD', group: 'CRM' },
  // 项目
  { key: 'project', name: '项目', defaultPrefix: 'XM', group: '项目' },
  // HRM
  { key: 'leave', name: '请假', defaultPrefix: 'QJ', group: '人事' },
  { key: 'overtime', name: '加班', defaultPrefix: 'JB', group: '人事' },
  { key: 'job', name: '招聘', defaultPrefix: 'ZP', group: '人事' },
  { key: 'performance', name: '绩效', defaultPrefix: 'JX', group: '人事' },
  // OA
  { key: 'expense', name: '报销', defaultPrefix: 'BX', group: 'OA' },
  { key: 'trip', name: '出差', defaultPrefix: 'CC', group: 'OA' },
  { key: 'loan', name: '借款', defaultPrefix: 'JK', group: 'OA' },
  { key: 'worklog', name: '工作日志', defaultPrefix: 'RZ', group: 'OA' },
  { key: 'schedule', name: '日程', defaultPrefix: 'RC', group: 'OA' },
  { key: 'meeting', name: '会议', defaultPrefix: 'HY', group: 'OA' },
  { key: 'form', name: '表单', defaultPrefix: 'BD', group: 'OA' },
  { key: 'vehicle', name: '车辆', defaultPrefix: 'CL', group: 'OA' },
  { key: 'seal', name: '用章', defaultPrefix: 'YZ', group: 'OA' },
  // PSI
  { key: 'supplier', name: '供应商', defaultPrefix: 'GYS', group: '进销存' },
  { key: 'asset', name: '资产', defaultPrefix: 'ZC', group: '进销存' },
  { key: 'asset_stocktake', name: '资产盘点', defaultPrefix: 'PD', group: '进销存' },
]

interface NumberRow {
  module: string
  name: string
  enabled: boolean
  prefix: string
  dateFormat: string
  seqWidth: number
  /** 预览:当前配置生成的编号示例 */
  preview: string
}

/** 日期格式选项 */
const DATE_FORMATS = [
  { key: 'yyyymmdd', value: 'YYYYMMDD' },
  { key: 'yyyymm', value: 'YYYYMM' },
  { key: 'none', value: '' },
]

export default function NumberConfigPage() {
  const { t } = useTranslation('sysCore')
  const { message } = App.useApp()
  const [rows, setRows] = useState<NumberRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  /** 暂存的改动: key → value */
  const [changes, setChanges] = useState<Record<string, string>>({})
  /** 原始配置(用于判断有没有改动) */
  const [original, setOriginal] = useState<Record<string, string>>({})

  const loadConfigs = async () => {
    setLoading(true)
    try {
      const configs = await listConfigs('number')
      const map: Record<string, string> = {}
      configs.forEach((c: SysConfig) => {
        map[c.key] = c.value
      })
      setOriginal(map)
      setChanges({})

      const today = new Date()
      const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`
      const ym = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`

      const data: NumberRow[] = MODULES.map((m) => {
        const enabled = map[`number.${m.key}.enabled`] !== 'false'
        const prefix = map[`number.${m.key}.prefix`] || m.defaultPrefix
        const dateFormat = map[`number.${m.key}.date_format`] ?? 'YYYYMMDD'
        const seqWidth = parseInt(map[`number.${m.key}.seq_width`]) || 3
        const datePart = dateFormat === 'YYYYMMDD' ? ymd : dateFormat === 'YYYYMM' ? ym : ''
        const seqStr = String(1).padStart(seqWidth, '0')
        return {
          module: m.key,
          name: m.name,
          enabled,
          prefix,
          dateFormat,
          seqWidth,
          preview: `${prefix}${datePart}${seqStr}`,
        }
      })
      setRows(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfigs()
  }, [])

  const updateField = (module: string, field: string, value: string | number | boolean) => {
    const key = `number.${module}.${field}`
    const strVal = typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value)
    setChanges((prev) => ({ ...prev, [key]: strVal }))
    // 更新预览
    setRows((prev) =>
      prev.map((r) => {
        if (r.module !== module) return r
        const next = { ...r }
        if (field === 'enabled') next.enabled = value as boolean
        else if (field === 'prefix') next.prefix = value as string
        else if (field === 'date_format') next.dateFormat = value as string
        else if (field === 'seq_width') next.seqWidth = value as number
        // 重算预览
        const today = new Date()
        const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`
        const ym = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`
        const datePart = next.dateFormat === 'YYYYMMDD' ? ymd : next.dateFormat === 'YYYYMM' ? ym : ''
        next.preview = `${next.prefix}${datePart}${String(1).padStart(next.seqWidth, '0')}`
        return next
      }),
    )
  }

  const handleSave = async () => {
    const keys = Object.keys(changes)
    if (keys.length === 0) {
      message.info(t('number.noChanges'))
      return
    }
    setSaving(true)
    try {
      // 只提交有变化的项
      const updates = keys
        .filter((k) => changes[k] !== (original[k] ?? ''))
        .map((key) => ({ key, value: changes[key] }))
      if (updates.length === 0) {
        message.info(t('number.noChanges'))
        return
      }
      await batchUpdateConfigs(updates)
      message.success(t('number.saved', { count: updates.length }))
      await loadConfigs()
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    {
      title: t('number.colBusiness'),
      dataIndex: 'name',
      width: 100,
      render: (name: string, r: NumberRow) => (
        <Space>
          <span>{t(`number.modules.${r.module}`, { defaultValue: name })}</span>
          {!r.enabled && <Tag>{t('number.disabledTag')}</Tag>}
        </Space>
      ),
    },
    {
      title: t('common.enabled'),
      dataIndex: 'enabled',
      width: 70,
      render: (enabled: boolean, r: NumberRow) => (
        <Switch
          size="small"
          checked={enabled}
          onChange={(v) => updateField(r.module, 'enabled', v)}
        />
      ),
    },
    {
      title: t('number.colPrefix'),
      dataIndex: 'prefix',
      width: 100,
      render: (prefix: string, r: NumberRow) => (
        <Input
          size="small"
          style={{ width: 80 }}
          value={prefix}
          onChange={(e) => updateField(r.module, 'prefix', e.target.value)}
        />
      ),
    },
    {
      title: t('number.colDateFormat'),
      dataIndex: 'dateFormat',
      width: 180,
      render: (df: string, r: NumberRow) => (
        <Select
          size="small"
          style={{ width: 160 }}
          value={df}
          options={DATE_FORMATS.map((o) => ({ value: o.value, label: t(`number.dateFormat.${o.key}`) }))}
          onChange={(v) => updateField(r.module, 'date_format', v)}
        />
      ),
    },
    {
      title: t('number.colSeqWidth'),
      dataIndex: 'seqWidth',
      width: 100,
      render: (sw: number, r: NumberRow) => (
        <InputNumber
          size="small"
          min={1}
          max={6}
          style={{ width: 70 }}
          value={sw}
          onChange={(v) => updateField(r.module, 'seq_width', v || 3)}
        />
      ),
    },
    {
      title: t('number.colPreview'),
      dataIndex: 'preview',
      width: 160,
      render: (preview: string) => (
        <Typography.Text code copyable>
          {preview}
        </Typography.Text>
      ),
    },
  ]

  return (
    <Card
      title={t('number.title')}
      extra={
        <Space>
          <Button onClick={loadConfigs} disabled={loading || saving}>
            {t('common.reset')}
          </Button>
          <Auth perm="system:config:edit">
            <Button type="primary" loading={saving} onClick={handleSave} disabled={Object.keys(changes).length === 0}>
              {Object.keys(changes).length > 0 ? t('number.saveCount', { count: Object.keys(changes).length }) : t('number.save')}
            </Button>
          </Auth>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
        {t('number.description')}
      </Typography.Paragraph>
      <Table<NumberRow>
        rowKey="module"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={false}
        size="middle"
      />
    </Card>
  )
}
