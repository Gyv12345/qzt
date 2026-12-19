// API 契约类型,与 qzt-go-server swagger 定义保持一致

/** 统一响应信封 */
export interface ApiResponse<T = unknown> {
  code: number
  msg: string
  data: T
  timestamp: number
}

/** 分页结果 */
export interface PageResult<T> {
  list: T[]
  page: number
  size: number
  total: number
}

export interface PageParams {
  page?: number
  page_size?: number
}

/** 登录响应 */
export interface LoginResult {
  access_token: string
  refresh_token: string
  /** access token 过期时间(unix 秒) */
  access_expire: number
  user_id: number
  username: string
  nickname: string
  /** 2FA 两段式:账密通过等待动态码(本次无 token) */
  need_2fa?: boolean
  /** 2FA 两段式票据(调 /system/auth/login/2fa 用) */
  ticket?: string
  /** 强制双重验证:已登录受限会话,前端引导完成绑定 */
  require_2fa_setup?: boolean
}

/** 2FA 绑定准备结果(secret/otpauth_url 仅本响应一次性展示) */
export interface Setup2FAResult {
  secret: string
  otpauth_url: string
}

/** 登录图形验证码 */
export interface CaptchaResult {
  captcha_id: string
  image: string
}

export interface SysAPI {
  id: number
  path: string
  method: string
  group: string
  description: string
  created_at: string
  updated_at: string
}

export interface SysRole {
  id: number
  name: string
  code: string
  sort: number
  status: number
  /** 数据权限范围 1全部 3本部门 4本部门及子部门 5仅本人 */
  data_scope: number
  remark: string
  menus?: SysMenu[]
  created_at: string
  updated_at: string
}

export interface SysUser {
  id: number
  username: string
  nickname: string
  /** 部门ID(关联hrm_department) */
  dept_id: number | null
  avatar: string
  email: string
  phone: string
  status: number
  /** 已绑定的企业微信 UserID,未绑定为空 */
  wecom_user_id?: string
  roles?: SysRole[]
  /** 关联员工档案(GetProfile 返回) */
  employee?: EmployeeBrief | null
  created_at: string
  updated_at: string
  /** 2FA 双因素:1=已开启(登录需验证器动态码) */
  totp_enabled?: number
}

/** 用户简表(GET /system/users/options,仅登录无 RBAC,不含邮箱/手机等敏感字段) */
export interface UserOption {
  id: number
  username: string
  nickname: string
  dept_id: number | null
}

/** 员工简要信息(GetProfile 附带) */
export interface EmployeeBrief {
  emp_no: string
  name: string
  dept_name: string
  pos_name: string
  entry_date: string
  status: number
}

/** 菜单类型: 0=目录 1=菜单 2=按钮 */
export type MenuType = 0 | 1 | 2

export interface SysMenu {
  id: number
  parent_id: number
  name: string
  path: string
  component: string
  icon: string
  sort: number
  type: MenuType
  permission: string
  /** 1=显示 0=隐藏 */
  visible: number
  /** 1=启用 0=停用 */
  status: number
  apis?: SysAPI[]
  children?: SysMenu[]
  /** 多语言名称(后端按 menu_id 填充;缺失语言回落 name) */
  i18n?: { id: number; menu_id: number; lang: string; name: string }[]
  created_at?: string
  updated_at?: string
}

export interface SysDictItem {
  id: number
  dict_id: number
  label: string
  value: string
  sort: number
  status: number
  remark: string
  /** 多语言覆盖文本(后端按 (dict_id,value) 填充;缺失语言回落 label) */
  i18n?: SysDictItemI18n[]
  created_at?: string
  updated_at?: string
}

export interface SysDictItemI18n {
  id?: number
  dict_id?: number
  value?: string
  lang: string
  label: string
}

export interface SysDictI18n {
  id?: number
  dict_id?: number
  lang: string
  name: string
}

export interface SysDict {
  id: number
  name: string
  code: string
  sort: number
  status: number
  remark: string
  items?: SysDictItem[]
  /** 多语言字典名称(后端按 dict_id 填充;缺失语言回落 name) */
  i18n?: SysDictI18n[]
  created_at: string
  updated_at: string
}

export interface SysConfig {
  id: number
  name: string
  key: string
  value: string
  type: string
  group: string
  options: string
  is_public: boolean
  builtin: boolean
  editable: boolean
  sort: number
  remark: string
  created_at: string
  updated_at: string
}

export interface SysOperationLog {
  id: number
  trace_id: string
  user_id: number
  username: string
  role_codes: string
  module: string
  action: string
  method: string
  route: string
  path: string
  target_id: string
  req_params: string
  resp_params: string
  status: number
  biz_code: number
  success: boolean
  error_msg: string
  client_ip: string
  /** IP 归属地(后端查询时解析填充) */
  region: string
  user_agent: string
  latency_ms: number
  created_at: string
  updated_at: string
}

