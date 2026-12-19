import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Spin,
  Switch,
  Tabs,
  Tag,
  message,
} from 'antd'
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import Auth from '../../../components/Auth'
import UserSelect from '../../../components/UserSelect'
import { batchUpdateConfigs, listConfigs, refreshConfigCache } from '../../../services/system'
import { listContractTemplates } from '../../../services/crm'
import { rescoreLeads } from '../../../services/lead'
import type { CrmContractTemplate } from '../../../types/crm'

// CRM 配置键(与后端 sys_config key 一致)
const KEYS = {
  warnCustomer: 'crm.followup.warn_days_customer',
  warnLead: 'crm.followup.warn_days_lead',
  warnOpp: 'crm.followup.warn_days_opportunity',
  remindEnabled: 'crm.followup.remind_enabled',
  autoRecycle: 'crm.pool.auto_recycle_enabled',
  autoAssignEnabled: 'crm.lead.auto_assign_enabled',
  autoAssignRules: 'crm.lead.auto_assign_rules',
  scoreEnabled: 'crm.lead.score_enabled',
  scoreRules: 'crm.lead.score_rules',
}

/** 线索自动分配规则(与后端 JSON 结构一致) */
interface CrmLeadAutoAssignRule {
  source?: string
  level?: string
  industry?: string
  user_id: number
  enabled: boolean
}

/** 编辑态:user_id 未选时为 undefined */
type EditingRule = Omit<CrmLeadAutoAssignRule, 'user_id'> & { user_id?: number }

const parseAutoAssignRules = (v?: string): EditingRule[] => {
  if (!v) return []
  try {
    const arr = JSON.parse(v)
    if (!Array.isArray(arr)) return []
    return arr
      .filter((r): r is CrmLeadAutoAssignRule => !!r && typeof r === 'object')
      .map((r) => ({
        source: r.source ?? '',
        level: r.level ?? '',
        industry: r.industry ?? '',
        user_id: r.user_id,
        enabled: !!r.enabled,
      }))
  } catch {
    return []
  }
}

/** 线索评分单条规则(与后端 JSON 结构一致) */
interface CrmLeadScoreRule {
  name?: string
  dimension?: string
  op?: string
  value?: string
  score?: number
  enabled: boolean
}

/** 线索评分配置(score_rules JSON) */
interface CrmLeadScoreConfig {
  sync_level: boolean
  threshold_a: number
  threshold_b: number
  rules: CrmLeadScoreRule[]
}

const parseScoreRules = (v?: string): CrmLeadScoreConfig => {
  const def: CrmLeadScoreConfig = { sync_level: true, threshold_a: 80, threshold_b: 60, rules: [] }
  if (!v) return def
  let parsed: unknown
  try {
    parsed = JSON.parse(v)
  } catch {
    return def
  }
  if (!parsed || typeof parsed !== 'object') return def
  const raw = parsed as {
    sync_level?: boolean
    threshold_a?: number
    threshold_b?: number
    rules?: unknown[]
  }
  const rules: CrmLeadScoreRule[] = (raw.rules ?? [])
    .filter((r): r is CrmLeadScoreRule => !!r && typeof r === 'object')
    .map((r) => ({
      name: r.name ?? '',
      dimension: r.dimension ?? '',
      op: r.op ?? 'eq',
      value: r.value ?? '',
      score: Number(r.score) || 0,
      enabled: !!r.enabled,
    }))
  return {
    sync_level: raw.sync_level !== false,
    threshold_a: Number(raw.threshold_a) || 80,
    threshold_b: Number(raw.threshold_b) || 60,
    rules,
  }
}

