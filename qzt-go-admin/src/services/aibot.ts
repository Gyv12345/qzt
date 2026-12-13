import request from '../utils/request'
import type {
  AibotVisitor,
  AibotVisitorDetail,
  AibotConnector,
  AibotConnectorPayload,
  AibotUnknownItem,
  AibotClusterResult,
  AibotRetrievalHit,
} from '../types/aibot'

/** 分页结构(list+total,与各模块一致) */
export interface PageResult<T> {
  list: T[]
  total: number
}

// ---------- 访客与对话 ----------

export interface VisitorQuery extends PageParamsLike {
  channel?: string
  intent?: string
  keyword?: string
}

/** 分页参数(后端 page/page_size) */
interface PageParamsLike {
  page?: number
  page_size?: number
}

export const listAibotVisitors = (params?: VisitorQuery) =>
  request.get<unknown, PageResult<AibotVisitor>>('/aibot/visitors', { params })

export const getAibotVisitor = (id: number) =>
  request.get<unknown, AibotVisitorDetail>(`/aibot/visitors/${id}`)

// ---------- 话术与开关配置(config 为键值对,已知键见页面) ----------

export const getAibotConfig = () => request.get<unknown, Record<string, string>>('/aibot/config')

export const saveAibotConfig = (data: Record<string, string>) => request.post('/aibot/config', data)

// ---------- 连接器(渠道接入实例,同类型可多实例) ----------

/** 连接器列表(type 空串/不传=全部) */
export const listAibotConnectors = (type?: string) =>
  request.get<unknown, AibotConnector[]>('/aibot/connectors', { params: type ? { type } : undefined })

/** 新建连接器(secret 必填明文,传脱敏值会被后端 400 拒绝) */
export const createAibotConnector = (data: AibotConnectorPayload) =>
  request.post('/aibot/connectors', data)

/** 更新连接器(type 不可改;secret/token/aes_key 传 **** 开头=保留原值) */
export const updateAibotConnector = (id: number, data: AibotConnectorPayload) =>
  request.put(`/aibot/connectors/${id}`, data)

/** 删除连接器(启用中会被后端 400 拒绝,提示先停用) */
export const deleteAibotConnector = (id: number) =>
  request.post(`/aibot/connectors/${id}/delete`)

// ---------- 未知问题挖掘与检索测试 ----------

/** 未知问题分页明细(unknown=模板降级轮,rag_missed=知识库检索无命中) */
export const listAibotUnknowns = (params?: { page?: number; page_size?: number }) =>
  request.get<unknown, PageResult<AibotUnknownItem>>('/aibot/unknowns', { params })

/** 最近一次聚类结果(从未聚类时返回 null) */
export const getAibotClusters = () =>
  request.get<unknown, AibotClusterResult | null>('/aibot/unknowns/clusters')

/** 触发 LLM 重新聚类(秒级),返回最新聚类结果 */
export const clusterAibotUnknowns = () =>
  request.post<unknown, AibotClusterResult>('/aibot/unknowns/cluster')

/** 知识库检索测试(与机器人对话完全同链路:向量召回 top5 + 0.3 阈值) */
export const testAibotRetrieval = (query: string) =>
  request.post<unknown, { hits: AibotRetrievalHit[] }>('/aibot/retrieval-test', { query })
