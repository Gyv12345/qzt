import { useEffect, useRef, useState } from 'react'
import { Button, Input, message, Popconfirm, Select, Switch, Tag, Tooltip, theme as antdTheme } from 'antd'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  CheckCircleOutlined,
  ClearOutlined,
  CloseOutlined,
  CloseCircleOutlined,
  FileProtectOutlined,
  RobotOutlined,
  SendOutlined,
  ToolOutlined,
} from '@ant-design/icons'
import { aiChat, aiGetModels, aiProposalExecute, aiProposalReject, aiSubmitLead, type AiChatMessage } from '../../services/ai'
import { useAuthStore } from '../../stores/auth'
import type { AiModelsStatus, AiToolTrace, AiWriteProposal } from '../../types/ai'
import { resourceUrlTransform } from '../../utils/resource'
import Chart, { barOption, lineOption, pieOption } from '../../components/Chart'
import type { EChartsOption } from 'echarts'
import './index.css'

/**
 * Generative UI:AI 按工具模式 system prompt 的图表协议,在回复文本中输出
 * chart 围栏块(严格 JSON),前端解析后用 ECharts 渲染。反引号用 \x60 转义书写
 * (匹配三连围栏),解析用 matchAll。
 */

/** chart 围栏块正则(反引号以 \x60 转义书写,匹配三连围栏) */
const CHART_FENCE_RE = /\x60\x60\x60chart\s*([\s\S]*?)\x60\x60\x60/g

/** AI 输出的图表规格(chart 围栏块 JSON,与后端 aiChatToolSystemPrompt 协议对齐) */
interface AiChartSpec {
  type: 'bar' | 'line' | 'pie'
  title?: string
  categories?: string[]
  series?: { name?: string; data: number[] }[]
}

type ContentPart = { kind: 'text'; text: string } | { kind: 'chart'; spec: AiChartSpec }

