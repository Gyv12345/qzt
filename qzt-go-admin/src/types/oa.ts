// OA 模块类型(与后端 oa model 对齐)

/** 报销单 */
export interface OaExpense {
  id: number
  expense_no: string
  title: string
  applicant_id: number
  dept_id: number | null
  /** 费用类型, 字典 EXPENSE_TYPE */
  expense_type: string
  /** 报销总额(decimal 字符串) */
  amount: string
  /** 费用发生日期 yyyy-MM-dd */
  occur_date: string | null
  description: string
  /** 审批状态: NONE/APPROVING/APPROVED/REJECTED/REVOKED */
  approval_status: string
  /** 打款状态: 0未打款 1已打款 */
  payment_status: number
  created_at: string
  updated_at: string
}

/** 报销明细行 */
export interface OaExpenseItem {
  id?: number
  expense_id?: number
  item_type: string
  amount: string
  occur_date: string | null
  invoice_no: string
  remark: string
}

/** 报销单详情(主表 + 明细) */
export interface OaExpenseDetail {
  expense: OaExpense
  items: OaExpenseItem[]
}

/** 审批状态映射 */
export const APPROVAL_STATUS_MAP: Record<string, { text: string; textKey: string; color: string }> = {
  NONE: { text: '未提交', textKey: 'approval.NONE', color: 'default' },
  PENDING: { text: '待提交', textKey: 'approval.PENDING', color: 'default' },
  APPROVING: { text: '审批中', textKey: 'approval.APPROVING', color: 'processing' },
  APPROVED: { text: '已通过', textKey: 'approval.APPROVED', color: 'success' },
  REJECTED: { text: '已驳回', textKey: 'approval.REJECTED', color: 'error' },
  UNAPPROVED: { text: '已驳回', textKey: 'approval.UNAPPROVED', color: 'error' },
  REVOKED: { text: '已撤回', textKey: 'approval.REVOKED', color: 'warning' },
}

/** 审批状态搜索下拉选项(后端驳回只写 UNAPPROVED,无 REJECTED 键)。 */
export const APPROVAL_STATUS_OPTIONS = [
  { label: '未提交', labelKey: 'approval.NONE', value: 'NONE' },
  { label: '审批中', labelKey: 'approval.APPROVING', value: 'APPROVING' },
  { label: '已通过', labelKey: 'approval.APPROVED', value: 'APPROVED' },
  { label: '已驳回', labelKey: 'approval.UNAPPROVED', value: 'UNAPPROVED' },
  { label: '已撤回', labelKey: 'approval.REVOKED', value: 'REVOKED' },
] as const

/** 该审批状态下是否允许编辑/重新提交(未提交、已驳回、已撤回)。 */
export const canResubmitApproval = (status?: string) =>
  ['NONE', 'UNAPPROVED', 'REJECTED', 'REVOKED'].includes(status || 'NONE')

/** 出差申请 */
export interface OaBusinessTrip {
  id: number
  trip_no: string
  title: string
  applicant_id: number
  dept_id: number | null
  destination: string
  purpose: string
  start_date: string
  end_date: string
  transport: string
  budget_amount: string
  description: string
  approval_status: string
  created_at: string
  updated_at: string
}

/** 借款/备用金 */
export interface OaLoan {
  id: number
  loan_no: string
  title: string
  applicant_id: number
  dept_id: number | null
  /** 借款类型 */
  loan_type: string
  /** 借款金额(decimal 字符串) */
  amount: string
  expected_date: string
  reason: string
  approval_status: string
  /** 还款状态: 0未还 1部分 2已还清 */
  repaid_status: number
  repaid_amount: string
  created_at: string
  updated_at: string
}

/** 借款类型选项 */
export const LOAN_TYPE_OPTIONS = [
  { label: '备用金', labelKey: 'loan.type.pettyCash', value: '备用金' },
  { label: '差旅借支', labelKey: 'loan.type.travelAdvance', value: '差旅借支' },
  { label: '个人借款', labelKey: 'loan.type.personal', value: '个人借款' },
  { label: '其他', labelKey: 'loan.type.other', value: '其他' },
]

// ==================== 工作日志 ====================

/** 工作日志 */
export interface OaWorkLog {
  id: number
  log_no: string
  /** DAILY/WEEKLY/MONTHLY */
  log_type: string
  /** yyyy-MM-dd */
  log_date: string
  content: string
  plan: string
  problems: string
  creator_id: number
  dept_id: number | null
  created_at: string
  updated_at: string
}

/** 日志类型选项 */
export const LOG_TYPE_OPTIONS = [
  { label: '日报', labelKey: 'workLog.type.daily', value: 'DAILY' },
  { label: '周报', labelKey: 'workLog.type.weekly', value: 'WEEKLY' },
  { label: '月报', labelKey: 'workLog.type.monthly', value: 'MONTHLY' },
]

