import request from '../utils/request'
import type {
  AiCustomerInsightPayload,
  AiFollowupDraftPayload,
  AiFollowupDraftResult,
  AiFollowupExtractPayload,
  AiFollowupExtractResult,
  AiRuleOptimizePayload,
  AiFollowupTemplate,
  AiScenario,
  AiSceneResult,
  AiModelsStatus,
  AiToolTrace,
  AiWriteProposal,
} from '../types/ai'

// AI 助手对话页服务(P26):走后端统一 LLM 网关 /api/ai/chat,仅 JWT 鉴权,
// 成本由 sys_config ai.chat_enabled 开关控制(关闭时后端返回 code≠0,由页面气泡内呈现)。

export interface AiChatMessage {
  role: 'user' | 'assistant'
  content: string
}

/** 一次对话的响应:助手回复 + 命中的知识库文档标题(sources 空则未召回)+ 工具调用过程(P34) */
export interface AiChatResult {
  reply: string
  sources?: string[]
  tool_trace?: AiToolTrace[]
  /** 思考过程文本(think=true 且模型支持时返回) */
  reasoning?: string
  /** 本轮生成的写操作提案(悬浮球渲染确认卡,批准/拒绝后走提案接口) */
  proposals?: AiWriteProposal[]
}

/** 对话超时:模型生成耗时明显长于普通接口,默认 15s 不够,与 AI 场景同标准放宽 */
const AI_CHAT_TIMEOUT = 120000

/**
 * 发送一次对话,返回助手回复、知识库来源与工具调用过程。
 * model 为悬浮球(P34)/对话页选择的模型标识(POST body.model),不传走后端默认档案。
 * 静默模式:业务错误(开关关闭/模型未配置等)由调用方 catch 呈现
 * (P26 对话页仅在气泡内呈现;P34 悬浮球自行追加 message.error)。
 */
export const aiChat = (
  messages: AiChatMessage[],
  model?: string,
  opts?: { use_kb?: boolean; enable_search?: boolean; think?: boolean; think_effort?: string },
): Promise<AiChatResult> =>
  request.post<unknown, AiChatResult>(
    '/api/ai/chat',
    {
      messages,
      ...(model ? { model } : {}),
      ...(opts?.use_kb === false ? { use_kb: false } : {}),
      ...(opts?.enable_search ? { enable_search: true } : {}),
      ...(opts?.think ? { think: true, ...(opts.think_effort ? { think_effort: opts.think_effort } : {}) } : {}),
    },
    { silent: true, timeout: AI_CHAT_TIMEOUT },
  )

/** AI 能力状态与模型列表(GET /api/ai/models,P34 悬浮球)。静默调用:后端未上线该接口时球不渲染且不弹错 */
export const aiGetModels = (): Promise<AiModelsStatus> =>
  request.get<unknown, AiModelsStatus>('/api/ai/models', { silent: true })

// AI 场景(P30):POST /api/ai/agents/:scenario/run。经营洞察/审批摘要/日报无 body,
// 场景只分析当前登录人自己的数据;入口内嵌在各业务页面(工作台/审批待办/工作日志),无独立场景页。
// 模型生成耗时明显长于普通接口,单独放宽超时(默认 15s 不够)。

/** AI 场景请求超时(毫秒) */
const AI_SCENE_TIMEOUT = 120000

/**
 * 运行一次 AI 场景,返回 markdown 结果;没有可分析的数据时 empty=true、output 是一句说明。
 * 开关关闭/模型未配置等业务错误(code≠0)由调用方 catch 后在入口内呈现(silent,不弹全局提示)。
 */
export const runAiScene = (scenario: AiScenario, payload?: Record<string, unknown>): Promise<AiSceneResult> =>
  request.post<unknown, AiSceneResult>(`/api/ai/agents/${scenario}/run`, payload, {
    silent: true,
    timeout: AI_SCENE_TIMEOUT,
  })

/** 跟进草稿模板目录(GET /api/ai/agents/followup-draft/templates) */
export const listAiFollowupTemplates = (): Promise<AiFollowupTemplate[]> =>
  request.get<unknown, AiFollowupTemplate[]>('/api/ai/agents/followup-draft/templates', { silent: true })

/**
 * 生成跟进草稿:只产出文本,由销售本人修改后再提交跟进记录。
 * 权限不足/开关关闭/限流等业务错误由调用方 catch 后在弹窗内呈现。
 */
export const runAiFollowupDraft = (payload: AiFollowupDraftPayload): Promise<AiFollowupDraftResult> =>
  request.post<unknown, AiFollowupDraftResult>('/api/ai/agents/followup-draft/run', payload, {
    silent: true,
    timeout: AI_SCENE_TIMEOUT,
  })

/**
 * 跟进结构化:从粘贴的沟通原文提取信号与跟进文本草稿,人确认后回填表单。
 * 权限不足/开关关闭/限流/格式异常等业务错误由调用方 catch 后在弹窗内呈现。
 */
export const runAiFollowupExtract = (payload: AiFollowupExtractPayload): Promise<AiFollowupExtractResult> =>
  request.post<unknown, AiFollowupExtractResult>('/api/ai/agents/followup-extract/run', payload, {
    silent: true,
    timeout: AI_SCENE_TIMEOUT,
  })

/** 审批规则优化入参 */
/**
 * AI 审批规则优化:把随手写的规则改写为决策模型可执行的规范二值规则。
 * 结果由用户确认后回填规则输入框。
 */
export const runAiRuleOptimize = (payload: AiRuleOptimizePayload): Promise<{ output: string }> =>
  request.post<unknown, { output: string }>('/api/ai/agents/rule-optimize/run', payload, {
    silent: true,
    timeout: AI_SCENE_TIMEOUT,
  })

/** 客户 AI 画像:拉全部跟进+商机生成四段画像;empty=true 表示无可分析数据 */
export const runAiCustomerInsight = (payload: AiCustomerInsightPayload): Promise<AiSceneResult> =>
  request.post<unknown, AiSceneResult>('/api/ai/agents/customer-insight/run', payload, {
    silent: true,
    timeout: AI_SCENE_TIMEOUT,
  })

/** 提案接口超时(执行走完整 MCP 直调链路,与对话同标准放宽) */
const AI_PROPOSAL_TIMEOUT = 60000

/**
 * 执行一条已批准的写操作提案(POST /api/ai/proposals/:id/execute)。
 * 返回工具执行结果文本(供前端追加进对话并自动续聊)。
 * 提案已处理/过期/无权限等业务错误由调用方 catch 呈现。
 */
export const aiProposalExecute = (id: number): Promise<string> =>
  request.post<unknown, string>(`/api/ai/proposals/${id}/execute`, undefined, {
    silent: true,
    timeout: AI_PROPOSAL_TIMEOUT,
  })

/** 拒绝一条待批准的写操作提案(POST /api/ai/proposals/:id/reject) */
export const aiProposalReject = (id: number): Promise<null> =>
  request.post<unknown, null>(`/api/ai/proposals/${id}/reject`, undefined, { silent: true })

/**
 * AI 球留资提交(POST /api/ai/lead,登录态):演示访客在悬浮球留资卡提交手机号,
 * 后端建线索入公海 + 企微通知超管(标题命中演示环境留资豁免名单)。
 * 重复手机号/频控等业务错误由调用方 catch 呈现。
 */
export const aiSubmitLead = (payload: { phone: string; name?: string; message?: string }): Promise<string> =>
  request.post<unknown, string>('/api/ai/lead', payload, { silent: true })