// 评分维度/比较运算符选项(与后端 lead_score.go 的 ScoreDim*/ScoreOp* 对齐)
const SCORE_DIMENSIONS = [
  { value: 'source', labelKey: 'setting.score.dim.source' },
  { value: 'industry', labelKey: 'setting.score.dim.industry' },
  { value: 'has_phone', labelKey: 'setting.score.dim.hasPhone' },
  { value: 'in_pool', labelKey: 'setting.score.dim.inPool' },
  { value: 'follow_total', labelKey: 'setting.score.dim.followTotal' },
  { value: 'follow_7d', labelKey: 'setting.score.dim.follow7d' },
  { value: 'follow_30d', labelKey: 'setting.score.dim.follow30d' },
  { value: 'idle_days', labelKey: 'setting.score.dim.idleDays' },
  { value: 'age_days', labelKey: 'setting.score.dim.ageDays' },
]
const SCORE_OPS = [
  { value: 'eq', labelKey: 'setting.score.op.eq' },
  { value: 'ne', labelKey: 'setting.score.op.ne' },
  { value: 'in', labelKey: 'setting.score.op.in' },
  { value: 'gt', labelKey: 'setting.score.op.gt' },
  { value: 'gte', labelKey: 'setting.score.op.gte' },
  { value: 'lt', labelKey: 'setting.score.op.lt' },
  { value: 'lte', labelKey: 'setting.score.op.lte' },
]

interface FollowupForm {
  warn_customer: number
  warn_lead: number
  warn_opp: number
  remind_enabled: boolean
}

interface PoolForm {
  auto_recycle_enabled: boolean
}