export const LOG_TYPE_MAP: Record<string, { text: string; textKey: string }> = {
  DAILY: { text: '日报', textKey: 'workLog.type.daily' },
  WEEKLY: { text: '周报', textKey: 'workLog.type.weekly' },
  MONTHLY: { text: '月报', textKey: 'workLog.type.monthly' },
}

// ==================== 日程安排 ====================

/** 日程安排 */
export interface OaSchedule {
  id: number
  schedule_no: string
  title: string
  /** MEETING/TASK/REMINDER/OUT/OTHER */
  event_type: string
  start_time: string
  end_time: string
  location: string
  content: string
  /** NONE/MIN5/MIN15/HOUR1/DAY1 */
  remind_type: string
  /** PENDING/DONE/CANCELED */
  status: string
  creator_id: number
  created_at: string
  updated_at: string
}

/** 日程类型选项 */
export const SCHEDULE_TYPE_OPTIONS = [
  { label: '会议', labelKey: 'schedule.type.meeting', value: 'MEETING' },
  { label: '任务', labelKey: 'schedule.type.task', value: 'TASK' },
  { label: '提醒', labelKey: 'schedule.type.reminder', value: 'REMINDER' },
  { label: '外出', labelKey: 'schedule.type.out', value: 'OUT' },
  { label: '其他', labelKey: 'schedule.type.other', value: 'OTHER' },
]

export const SCHEDULE_TYPE_MAP: Record<string, { text: string; textKey: string; color: string }> = {
  MEETING: { text: '会议', textKey: 'schedule.type.meeting', color: 'blue' },
  TASK: { text: '任务', textKey: 'schedule.type.task', color: 'orange' },
  REMINDER: { text: '提醒', textKey: 'schedule.type.reminder', color: 'purple' },
  OUT: { text: '外出', textKey: 'schedule.type.out', color: 'cyan' },
  OTHER: { text: '其他', textKey: 'schedule.type.other', color: 'default' },
}

/** 提醒类型选项 */
export const REMIND_TYPE_OPTIONS = [
  { label: '不提醒', labelKey: 'schedule.remind.none', value: 'NONE' },
  { label: '提前5分钟', labelKey: 'schedule.remind.min5', value: 'MIN5' },
  { label: '提前15分钟', labelKey: 'schedule.remind.min15', value: 'MIN15' },
  { label: '提前30分钟', labelKey: 'schedule.remind.min30', value: 'MIN30' },
  { label: '提前1小时', labelKey: 'schedule.remind.hour1', value: 'HOUR1' },
  { label: '提前1天', labelKey: 'schedule.remind.day1', value: 'DAY1' },
]

/** 日程状态选项 */
export const SCHEDULE_STATUS_OPTIONS = [
  { label: '待处理', labelKey: 'schedule.status.pending', value: 'PENDING' },
  { label: '已完成', labelKey: 'schedule.status.done', value: 'DONE' },
  { label: '已取消', labelKey: 'schedule.status.canceled', value: 'CANCELED' },
]

export const SCHEDULE_STATUS_MAP: Record<string, { text: string; textKey: string; color: string }> = {
  PENDING: { text: '待处理', textKey: 'schedule.status.pending', color: 'processing' },
  DONE: { text: '已完成', textKey: 'schedule.status.done', color: 'success' },
  CANCELED: { text: '已取消', textKey: 'schedule.status.canceled', color: 'default' },
}

// ==================== 统一日历(聚合各模块待办) ====================

/** 统一日历事件(后端 GET /api/calendar 返回) */
export interface CalendarEvent {
  id: number
  /** 来源:schedule/followup/opportunity/payment/meeting/trip/leave/worklog/project/task/receivable/performance */
  source: string
  title: string
  /** datetime 或 date 字符串 */
  start_time: string
  end_time: string
  all_day: boolean
}

/** 日历来源配置:标签 / antd Badge 颜色 / 点击跳转链接 */
export const CALENDAR_SOURCE_CONFIG: Record<string, { label: string; labelKey: string; color: string; link: (id: number) => string }> = {
  schedule: { label: '日程', labelKey: 'calendar.source.schedule', color: 'blue', link: () => '/oa/schedule' },
  followup: { label: '跟进计划', labelKey: 'calendar.source.followup', color: 'gold', link: () => '/crm/follow' },
  opportunity: { label: '商机', labelKey: 'calendar.source.opportunity', color: 'green', link: () => '/crm/opportunity' },
  payment: { label: '回款', labelKey: 'calendar.source.payment', color: 'cyan', link: () => '/crm/contract' },
  meeting: { label: '会议', labelKey: 'calendar.source.meeting', color: 'purple', link: () => '/oa/meeting-booking' },
  trip: { label: '出差', labelKey: 'calendar.source.trip', color: 'orange', link: () => '/oa/trip' },
  leave: { label: '请假', labelKey: 'calendar.source.leave', color: 'red', link: () => '/oa/leave' },
  worklog: { label: '工作日志', labelKey: 'calendar.source.worklog', color: 'default', link: () => '/oa/work-log' },
  project: { label: '项目', labelKey: 'calendar.source.project', color: 'geekblue', link: () => '/project/list' },
  task: { label: '任务', labelKey: 'calendar.source.task', color: 'lime', link: () => '/project/list' },
  receivable: { label: '应收应付', labelKey: 'calendar.source.receivable', color: 'magenta', link: () => '/finance/receivable' },
  performance: { label: '绩效', labelKey: 'calendar.source.performance', color: 'volcano', link: () => '/hrm/performance' },
}

