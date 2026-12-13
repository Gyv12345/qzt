// types/scrm.ts SCRM 模块类型,与 qzt-go-server scrm 模块模型保持一致。

/** 企微外部联系人镜像行(列表行含关联 CRM 客户名/联系人名)。 */
export interface ScrmExternalContact {
  id: number
  /** 企微外部联系人唯一ID(wo开头) */
  external_userid: string
  /** 客户昵称(企微侧展示名) */
  name: string
  /** 1=微信用户 2=企业微信用户 */
  type: number
  /** 外部企业简称 */
  corp_name: string
  /** 主跟进员工备注 */
  remark: string
  /** 备注企业名称 */
  remark_corp_name: string
  /** 备注手机号(逗号分隔) */
  remark_phones: string
  /** 添加来源 */
  add_way: number
  /** 主跟进企微员工 userid */
  follow_userid: string
  /** 全部跟进员工 userid(逗号分隔) */
  follow_userids: string
  /** 企微侧添加时间(秒级时间戳) */
  add_time: number
  /** 0未绑定 1自动 2手动 */
  bind_status: number
  /** 绑定依据 */
  bind_reason: string
  customer_id: number | null
  contact_id: number | null
  customer_name: string
  contact_name: string
  /** 最近同步时间(秒级时间戳) */
  last_sync_at: number
}

/** 通话记录(云外呼回拨)。 */
export interface ScrmCallRecord {
  id: number
  call_no: string
  owner_id: number
  customer_id: number
  contact_id: number | null
  sales_phone: string
  customer_phone: string
  /** 1呼叫中 2已接通 3已完成 4未接通 */
  status: number
  /** 通话时长(秒) */
  duration: number
  record_url: string
  provider: string
  provider_call_id: string
  started_at: string | null
  ended_at: string | null
}

/** 同步触发返回摘要。 */
export interface ScrmSyncResult {
  follow_users: number
  external_cnt: number
  upserted: number
  auto_bound: number
  errors: string[]
}

/** 绑定状态枚举(0未绑定 1自动 2手动)。 */
export const SCRM_BIND_STATUS = {
  UNBOUND: 0,
  AUTO: 1,
  MANUAL: 2,
} as const
