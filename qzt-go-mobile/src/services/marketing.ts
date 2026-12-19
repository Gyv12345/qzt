import request from '../utils/request'

/** AI 营销(GEO)移动端接口:GEO 监测状态、选题审批、稿件推送。 */

export interface PageResult<T> {
  list: T[]
  total: number
}

export interface GeoPlatform {
  id: number
  name: string
  enabled: number
  api_key_set?: boolean
}

export interface GeoPrompt {
  id: number
  question: string
  enabled: number
}

export interface GeoTopic {
  id: number
  question: string
  status: string
  origin: string
  reason?: string
  created_at: string
}

export interface GeoSource {
  id: number
  digest?: string
  status?: string
  qc_result?: string
  created_at: string
}

const page = { page: 1, page_size: 100 }

export const listPlatforms = () =>
  request.get<unknown, PageResult<GeoPlatform>>('/geo/platforms', { params: page })

export const listPrompts = () =>
  request.get<unknown, PageResult<GeoPrompt>>('/geo/prompts', { params: page })

export const listTopics = (params: { page: number; page_size: number; status?: string }) =>
  request.get<unknown, PageResult<GeoTopic>>('/geo/topics', { params })

export const reviewTopic = (id: number, approve: boolean) =>
  request.post(`/geo/topics/${id}/review`, { approve })

export const listSources = (params: { page: number; page_size: number; status?: string }) =>
  request.get<unknown, PageResult<GeoSource>>('/geo/sources', { params })

export const qcSource = (id: number) =>
  request.post<unknown, { qc_status: string; message?: string }>(`/geo/sources/${id}/qc`)

export const pushSource = (id: number) => request.post<unknown, GeoSource>(`/geo/sources/${id}/push`)
