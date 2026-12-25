// CRM 模块类型,与 qzt-go-server crm 模块模型保持一致
// 注意:金额(decimal)在 JSON 中为字符串;可空字段为 null

/** 客户状态: 1正常 2冻结 3流失(字典 CUSTOMER_STATUS) */
export interface CrmCustomer {
  id: number
  name: string
  customer_no: string
  /** 客户级别(字典 CUSTOMER_LEVEL: A/B/C) */
  level: string
  /** 客户来源(字典 CUSTOMER_SOURCE) */
  source: string
  /** 行业(字典 INDUSTRY) */
  industry: string
  status: number
  /** 负责人, null=公海 */
  owner_id: number | null
  follower_id: number | null
  follow_time: string | null
  /** 0私海 1公海 */
  in_pool: number
  pool_id: number | null
  collection_time: string | null
  pool_reason: string
  created_at: string
  updated_at: string
}

/** 客户详情响应 */
export interface CrmCustomerDetail {
  customer: CrmCustomer
  /** 自定义字段值: field_id -> value */
  fields: Record<string, string>
}

/** 天眼查企业工商信息(GET /crm/customers/:id/tianyancha) */
export interface CrmTianyanchaInfo {
  company_name: string
  legal_person: string
  /** 注册资本,如 "1000万人民币" */
  registered_capital: string
  /** 成立日期 yyyy-MM-dd */
  establish_date: string
  /** 经营状态,如 "存续" */
  status: string
  /** 统一社会信用代码 */
  credit_code: string
  /** 参保人数 */
  insured_count: string | number
  address: string
  /** 原始返回(折叠展示用) */
  raw?: unknown
}

export interface CrmContact {
  id: number
  customer_id: number
  name: string
  contact_no: string
  phone: string
  email: string
  position: string
  department: string
  /** 0否 1是 */
  is_key_decision_maker: number
  /** 1正常 2停用 */
  status: number
  remark: string
  created_at: string
  updated_at: string
}

/** 跟进类型: WECHAT/PHONE/VISIT/EMAIL/OTHER(字典 FOLLOW_UP_TYPE) */
export interface CrmFollowPlan {
  id: number
  type: string
  content: string
  plan_time: string
  remind_time: string | null
  owner_id: number
  lead_id: number | null
  customer_id: number | null
  opportunity_id: number | null
  contact_id: number | null
  contract_id: number | null
  /** 0待办 1已转记录 2已跳过 */
  status: number
  reminded: number
  record_id: number | null
  created_at: string
  updated_at: string
}

export interface CrmFollowRecord {
  id: number
  follow_no: string
  type: string
  content: string
  follow_time: string
  owner_id: number
  lead_id: number | null
  customer_id: number | null
  opportunity_id: number | null
  contact_id: number | null
  contract_id: number | null
  plan_id: number | null
  /** AI 结构化 JSON 字符串(intent/summary/next_action/risk),空=未解析 */
  ai_struct: string | null
  created_at: string
  updated_at: string
}

export interface CrmOpportunity {
  id: number
  name: string
  opportunity_no: string
  customer_id: number
  /** 客户名称(后端列表回填,可能为空) */
  customer_name?: string
  expected_amount: string
  expected_close_date: string | null
  /** 阶段(字典 OPPORTUNITY_STAGE,运行期以阶段配置为准) */
  stage: string
  /** 当前阶段进入时间,null=历史数据未记录 */
  stage_entered_at: string | null
  /** 当前阶段停留天数,null=无法计算 */
  days_in_stage: number | null
  /** 是否超过阶段配置的停滞阈值 */
  is_stagnant: boolean
  /** 输单原因(字典 OPPORTUNITY_LOST_REASON) */
  lost_reason: string
  probability: number | null
  owner_id: number | null
  follower_id: number | null
  follow_time: string | null
  source_clue_id: number | null
  description: string
  created_at: string
  updated_at: string
}

export interface CrmContract {
  id: number
  contract_no: string
  name: string
  customer_id: number
  opportunity_id: number | null
  title_id: number | null
  total_amount: string
  received_amount: string
  signed_date: string | null
  start_date: string | null
  end_date: string | null
  /** 字典 CONTRACT_STAGE */
  stage: string
  /** 审批状态(NONE/PROCESSING/APPROVED/REJECTED/REVOKED) */
  approval_status: string
  owner_id: number | null
  follower_id: number | null
  follow_time: string | null
  content: string
  /** 合同分类(自由文本,P30-#2) */
  category?: string
  /** 归档时间,null/空 = 未归档 */
  archived_at?: string | null
  archived_by_name?: string
  created_at: string
  updated_at: string
}