/** 全部来源 key(用于默认全选) */
export const CALENDAR_SOURCE_KEYS = Object.keys(CALENDAR_SOURCE_CONFIG)

// ==================== 会议室 ====================

/** 会议室 */
export interface OaMeetingRoom {
  id: number
  name: string
  location: string
  capacity: number
  equipment: string
  /** ENABLED/DISABLED/MAINTENANCE */
  status: string
  remark: string
  created_at: string
  updated_at: string
}

/** 会议室状态选项 */
export const MEETING_ROOM_STATUS_OPTIONS = [
  { label: '可用', labelKey: 'meeting.status.enabled', value: 'ENABLED' },
  { label: '停用', labelKey: 'meeting.status.disabled', value: 'DISABLED' },
  { label: '维护中', labelKey: 'meeting.status.maintenance', value: 'MAINTENANCE' },
]

export const MEETING_ROOM_STATUS_MAP: Record<string, { text: string; textKey: string; color: string }> = {
  ENABLED: { text: '可用', textKey: 'meeting.status.enabled', color: 'success' },
  DISABLED: { text: '停用', textKey: 'meeting.status.disabled', color: 'default' },
  MAINTENANCE: { text: '维护中', textKey: 'meeting.status.maintenance', color: 'warning' },
}

/** 常见设备列表 */
export const EQUIPMENT_OPTIONS = [
  { label: '投影仪', labelKey: 'meeting.equipment.projector', value: '投影仪' },
  { label: '白板', labelKey: 'meeting.equipment.whiteboard', value: '白板' },
  { label: '视频会议', labelKey: 'meeting.equipment.videoConf', value: '视频会议' },
  { label: '电话', labelKey: 'meeting.equipment.phone', value: '电话' },
  { label: '空调', labelKey: 'meeting.equipment.ac', value: '空调' },
  { label: '电视', labelKey: 'meeting.equipment.tv', value: '电视' },
  { label: '音响', labelKey: 'meeting.equipment.audio', value: '音响' },
]

// ==================== 会议预订 ====================

/** 会议预订 */
export interface OaMeetingBooking {
  id: number
  booking_no: string
  title: string
  room_id: number
  organizer_id: number
  dept_id: number | null
  start_time: string
  end_time: string
  attendees: number
  topic: string
  approval_status: string
  remark: string
  created_at: string
  updated_at: string
}

// ==================== 公告管理 ====================

/** 公告 */
export interface OaNotice {
  id: number
  title: string
  content: string
  /** 1 通知 2 公告 */
  type: number
  /** 0 草稿 1 发布 */
  status: number
  publish_time: string
  created_at: string
  updated_at: string
}

/** 创建/更新公告请求 */
export interface OaNoticePayload {
  title: string
  content?: string
  type?: number
}

// ==================== 自定义表单引擎 ====================

/** 表单字段定义 */
export interface FormField {
  /** 字段标识 */
  key: string
  /** 字段标题 */
  title: string
  /** 字段类型: text/number/date/datetime/select/textarea/radio/checkbox */
  type: string
  /** 是否必填 */
  required?: boolean
  /** 占位符 */
  placeholder?: string
  /** 默认值 */
  default?: string | number
  /** 下拉/单选/多选的选项 */
  options?: { label: string; value: string }[]
}

/** 表单模板 */
export interface OaFormTemplate {
  id: number
  form_key: string
  name: string
  icon: string
  description: string
  fields_config: string
  category: string
  status: number
  sort: number
  created_at: string
  updated_at: string
}

/** 表单数据(用户提交) */
export interface OaFormData {
  id: number
  data_no: string
  template_id: number
  template_key: string
  template_name: string
  submitter_id: number
  dept_id: number | null
  field_values: string
  approval_status: string
  created_at: string
  updated_at: string
}

