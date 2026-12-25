import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, App, Button, Col, Popconfirm, Switch, Tabs, Tag, Tooltip, Typography } from 'antd'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import { ModalForm, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea, ProTable } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { PlayCircleOutlined } from '@ant-design/icons'
import { pageIndexColumn } from '../../../components/IndexTag'
import {
  createSkill,
  deleteAgent,
  deleteSkill,
  listAgents,
  listSkills,
  runAgent,
  updateAgent,
  updateSkill,
} from '../../../services/agent'
import type { AiAgent, AiAgentRunResult, AiSkill } from '../../../types/agent'

const { Text } = Typography

/** 场景编辑表单值 */
interface AgentFormValues {
  scenario: string
  name: string
  description?: string
  system_prompt: string
  skill_ids?: string[]
  model?: string
  temperature?: number
  max_tokens?: number
  feature: string
  rate_limit?: number
  enabled?: boolean
  remark?: string
}

/** 技能编辑表单值 */
interface SkillFormValues {
  name: string
  content: string
  description?: string
  sort?: number
  enabled?: boolean
}

/** 试运行弹窗值 */
interface RunFormValues {
  scenario: string
  content: string
  vars?: string
}

/** AI 智能体(P-A1):场景统一注册(ai_agent)+ 可复用技能(ai_skill)+ 试运行。 */
export default function AiAgentPage() {
  const { t } = useTranslation('aiAgent')
  const { message } = App.useApp()
  const agentActionRef = useRef<ActionType>(null)
  const skillActionRef = useRef<ActionType>(null)
  const [agentModalOpen, setAgentModalOpen] = useState(false)
  const [editingAgent, setEditingAgent] = useState<AiAgent | null>(null)
  const [skillModalOpen, setSkillModalOpen] = useState(false)
  const [editingSkill, setEditingSkill] = useState<AiSkill | null>(null)
  const [runOpen, setRunOpen] = useState(false)
  const [runTarget, setRunTarget] = useState<AiAgent | null>(null)
  const [runResult, setRunResult] = useState<AiAgentRunResult | null>(null)
  const [runLoading, setRunLoading] = useState(false)
  /** 技能列表(表格「挂载技能」把 ID 显示成技能名 + 表单多选用) */
  const [skills, setSkills] = useState<AiSkill[]>([])

  const loadSkills = useCallback(() => {
    listSkills()
      .then(setSkills)
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadSkills()
  }, [loadSkills])

  const skillNameById = useMemo(
    () => new Map(skills.map((s) => [String(s.id), s.name])),
    [skills],
  )

  const reload = useCallback(() => {
    agentActionRef.current?.reload()
    skillActionRef.current?.reload()
    loadSkills()
  }, [loadSkills])

  // ── 场景列定义 ──
  const agentColumns: ProColumns<AiAgent>[] = [
    pageIndexColumn<AiAgent>(agentActionRef, { width: 56 }),
    {
      title: (
        <Tooltip title={t('col.scenarioTip')}>
          <span>{t('col.scenario')}</span>
        </Tooltip>
      ),
      dataIndex: 'scenario',
      width: 150,
      copyable: true,
    },
    { title: t('col.name'), dataIndex: 'name', width: 110 },
    {
      title: t('col.description'),
      dataIndex: 'description',
      ellipsis: true,
      width: 200,
      // 内置场景在词条里配了「用在哪」说明(usage.<scenario>);自建场景回落到 description
      render: (_, r) => t(`usage.${r.scenario}`, { defaultValue: r.description || '-' }),
    },
    {
      title: t('col.runtime'),
      dataIndex: 'runtime',
      width: 96,
      render: (_, r) =>
        r.runtime === 'native' ? (
          <Tooltip title={t('runtime.nativeTip')}>
            <Tag color="green">{t('runtime.native')}</Tag>
          </Tooltip>
        ) : (
          <Tooltip title={t('runtime.legacyTip')}>
            <Tag>{t('runtime.legacy')}</Tag>
          </Tooltip>
        ),
    },
    {
      title: t('col.model'),
      dataIndex: 'model',
      width: 96,
      render: (_, r) => r.model || <Text type="secondary">{t('common.defaultModel')}</Text>,
    },
    {
      title: t('col.skillIds'),
      dataIndex: 'skill_ids',
      width: 120,
      render: (_, r) =>
        r.skill_ids
          ? r.skill_ids
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .map((id) => (
                <Tag color="geekblue" key={id} style={{ marginBottom: 2 }}>
                  {skillNameById.get(id) ?? `#${id}`}
                </Tag>
              ))
          : '-',
    },
    {
      title: t('col.enabled'),
      dataIndex: 'enabled',
      width: 64,
      render: (_, r) =>
        r.runtime === 'legacy' ? (
          <Tooltip title={t('hint.legacySwitch')}>
            <Switch size="small" checked={r.enabled === 1} disabled />
          </Tooltip>
        ) : (
          <Switch
            size="small"
            checked={r.enabled === 1}
            onChange={async (v) => {
              await updateAgent(r.id, { enabled: v ? 1 : 0 })
              message.success(t('msg.switched'))
              agentActionRef.current?.reload()
            }}
          />
        ),
    },
    {
      title: t('col.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, r) => [
        <a
          key="run"
          onClick={() => {
            setRunTarget(r)
            setRunResult(null)
            setRunOpen(true)
          }}
        >
          <PlayCircleOutlined /> {t('action.run')}
        </a>,
        <a
          key="edit"
          onClick={() => {
            setEditingAgent(r)
            setAgentModalOpen(true)
          }}
        >
          {t('action.edit')}
        </a>,
        r.builtin === 1 ? (
          <Tooltiped key="del" text={t('hint.builtinNoDelete')} />
        ) : (
          <Popconfirm
            key="del"
            title={t('msg.deleteConfirm')}
            onConfirm={async () => {
              await deleteAgent(r.id)
              message.success(t('msg.deleted'))
              agentActionRef.current?.reload()
            }}
          >
            <a style={{ color: 'var(--ant-color-error)' }}>{t('action.delete')}</a>
          </Popconfirm>
        ),
      ],
    },
  ]

  // ── 技能列定义 ──
  const skillColumns: ProColumns<AiSkill>[] = [
    pageIndexColumn<AiSkill>(skillActionRef, { width: 56 }),
    { title: t('col.skillName'), dataIndex: 'name', width: 160 },
    { title: t('col.skillContent'), dataIndex: 'content', ellipsis: true },
    {
      title: t('col.enabled'),
      dataIndex: 'enabled',
      width: 80,
      render: (_, r) => (
        <Switch
          size="small"
          checked={r.enabled === 1}
          onChange={async (v) => {
            await updateSkill(r.id, { enabled: v ? 1 : 0 })
            message.success(t('msg.switched'))
            skillActionRef.current?.reload()
          }}
        />
      ),
    },
    {
      title: t('col.actions'),
      valueType: 'option',
      width: 140,
      render: (_, r) => [
        <a
          key="edit"
          onClick={() => {
            setEditingSkill(r)
            setSkillModalOpen(true)
          }}
        >
          {t('action.edit')}
        </a>,
        <Popconfirm
          key="del"
          title={t('msg.deleteConfirm')}
          onConfirm={async () => {
            await deleteSkill(r.id)
            message.success(t('msg.deleted'))
            skillActionRef.current?.reload()
          }}
        >
          <a style={{ color: 'var(--ant-color-error)' }}>{t('action.delete')}</a>
        </Popconfirm>,
      ],
    },
  ]

  // ── 试运行 ──
  const doRun = async (values: RunFormValues) => {
    setRunLoading(true)
    setRunResult(null)
    try {
      let vars: Record<string, string> | undefined
      if (values.vars?.trim()) {
        try {
          const parsed = JSON.parse(values.vars.trim()) as Record<string, string>
          if (parsed && typeof parsed === 'object') vars = parsed
        } catch {
          message.warning(t('run.varsInvalid'))
        }
      }
      const res = await runAgent(values.scenario, values.content, vars)
      setRunResult(res)
    } finally {
      setRunLoading(false)
    }
  }

  return (
    <div style={{ padding: 24 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('page.banner')}
        description={t('page.bannerDesc')}
      />
      <Tabs
        defaultActiveKey="agents"
        items={[
          {
            key: 'agents',
            label: t('tab.agents'),
            children: (
              <ProTable<AiAgent>
                rowKey="id"
                actionRef={agentActionRef}
                columns={agentColumns}
                search={false}
                pagination={{ pageSize: 10 }}
                scroll={{ x: 'max-content' }}
                request={async () => {
                  const list = await listAgents()
                  return { data: list, success: true }
                }}
              />
            ),
          },
          {
            key: 'skills',
            label: t('tab.skills'),
            children: (
              <div>
                <Alert type="info" showIcon style={{ marginBottom: 12 }} message={t('hint.skillsTab')} />
              <ProTable<AiSkill>
                rowKey="id"
                actionRef={skillActionRef}
                columns={skillColumns}
                search={false}
                pagination={{ pageSize: 10 }}
                request={async () => {
                  const list = await listSkills()
                  return { data: list, success: true }
                }}
                toolBarRender={() => [
                  <Button
                    key="new"
                    type="primary"
                    onClick={() => {
                      setEditingSkill(null)
                      setSkillModalOpen(true)
                    }}
                  >
                    {t('action.newSkill')}
                  </Button>,
                ]}
              />
              </div>
            ),
          },
        ]}
      />

      {/* 场景编辑弹窗(仅编辑内置场景:场景由代码接入决定,本页不提供新建) */}
      <ModalForm<AgentFormValues>
        title={t('form.editAgent')}
        open={agentModalOpen}
        onOpenChange={setAgentModalOpen}
        modalProps={{ destroyOnHidden: true }}
        width={720}
        grid
        initialValues={
          editingAgent
            ? {
                scenario: editingAgent.scenario,
                name: editingAgent.name,
                description: editingAgent.description,
                system_prompt: editingAgent.system_prompt,
                skill_ids: editingAgent.skill_ids
                  ? editingAgent.skill_ids.split(',').map((s) => s.trim()).filter(Boolean)
                  : [],
                model: editingAgent.model ?? '',
                temperature: editingAgent.temperature ?? undefined,
                max_tokens: editingAgent.max_tokens ?? undefined,
                feature: editingAgent.feature,
                rate_limit: editingAgent.rate_limit,
                enabled: editingAgent.enabled === 1,
                remark: editingAgent.remark,
              }
            : undefined
        }
        onFinish={async (v) => {
          if (!editingAgent) return false
          const payload = {
            scenario: v.scenario.trim(),
            name: v.name,
            description: v.description,
            system_prompt: v.system_prompt,
            skill_ids: Array.isArray(v.skill_ids) ? v.skill_ids.join(',') : '',
            model: v.model?.trim() || null,
            temperature: v.temperature ?? null,
            max_tokens: v.max_tokens ?? null,
            feature: v.feature.trim(),
            rate_limit: v.rate_limit ?? 0,
            enabled: v.enabled === false ? 0 : 1,
            remark: v.remark,
          }
          await updateAgent(editingAgent.id, payload)
          message.success(t('msg.saved'))
          setAgentModalOpen(false)
          reload()
          return true
        }}
      >
        {editingAgent?.runtime === 'legacy' && (
          <Col span={24}>
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={t('hint.legacyEdit')}
              description={t('hint.legacyEditDesc')}
            />
          </Col>
        )}
        <ProFormText
          name="scenario"
          label={t('form.scenario')}
          disabled
          colProps={{ span: 12 }}
          extra={t('form.scenarioExtra')}
        />
        <ProFormText
          name="name"
          label={t('form.name')}
          rules={[{ required: true }]}
          colProps={{ span: 12 }}
        />
        <ProFormTextArea
          name="system_prompt"
          label={t('form.systemPrompt')}
          rules={[{ required: true }]}
          rows={5}
          colProps={{ span: 24 }}
          extra={t('form.systemPromptExtra')}
        />
        <ProFormSelect
          name="skill_ids"
          label={t('form.skillIds')}
          mode="multiple"
          options={skills.map((s) => ({ label: s.name, value: String(s.id) }))}
          fieldProps={{ optionFilterProp: 'label' }}
          colProps={{ span: 24 }}
          extra={t('form.skillIdsExtra')}
        />
        <ProFormText
          name="model"
          label={t('form.model')}
          placeholder={t('form.modelPlaceholder')}
          tooltip={t('form.modelTooltip')}
          colProps={{ span: 8 }}
        />
        <ProFormDigit
          name="temperature"
          label={t('form.temperature')}
          min={0}
          max={2}
          fieldProps={{ step: 0.1 }}
          tooltip={t('form.temperatureTooltip')}
          colProps={{ span: 8 }}
        />
        <ProFormDigit
          name="max_tokens"
          label={t('form.maxTokens')}
          min={1}
          precision={0}
          tooltip={t('form.maxTokensTooltip')}
          colProps={{ span: 8 }}
        />
        <ProFormDigit
          name="rate_limit"
          label={t('form.rateLimit')}
          min={0}
          precision={0}
          tooltip={t('form.rateLimitTooltip')}
          colProps={{ span: 8 }}
        />
        <ProFormText
          name="feature"
          label={t('form.feature')}
          rules={[{ required: true }]}
          placeholder="ai.custom"
          tooltip={t('form.featureTooltip')}
          colProps={{ span: 8 }}
        />
        <ProFormSelect
          name="enabled"
          label={t('col.enabled')}
          options={[
            { label: t('enabled.on'), value: true },
            { label: t('enabled.off'), value: false },
          ]}
          colProps={{ span: 8 }}
        />
        <ProFormText
          name="description"
          label={t('form.description')}
          colProps={{ span: 12 }}
        />
        <ProFormText name="remark" label={t('form.remark')} colProps={{ span: 12 }} />
      </ModalForm>

      {/* 技能编辑弹窗 */}
      <ModalForm<SkillFormValues>
        title={editingSkill ? t('form.editSkill') : t('form.newSkill')}
        open={skillModalOpen}
        onOpenChange={setSkillModalOpen}
        modalProps={{ destroyOnHidden: true }}
        initialValues={
          editingSkill
            ? {
                name: editingSkill.name,
                content: editingSkill.content,
                description: editingSkill.description,
                sort: editingSkill.sort,
                enabled: editingSkill.enabled === 1,
              }
            : { enabled: true, sort: 0 }
        }
        onFinish={async (v) => {
          const payload = {
            name: v.name,
            content: v.content,
            description: v.description,
            sort: v.sort ?? 0,
            enabled: v.enabled === false ? 0 : 1,
          }
          if (editingSkill) {
            await updateSkill(editingSkill.id, payload)
          } else {
            await createSkill(payload)
          }
          message.success(t('msg.saved'))
          setSkillModalOpen(false)
          reload()
          return true
        }}
      >
        <ProFormText name="name" label={t('form.skillName')} rules={[{ required: true }]} />
        <ProFormTextArea
          name="content"
          label={t('form.skillContent')}
          rules={[{ required: true }]}
          rows={5}
          extra={t('form.skillContentExtra')}
        />
        <ProFormText name="description" label={t('form.description')} />
        <ProFormDigit name="sort" label={t('form.sort')} precision={0} />
        <ProFormSelect
          name="enabled"
          label={t('col.enabled')}
          options={[
            { label: t('enabled.on'), value: true },
            { label: t('enabled.off'), value: false },
          ]}
        />
      </ModalForm>

      {/* 试运行弹窗 */}
      <ModalForm<RunFormValues>
        title={`${t('run.title')}${runTarget ? ` · ${runTarget.name}` : ''}`}
        open={runOpen}
        onOpenChange={setRunOpen}
        modalProps={{ destroyOnHidden: true }}
        width={680}
        initialValues={{ scenario: runTarget?.scenario }}
        onFinish={doRun}
      >
        {runTarget?.runtime === 'legacy' && <Alert type="warning" showIcon message={t('run.legacyHint')} style={{ marginBottom: 12 }} />}
        <ProFormSelect
          name="scenario"
          label={t('form.scenario')}
          rules={[{ required: true }]}
          request={async () => {
            const list = await listAgents(undefined, '1')
            return list.map((a) => ({ label: `${a.name} (${a.scenario})`, value: a.scenario }))
          }}
        />
        <ProFormTextArea
          name="content"
          label={t('run.content')}
          rules={[{ required: true }]}
          rows={4}
          extra={t('run.contentExtra')}
        />
        <ProFormTextArea
          name="vars"
          label={t('run.vars')}
          rows={1}
          placeholder='{"key":"value"}'
          extra={t('run.varsExtra')}
        />
        {runLoading && <div style={{ color: 'var(--ant-color-text-tertiary)', margin: '8px 0' }}>{t('run.running')}</div>}
        {runResult && !runLoading && (
          <div
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 8,
              border: '1px solid var(--ant-color-border-secondary)',
              background: 'var(--ant-color-fill-quaternary)',
              whiteSpace: 'pre-wrap',
              fontSize: 13,
              lineHeight: 1.7,
            }}
          >
            {runResult.output}
            <div style={{ marginTop: 8, fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>
              {runResult.model} · {runResult.total_tokens} tokens
            </div>
          </div>
        )}
      </ModalForm>
    </div>
  )
}

/** 内置场景删除入口:置灰提示(替代 Popconfirm) */
function Tooltiped({ text }: { text: string }) {
  return (
    <span style={{ color: 'var(--ant-color-text-quaternary)', cursor: 'not-allowed' }} title={text}>
      —
    </span>
  )
}
