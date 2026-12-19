import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RobotOutlined } from '@ant-design/icons'
import { App, Button, Card, DatePicker, Form, Input, InputNumber, Select, Space, Spin } from 'antd'
import dayjs from 'dayjs'
import type { Node } from '@xyflow/react'
import UserSelect from '../../../components/UserSelect'
import { runAiRuleOptimize } from '../../../services/ai'
import { getFormFields } from '../../../services/approval'
import type { FormField, FormFieldType } from '../../../types/approval'

interface ApprovalNodeData {
  name: string
  nodeType: string
  executeTiming?: string
  approverConfig?: Record<string, unknown>
  conditionConfig?: string
  aiConfig?: string
  [key: string]: unknown
}

interface NodeConfigPanelProps {
  node: Node<ApprovalNodeData>
  /** 当前流程的表单类型(条件字段元数据加载用) */
  formType?: string
  /** 表单标识(仅 OA_CUSTOM 按模板取字段) */
  formKey?: string
  onChange: (data: Partial<ApprovalNodeData>) => void
}

// ── 选项常量 ──
const EXECUTE_TIMING_OPTIONS = [
  { labelKey: 'flow.options.timingCreate', value: 'CREATE' },
  { labelKey: 'flow.options.timingUpdate', value: 'UPDATE' },
  { labelKey: 'flow.options.timingDelete', value: 'DELETE' },
]

const APPROVER_TYPE_OPTIONS = [
  { labelKey: 'flow.options.approverMember', value: 'MEMBER' },
  { labelKey: 'flow.options.approverRole', value: 'ROLE' },
  { labelKey: 'flow.options.approverSuperior', value: 'SUPERIOR' },
  { labelKey: 'flow.options.approverMultiSuperior', value: 'MULTIPLE_SUPERIOR' },
  { labelKey: 'flow.options.approverDeptHead', value: 'DEPT_HEAD' },
  { labelKey: 'flow.options.approverMultiDeptHead', value: 'MULTIPLE_DEPT_HEAD' },
]

const MULTI_MODE_OPTIONS = [
  { labelKey: 'flow.options.multiAll', value: 'ALL' },
  { labelKey: 'flow.options.multiAny', value: 'ANY' },
  { labelKey: 'flow.options.multiSequential', value: 'SEQUENTIAL' },
]

const EMPTY_ACTION_OPTIONS = [
  { labelKey: 'flow.options.emptyAutoPass', value: 'AUTO_PASS' },
  { labelKey: 'flow.options.emptyAssignSpecific', value: 'ASSIGN_SPECIFIC' },
  { labelKey: 'flow.options.emptyAssignAdmin', value: 'ASSIGN_ADMIN' },
]

const SAME_SUBMITTER_OPTIONS = [
  { labelKey: 'flow.options.sameSkip', value: 'SKIP' },
  { labelKey: 'flow.options.sameAllow', value: 'ALLOW' },
]

const AI_FALLBACK_OPTIONS = [
  { labelKey: 'flow.options.aiFallbackManual', value: 'MANUAL' },
  { labelKey: 'flow.options.aiFallbackDefaultPass', value: 'DEFAULT_PASS' },
  { labelKey: 'flow.options.aiFallbackDefaultReject', value: 'DEFAULT_REJECT' },
]

// ── AI 审批节点配置解析(缺省阈值 0.8/策略 MANUAL,与后端 parseAINodeConfig 同规则) ──
interface AIConfig {
  rules: string
  confidence_threshold: number
  fallback_strategy: string
}

function parseAIConfig(json?: string): AIConfig {
  const fallback: AIConfig = { rules: '', confidence_threshold: 0.8, fallback_strategy: 'MANUAL' }
  if (!json) return fallback
  try {
    const o = JSON.parse(json) as Partial<AIConfig>
    return {
      rules: o.rules ?? '',
      confidence_threshold:
        typeof o.confidence_threshold === 'number' && o.confidence_threshold > 0 && o.confidence_threshold <= 1
          ? o.confidence_threshold
          : 0.8,
      fallback_strategy: o.fallback_strategy || 'MANUAL',
    }
  } catch {
    return fallback
  }
}