/** 登录日志 */
export interface SysLoginLog {
  id: number
  user_id: number
  username: string
  action: string
  success: boolean
  error_msg: string
  client_ip: string
  /** IP 归属地(后端查询时解析填充) */
  region: string
  user_agent: string
  created_at: string
}

// ---------- 请求体 ----------

/** API Key */
export interface SysApiKey {
  id: number
  user_id: number
  name: string
  key_prefix: string
  /** 可用 MCP 工具集(空数组 = 不限制,暴露全部工具) */
  toolsets: string[]
  /** 最后使用时间,null 表示从未使用 */
  last_used_at: string | null
  last_used_ip: string
  /** 过期时间,null 表示永不过期 */
  expires_at: string | null
  /** 1 启用 0 禁用 */
  status: number
  created_at: string
}

/** MCP 工具集目录项(后台勾选 UI 数据源) */
export interface McpToolset {
  key: string
  name: string
  prefixes: string[]
  tool_count: number
}

/** 创建 API Key 响应(明文密钥仅此一次返回) */
export interface CreateApiKeyResult extends SysApiKey {
  api_key: string
}

/** MCP 连接授权码(WorkBuddy 等客户端 IDP 一键接入;code 明文仅此一次返回) */
export interface CreateConnectCodeResult {
  code: string
  /** 有效期秒数 */
  expires_in: number
  /** 本实例 MCP 端点(激活命令展示用) */
  mcp_url: string
}

export interface UpdateProfileRequest {
  nickname?: string
  avatar?: string
  email?: string
  phone?: string
}

export interface ChangePasswordRequest {
  old_password: string
  /** 最少 6 位 */
  new_password: string
}

export interface CreateUserRequest {
  username: string
  nickname: string
  password: string
  dept_id?: number | null
  email?: string
  phone?: string
  status: number
  role_ids?: number[]
}

export interface UpdateUserRequest {
  nickname?: string
  dept_id?: number | null
  password?: string
  avatar?: string
  email?: string
  phone?: string
  status?: number
  role_ids?: number[]
}

export interface ResetPasswordRequest {
  password: string
}

export interface CreateRoleRequest {
  name: string
  code: string
  sort: number
  status: number
  data_scope: number
  remark?: string
}

export interface UpdateRoleRequest {
  name?: string
  sort?: number
  status?: number
  data_scope?: number
  remark?: string
}

export interface MenuPayload {
  parent_id: number
  name: string
  path?: string
  component?: string
  icon?: string
  sort: number
  type: MenuType
  permission?: string
  visible: number
  status: number
  api_ids?: number[]
  /** 多语言名称:非默认语言的覆盖名 */
  i18n?: { lang: string; name: string }[]
}

export interface ApiPayload {
  path: string
  method: string
  group: string
  description?: string
}

export interface DictItemPayload {
  label: string
  value: string
  sort: number
  status: number
  remark?: string
}

export interface DictPayload {
  name: string
  code: string
  sort?: number
  status: number
  remark?: string
  items?: DictItemPayload[]
}

export interface CreateConfigRequest {
  name: string
  key: string
  value?: string
  type?: string
  group?: string
  options?: string
  is_public?: boolean
  sort?: number
  remark?: string
}

export interface UpdateConfigRequest {
  name?: string
  value?: string
  type?: string
  group?: string
  options?: string
  is_public?: boolean
  sort?: number
  remark?: string
}

export interface OperationLogQuery extends PageParams {
  username?: string
  module?: string
  client_ip?: string
  success?: string
  keyword?: string
  start_time?: string
  end_time?: string
}

/** 行为审计记录(截图/下载/上传,sys_audit_log) */
export interface SysAuditLog {
  id: number
  user_id: number | null
  username: string
  action: 'upload' | 'download' | 'screenshot' | string
  detail: string
  ip: string
  /** IP 归属地(后端查询时解析填充) */
  region: string
  user_agent: string
  created_at: string
}

export interface AuditLogQuery extends PageParams {
  action?: string
  username?: string
  keyword?: string
  start_time?: string
  end_time?: string
}

/** 公开安全设置(免鉴权,布局层读取) */
export interface PublicSettings {
  watermark_enabled: boolean
  /** 水印字色透明度(0.01~0.30) */
  watermark_opacity: number
  /** AI 审批节点全局开关 */
  ai_approval_enabled?: boolean
  /** 强制双重验证全局开关 */
  twofa_required?: boolean
  /** AI 助手全局开关(悬浮球显隐;缺省视为开启由组件 /api/ai/models 兜底) */
  ai_chat_enabled?: boolean
  /** 服务器进程时区(IANA 名,时间字符串无偏移,前端据此换算用户时区) */
  server_timezone?: string
}

