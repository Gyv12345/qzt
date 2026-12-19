import type { Node, Edge } from '@xyflow/react'
import dagre from 'dagre'
import i18n from '../../../i18n'

// ── 节点类型样式 ──
export const NODE_STYLE: Record<string, { bg: string; color: string; labelKey: string }> = {
  START: { bg: '#52c41a', color: '#fff', labelKey: 'shared.nodeType.start' },
  APPROVER: { bg: '#1890ff', color: '#fff', labelKey: 'shared.nodeType.approver' },
  CONDITION: { bg: '#faad14', color: '#fff', labelKey: 'shared.nodeType.condition' },
  DEFAULT: { bg: '#8c8c8c', color: '#fff', labelKey: 'shared.nodeType.default' },
  AI_APPROVER: { bg: '#722ed1', color: '#fff', labelKey: 'shared.nodeType.aiApprover' },
  END: { bg: '#ff4d4f', color: '#fff', labelKey: 'shared.nodeType.end' },
}

/** 节点 data 类型 */
export interface ApprovalNodeData {
  name: string
  nodeType: string
  executeTiming?: string
  approverConfig?: Record<string, unknown>
  conditionConfig?: string
  aiConfig?: string
  [key: string]: unknown
}

// ── dagre 自动布局(竖版:开始在上、结束在下,主流程自上而下,条件分支从左到右) ──
export function layoutNodes(nodes: Node[], edges: Edge[], direction = 'TB'): Node[] {
  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  // ranksep=层级间垂直间距;nodesep=同层节点水平间距(条件分支的横向展开)
  g.setGraph({ rankdir: direction, nodesep: 70, ranksep: 90 })
  nodes.forEach((n) => {
    g.setNode(n.id, { width: 140, height: 50 })
  })
  edges.forEach((e) => {
    g.setEdge(e.source, e.target)
  })
  dagre.layout(g)
  return nodes.map((n) => {
    const pos = g.node(n.id)
    return { ...n, position: { x: pos.x - 70, y: pos.y - 25 } }
  })
}

// ── 辅助:生成节点 number ──
let nodeSeq = 0
export function genNumber(prefix: string): string {
  nodeSeq++
  return `${prefix}_${Date.now()}_${nodeSeq}`
}

// ── 保存前图形校验(与后端 ValidateDesignGraph 同规则) ──
// 规则:恰好 1 个开始/≥1 个结束;结束无出边;条件节点必须配满规则且恰好 1 条出边;
// 分叉(出边≥2)必须由条件节点驱动,非条件目标至多 1 条(兜底分支)。
export function validateDesignGraph(nodes: Node[], edges: Edge[]): string | null {
  if (nodes.length === 0) return i18n.t('flow.validate.empty', { ns: 'approval' })
  const starts = nodes.filter((n) => (n.data as ApprovalNodeData).nodeType === 'START')
  if (starts.length !== 1) return i18n.t('flow.validate.startCount', { ns: 'approval', num: starts.length })
  if (!nodes.some((n) => (n.data as ApprovalNodeData).nodeType === 'END')) return i18n.t('flow.validate.missingEnd', { ns: 'approval' })

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const outs = new Map<string, Edge[]>()
  for (const e of edges) {
    if (!byId.has(e.source)) return i18n.t('flow.validate.edgeBadRef', { ns: 'approval', id: e.source })
    if (!byId.has(e.target)) return i18n.t('flow.validate.edgeBadRef', { ns: 'approval', id: e.target })
    const list = outs.get(e.source) ?? []
    list.push(e)
    outs.set(e.source, list)
  }

  for (const n of nodes) {
    const d = n.data as ApprovalNodeData
    const nodeOuts = outs.get(n.id) ?? []

    if (d.nodeType === 'END' && nodeOuts.length > 0) return i18n.t('flow.validate.endHasOut', { ns: 'approval', name: d.name })

    if (d.nodeType === 'CONDITION') {
      if (nodeOuts.length !== 1)
        return i18n.t('flow.validate.condOutCount', { ns: 'approval', name: d.name, num: nodeOuts.length })
      let rules: { field?: string; op?: string; value?: string }[] = []
      try {
        const cfg = d.conditionConfig ? JSON.parse(d.conditionConfig) : null
        rules = cfg?.conditions ?? []
      } catch {
        return i18n.t('flow.validate.condCfgBroken', { ns: 'approval', name: d.name })
      }
      if (rules.length === 0) return i18n.t('flow.validate.condNoRules', { ns: 'approval', name: d.name })
      for (let i = 0; i < rules.length; i++) {
        const r = rules[i]
        if (!r.field) return i18n.t('flow.validate.condRuleNoField', { ns: 'approval', name: d.name, index: i + 1 })
        if (!r.op) return i18n.t('flow.validate.condRuleNoOp', { ns: 'approval', name: d.name, index: i + 1 })
        if (r.value === undefined || r.value === null || String(r.value).trim() === '')
          return i18n.t('flow.validate.condRuleNoValue', { ns: 'approval', name: d.name, index: i + 1 })
      }
    }

    // AI 审批节点:出边恰好 1 条 + 审批规则必填(与后端 validateAINodeRules 同规则)
    if (d.nodeType === 'AI_APPROVER') {
      if (nodeOuts.length !== 1)
        return i18n.t('flow.validate.aiOutCount', { ns: 'approval', name: d.name, num: nodeOuts.length })
      let rules = ''
      try {
        const cfg = d.aiConfig ? JSON.parse(d.aiConfig) : null
        rules = String(cfg?.rules ?? '')
      } catch {
        return i18n.t('flow.validate.aiCfgBroken', { ns: 'approval', name: d.name })
      }
      if (!rules.trim()) return i18n.t('flow.validate.aiNoRules', { ns: 'approval', name: d.name })
    }

    if (nodeOuts.length >= 2 && d.nodeType !== 'CONDITION') {
      let condTargets = 0
      let plainTargets = 0
      for (const e of nodeOuts) {
        if ((byId.get(e.target)?.data as ApprovalNodeData)?.nodeType === 'CONDITION') condTargets++
        else plainTargets++
      }
      if (condTargets === 0)
        return i18n.t('flow.validate.forkNoCondition', { ns: 'approval', name: d.name, num: nodeOuts.length })
      if (plainTargets > 1)
        return i18n.t('flow.validate.forkTooManyPlain', { ns: 'approval', name: d.name, num: plainTargets })
    }
  }
  return null
}
