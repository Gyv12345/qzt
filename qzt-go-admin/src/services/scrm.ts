// services/scrm.ts SCRM(企微客户同步)接口。
// request 已自动解包 {code,msg,data};CRM 类分页信封为 {list,total}。

import request from '../utils/request'
import type { ScrmCallRecord, ScrmExternalContact, ScrmSyncResult } from '../types/scrm'

export interface ScrmExternalQuery {
  page?: number
  page_size?: number
  /** 绑定状态:0未绑定 1自动 2手动;不传=全部 */
  bind_status?: number
  /** 关键词(企微昵称/备注/备注企业/手机号) */
  keyword?: string
  /** 按关联 CRM 客户过滤(客户详情页「已加企微」标记用) */
  customer_id?: number
}

/** 企微外部联系人分页。 */
export const listExternalContacts = (params?: ScrmExternalQuery) =>
  request.get<unknown, { list: ScrmExternalContact[]; total: number }>('/scrm/external-contacts', { params })

/** 手动触发全量同步。 */
export const syncExternalContacts = () =>
  request.post<unknown, ScrmSyncResult>('/scrm/external-contacts/sync')

/** 手动绑定到 CRM 客户(+可选联系人)。 */
export const bindExternalContact = (id: number, customerId: number, contactId?: number) =>
  request.post(`/scrm/external-contacts/${id}/bind`, { customer_id: customerId, contact_id: contactId })

/** 解绑。 */
export const unbindExternalContact = (id: number) =>
  request.post(`/scrm/external-contacts/${id}/unbind`)

/** 删除镜像行(软删+标记不再同步,后续同步不复活)。 */
export const deleteExternalContact = (id: number) =>
  request.post(`/scrm/external-contacts/${id}/delete`)

// ── 云外呼回拨 ──

/** 发起回拨请求。 */
export interface DialCallRequest {
  customer_id: number
  contact_id?: number
  customer_phone: string
  /** 缺省取发起人手机号 */
  sales_phone?: string
}

/** 发起回拨(返回通话记录)。 */
export const dialCall = (req: DialCallRequest) => request.post<unknown, ScrmCallRecord>('/scrm/calls/dial', req)

/** 通话清单。 */
export const listCalls = (params?: { page?: number; page_size?: number; customer_id?: number; status?: number }) =>
  request.get<unknown, { list: ScrmCallRecord[]; total: number }>('/scrm/calls', { params })

/** 模拟通话完成(mock 供应商)。 */
export const mockFinishCall = (id: number) => request.post<unknown, ScrmCallRecord>(`/scrm/calls/${id}/mock-finish`)