/** 把 reply 切分为 文本段 + chart 块序列;非法 JSON 降级为原文文本 */
function parseChartBlocks(text: string): ContentPart[] {
  const parts: ContentPart[] = []
  let last = 0
  for (const m of text.matchAll(CHART_FENCE_RE)) {
    if (m.index === undefined) continue
    if (m.index > last) parts.push({ kind: 'text', text: text.slice(last, m.index) })
    let spec: AiChartSpec | null = null
    try {
      const parsed = JSON.parse(m[1]) as AiChartSpec
      if (parsed && (parsed.type === 'bar' || parsed.type === 'line' || parsed.type === 'pie') && Array.isArray(parsed.series)) {
        spec = parsed
      }
    } catch {
      /* 非法 JSON:整块按原文展示 */
    }
    if (spec) {
      parts.push({ kind: 'chart', spec })
    } else {
      parts.push({ kind: 'text', text: m[0] })
    }
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts.filter((p) => p.kind === 'chart' || p.text.trim())
}

/** chart 块 → ECharts option(复用全局 Chart.tsx 工厂与统一配色) */
function AiChartBlock({ spec }: { spec: AiChartSpec }) {
  const cats = spec.categories || []
  const series = (spec.series || []).map((s) => ({ name: s.name || '数值', data: (s.data || []).map((n) => Number(n) || 0) }))
  let option: EChartsOption
  if (spec.type === 'pie') {
    const data = cats.map((c, idx) => ({ name: c, value: series[0]?.data[idx] ?? 0 }))
    option = pieOption(spec.title || '', data)
  } else if (spec.type === 'line') {
    option = lineOption(spec.title || '', cats, series)
  } else {
    option = barOption(spec.title || '', cats, series)
  }
  return (
    <div style={{ margin: '6px 0 2px', width: '100%' }}>
      <Chart option={option} height={220} />
    </div>
  )
}

/**
 * AI 球留资卡(演示访客):自动弹开话术气泡携带;手机号必填+称呼选填,
 * 提交走 POST /api/ai/lead(建线索入公海+企微通知超管)。提交成功整卡转感谢文案。
 */
function LeadFormCard({ submitting, onSubmit }: { submitting: boolean; onSubmit: (phone: string, name: string) => void }) {
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const submit = () => {
    const digits = phone.replace(/\D/g, '')
    if (!/^1\d{10}$/.test(digits)) {
      setErr('请输入 11 位手机号')
      return
    }
    setErr('')
    onSubmit(digits, name.trim())
  }
  return (
    <div className="ai-float-leadform">
      <Input
        size="small"
        placeholder="怎么称呼您(选填)"
        maxLength={20}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        size="small"
        placeholder="手机号(必填)"
        maxLength={11}
        inputMode="numeric"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        onPressEnter={submit}
      />
      {err && <div className="ai-float-leadform-err">{err}</div>}
      <Button size="small" type="primary" block loading={submitting} onClick={submit}>
        提交,让顾问联系我
      </Button>
    </div>
  )
}

/**
 * 全局 AI 悬浮球对话(P34):BasicLayout 内挂载一处,登录后所有页面可见。
 * - 挂载时轻量请求 GET /api/ai/models 决定球是否渲染(ai.enabled=0 或接口不可用则不渲染);
 *   该响应同时带模型列表,面板展开直接复用,不重复发请求(仅挂载请求失败时展开补拉)。
 * - 会话仅组件 state,收起面板不清空,「清空」重置;消息为纯文本渲染(与 /ai/chat 页同款,不新增依赖)。
 */

/** 单条气泡。sending=等待回复占位,error=请求失败(拦截器已弹全局提示,气泡内呈错误占位) */
interface Bubble extends AiChatMessage {
  sending?: boolean
  error?: boolean
  sources?: string[]
  tool_trace?: AiToolTrace[]
  /** 思考过程文本(think=true 且模型支持) */
  reasoning?: string
  /** 本轮生成的写操作提案(确认卡;状态由 approve/reject 结果本地流转) */
  proposals?: AiWriteProposal[]
  /** 自动弹开话术气泡携带的留资卡(提交成功后整卡替换为感谢文案) */
  leadCard?: boolean
  /** 本轮耗时毫秒(本地计时,展示"工作时间") */
  elapsed_ms?: number
}

/** 提案状态 → 展示文案与颜色(待批准/已执行/已失败/已拒绝) */
const PROPOSAL_STATUS_META: Record<AiWriteProposal['status'], { label: string; color: string }> = {
  pending: { label: '待批准', color: 'orange' },
  executed: { label: '已执行', color: 'green' },
  failed: { label: '执行失败', color: 'red' },
  rejected: { label: '已拒绝', color: 'default' },
}

/**
 * 参数 key → 中文名(通用字典,覆盖常见业务字段;未收录 key 原样展示)。
 * 值不做枚举翻译(不同实体 status 语义不同,乱翻有风险),数字/字符串直显。
 */
const PROPOSAL_ARG_LABELS: Record<string, string> = {
  id: '编号',
  name: '名称',
  title: '标题',
  content: '内容',
  remark: '备注',
  reason: '原因',
  desc: '描述',
  description: '描述',
  code: '编码',
  type: '类型',
  status: '状态',
  level: '级别',
  industry: '行业',
  source: '来源',
  price: '价格',
  amount: '金额',
  quantity: '数量',
  date: '日期',
  follow_time: '跟进时间',
  start_time: '开始时间',
  end_time: '结束时间',
  phone: '电话',
  email: '邮箱',
  address: '地址',
  user_id: '用户编号',
  to_user_id: '新负责人编号',
  owner_id: '负责人编号',
  dept_id: '部门编号',
  parent_id: '上级编号',
  customer_id: '客户编号',
  contact_id: '联系人编号',
  opportunity_id: '商机编号',
  contract_id: '合同编号',
  lead_id: '线索编号',
  product_id: '商品编号',
  sku_id: 'SKU 编号',
  warehouse_id: '仓库编号',
  pool_id: '公海池编号',
  category_id: '分类编号',
  file_ids: '附件编号',
  tag_ids: '标签编号',
}

/** 一条参数的人话行:key 翻译成中文 + 值直显(null/undefined 整行省略) */
function proposalArgRows(args: string): { label: string; value: string }[] {
  let obj: Record<string, unknown> | null = null
  try {
    const parsed = JSON.parse(args)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed as Record<string, unknown>
  } catch {
    /* 非 JSON:整体作为一行原文 */
  }
  if (!obj) return [{ label: '参数', value: args }]
  return Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => ({
      label: PROPOSAL_ARG_LABELS[k] || k,
      value: typeof v === 'object' ? JSON.stringify(v) : String(v),
    }))
}