export interface LoginLogQuery extends PageParams {
  username?: string
  success?: string
  client_ip?: string
}

// ---------- 第三方登录配置 ----------

export interface SysOauthConfig {
  id: number
  /** 提供方,如 wecom */
  provider: string
  name: string
  app_id: string
  agent_id: string
  app_secret?: string
  redirect_uri: string
  extra: string
  sort: number
  /** 1 启用 0 禁用 */
  enabled?: number
  remark: string
  created_at: string
  updated_at: string
}

export interface OauthConfigPayload {
  provider: string
  name?: string
  app_id?: string
  agent_id?: string
  app_secret?: string
  redirect_uri?: string
  extra?: string
  sort?: number
  remark?: string
}

// ---------- 天眼查 MCP 配置 ----------

/** 天眼查配置(GET /system/tianyancha/config) */
export interface TianyanchaConfig {
  /** 是否已配置(未配置时 CRM 端查询会报「天眼查未配置」) */
  configured: boolean
  /** MCP 端点(脱敏尾段) */
  endpoint: string
  /** 每日查询上限 */
  daily_limit: number
  /** 今日已用次数 */
  today_used: number
}

/** 保存天眼查配置(PUT /system/tianyancha/config;api_key 脱敏回显 ****尾4,不回填) */
export interface TianyanchaConfigPayload {
  endpoint: string
  api_key: string
  daily_limit?: number
}

// ---------- 通讯录同步(钉钉/飞书) ----------

/** 后端同步统计摘要原始形态(GET /enterprise/contact-sync/{platform}/status) */
export interface ContactSyncResultRaw {
  platform: string
  finished_at: string
  depts_created: number
  depts_updated: number
  depts_disabled: number
  users_updated: number
  users_bound: number
  users_created: number
  users_disabled: number
  op_errors: number
  error?: string
}

/** 通讯录同步状态(页面统一形态,由 ContactSyncResultRaw 映射而来) */
export interface ContactSyncStatus {
  /** 平台:dingtalk / feishu */
  platform: string
  /** 最近一次同步时间 */
  last_run_time: string
  /** success 已完成 / running 进行中 / failed 失败(后端无 running 标记,当前仅 success/failed) */
  status: 'success' | 'running' | 'failed'
  /** 同步结果摘要(如 成员:新增x/更新y) */
  summary: string
}

// ---------- 站点信息(网站基础元数据) ----------

/** 系统版本信息(GET /system/version,免鉴权) */
export interface SystemVersionInfo {
  version: string
  git_commit: string
  build_time: string
  go_version: string
}

export interface SysSiteConfig {
  id: number
  site_name: string
  logo_url: string
  favicon_url: string
  description: string
  hero_badge: string
  hero_title: string
  hero_subtitle: string
  theme: string
  stats_json: string
  modules_json: string
  modules_badge: string
  modules_title: string
  modules_desc: string
  hero_shot_url: string
  cta_title: string
  cta_highlight: string
  cta_subtitle: string
  contact_phone: string
  contact_email: string
  contact_address: string
  work_hours: string
  icp_beian: string
  public_security_beian: string
  public_security_beian_url: string
  keywords: string
  geo_region: string
  geo_placename: string
  geo_position: string
  analytics_code: string
  faq_json: string
  seo_site: string
  seo_baidu_token: string
  seo_indexnow_key: string
  seo_daily_quota: number
  copyright: string
  mcp_url: string
  created_at: string
  updated_at: string
}

export interface UpdateSiteConfigRequest {
  site_name?: string
  logo_url?: string
  favicon_url?: string
  description?: string
  hero_badge?: string
  hero_title?: string
  hero_subtitle?: string
  theme?: string
  stats_json?: string
  modules_json?: string
  modules_badge?: string
  modules_title?: string
  modules_desc?: string
  hero_shot_url?: string
  cta_title?: string
  cta_highlight?: string
  cta_subtitle?: string
  contact_phone?: string
  contact_email?: string
  contact_address?: string
  work_hours?: string
  icp_beian?: string
  public_security_beian?: string
  public_security_beian_url?: string
  keywords?: string
  geo_region?: string
  geo_placename?: string
  geo_position?: string
  analytics_code?: string
  faq_json?: string
  seo_site?: string
  seo_baidu_token?: string
  seo_indexnow_key?: string
  seo_daily_quota?: number
  copyright?: string
  mcp_url?: string
}

// ---------- 首页板块配置 ----------

export interface HomepageFeature {
  id: number
  module: string
  item_id: number
  sort: number
  item_name: string
  sub_info: string
}

export interface HomepageModule {
  id: number
  module: string
  module_name: string
  enabled: boolean
  sort: number
  features: HomepageFeature[]
}

export interface SysCurrency {
  id: number
  code: string
  name: string
  symbol: string
  rate_to_base: number
  is_base: number
  sort: number
  status: number
}