/** 合同变更记录(金额/结束日期,未变更的一侧前后值相同或为空) */
export interface CrmContractChange {
  id: number
  before_amount: string | null
  after_amount: string | null
  before_end_date: string | null
  after_end_date: string | null
  reason: string
  created_by_name: string
  created_at: string
}

/** 发起合同变更:after_amount / after_end_date 至少填一项 */
export interface CrmContractChangePayload {
  after_amount?: string
  after_end_date?: string
  reason: string
}

export interface CrmContractStageStat {
  stage: string
  count: number
  amount: string
}

export interface CrmContractExpiring {
  id: number
  name: string
  customer_name: string
  end_date: string
  days_left: number
  owner_name: string
}

/** 合同统计(GET /crm/contracts/stats),金额均为 decimal string */
export interface CrmContractStats {
  total_amount: string
  by_stage: CrmContractStageStat[]
  signed_month_amount: string
  expiring: CrmContractExpiring[]
}

export interface CrmPaymentPlan {
  id: number
  contract_id: number
  plan_date: string | null
  plan_amount: string
  received_amount: string
  /** 0未回款 1部分回款 2已回款 */
  status: number
  remark: string
  created_at: string
  updated_at: string
}

export interface CrmPaymentRecord {
  id: number
  contract_id: number
  plan_id: number | null
  received_date: string | null
  amount: string
  /** 字典 PAYMENT_METHOD */
  method: string
  remark: string
  created_at: string
  updated_at: string
}

export interface CrmPaymentSummary {
  total_amount: string
  received_amount: string
  plans: CrmPaymentPlan[]
}

export interface CrmProduct {
  id: number
  name: string
  product_no: string
  /** 分类名(叶子分类 name 字符串,来源 /crm/product-categories/tree) */
  category: string
  unit: string
  standard_price: string
  cost_price: string
  /** 1上架 2下架(字典 PRODUCT_STATUS) */
  status: number
  image_url: string
  description: string
  created_at: string
  updated_at: string
}

/** 商品规格 SKU。spec 为空串 = 默认规格(单规格商品的唯一 SKU) */
export interface CrmProductSku {
  id: number
  product_id: number
  spec: string
  sku_no: string
  price: string
  cost_price: string
  image_url: string
  created_at?: string
  updated_at?: string
}

export interface CrmProductSkuPayload {
  spec?: string
  sku_no?: string
  price?: number
  cost_price?: number
  image_url?: string
}

export interface CrmCustomerPool {
  id: number
  name: string
  /** JSON 数组字符串, 如 "[1,2]" */
  scope_dept_ids: string
  scope_role_ids: string
  admin_user_ids: string
  /** 1启用 0禁用 */
  enabled: number
  /** 1开启自动回收 */
  auto_recycle: number
  /** 1默认池(不可删) */
  is_default: number
  created_at: string
  updated_at: string
}

/** 公海领取规则(仅 PUT,无 GET) */
export interface CrmPoolPickRule {
  pool_id?: number
  /** 0/1 是否限制每日领取 */
  limit_daily: number
  daily_limit: number
  limit_prev_owner: number
  prev_owner_interval: number
  limit_new_data: number
  new_data_interval: number
}

/** 回收规则条件 */
export interface CrmRecycleCondition {
  /** LAST_FOLLOW_TIME 最近跟进时间 | STORAGE_TIME 领取(入库)时间 */
  timeField: 'LAST_FOLLOW_TIME' | 'STORAGE_TIME'
  /** DYNAMIC: N天未跟进 | FIXED: 固定日期区间 */
  operator: 'DYNAMIC' | 'FIXED'
  /** DYNAMIC 为天数; FIXED 为 "2026-01-01,2026-06-01" */
  value: string
  /** 字段为空是否视为满足 */
  nullSatisfied?: boolean
}

export interface CrmPoolRecycleRule {
  pool_id?: number
  /** AND | OR */
  operator: string
  /** JSON 数组字符串(CrmRecycleCondition[]) */
  conditions: string
}

/** 阶段定义 */
export interface StageDef {
  key: string
  label: string
  color: string
  sort: number
  probability: number
  /** 阶段说明(仅商机阶段) */
  guidance?: string
  /** 进入/流转该阶段所需的标准资料字段(仅商机阶段) */
  required_fields?: string[]
  /** 是否要求有跟进记录(仅商机阶段) */
  require_followup?: boolean
  /** 停滞预警天数,0/缺省=不启用(仅商机阶段) */
  stagnant_days?: number
}

/** 商机阶段可配置的标准资料字段 */
export const OPPORTUNITY_REQUIRED_FIELD_OPTIONS = [
  { label: '预期金额', value: 'expected_amount' },
  { label: '预计成交日', value: 'expected_close_date' },
  { label: '负责人', value: 'owner_id' },
  { label: '描述', value: 'description' },
] as const