// ── 条件字段操作符(按字段类型联动,中文) ──
const OPS_BY_TYPE: Record<FormFieldType, { labelKey: string; value: string }[]> = {
  number: [
    { labelKey: 'flow.ops.eq', value: 'EQ' },
    { labelKey: 'flow.ops.ne', value: 'NE' },
    { labelKey: 'flow.ops.gt', value: 'GT' },
    { labelKey: 'flow.ops.gte', value: 'GTE' },
    { labelKey: 'flow.ops.lt', value: 'LT' },
    { labelKey: 'flow.ops.lte', value: 'LTE' },
  ],
  date: [
    { labelKey: 'flow.ops.eq', value: 'EQ' },
    { labelKey: 'flow.ops.after', value: 'GT' },
    { labelKey: 'flow.ops.before', value: 'LT' },
  ],
  enum: [
    { labelKey: 'flow.ops.eq', value: 'EQ' },
    { labelKey: 'flow.ops.ne', value: 'NE' },
  ],
  string: [
    { labelKey: 'flow.ops.eq', value: 'EQ' },
    { labelKey: 'flow.ops.ne', value: 'NE' },
  ],
}

// ── 条件配置解析/序列化 ──
interface ConditionItem {
  field: string
  op: string
  value: string
}
interface ConditionConfig {
  logic: 'AND' | 'OR'
  conditions: ConditionItem[]
}

function parseCondition(json?: string): ConditionConfig {
  if (!json) return { logic: 'AND', conditions: [] }
  try {
    const obj = JSON.parse(json)
    if (Array.isArray(obj)) {
      // 旧格式兼容
      return { logic: 'AND', conditions: obj }
    }
    return { logic: obj.logic || 'AND', conditions: obj.conditions || [] }
  } catch {
    return { logic: 'AND', conditions: [] }
  }
}

function stringifyCondition(cfg: ConditionConfig): string {
  return JSON.stringify(cfg)
}

/** "[1,2]" → [1,2];解析失败返回空数组 */
function parseUserIds(json?: string): number[] {
  if (!json) return []
  try {
    const arr: unknown = JSON.parse(json)
    return Array.isArray(arr) ? arr.map(Number).filter((n) => Number.isInteger(n)) : []
  } catch {
    return []
  }
}