/** 工具执行结果摘要:JSON 时提取 message 等可读字段,失败/非 JSON 截断原文 */
function summarizeToolResult(text: string): string {
  try {
    const obj = JSON.parse(text)
    if (obj && typeof obj === 'object') {
      const msg = (obj as Record<string, unknown>).message || (obj as Record<string, unknown>).msg
      if (msg) return String(msg)
    }
  } catch {
    /* 原文截断 */
  }
  return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

/**
 * 写操作提案确认卡:「AI 提案→人批准→执行→审计」的前端交互端。
 * 主标题用工具中文名(后端随提案下发 Description),参数逐行中文展示;
 * pending 态展示批准/拒绝按钮;批准走 execute 接口(后端按提案从库中取参执行,
 * 前端不回传参数),执行结果摘要追加进对话并自动续聊一轮。
 */
function ProposalCard({
  proposal,
  busy,
  onApprove,
  onReject,
}: {
  proposal: AiWriteProposal
  busy: boolean
  onApprove: (p: AiWriteProposal) => void
  onReject: (p: AiWriteProposal) => void
}) {
  const meta = PROPOSAL_STATUS_META[proposal.status] || PROPOSAL_STATUS_META.pending
  return (
    <div className="ai-float-proposal">
      <div className="ai-float-proposal-head">
        <FileProtectOutlined style={{ color: meta.color === 'default' ? undefined : '#1677ff' }} />
        <span className="ai-float-proposal-title">
          {proposal.description || `写操作提案 #${proposal.id}`}
        </span>
        <Tag style={{ marginInlineEnd: 0 }} color={meta.color}>
          {meta.label}
        </Tag>
      </div>
      <div className="ai-float-proposal-tool">
        {proposal.tool} · 提案 #{proposal.id}
      </div>
      <div className="ai-float-proposal-rows">
        {proposalArgRows(proposal.args).map((row, i) => (
          <div key={i} className="ai-float-proposal-row">
            <span className="ai-float-proposal-key">{row.label}</span>
            <span className="ai-float-proposal-value">{row.value}</span>
          </div>
        ))}
      </div>
      {proposal.status === 'pending' && (
        <div className="ai-float-proposal-actions">
          <Button
            size="small"
            type="primary"
            icon={<CheckCircleOutlined />}
            loading={busy}
            onClick={() => onApprove(proposal)}
          >
            批准执行
          </Button>
          <Button size="small" danger icon={<CloseCircleOutlined />} disabled={busy} onClick={() => onReject(proposal)}>
            拒绝
          </Button>
        </div>
      )}
    </div>
  )
}

/** 工具过程条:每条一行「🔧 {tool} · {ms}ms」,点击展开入参/结果摘要 */
function TraceBlock({ trace }: { trace: AiToolTrace[] }) {
  const [expanded, setExpanded] = useState<number | null>(null)
  return (
    <div className="ai-float-trace">
      {trace.map((t, i) => (
        <div key={i}>
          <div
            className="ai-float-trace-item"
            onClick={() => setExpanded(expanded === i ? null : i)}
          >
            <ToolOutlined /> {t.tool}
            {typeof t.ms === 'number' ? ` · ${t.ms}ms` : ''}
            {t.ok === false ? ' · 失败' : ''}
          </div>
          {expanded === i && (
            <div className="ai-float-trace-detail">
              {t.args_summary ? `入参:${t.args_summary}` : ''}
              {t.args_summary && t.result_summary ? '\n' : ''}
              {t.result_summary ? `结果:${t.result_summary}` : ''}
              {!t.args_summary && !t.result_summary ? '无入参/结果摘要' : ''}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export default function AiFloatChat() {
  const { token } = antdTheme.useToken()
  /** GET /api/ai/models 结果:null=未取到(球不渲染) */
  const [models, setModels] = useState<AiModelsStatus | null>(null)
  /** 当前选中模型(POST /api/ai/chat 的 model),undefined=后端默认档案;切换后下一轮生效 */
  const [selectedModel, setSelectedModel] = useState<string | undefined>(undefined)
  /** 知识库 RAG 注入开关(默认开);关闭后纯模型回答 */
  const [useKB, setUseKB] = useState(true)
  /** 联网搜索开关(默认关);依赖通义系模型 enable_search 服务端搜索,其他模型可能报错 */
  const [enableSearch, setEnableSearch] = useState(false)
  /** 思考模式开关(默认关);推理模型 reasoning_content,后端内部流式聚合 */
  const [think, setThink] = useState(false)
  /** 思考强度(low|medium|high),仅思考开启时可用 */
  const [thinkEffort, setThinkEffort] = useState<'low' | 'medium' | 'high'>('medium')
  const [open, setOpen] = useState(false)
  /** 收起动画播放中(200ms 后卸载面板) */
  const [closing, setClosing] = useState(false)
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  /** 正在批准/拒绝的提案 ID(卡片按钮 loading;一次只允许一个提案操作) */
  const [busyProposalId, setBusyProposalId] = useState<number | null>(null)
  /** 留资卡提交中 */
  const [leadSubmitting, setLeadSubmitting] = useState(false)
  /** 留资卡已提交成功(卡转感谢文案) */
  const [leadDone, setLeadDone] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef<number | null>(null)

  const loadModels = () => {
    aiGetModels()
      .then((d) => {
        setModels(d)
        // 默认选 is_default=1 的模型;此后端不下发时保持 undefined(走默认档案)
        const def = d.models?.find((m) => m.is_default)
        if (def) setSelectedModel((cur) => cur ?? def.model)
      })
      .catch(() => {})
  }

  // 挂载后空闲时请求一次能力开关:不占首屏关键路径(静默,失败不弹提示)
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 800))
    const handle = idle(() => loadModels())
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
      if (window.cancelIdleCallback) window.cancelIdleCallback(handle as number)
    }
  }, [])

  // 新消息后滚到底部
  useEffect(() => {
    if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [bubbles, sending, open, leadDone])

  // ── 演示访客自动弹球 + 留资 ──
  // 仅 demo 角色(公开演示访客)且本会话未弹过:页面停留 N 秒(aibot_config 下发,
  // 「渠道与话术」页可配)自动打开球,AI 主动开口留电话;正式员工账号不受打扰。
  const profile = useAuthStore((s) => s.profile)
  const isDemoVisitor = !!profile?.roles?.some((r) => r.code === 'demo')
  const greetTextRef = useRef('')

  /** 自动弹开:注入话术气泡(带留资卡)并打开面板;每会话只发生一次 */
  const autoOpenLead = () => {
    if (sessionStorage.getItem('ai_float_autoopen')) return
    sessionStorage.setItem('ai_float_autoopen', '1')
    if (leadDone) return
    setClosing(false)
    setOpen(true)
    if (!bubbles.length) {
      setBubbles([
        { role: 'assistant', content: greetTextRef.current, leadCard: true },
      ])
    } else {
      setBubbles((prev) => [...prev, { role: 'assistant', content: greetTextRef.current, leadCard: true }])
    }
  }

  useEffect(() => {
    if (!isDemoVisitor || !models?.enabled) return
    if (sessionStorage.getItem('ai_float_autoopen')) return
    let timer: number | null = null
    // 拉挂件公开配置(免鉴权):开关/秒数/admin 话术;失败按默认 30s
    fetch('/prod-api/aibot/public/widget-config')
      .then((r) => r.json())
      .then((d) => {
        const cfg = (d && d.data) || {}
        if (cfg.autoopen_enabled === false) return
        greetTextRef.current = cfg.greet_admin || '您已经看了有一会儿啦 😊 演示数据每天会重置。方便留个电话吗?我安排顾问帮您把这套系统落到您的正式业务上~'
        const seconds = Math.max(3, Number(cfg.autoopen_seconds) || 30)
        timer = window.setTimeout(autoOpenLead, seconds * 1000)
      })
      .catch(() => {
        timer = window.setTimeout(autoOpenLead, 30000)
      })
    return () => {
      if (timer) window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoVisitor, models?.enabled])

  /** 留资卡提交 */
  const submitLead = async (phone: string, name: string) => {
    if (leadSubmitting) return
    setLeadSubmitting(true)
    try {
      await aiSubmitLead({ phone, name: name || undefined })
      message.success('已收到,顾问会尽快联系您')
      setLeadDone(true)
    } catch (err) {
      const msg = err instanceof Error ? err.message : '提交失败,请稍后重试'
      message.error(msg)
    } finally {
      setLeadSubmitting(false)
    }
  }

  const openPanel = () => {
    setClosing(false)
    setOpen(true)
    // models 挂载时已取;仅当未取到(挂载请求失败)时补拉一次
    if (!models) loadModels()
  }

  const closePanel = () => {
    if (!open || closing) return
    setClosing(true)
    // 与收起动画时长一致,播放完再卸载
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, 200)
  }

  const togglePanel = () => (open ? closePanel() : openPanel())

  /** 核心发送:history 已含最新 user 消息,末位占位气泡由调用方先行置入 */
  const runChat = async (history: AiChatMessage[]) => {
    setSending(true)
    const startedAt = Date.now()
    try {
      const { reply, sources, tool_trace, reasoning, proposals } = await aiChat(
        history,
        selectedModel,
        { use_kb: useKB, enable_search: enableSearch, think, think_effort: think ? thinkEffort : undefined },
      )
      // 末位气泡固定是 sending 占位,替换之;elapsed=本地计时展示"工作时间"
      setBubbles((prev) => [
        ...prev.slice(0, -1),
        {
          role: 'assistant',
          content: reply,
          sources,
          tool_trace,
          reasoning,
          proposals,
          elapsed_ms: Date.now() - startedAt,
        },
      ])
    } catch (err) {
      // aiChat 为静默调用,此处显式 message.error + 气泡内错误占位
      const msg = err instanceof Error ? err.message : '请求失败,请稍后重试'
      message.error(msg)
      setBubbles((prev) => [...prev.slice(0, -1), { role: 'assistant', content: msg, error: true }])
    } finally {
      setSending(false)
    }
  }

  const send = async () => {
    const text = input.trim()
    // 提案批准/拒绝进行中不允许发消息(执行结果正在追加进对话,防气泡竞态)
    if (!text || sending || busyProposalId !== null) return
    // 错误气泡不进入上下文,避免把失败提示当历史发给模型
    const history: AiChatMessage[] = [
      ...bubbles.filter((b) => !b.error).map(({ role, content }) => ({ role, content })),
      { role: 'user', content: text },
    ]
    setBubbles([...history.map((h) => ({ ...h })), { role: 'assistant', content: '', sending: true }])
    setInput('')
    await runChat(history)
  }

  /** 把某气泡内指定提案流转到新状态(返回更新后的气泡列表) */
  const mapProposalStatus = (prev: Bubble[], proposalId: number, status: AiWriteProposal['status']): Bubble[] =>
    prev.map((b) =>
      b.proposals?.some((p) => p.id === proposalId)
        ? { ...b, proposals: b.proposals!.map((p) => (p.id === proposalId ? { ...p, status } : p)) }
        : b,
    )

  /** 批准并执行提案:结果追加为 user 消息 + 自动续聊一轮,让 AI 汇报执行结果 */
  const approveProposal = async (proposal: AiWriteProposal) => {
    if (sending) return
    setBusyProposalId(proposal.id)
    try {
      const result = await aiProposalExecute(proposal.id)
      message.success(`提案 #${proposal.id} 已执行`)
      // 卡片流转为已执行;执行结果摘要以 user 消息进入对话历史,自动续聊让 AI 总结
      const opName = proposal.description || proposal.tool
      const history: Bubble[] = [
        ...mapProposalStatus(bubbles.filter((b) => !b.error), proposal.id, 'executed'),
        { role: 'user', content: `[${opName}已批准并执行成功] ${summarizeToolResult(result)}` },
      ]
      setBubbles([...history, { role: 'assistant', content: '', sending: true }])
      await runChat(history.map(({ role, content }) => ({ role, content })))
    } catch (err) {
      const msg = err instanceof Error ? err.message : '执行失败,请稍后重试'
      message.error(msg)
      setBubbles((prev) => mapProposalStatus(prev, proposal.id, 'failed'))
    } finally {
      setBusyProposalId(null)
    }
  }

  /** 拒绝提案:仅流转卡片状态,不追加对话消息(AI 无需响应拒绝) */
  const rejectProposal = async (proposal: AiWriteProposal) => {
    if (sending) return
    setBusyProposalId(proposal.id)
    try {
      await aiProposalReject(proposal.id)
      message.success(`提案 #${proposal.id} 已拒绝`)
      setBubbles((prev) => mapProposalStatus(prev, proposal.id, 'rejected'))
    } catch (err) {
      const msg = err instanceof Error ? err.message : '操作失败,请稍后重试'
      message.error(msg)
    } finally {
      setBusyProposalId(null)
    }
  }

  const clear = () => {
    setBubbles([])
    setInput('')
  }

  // AI 关闭时不渲染(接口不可用同样视为关闭,避免旧后端 404 静默失败)
  if (!models || !models.enabled) return null

  const currentModelName = models.models?.find((m) => m.model === selectedModel)?.name

  const renderBubble = (b: Bubble, i: number) => {
    const isUser = b.role === 'user'
    return (
      <div
        key={i}
        className={`ai-float-msg ${isUser ? 'user' : `ai${b.error ? ' error' : ''}`}`}
      >
        {!isUser && (
          <RobotOutlined
            style={{ color: token.colorPrimary, marginRight: 8, marginTop: 8, flexShrink: 0 }}
          />
        )}
        <div>
          {/* 工具调用过程条:在 AI 气泡上方逐条展示 */}
          {!isUser && !b.sending && b.tool_trace && b.tool_trace.length > 0 && (
            <TraceBlock trace={b.tool_trace} />
          )}
          {/* 写操作提案确认卡:在工具过程条与正文之间展示(待批准态可交互) */}
          {!isUser && !b.sending && b.proposals && b.proposals.length > 0 && (
            <div className="ai-float-proposals">
              {b.proposals.map((p) => (
                <ProposalCard
                  key={p.id}
                  proposal={p}
                  busy={busyProposalId === p.id}
                  onApprove={approveProposal}
                  onReject={rejectProposal}
                />
              ))}
            </div>
          )}
          {/* 自动弹开话术气泡携带的留资卡(演示访客) */}
          {!isUser && !b.sending && b.leadCard && (
            <div className="ai-float-proposals">
              {leadDone ? (
                <div className="ai-float-leadform-done">✅ 已收到,顾问会尽快联系您。您也可以继续问我别的~</div>
              ) : (
                <LeadFormCard submitting={leadSubmitting} onSubmit={submitLead} />
              )}
            </div>
          )}
          {/* 思考过程折叠块(think=true 时展示) */}
          {!isUser && !b.sending && b.reasoning && (
            <details className="ai-float-thinking">
              <summary>思考过程</summary>
              <div className="ai-float-thinking-body">{b.reasoning}</div>
            </details>
          )}
          <div className="ai-float-bubble">
            {b.sending ? (
              <span className="ai-float-dots">
                <i />
                <i />
                <i />
              </span>
            ) : isUser ? (
              b.content
            ) : (
              parseChartBlocks(b.content).map((part, pi) =>
                part.kind === 'chart' ? (
                  <AiChartBlock key={pi} spec={part.spec} />
                ) : (
                  // AI 回复为 markdown(表格/加粗/列表由工具结果汇总生成),与 AI 场景页同款渲染
                  <div key={pi} className="ai-float-md">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={resourceUrlTransform}>
                      {part.text}
                    </ReactMarkdown>
                  </div>
                ),
              )
            )}
            {!isUser && !b.sending && b.elapsed_ms != null && (
              <div className="ai-float-elapsed">耗时 {(b.elapsed_ms / 1000).toFixed(1)}s</div>
            )}
            {!isUser && !b.sending && b.sources && b.sources.length > 0 && (
              <div className="ai-float-sources">来源:{b.sources.join(' / ')}</div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      {open && (
        <div className={`ai-float-panel${closing ? ' closing' : ' open'}`}>
          {/* 头部:标题+当前模型 | 模型切换/清空/收起 */}
          <div className="ai-float-header">
            <RobotOutlined style={{ color: token.colorPrimary }} />
            <span className="ai-float-title">AI 助手</span>
            <Tag style={{ marginInlineEnd: 0 }} color="blue">
              {currentModelName || '默认模型'}
            </Tag>
            <div style={{ flex: 1 }} />
            <Select
              size="small"
              style={{ width: 120 }}
              placeholder="默认模型"
              value={selectedModel}
              onChange={(v) => setSelectedModel(v)}
              options={(models.models ?? []).map((m) => ({ value: m.model, label: m.name }))}
              getPopupContainer={(node) => node.parentElement || document.body}
            />
            <Popconfirm title="确定清空当前对话?" onConfirm={clear} disabled={bubbles.length === 0}>
              <Tooltip title="清空会话">
                <Button size="small" type="text" icon={<ClearOutlined />} disabled={bubbles.length === 0} />
              </Tooltip>
            </Popconfirm>
            <Tooltip title="收起">
              <Button size="small" type="text" icon={<CloseOutlined />} onClick={closePanel} />
            </Tooltip>
          </div>

          {/* 设置行:知识库 RAG / 联网搜索 开关 */}
          <div className="ai-float-settings">
            <Tooltip title="开启后回答会参考知识库文档(来源标注在气泡底部);关闭则纯模型回答">
              <span className="ai-float-setting">
                <Switch size="small" checked={useKB} onChange={setUseKB} />
                知识库
              </span>
            </Tooltip>
            <Tooltip title="联网搜索依赖通义系模型的服务端搜索能力(enable_search);其他模型开启后可能报错">
              <span className="ai-float-setting">
                <Switch size="small" checked={enableSearch} onChange={setEnableSearch} />
                联网
              </span>
            </Tooltip>
            <Tooltip title="思考模式:推理模型先思考再回答(返回 reasoning_content);仅支持的模型生效,开启后响应变慢">
              <span className="ai-float-setting">
                <Switch size="small" checked={think} onChange={setThink} />
                思考
              </span>
            </Tooltip>
            {think && (
              <Select
                size="small"
                style={{ width: 76 }}
                value={thinkEffort}
                onChange={(v) => setThinkEffort(v)}
                getPopupContainer={(node) => node.parentElement || document.body}
                options={[
                  { value: 'low', label: '低' },
                  { value: 'medium', label: '中' },
                  { value: 'high', label: '高' },
                ]}
              />
            )}
          </div>

          {/* 消息区 */}
          <div ref={listRef} className="ai-float-messages">
            {bubbles.length === 0 && (
              <div className="ai-float-empty">
                <RobotOutlined style={{ fontSize: 32, display: 'block', marginBottom: 8 }} />
                你好,我是行简 AI 助手,有什么可以帮你?
                <div style={{ fontSize: 12, marginTop: 8 }}>
                  可以直接问我业务数据,比如「现在有多少个客户」「本月回款多少」,我会调用系统工具查询后作答。
                </div>
              </div>
            )}
            {bubbles.map(renderBubble)}
          </div>

          {/* 输入区 */}
          <div className="ai-float-input">
            {/* 不用 Space.Compact:antd 5 的 Compact 不支持 TextArea,会丢 width:100% 让输入框塌陷 */}
            <div className="ai-float-input-row">
              <Input.TextArea
                placeholder="输入消息,Enter 发送,Shift+Enter 换行"
                autoSize={{ minRows: 1, maxRows: 4 }}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPressEnter={(e) => {
                  if (!e.shiftKey) {
                    e.preventDefault()
                    send()
                  }
                }}
                disabled={sending || busyProposalId !== null}
              />
              <Button
                type="primary"
                icon={<SendOutlined />}
                loading={sending}
                onClick={send}
                disabled={!input.trim() || busyProposalId !== null}
                style={{ flexShrink: 0, alignSelf: 'flex-end' }}
              />
            </div>
          </div>
        </div>
      )}
      <button
        type="button"
        className="ai-float-ball"
        style={{ background: token.colorPrimary }}
        aria-label="AI 助手"
        onClick={togglePanel}
      >
        <RobotOutlined style={{ fontSize: 24 }} />
      </button>
    </>
  )
}
