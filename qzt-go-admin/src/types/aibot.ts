/**
 * AI助手模块 API 契约类型。
 * 与后端 internal/module/aibot/ 对齐。
 */

/** 访客。channel: web官网挂件/mp_sub订阅号/mp_svc服务号/wecom_kf企微客服;
 * intent: A高意向/B培育/C低意向/D非目标,空=未定级 */
export interface AibotVisitor {
  id: number
  /** 渠道来源 */
  channel: string
  /** 渠道内访客唯一标识(openid/external_userid 等) */
  channel_uid: string
  /** 称呼(AI 从对话中提取,可为空) */
  name: string
  company: string
  /** 联系方式(留资后写入) */
  contact: string
  /** 画像 JSON 字符串(结构化后见 AibotProfile) */
  profile_json: string
  /** 意向等级:A/B/C/D,空=未定级 */
  intent: string
  /** 定级原因(AI 给出的一句话解释) */
  intent_reason: string
  /** 红旗(风险提示,如竞对/薅羊毛,空=无) */
  red_flag: string
  /** 留资后转线索池的 lead id(未转为 null) */
  pool_lead_id: number | null
  created_at: string
  updated_at: string
}

/** 访客画像(profile_json 解析后的结构,字段均可空) */
export interface AibotProfile {
  /** 角色(如:采购/老板/程序员) */
  role?: string
  industry?: string
  scale?: string
  /** 需求类型 */
  need_type?: string
  /** 需求描述 */
  need_desc?: string
  budget?: string
  /** 上线时间 */
  timeline?: string
  red_flag?: string
}

/** 对话消息。role: user=访客 assistant=机器人 */
export interface AibotMessage {
  id: number
  visitor_id: number
  role: 'user' | 'assistant'
  content: string
  channel: string
  created_at: string
}

/** 三连问状态(形态/预算/时间),asked=已问过 answered=已拿到答案 */
export interface AibotQualify {
  visitor_id: number
  asked_form: boolean
  answered_form: boolean
  asked_budget: boolean
  answered_budget: boolean
  asked_timeline: boolean
  answered_timeline: boolean
  /** 是否已索要联系方式 */
  contact_asked: boolean
}

/** 访客详情(GET /aibot/visitors/:id) */
export interface AibotVisitorDetail {
  visitor: AibotVisitor
  profile: AibotProfile
  messages: AibotMessage[]
  qualify: AibotQualify
  /** 人工接管中(机器人暂停自动回复) */
  takeover: boolean
}

/** 连接器类型:mp_sub订阅号/mp_svc服务号/wecom_kf企微客服 */
export type AibotConnectorType = 'mp_sub' | 'mp_svc' | 'wecom_kf'

/** 连接器=一个具体接入实例(某个服务号/某个企微账号),同类型可多实例。
 * secret/token/aes_key 后端脱敏返回(****尾4,空=未配置;secret='ref'=引用信源管理账号模式) */
export interface AibotConnector {
  id: number
  type: AibotConnectorType
  name: string
  app_id: string
  secret: string
  /** 引用信源管理账号(mp_account)ID;>0 且 secret 留空=运行时取引用账号 secret */
  ref_account_id: number
  /** 引用账号显示名(空=未引用或账号已删) */
  ref_account_name: string
  token: string
  aes_key: string
  /** 公众号原始 ID(gh_开头;明文模式多实例路由用,可选) */
  origin_id: string
  /** 企微客服账号 ID 列表(空=接管全部) */
  open_kf_ids: string[]
  enabled: boolean
  /** not_configured=未填凭证/disabled=已停用/running=启用且24h内有成功收发/enabled=启用但尚无交互 */
  status: 'not_configured' | 'disabled' | 'running' | 'enabled'
  /** 最近成功收发时间(unix 秒,0=尚无交互) */
  last_ok_at: number
  remark: string
}

/** 连接器新建/编辑载荷。secret/token/aes_key 编辑时留空=不修改、****开头=保持原值;type 创建后不可改;
 * 公众号类可传 ref_account_id 引用信源管理账号(secret 留空运行时取引用账号) */
export interface AibotConnectorPayload {
  type: AibotConnectorType
  name: string
  app_id: string
  secret?: string
  ref_account_id?: number
  token?: string
  aes_key?: string
  origin_id?: string
  open_kf_ids?: string[]
  enabled?: boolean
  remark?: string
}

/** 未知问题明细行。unknown=true=模板降级轮;rag_missed=true=知识库检索无命中;两者可同时为 true */
export interface AibotUnknownItem {
  id: number
  visitor_id: number
  /** 渠道来源(同 AibotVisitor.channel) */
  channel: string
  /** 访客原话 */
  content: string
  unknown: boolean
  rag_missed: boolean
  created_at: string
}

/** 聚类主题组。action: 补文档/已有资料需优化/产品缺口 */
export interface AibotClusterGroup {
  topic: string
  count: number
  examples: string[]
  action: string
}

/** LLM 聚类结果。from=参与聚类的问题条数,at=聚类时间(unix 时间戳) */
export interface AibotClusterResult {
  summary: string
  groups: AibotClusterGroup[]
  from: number
  at: number
}

/** 检索测试命中项。score=余弦相似度 0~1(低于 0.3 阈值的已被后端过滤) */
export interface AibotRetrievalHit {
  title: string
  score: number
  content: string
}
