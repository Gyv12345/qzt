import request from '../utils/request'

/** AI 助手(aibot)移动端接口:访客列表与对话详情。 */

export interface PageResult<T> {
  list: T[]
  total: number
}

export interface AibotVisitor {
  id: number
  name?: string
  company?: string
  contact?: string
  intent?: string
  intent_reason?: string
  created_at?: string
}

export interface AibotMessage {
  id: number
  role: string
  content: string
  created_at: string
}

export interface AibotVisitorDetail {
  visitor: AibotVisitor
  messages: AibotMessage[]
  takeover?: boolean
}

export const listVisitors = (params: { page: number; page_size: number }) =>
  request.get<unknown, PageResult<AibotVisitor>>('/aibot/visitors', { params })

export const getVisitor = (id: number) =>
  request.get<unknown, AibotVisitorDetail>(`/aibot/visitors/${id}`)