export default function NodeConfigPanel({ node, formType, formKey, onChange }: NodeConfigPanelProps) {
  const { t } = useTranslation('approval')
  /** 选项常量 → 当前语言下拉项 */
  const opt = (arr: { labelKey: string; value: string }[]) => arr.map((o) => ({ label: t(o.labelKey), value: o.value }))
  const [form] = Form.useForm()
  const data = node.data
  const isApprover = data.nodeType === 'APPROVER'
  const isAIApprover = data.nodeType === 'AI_APPROVER'
  const isCondition = data.nodeType === 'CONDITION'
  const isStart = data.nodeType === 'START'

  // 条件字段元数据(仅 CONDITION 节点加载)
  const [fields, setFields] = useState<FormField[]>([])
  const [fieldsLoading, setFieldsLoading] = useState(false)
  useEffect(() => {
    if (!isCondition || !formType) return
    setFieldsLoading(true)
    getFormFields(formType, formKey)
      .then((res) => setFields(res.fields ?? []))
      .finally(() => setFieldsLoading(false))
  }, [isCondition, formType, formKey])

  // key → 字段定义(联动操作符/值输入用)
  const fieldMap = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields])
  // 按 source 分组(固定字段 / 自定义字段)
  const fieldGroups = useMemo(() => {
    const fixed = fields.filter((f) => f.source === 'fixed')
    const custom = fields.filter((f) => f.source === 'custom')
    const groups: { label: string; options: { label: string; value: string }[] }[] = []
    if (fixed.length) {
      groups.push({ label: t('flow.node.fieldGroups.fixed'), options: fixed.map((f) => ({ label: f.label, value: f.key })) })
    }
    if (custom.length) {
      groups.push({ label: t('flow.node.fieldGroups.custom'), options: custom.map((f) => ({ label: f.label, value: f.key })) })
    }
    return groups
  }, [fields])

  // 跟随节点回填
  useEffect(() => {
    const approverConfig = (data.approverConfig ?? {}) as Record<string, unknown>
    form.setFieldsValue({
      name: data.name,
      executeTiming: data.executeTiming || 'CREATE',
      approver_type: approverConfig.approver_type || 'MEMBER',
      multi_approver_mode: approverConfig.multi_approver_mode || 'ANY',
      empty_approver_action: approverConfig.empty_approver_action || 'AUTO_PASS',
      fallback_approver: approverConfig.fallback_approver,
      same_submitter_action: approverConfig.same_submitter_action || 'SKIP',
      approver_list: parseUserIds(approverConfig.approver_list as string),
      cc_list: parseUserIds(approverConfig.cc_list as string),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id])

  // 通用字段变更
  const onNameChange = (name: string) => onChange({ name })

  // START 字段变更
  const onExecuteTimingChange = (executeTiming: string) => onChange({ executeTiming })

  // APPROVER 字段变更
  const onApproverFieldChange = (field: string, value: unknown) => {
    onChange({
      approverConfig: { ...(data.approverConfig ?? {}), [field]: value },
    })
  }

  // CONDITION 字段变更
  const onConditionChange = (cfg: ConditionConfig) => {
    onChange({ conditionConfig: stringifyCondition(cfg) })
  }

  // AI_APPROVER 配置变更
  const onAIConfigChange = (patch: Partial<AIConfig>) => {
    onChange({ aiConfig: JSON.stringify({ ...parseAIConfig(data.aiConfig), ...patch }) })
  }
  const aiCfg = parseAIConfig(data.aiConfig)
  const { message } = App.useApp()
  const [ruleOptLoading, setRuleOptLoading] = useState(false)

  // AI 优化规则:原文改写为规范二值规则,结果回填(rules 输入框)
  const optimizeRule = async () => {
    if (!aiCfg.rules.trim()) {
      message.warning(t('flow.ai.optimizeFirst'))
      return
    }
    setRuleOptLoading(true)
    try {
      const res = await runAiRuleOptimize({ rules: aiCfg.rules })
      onAIConfigChange({ rules: res.output })
      message.success(t('flow.ai.optimized'))
    } catch (e) {
      message.error((e as { msg?: string })?.msg || t('flow.ai.optimizeFailed'))
    } finally {
      setRuleOptLoading(false)
    }
  }

  const condCfg = parseCondition(data.conditionConfig)
  const apprCfg = (data.approverConfig ?? {}) as Record<string, unknown>
  const apprType = (apprCfg.approver_type as string) || 'MEMBER'
  const emptyAction = (apprCfg.empty_approver_action as string) || 'AUTO_PASS'

  // 条件项更新辅助
  const updateConditionItem = (i: number, patch: Partial<ConditionItem>) => {
    const next = [...condCfg.conditions]
    next[i] = { ...next[i], ...patch }
    onConditionChange({ ...condCfg, conditions: next })
  }
  // 选中字段后,若当前操作符不被新字段类型支持,则重置为 EQ;并清空值
  const onFieldChange = (i: number, fieldKey: string) => {
    const fd = fieldMap.get(fieldKey)
    const allowedOps = fd ? OPS_BY_TYPE[fd.type].map((o) => o.value) : ['EQ']
    const keepOp = allowedOps.includes(condCfg.conditions[i].op) ? condCfg.conditions[i].op : 'EQ'
    updateConditionItem(i, { field: fieldKey, op: keepOp, value: '' })
  }

  return (
    <div
      style={{
        position: 'absolute',
        top: 12,
        right: 12,
        width: 300,
        maxHeight: 'calc(100% - 24px)',
        overflowY: 'auto',
        zIndex: 10,
      }}
    >
      <Card size="small" title={t('flow.node.panelTitle')} styles={{ body: { padding: 16 } }}>
        <Form form={form} layout="vertical" size="small" requiredMark={false}>
          {/* 通用:节点名称 */}
          <Form.Item label={t('flow.node.name')} name="name" rules={[{ required: true }]}>
            <Input
              value={data.name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder={t('flow.node.namePlaceholder')}
            />
          </Form.Item>

          {/* START:触发时机 */}
          {isStart && (
            <Form.Item label={t('flow.node.triggerTiming')} name="executeTiming">
              <Select
                options={opt(EXECUTE_TIMING_OPTIONS)}
                onChange={onExecuteTimingChange}
              />
            </Form.Item>
          )}

          {/* APPROVER:审批人配置 */}
          {isApprover && (
            <>
              <Form.Item label={t('flow.node.approverTypeLabel')} name="approver_type">
                <Select
                  options={opt(APPROVER_TYPE_OPTIONS)}
                  onChange={(v) => onApproverFieldChange('approver_type', v)}
                />
              </Form.Item>
              <Form.Item label={t('flow.node.multiModeLabel')} name="multi_approver_mode">
                <Select
                  options={opt(MULTI_MODE_OPTIONS)}
                  onChange={(v) => onApproverFieldChange('multi_approver_mode', v)}
                />
              </Form.Item>
              {apprType === 'MEMBER' && (
                <Form.Item
                  label={t('flow.node.approvers')}
                  name="approver_list"
                  tooltip={t('flow.node.approversTooltip')}
                >
                  <UserSelect
                    mode="multiple"
                    placeholder={t('flow.node.approversPlaceholderShort')}
                    onChange={(ids: number[]) =>
                      onApproverFieldChange('approver_list', JSON.stringify(ids ?? []))
                    }
                  />
                </Form.Item>
              )}
              <Form.Item
                label={t('flow.node.ccLabel')}
                name="cc_list"
                tooltip={t('flow.node.ccTooltip')}
              >
                <UserSelect
                  mode="multiple"
                  placeholder={t('flow.node.ccPlaceholder')}
                  onChange={(ids: number[]) => {
                    onApproverFieldChange('cc_list', JSON.stringify(ids ?? []))
                    onApproverFieldChange('cc_type', ids && ids.length > 0 ? 'MEMBER' : '')
                  }}
                />
              </Form.Item>
              <Form.Item label={t('flow.node.emptyActionLabel')} name="empty_approver_action">
                <Select
                  options={opt(EMPTY_ACTION_OPTIONS)}
                  onChange={(v) => onApproverFieldChange('empty_approver_action', v)}
                />
              </Form.Item>
              {emptyAction === 'ASSIGN_SPECIFIC' && (
                <Form.Item label={t('flow.node.fallbackApprover')} name="fallback_approver">
                  <UserSelect
                    placeholder={t('flow.node.fallbackPlaceholderPanel')}
                    onChange={(v) => onApproverFieldChange('fallback_approver', v ?? undefined)}
                  />
                </Form.Item>
              )}
              <Form.Item label={t('flow.node.sameSubmitterPanel')} name="same_submitter_action">
                <Select
                  options={opt(SAME_SUBMITTER_OPTIONS)}
                  onChange={(v) => onApproverFieldChange('same_submitter_action', v)}
                />
              </Form.Item>
            </>
          )}

          {/* AI_APPROVER:AI 审批配置 */}
          {isAIApprover && (
            <>
              <Form.Item
                label={t('flow.node.aiRules')}
                tooltip={t('flow.node.aiRulesHint')}
                required
              >
                <Input.TextArea
                  rows={4}
                  value={aiCfg.rules}
                  placeholder={t('flow.node.aiRulesPlaceholder')}
                  onChange={(e) => onAIConfigChange({ rules: e.target.value })}
                />
                <Button
                  size="small"
                  icon={<RobotOutlined />}
                  loading={ruleOptLoading}
                  onClick={optimizeRule}
                  style={{ marginTop: 6 }}
                >
                  {t('flow.node.aiOptimize')}
                </Button>
                {/转人工|人工审[核批]|需要复核|人工复核/.test(aiCfg.rules) && (
                  <div style={{ marginTop: 6, padding: '6px 10px', borderRadius: 6, background: 'var(--ant-color-warning-bg)', color: 'var(--ant-color-warning-text-hover)', fontSize: 12, lineHeight: 1.7 }}>
                    {t('flow.node.aiOptimizeWarning')}
                  </div>
                )}
              </Form.Item>
              <Form.Item label={t('flow.node.confidence')} tooltip={t('flow.node.confidenceTooltip')}>
                <InputNumber
                  style={{ width: '100%' }}
                  min={0.5}
                  max={1}
                  step={0.05}
                  value={aiCfg.confidence_threshold}
                  onChange={(v) => onAIConfigChange({ confidence_threshold: typeof v === 'number' ? v : 0.8 })}
                />
              </Form.Item>
              <Form.Item label={t('flow.node.fallbackStrategy')}>
                <Select
                  value={aiCfg.fallback_strategy}
                  options={opt(AI_FALLBACK_OPTIONS)}
                  onChange={(v) => onAIConfigChange({ fallback_strategy: v })}
                />
              </Form.Item>
              {aiCfg.fallback_strategy === 'MANUAL' && (
                <Form.Item
                  label={t('flow.node.fallbackApproverAi')}
                  tooltip={t('flow.node.fallbackApproverAiHint')}
                >
                  <UserSelect
                    mode="multiple"
                    placeholder={t('flow.node.fallbackPlaceholder')}
                    value={parseUserIds(apprCfg.approver_list as string)}
                    onChange={(ids: number[]) =>
                      onApproverFieldChange('approver_list', JSON.stringify(ids ?? []))
                    }
                  />
                </Form.Item>
              )}
              <div style={{ background: 'var(--ant-color-fill-quaternary)', borderRadius: 8, padding: 10, fontSize: 12, color: 'var(--ant-color-text-secondary)' }}>
                {t('flow.node.aiInfoPanel')}
              </div>
            </>
          )}

          {/* CONDITION:条件配置 */}
          {isCondition && (
            <>
              <Form.Item label={t('flow.node.conditionLogic')}>
                <Select
                  value={condCfg.logic}
                  options={[
                    { label: t('flow.options.logicAndShort'), value: 'AND' },
                    { label: t('flow.options.logicOrShort'), value: 'OR' },
                  ]}
                  onChange={(v) => onConditionChange({ ...condCfg, logic: v })}
                />
              </Form.Item>
              {fieldsLoading && <Spin size="small" style={{ display: 'block', margin: '8px auto' }} />}
              <div style={{ marginBottom: 8 }}>
                {condCfg.conditions.map((c, i) => {
                  const fd = fieldMap.get(c.field)
                  return (
                    <Space key={i} direction="vertical" size={4} style={{ display: 'flex', marginBottom: 8 }}>
                      <Select
                        size="small"
                        style={{ width: '100%' }}
                        placeholder={t('flow.node.fieldPlaceholder')}
                        value={c.field || undefined}
                        options={fieldGroups}
                        onChange={(v) => onFieldChange(i, v)}
                      />
                      <Space size={4} style={{ display: 'flex' }}>
                        <Select
                          size="small"
                          style={{ width: 90 }}
                          value={c.op}
                          options={opt(fd ? OPS_BY_TYPE[fd.type] : OPS_BY_TYPE.string)}
                          onChange={(v) => updateConditionItem(i, { op: v })}
                        />
                        <ConditionValueInput
                          field={fd}
                          value={c.value}
                          onChange={(val) => updateConditionItem(i, { value: val })}
                        />
                        <Button
                          size="small"
                          danger
                          onClick={() => {
                            const next = condCfg.conditions.filter((_, idx) => idx !== i)
                            onConditionChange({ ...condCfg, conditions: next })
                          }}
                        >
                          ×
                        </Button>
                      </Space>
                    </Space>
                  )
                })}
                <Button
                  size="small"
                  type="dashed"
                  block
                  onClick={() =>
                    onConditionChange({
                      ...condCfg,
                      conditions: [...condCfg.conditions, { field: '', op: 'EQ', value: '' }],
                    })
                  }
                >
                  {t('flow.node.addConditionPanel')}
                </Button>
                {condCfg.conditions.length === 0 && (
                  <div style={{ color: '#faad14', fontSize: 12, marginTop: 6, textAlign: 'center' }}>
                    {t('flow.node.emptyRulesPanel')}
                  </div>
                )}
                {!fieldsLoading && fields.length === 0 && (
                  <div style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12, marginTop: 6, textAlign: 'center' }}>
                    {t('flow.node.noFieldsPanel')}
                  </div>
                )}
              </div>
            </>
          )}

          {!isApprover && !isCondition && !isStart && (
            <div style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12, textAlign: 'center', padding: 12 }}>
              {t('flow.node.noConfig')}
            </div>
          )}
        </Form>
      </Card>
    </div>
  )
}