export interface CrmStageConfig {
  id: number
  /** OPPORTUNITY | CONTRACT */
  biz_type: string
  name: string
  stages_json: string
  enabled: number
}

export interface CrmStageConfigResult {
  config: CrmStageConfig
  stages: StageDef[]
}

export interface CrmStageRecord {
  id: number
  biz_type: string
  resource_id: number
  from_stage: string
  to_stage: string
  operator_id: number
  reason: string
  /** 输单原因(字典 OPPORTUNITY_LOST_REASON) */
  lost_reason: string
  created_at: string | null
}

export interface CrmOwnerHistory {
  id: number
  customer_id: number
  /** null=进公海 */
  owner_id: number | null
  /** TAKE领取 RELEASE退回 TRANSFER转移 RECYCLE自动回收 */
  action: string
  operator_id: number
  reason: string
  created_at: string
  updated_at: string
}

/** 自定义字段定义 */
export interface CrmCustomField {
  /** 32 位 UUID 字符串 */
  id: string
  form_id: string
  internal_key: string
  name: string
  /** 字段类型, 见 CUSTOM_FIELD_TYPES */
  type: string
  mobile: number
  pos: number
  readable: number
  editable: number
  /** 大属性 JSON 字符串(选项/校验等),仅 BLOB 类字段有 */
  prop?: string
  /** 转化映射目标字段ID(线索字段→客户字段,仅 LEAD 模块用) */
  convert_target_field?: string
}

/** 自定义字段值 */
export interface CrmFieldValue {
  field_id: string
  value: string
}

// ---------- 请求体 ----------

export interface CrmCustomerPayload {
  name: string
  customer_no?: string
  level?: string
  source?: string
  industry?: string
  status?: number
  owner_id?: number
  fields?: CrmFieldValue[]
}

export interface CrmContactPayload {
  customer_id?: number
  name: string
  phone?: string
  email?: string
  position?: string
  department?: string
  is_key_decision_maker?: number
  status?: number
  remark?: string
}

export interface CrmFollowPlanPayload {
  type: string
  content: string
  plan_time: string
  remind_time?: string
  owner_id?: number
  lead_id?: number
  customer_id?: number
  opportunity_id?: number
  contact_id?: number
  contract_id?: number
}

export interface CrmFollowRecordPayload {
  type: string
  content: string
  follow_time: string
  owner_id?: number
  lead_id?: number
  customer_id?: number
  opportunity_id?: number
  contact_id?: number
  contract_id?: number
}

export interface CrmOpportunityPayload {
  name: string
  opportunity_no?: string
  customer_id: number
  expected_amount?: number
  expected_close_date?: string
  stage?: string
  probability?: number
  owner_id?: number
  description?: string
}

/** 商机阶段流转请求体;进入 LOST 时 lost_reason 必填 */
export interface CrmOpportunityStagePayload {
  stage: string
  reason?: string
  lost_reason?: string
}

/** 创建合同随单提交的产品明细(total_amount 省略时由明细成交小计汇总) */
export interface ContractItemPayload {
  product_id?: number
  product_name: string
  quantity: number
  unit?: string
  unit_price: number
  /** 折扣(1=不打折,0.85=85折);缺省 1 */
  discount?: number
  remark?: string
}

export interface CrmContractPayload {
  name: string
  contract_no?: string
  customer_id: number
  opportunity_id?: number
  title_id?: number
  total_amount?: number
  signed_date?: string
  start_date?: string
  end_date?: string
  stage?: string
  owner_id?: number
  content?: string
  /** 创建时随单落库的产品明细;提供时合同金额=Σ(数量*单价*折扣) */
  items?: ContractItemPayload[]
}

// ── 合同模板 ──
export interface CrmContractTemplate {
  id: number
  name: string
  content: string
  remark: string
  enabled: number
  owner_id: number | null
  created_at: string
  updated_at: string
}

export interface CrmContractTemplatePayload {
  name: string
  content: string
  remark?: string
  enabled?: number
}

export interface ContractVariable {
  key: string
  group: string
  label: string
}

// ── 合同产品明细 ──
export interface CrmContractItem {
  id: number
  contract_id: number
  product_id: number | null
  product_name: string
  quantity: string
  unit: string
  unit_price: string
  /** 折扣(1=不打折,0.85=85折) */
  discount: string
  /** 成交小计(数量*单价*折扣) */
  amount: string
  remark: string
}

export interface CrmContractItemPayload {
  product_id?: number
  discount?: number
  product_name: string
  quantity?: number
  unit?: string
  unit_price?: number
  remark?: string
}

export interface CrmPaymentPlanPayload {
  contract_id?: number
  plan_date: string
  plan_amount: number
  remark?: string
}

