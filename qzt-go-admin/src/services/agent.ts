import request from '../utils/request'
import type { AiAgent, AiAgentPayload, AiAgentRunResult, AiSkill, AiSkillPayload } from '../types/agent'

// P-A1 Agent 统一注册层服务:场景/技能 CRUD + 试运行(/agent 前缀,仅超管可达)。
// request 拦截器自动解包信封,泛型第二参即 body.data。

/** 试运行走 LLM 生成,超时与 AI 场景同标准放宽 */
const AGENT_RUN_TIMEOUT = 120000

/** 场景列表 */
export const listAgents = (keyword?: string, enabled?: string): Promise<AiAgent[]> =>
  request.get<unknown, AiAgent[]>('/agent/agents', { params: { keyword, enabled } })

/** 新建场景 */
export const createAgent = (payload: AiAgentPayload): Promise<AiAgent> =>
  request.post<unknown, AiAgent>('/agent/agents', payload)

/** 修改场景 */
export const updateAgent = (id: number, payload: Partial<AiAgentPayload>): Promise<AiAgent> =>
  request.put<unknown, AiAgent>(`/agent/agents/${id}`, payload)

/** 删除场景(builtin 拒删) */
export const deleteAgent = (id: number): Promise<void> =>
  request.delete<unknown, void>(`/agent/agents/${id}`)

/** 技能列表 */
export const listSkills = (keyword?: string): Promise<AiSkill[]> =>
  request.get<unknown, AiSkill[]>('/agent/skills', { params: { keyword } })

/** 新建技能 */
export const createSkill = (payload: AiSkillPayload): Promise<AiSkill> =>
  request.post<unknown, AiSkill>('/agent/skills', payload)

/** 修改技能 */
export const updateSkill = (id: number, payload: Partial<AiSkillPayload>): Promise<AiSkill> =>
  request.put<unknown, AiSkill>(`/agent/skills/${id}`, payload)

/** 删除技能(仍被场景挂载时后端拒绝) */
export const deleteSkill = (id: number): Promise<void> =>
  request.delete<unknown, void>(`/agent/skills/${id}`)

/** 场景试运行(限次由场景 rate_limit 控制) */
export const runAgent = (
  scenario: string,
  content: string,
  vars?: Record<string, string>,
): Promise<AiAgentRunResult> =>
  request.post<unknown, AiAgentRunResult>('/agent/run', { scenario, content, vars }, { timeout: AGENT_RUN_TIMEOUT })