// ── 条件值输入(按字段类型联动) ──
function ConditionValueInput({
  field,
  value,
  onChange,
}: {
  field?: FormField
  value: string
  onChange: (val: string) => void
}) {
  const { t } = useTranslation('approval')
  // 未选字段时按文本兜底
  if (!field) {
    return (
      <Input size="small" style={{ width: 160 }} placeholder={t('flow.node.valuePlaceholder')} value={value} onChange={(e) => onChange(e.target.value)} />
    )
  }
  switch (field.type) {
    case 'number':
      return (
        <InputNumber
          size="small"
          style={{ width: 160 }}
          placeholder={t('flow.node.numberPlaceholder')}
          value={value === '' ? null : Number(value)}
          onChange={(v) => onChange(v == null ? '' : String(v))}
        />
      )
    case 'date':
      return (
        <DatePicker
          size="small"
          style={{ width: 160 }}
          value={value ? dayjs(value) : null}
          onChange={(d) => onChange(d ? d.format('YYYY-MM-DD') : '')}
        />
      )
    case 'enum':
      return (
        <Select
          size="small"
          style={{ width: 160 }}
          placeholder={t('flow.node.selectValue')}
          value={value || undefined}
          options={field.options?.map((o) => ({ label: o.label, value: o.value }))}
          onChange={onChange}
        />
      )
    default:
      return (
        <Input size="small" style={{ width: 160 }} placeholder={t('flow.node.valuePlaceholder')} value={value} onChange={(e) => onChange(e.target.value)} />
      )
  }
}