export interface CrmPaymentRecordPayload {
  contract_id?: number
  plan_id?: number
  received_date: string
  amount: number
  method?: string
  remark?: string
}

export interface CrmProductPayload {
  name: string
  product_no?: string
  category?: string
  unit?: string
  standard_price?: number
  cost_price?: number
  status?: number
  image_url?: string
  description?: string
}

export interface CrmPoolPayload {
  name: string
  scope_dept_ids?: string
  scope_role_ids?: string
  admin_user_ids?: string
  enabled?: number
  auto_recycle?: number
}

export interface CrmCustomFieldPayload {
  form_key?: string
  internal_key?: string
  name: string
  type: string
  prop?: string
  mobile?: number
  pos?: number
  convert_target_field?: string
}

/** 自定义字段表单 key(CRM 域) */
export const CRM_FORM_KEYS = [
  { label: '线索', value: 'LEAD' },
  { label: '客户', value: 'CUSTOMER' },
  { label: '商机', value: 'OPPORTUNITY' },
  { label: '合同', value: 'CONTRACT' },
  { label: '产品', value: 'PRODUCT' },
  { label: '跟进记录', value: 'FOLLOW_UP_RECORD' },
] as const

/** 自定义字段表单 key(进销存域,/psi/custom-field 菜单复用同一设计器页时展示) */
export const PSI_FORM_KEYS = [
  { label: '供应商', value: 'SUPPLIER' },
  { label: '采购订单', value: 'PURCHASE_ORDER' },
  { label: '销售订单', value: 'SALES_ORDER' },
] as const

/** 自定义字段类型(27 种) */
export const CUSTOM_FIELD_TYPES = [
  'INPUT',
  'TEXTAREA',
  'INPUT_NUMBER',
  'DATE_TIME',
  'RADIO',
  'CHECKBOX',
  'SELECT',
  'SELECT_MULTIPLE',
  'INPUT_MULTIPLE',
  'MEMBER',
  'MEMBER_MULTIPLE',
  'DEPARTMENT',
  'DEPARTMENT_MULTIPLE',
  'DIVIDER',
  'PICTURE',
  'LOCATION',
  'PHONE',
  'DATA_SOURCE',
  'DATA_SOURCE_MULTIPLE',
  'SERIAL_NUMBER',
  'ATTACHMENT',
  'LINK',
  'INDUSTRY',
  'FORMULA',
  'SUB_PRODUCT',
  'SUB_PRICE',
] as const

// ── 售后工单 ──

/** 工单状态 */
export const TICKET_STATUS: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '待处理', textKey: 'ticket.status.pending', color: 'error' },
  2: { text: '处理中', textKey: 'ticket.status.processing', color: 'processing' },
  3: { text: '已解决', textKey: 'ticket.status.resolved', color: 'success' },
  4: { text: '已关闭', textKey: 'ticket.status.closed', color: 'default' },
  5: { text: '已重开', textKey: 'ticket.status.reopened', color: 'warning' },
}

/** 工单优先级 */
export const TICKET_PRIORITY: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '低', textKey: 'ticket.priority.low', color: 'default' },
  2: { text: '中', textKey: 'ticket.priority.medium', color: 'blue' },
  3: { text: '高', textKey: 'ticket.priority.high', color: 'orange' },
  4: { text: '紧急', textKey: 'ticket.priority.urgent', color: 'red' },
}

/** 售后工单 */
export interface CrmTicket {
  id: number
  ticket_no: string
  title: string
  description: string
  customer_id: number | null
  customer_name: string
  contract_id: number | null
  contact_name: string
  contact_phone: string
  category: string
  priority: number
  status: number
  handler_id: number | null
  solution: string
  resolved_at: string | null
  created_at: string
  updated_at: string
}

/** 工单处理日志 */
export interface CrmTicketLog {
  id: number
  ticket_id: number
  content: string
  operator_id: number
  old_status: number
  new_status: number
  created_at: string
}

/** 工单详情(含日志) */
export interface TicketDetail {
  ticket: CrmTicket
  logs: CrmTicketLog[]
}

/** P-F12 客户价值物化行(GET /crm/customer-values 返回) */
export interface CrmCustomerValue {
  id: number
  customer_id: number
  customer_name: string
  owner_id: number | null
  last_payment_date: string | null
  /** 距最近回款天数,null=从未回款 */
  r_days: number | null
  contract_count: number
  total_amount: number
  r_level: number
  f_level: number
  m_level: number
  /** 八象限分层(重要价值客户/重要保持客户/...) */
  segment: string
  computed_at: string
}

/** P-F12 RFM 阈值配置(sys_config crm.rfm.thresholds) */
export interface RfmThresholds {
  r_days: number
  f_count: number
  m_amount: number
}