/** 字段类型选项 */
export const FIELD_TYPE_OPTIONS = [
  { label: '单行文本', value: 'text' },
  { label: '多行文本', value: 'textarea' },
  { label: '数字', value: 'number' },
  { label: '日期', value: 'date' },
  { label: '日期时间', value: 'datetime' },
  { label: '下拉选择', value: 'select' },
  { label: '单选', value: 'radio' },
  { label: '多选', value: 'checkbox' },
]

// ==================== 站内信 ====================

/** 站内信 */
export interface OaMessage {
  id: number
  sender_id: number
  receiver_id: number
  title: string
  content: string
  /** text / markdown */
  content_type: string
  /** 0未读 1已读 */
  is_read: number
  read_time: string
  created_at: string
  updated_at: string
}

/** 发送消息请求 */
export interface OaMessagePayload {
  receiver_id: number
  title: string
  content: string
  content_type?: string
}

// ==================== 车辆管理 ====================

/** 车辆台账 */
export interface OaVehicle {
  id: number
  plate_no: string
  vehicle_model: string
  seats: number
  /** IDLE空闲/IN_USE使用中/MAINTENANCE维修中/DISABLED停用 */
  status: string
  /** 责任人ID(sys_user),可空 */
  owner_id: number | null
  remark: string
  created_at: string
  updated_at: string
}

/** 车辆状态选项 */
export const VEHICLE_STATUS_OPTIONS = [
  { label: '空闲', value: 'IDLE' },
  { label: '使用中', value: 'IN_USE' },
  { label: '维修中', value: 'MAINTENANCE' },
  { label: '停用', value: 'DISABLED' },
]

export const VEHICLE_STATUS_MAP: Record<string, { text: string; color: string }> = {
  IDLE: { text: '空闲', color: 'success' },
  IN_USE: { text: '使用中', color: 'processing' },
  MAINTENANCE: { text: '维修中', color: 'warning' },
  DISABLED: { text: '停用', color: 'default' },
}

/** 用车申请单 */
export interface OaVehicleApplication {
  id: number
  application_no: string
  title: string
  applicant_id: number
  dept_id: number | null
  vehicle_id: number
  reason: string
  start_time: string
  end_time: string
  passengers: number
  destination: string
  approval_status: string
  /** 业务状态: 1用车中 2已归还 */
  status: number
  created_at: string
  updated_at: string
}

/** 用车申请业务状态(1用车中 2已归还) */
export const VEHICLE_APPLICATION_STATUS_MAP: Record<number, { text: string; color: string }> = {
  1: { text: '用车中', color: 'processing' },
  2: { text: '已归还', color: 'success' },
}

// ==================== 印章管理 ====================

/** 印章台账 */
export interface OaSeal {
  id: number
  name: string
  /** OFFICIAL公章/CONTRACT合同章/FINANCE财务章/LEGAL法人章/OTHER其他 */
  type: string
  /** 保管人ID(sys_user),可空 */
  keeper_id: number | null
  /** 1启用 2停用 */
  status: number
  remark: string
  created_at: string
  updated_at: string
}

/** 印章类型选项 */
export const SEAL_TYPE_OPTIONS = [
  { label: '公章', labelKey: 'seal.type.official', value: 'OFFICIAL' },
  { label: '合同章', labelKey: 'seal.type.contract', value: 'CONTRACT' },
  { label: '财务章', labelKey: 'seal.type.finance', value: 'FINANCE' },
  { label: '法人章', labelKey: 'seal.type.legal', value: 'LEGAL' },
  { label: '其他', labelKey: 'seal.type.other', value: 'OTHER' },
]

export const SEAL_TYPE_MAP: Record<string, { text: string; textKey: string; color: string }> = {
  OFFICIAL: { text: '公章', textKey: 'seal.type.official', color: 'red' },
  CONTRACT: { text: '合同章', textKey: 'seal.type.contract', color: 'orange' },
  FINANCE: { text: '财务章', textKey: 'seal.type.finance', color: 'blue' },
  LEGAL: { text: '法人章', textKey: 'seal.type.legal', color: 'purple' },
  OTHER: { text: '其他', textKey: 'seal.type.other', color: 'default' },
}

/** 印章状态选项(1启用 2停用) */
export const SEAL_STATUS_OPTIONS = [
  { label: '启用', labelKey: 'seal.status.enabled', value: 1 },
  { label: '停用', labelKey: 'seal.status.disabled', value: 2 },
]

export const SEAL_STATUS_MAP: Record<number, { text: string; textKey: string; color: string }> = {
  1: { text: '启用', textKey: 'seal.status.enabled', color: 'success' },
  2: { text: '停用', textKey: 'seal.status.disabled', color: 'default' },
}

/** 用印申请单 */
export interface OaSealApplication {
  id: number
  application_no: string
  title: string
  applicant_id: number
  dept_id: number | null
  seal_id: number
  reason: string
  document_name: string
  copies: number
  seal_date: string
  approval_status: string
  created_at: string
  updated_at: string
}
