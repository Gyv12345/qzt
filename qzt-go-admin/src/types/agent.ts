/** P-A1 Agent 统一注册层类型(与后端 swagger 一致) */

/** AI 场景注册 */
export interface AiAgent {
  id: number
  scenario: string
  name: string
  description: string
  system_prompt: string
  /** 挂载技能 ID 列表(逗号分隔) */
  skill_ids: string | null
  model: string | null
  temperature: number | null
  max_tokens: number | null
  feature: string
  rate_limit: number
  tools_enabled: number
  enabled: number
  /** native=统一运行时 / legacy=存量登记待迁移 */
  runtime: 'native' | 'legacy'
  builtin: number
  sort: number
  remark: string
  created_at: string
  updated_at: string
}

/** 新建/修改场景 payload(修改时全部可选) */
export interface AiAgentPayload {
  scenario: string
  name: string
  description?: string
  system_prompt: string
  skill_ids?: string
  model?: string | null
  temperature?: number | null
  max_tokens?: number | null
  feature: string
  rate_limit?: number
  enabled?: number
  runtime?: string
  remark?: string
}

/** AI 技能(可复用提示词段) */
export interface AiSkill {
  id: number
  name: string
  content: string
  description: string
  enabled: number
  sort: number
  created_at: string
  updated_at: string
}

export interface AiSkillPayload {
  name: string
  content: string
  description?: string
  sort?: number
  enabled?: number
}

/** 场景试运行结果 */
export interface AiAgentRunResult {
  scenario: string
  output: string
  model: string
  total_tokens: number
}