export default function CrmSettingPage() {
  const { t } = useTranslation('crmCustomer')
  const navigate = useNavigate()
  const dimensionOptions = SCORE_DIMENSIONS.map((d) => ({ value: d.value, label: t(d.labelKey) }))
  const opOptions = SCORE_OPS.map((o) => ({ value: o.value, label: t(o.labelKey) }))
  const [followForm] = Form.useForm<FollowupForm>()
  const [poolForm] = Form.useForm<PoolForm>()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [templates, setTemplates] = useState<CrmContractTemplate[]>([])
  // 线索自动分配
  const [autoAssignEnabled, setAutoAssignEnabled] = useState(false)
  const [assignRules, setAssignRules] = useState<EditingRule[]>([])
  // 线索评分
  const [scoreEnabled, setScoreEnabled] = useState(false)
  const [scoreCfg, setScoreCfg] = useState<CrmLeadScoreConfig>(() => parseScoreRules())
  const [rescoring, setRescoring] = useState(false)

  useEffect(() => {
    // 拉 crm 组配置 + 合同模板列表
    Promise.all([listConfigs('crm'), listContractTemplates({ page: 1, page_size: 10 })])
      .then(([configs, tplRes]) => {
        const map = new Map(configs.map((c) => [c.key, c.value]))
        followForm.setFieldsValue({
          warn_customer: Number(map.get(KEYS.warnCustomer) ?? 15),
          warn_lead: Number(map.get(KEYS.warnLead) ?? 7),
          warn_opp: Number(map.get(KEYS.warnOpp) ?? 15),
          remind_enabled: (map.get(KEYS.remindEnabled) ?? '1') !== '0',
        })
        poolForm.setFieldsValue({
          auto_recycle_enabled: (map.get(KEYS.autoRecycle) ?? '1') !== '0',
        })
        setAutoAssignEnabled((map.get(KEYS.autoAssignEnabled) ?? '0') === '1')
        setAssignRules(parseAutoAssignRules(map.get(KEYS.autoAssignRules)))
        setScoreEnabled((map.get(KEYS.scoreEnabled) ?? '0') === '1')
        setScoreCfg(parseScoreRules(map.get(KEYS.scoreRules)))
        setTemplates(tplRes.list || [])
      })
      .finally(() => setLoading(false))
    // followForm/poolForm 为 Form.useForm 稳定实例,补齐依赖满足 exhaustive-deps
  }, [followForm, poolForm])

  // 保存跟进配置
  const onFollowupSave = async (v: FollowupForm) => {
    setSaving(true)
    try {
      await batchUpdateConfigs([
        { key: KEYS.warnCustomer, value: String(v.warn_customer) },
        { key: KEYS.warnLead, value: String(v.warn_lead) },
        { key: KEYS.warnOpp, value: String(v.warn_opp) },
        { key: KEYS.remindEnabled, value: v.remind_enabled ? '1' : '0' },
      ])
      await refreshConfigCache()
      message.success(t('setting.message.followupSaved'))
    } finally {
      setSaving(false)
    }
  }

  // 保存公海配置
  const onPoolSave = async (v: PoolForm) => {
    setSaving(true)
    try {
      await batchUpdateConfigs([{ key: KEYS.autoRecycle, value: v.auto_recycle_enabled ? '1' : '0' }])
      await refreshConfigCache()
      message.success(t('setting.message.poolSaved'))
    } finally {
      setSaving(false)
    }
  }

  // ---------- 线索自动分配 ----------

  const updateAssignRule = (idx: number, patch: Partial<EditingRule>) => {
    setAssignRules((rs) => rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
  }

  const moveAssignRule = (idx: number, dir: -1 | 1) => {
    setAssignRules((rs) => {
      const next = [...rs]
      const j = idx + dir
      if (j < 0 || j >= next.length) return rs
      ;[next[idx], next[j]] = [next[j], next[idx]]
      return next
    })
  }

  const removeAssignRule = (idx: number) => {
    setAssignRules((rs) => rs.filter((_, i) => i !== idx))
  }

  const addAssignRule = () => {
    setAssignRules((rs) => [...rs, { enabled: true }])
  }

  // 保存自动分配配置:启用的规则必须已选分配用户
  const onAutoAssignSave = async () => {
    if (assignRules.some((r) => r.enabled && !r.user_id)) {
      message.warning(t('setting.message.assignUserRequired'))
      return
    }
    setSaving(true)
    try {
      await batchUpdateConfigs([
        { key: KEYS.autoAssignEnabled, value: autoAssignEnabled ? '1' : '0' },
        { key: KEYS.autoAssignRules, value: JSON.stringify(assignRules) },
      ])
      await refreshConfigCache()
      message.success(t('setting.message.assignSaved'))
    } finally {
      setSaving(false)
    }
  }

  // ---------- 线索评分 ----------

  const updateScoreRule = (idx: number, patch: Partial<CrmLeadScoreRule>) => {
    setScoreCfg((c) => ({ ...c, rules: c.rules.map((r, i) => (i === idx ? { ...r, ...patch } : r)) }))
  }

  const moveScoreRule = (idx: number, dir: -1 | 1) => {
    setScoreCfg((c) => {
      const next = [...c.rules]
      const j = idx + dir
      if (j < 0 || j >= next.length) return c
      ;[next[idx], next[j]] = [next[j], next[idx]]
      return { ...c, rules: next }
    })
  }

  const removeScoreRule = (idx: number) => {
    setScoreCfg((c) => ({ ...c, rules: c.rules.filter((_, i) => i !== idx) }))
  }

  const addScoreRule = () => {
    setScoreCfg((c) => ({
      ...c,
      rules: [...c.rules, { name: '', dimension: '', op: 'eq', value: '', score: 0, enabled: true }],
    }))
  }

  // 保存评分配置:启用规则必须选维度;A 阈值应大于 B 阈值
  const onScoreSave = async () => {
    if (scoreCfg.rules.some((r) => r.enabled && !r.dimension)) {
      message.warning(t('setting.message.scoreDimRequired'))
      return
    }
    if (scoreCfg.threshold_a <= scoreCfg.threshold_b) {
      message.warning(t('setting.message.thresholdInvalid'))
      return
    }
    setSaving(true)
    try {
      await batchUpdateConfigs([
        { key: KEYS.scoreEnabled, value: scoreEnabled ? '1' : '0' },
        { key: KEYS.scoreRules, value: JSON.stringify(scoreCfg) },
      ])
      await refreshConfigCache()
      message.success(t('setting.message.scoreSaved'))
    } finally {
      setSaving(false)
    }
  }

  // 手动批量重算(不依赖总开关,管理员显式操作)
  const onRescore = async () => {
    setRescoring(true)
    try {
      const res = await rescoreLeads()
      message.success(t('setting.message.rescored', { n: res.updated }))
    } finally {
      setRescoring(false)
    }
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', paddingTop: 120 }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <Card title={t('setting.title')} bordered={false}>
      <Tabs
        defaultActiveKey="followup"
        type="line"
        items={[
          {
            key: 'followup',
            label: t('setting.tab.followup'),
            children: (
              <>
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message={t('setting.followup.alert')}
                />
                <Form<FollowupForm>
                  form={followForm}
                  layout="vertical"
                  style={{ maxWidth: 520 }}
                  onFinish={onFollowupSave}
                >
                  <Form.Item
                    name="warn_customer"
                    label={t('setting.followup.warnCustomer')}
                    rules={[{ required: true, message: t('setting.followup.inputRequired') }]}
                  >
                    <InputNumber min={1} max={365} addonAfter={t('setting.unitDay')} style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item
                    name="warn_lead"
                    label={t('setting.followup.warnLead')}
                    rules={[{ required: true, message: t('setting.followup.inputRequired') }]}
                  >
                    <InputNumber min={1} max={365} addonAfter={t('setting.unitDay')} style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item
                    name="warn_opp"
                    label={t('setting.followup.warnOpp')}
                    rules={[{ required: true, message: t('setting.followup.inputRequired') }]}
                  >
                    <InputNumber min={1} max={365} addonAfter={t('setting.unitDay')} style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item name="remind_enabled" label={t('setting.followup.remindEnabled')} valuePropName="checked">
                    <Switch checkedChildren={t('setting.switchOn')} unCheckedChildren={t('setting.switchOff')} />
                  </Form.Item>
                  <Auth perm="system:config:edit">
                    <Form.Item>
                      <Button type="primary" htmlType="submit" loading={saving}>
                        {t('common.save')}
                      </Button>
                    </Form.Item>
                  </Auth>
                </Form>
                <Card size="small" type="inner" title={t('setting.followup.dictTitle')} style={{ maxWidth: 520, marginTop: 8 }}>
                  <Space>
                    <span style={{ color: '#888' }}>{t('setting.followup.dictValue')}</span>
                    <Button type="link" size="small" onClick={() => navigate('/system/dict')}>
                      {t('setting.followup.manageDict')}
                    </Button>
                  </Space>
                </Card>
              </>
            ),
          },
          {
            key: 'pool',
            label: t('setting.tab.pool'),
            children: (
              <>
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message={t('setting.pool.alert')}
                />
                <Form<PoolForm>
                  form={poolForm}
                  layout="vertical"
                  style={{ maxWidth: 520 }}
                  onFinish={onPoolSave}
                >
                  <Form.Item name="auto_recycle_enabled" label={t('setting.pool.autoRecycle')} valuePropName="checked">
                    <Switch checkedChildren={t('setting.switchOn')} unCheckedChildren={t('setting.switchOff')} />
                  </Form.Item>
                  <Auth perm="system:config:edit">
                    <Form.Item>
                      <Button type="primary" htmlType="submit" loading={saving}>
                        {t('common.save')}
                      </Button>
                    </Form.Item>
                  </Auth>
                </Form>
                <Card size="small" type="inner" title={t('setting.pool.rulesTitle')} style={{ maxWidth: 520, marginTop: 8 }}>
                  <Space direction="vertical">
                    <span style={{ color: '#888' }}>{t('setting.pool.rulesTip')}</span>
                    <Space>
                      <Button type="link" size="small" onClick={() => navigate('/crm/pool')}>
                        {t('setting.pool.customerPool')}
                      </Button>
                      <Button type="link" size="small" onClick={() => navigate('/crm/lead-pool')}>
                        {t('setting.pool.leadPool')}
                      </Button>
                    </Space>
                  </Space>
                </Card>
              </>
            ),
          },
          {
            key: 'autoAssign',
            label: t('setting.tab.autoAssign'),
            children: (
              <>
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message={t('setting.autoAssign.alert')}
                />
                <div style={{ maxWidth: 980 }}>
                  <div style={{ marginBottom: 16 }}>
                    <Switch
                      checked={autoAssignEnabled}
                      onChange={setAutoAssignEnabled}
                      checkedChildren={t('setting.switchOn')}
                      unCheckedChildren={t('setting.switchOff')}
                    />
                    <span style={{ marginLeft: 8 }}>{t('setting.autoAssign.masterSwitch')}</span>
                  </div>
                  {assignRules.map((r, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        gap: 8,
                        marginBottom: 8,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <Input
                        style={{ width: 230 }}
                        placeholder={t('setting.autoAssign.sourcePlaceholder')}
                        value={r.source}
                        onChange={(e) => updateAssignRule(idx, { source: e.target.value })}
                      />
                      <Select
                        style={{ width: 130 }}
                        placeholder={t('setting.autoAssign.levelPlaceholder')}
                        allowClear
                        value={r.level || undefined}
                        options={[
                          { value: 'A', label: t('setting.autoAssign.levelA') },
                          { value: 'B', label: t('setting.autoAssign.levelB') },
                          { value: 'C', label: t('setting.autoAssign.levelC') },
                        ]}
                        onChange={(v) => updateAssignRule(idx, { level: v })}
                      />
                      <Input
                        style={{ width: 160 }}
                        placeholder={t('setting.autoAssign.industryPlaceholder')}
                        value={r.industry}
                        onChange={(e) => updateAssignRule(idx, { industry: e.target.value })}
                      />
                      <UserSelect
                        style={{ width: 160 }}
                        placeholder={t('setting.autoAssign.assigneePlaceholder')}
                        value={r.user_id}
                        onChange={(v) => updateAssignRule(idx, { user_id: v as number | undefined })}
                      />
                      <Switch
                        size="small"
                        checked={r.enabled}
                        onChange={(v) => updateAssignRule(idx, { enabled: v })}
                      />
                      <Button
                        size="small"
                        icon={<ArrowUpOutlined />}
                        disabled={idx === 0}
                        onClick={() => moveAssignRule(idx, -1)}
                      />
                      <Button
                        size="small"
                        icon={<ArrowDownOutlined />}
                        disabled={idx === assignRules.length - 1}
                        onClick={() => moveAssignRule(idx, 1)}
                      />
                      <Button size="small" danger icon={<DeleteOutlined />} onClick={() => removeAssignRule(idx)} />
                    </div>
                  ))}
                  <Auth perm="system:config:edit">
                    <div style={{ marginTop: 8, marginBottom: 16 }}>
                      <Button icon={<PlusOutlined />} onClick={addAssignRule}>
                        {t('setting.autoAssign.addRule')}
                      </Button>
                    </div>
                  </Auth>
                  <Auth perm="system:config:edit">
                    <Button type="primary" loading={saving} onClick={onAutoAssignSave}>
                      {t('common.save')}
                    </Button>
                  </Auth>
                </div>
              </>
            ),
          },
          {
            key: 'score',
            label: t('setting.tab.score'),
            children: (
              <>
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message={t('setting.score.alert')}
                />
                <div style={{ maxWidth: 1080 }}>
                  <Space style={{ marginBottom: 16 }} wrap>
                    <Switch
                      checked={scoreEnabled}
                      onChange={setScoreEnabled}
                      checkedChildren={t('setting.switchOn')}
                      unCheckedChildren={t('setting.switchOff')}
                    />
                    <span>{t('setting.score.masterSwitch')}</span>
                  </Space>
                  <div style={{ marginBottom: 16 }}>
                    <Space wrap>
                      <span>{t('setting.score.levelSync')}</span>
                      <Switch
                        size="small"
                        checked={scoreCfg.sync_level}
                        onChange={(v) => setScoreCfg((c) => ({ ...c, sync_level: v }))}
                      />
                      <span>A ≥</span>
                      <InputNumber
                        size="small"
                        min={1}
                        max={100}
                        value={scoreCfg.threshold_a}
                        onChange={(v) => setScoreCfg((c) => ({ ...c, threshold_a: Number(v) || 80 }))}
                        style={{ width: 70 }}
                      />
                      <span>B ≥</span>
                      <InputNumber
                        size="small"
                        min={1}
                        max={100}
                        value={scoreCfg.threshold_b}
                        onChange={(v) => setScoreCfg((c) => ({ ...c, threshold_b: Number(v) || 60 }))}
                        style={{ width: 70 }}
                      />
                      <span style={{ color: '#888' }}>{t('setting.score.restC')}</span>
                    </Space>
                  </div>
                  {scoreCfg.rules.map((r, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        gap: 8,
                        marginBottom: 8,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <Input
                        style={{ width: 150 }}
                        placeholder={t('setting.score.namePlaceholder')}
                        value={r.name}
                        onChange={(e) => updateScoreRule(idx, { name: e.target.value })}
                      />
                      <Select
                        style={{ width: 170 }}
                        placeholder={t('setting.score.dimPlaceholder')}
                        value={r.dimension || undefined}
                        options={dimensionOptions}
                        onChange={(v) => updateScoreRule(idx, { dimension: v })}
                      />
                      <Select
                        style={{ width: 120 }}
                        placeholder={t('setting.score.opPlaceholder')}
                        value={r.op || undefined}
                        options={opOptions}
                        onChange={(v) => updateScoreRule(idx, { op: v })}
                      />
                      <Input
                        style={{ width: 170 }}
                        placeholder={r.dimension === 'source' || r.dimension === 'industry' ? t('setting.score.valueTextPlaceholder') : t('setting.score.valueNumPlaceholder')}
                        value={r.value}
                        onChange={(e) => updateScoreRule(idx, { value: e.target.value })}
                      />
                      <InputNumber
                        style={{ width: 100 }}
                        placeholder={t('setting.score.scorePlaceholder')}
                        value={r.score}
                        min={-100}
                        max={100}
                        onChange={(v) => updateScoreRule(idx, { score: Number(v) || 0 })}
                      />
                      <Switch
                        size="small"
                        checked={r.enabled}
                        onChange={(v) => updateScoreRule(idx, { enabled: v })}
                      />
                      <Button
                        size="small"
                        icon={<ArrowUpOutlined />}
                        disabled={idx === 0}
                        onClick={() => moveScoreRule(idx, -1)}
                      />
                      <Button
                        size="small"
                        icon={<ArrowDownOutlined />}
                        disabled={idx === scoreCfg.rules.length - 1}
                        onClick={() => moveScoreRule(idx, 1)}
                      />
                      <Button size="small" danger icon={<DeleteOutlined />} onClick={() => removeScoreRule(idx)} />
                    </div>
                  ))}
                  <Auth perm="system:config:edit">
                    <div style={{ marginTop: 8, marginBottom: 16 }}>
                      <Button icon={<PlusOutlined />} onClick={addScoreRule}>
                        {t('setting.score.addRule')}
                      </Button>
                    </div>
                  </Auth>
                  <Auth perm="system:config:edit">
                    <Space>
                      <Button type="primary" loading={saving} onClick={onScoreSave}>
                        {t('common.save')}
                      </Button>
                      <Button loading={rescoring} onClick={onRescore}>
                        {t('setting.score.rescore')}
                      </Button>
                    </Space>
                  </Auth>
                </div>
              </>
            ),
          },
          {
            key: 'template',
            label: t('setting.tab.template'),
            children: (
              <>
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#888' }}>
                    {t('setting.template.tip')}
                  </span>
                  <Auth perm="crm:contractTemplate:add">
                    <Button type="primary" onClick={() => navigate('/crm/contract-template')}>
                      {t('setting.template.manage')}
                    </Button>
                  </Auth>
                </div>
                <Card size="small" type="inner" title={t('setting.template.existing', { n: templates.length })}>
                  {templates.length === 0 ? (
                    <span style={{ color: '#888' }}>{t('setting.template.empty')}</span>
                  ) : (
                    <Space wrap>
                      {templates.map((tpl) => (
                        <Tag
                          key={tpl.id}
                          color={tpl.enabled ? 'blue' : 'default'}
                          style={{ cursor: 'pointer' }}
                          onClick={() => navigate('/crm/contract-template')}
                        >
                          {tpl.name}
                        </Tag>
                      ))}
                    </Space>
                  )}
                </Card>
              </>
            ),
          },
          {
            key: 'more',
            label: t('setting.tab.more'),
            children: (
              <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Card size="small" type="inner" title={t('setting.more.customField')} extra={<Button type="link" size="small" onClick={() => navigate('/crm/field')}>{t('setting.more.go')}</Button>}>
                  <span style={{ color: '#888' }}>{t('setting.more.customFieldTip')}</span>
                </Card>
                <Card size="small" type="inner" title={t('setting.more.stage')} extra={<Button type="link" size="small" onClick={() => navigate('/crm/stage')}>{t('setting.more.go')}</Button>}>
                  <span style={{ color: '#888' }}>{t('setting.more.stageTip')}</span>
                </Card>
                <Card size="small" type="inner" title={t('setting.more.number')} extra={<Button type="link" size="small" onClick={() => navigate('/system/number')}>{t('setting.more.go')}</Button>}>
                  <span style={{ color: '#888' }}>{t('setting.more.numberTip')}</span>
                </Card>
              </Space>
            ),
          },
        ]}
      />
    </Card>
  )
}
