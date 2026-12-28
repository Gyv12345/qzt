import request from '../utils/request'
import type {
  ApiPayload,
  AuditLogQuery,
  PublicSettings,
  SysAuditLog,
  CreateConfigRequest,
  CreateRoleRequest,
  CreateUserRequest,
  DictPayload,
  HomepageModule,
  LoginLogQuery,
  MenuPayload,
  OauthConfigPayload,
  OperationLogQuery,
  PageParams,
  PageResult,
  ResetPasswordRequest,
  SysAPI,
  SysConfig,
  SysDict,
  SysLoginLog,
  SysMenu,
  SysOauthConfig,
  SysOperationLog,
  SysRole,
  SysSiteConfig,
  SystemVersionInfo,
  SysUser,
  TianyanchaConfig,
  TianyanchaConfigPayload,
  UpdateConfigRequest,
  UpdateRoleRequest,
  UpdateSiteConfigRequest,
  UpdateUserRequest,
  UserOption, SysCurrency } from '../types'
import type { BucketInfo, StorageConfig, StorageConfigPayload } from '../types/storage'
import type {
  AiCurrentModel,
  AiModel,
  AiModelKind,
  AiModelPayload,
  AiProxyLog,
  AiProxyLogDetail,
  AiProxyLogQuery,
  AiProxyStats,
} from '../types/ai'

// ---------- 用户管理 ----------

export const listUsers = (params?: PageParams & { keyword?: string }) =>
  request.get<unknown, PageResult<SysUser>>('/system/users', { params })

/** 用户简表(仅登录无 RBAC):业务页面负责人显示/选择器用,不触发权限报错 */
export const listUserOptions = (limit = 100) =>
  request.get<unknown, { list: UserOption[] }>('/system/users/options', {
    params: { limit },
  })

// listAllUsers 循环分页拉取全部用户(后端 page_size 上限 100)。
// 供用户管理页左侧部门树前端过滤使用,用户量通常不大。
export const listAllUsers = async (): Promise<SysUser[]> => {
  const pageSize = 100
  let page = 1
  const all: SysUser[] = []
  while (true) {
    const res = await listUsers({ page, page_size: pageSize })
    all.push(...res.list)
    if (all.length >= res.total || res.list.length === 0) break
    page++
  }
  return all
}

export const createUser = (data: CreateUserRequest) => request.post('/system/users', data)

export const updateUser = (id: number, data: UpdateUserRequest) =>
  request.put(`/system/users/${id}`, data)

// 重置用户密码(管理员,无需旧密码);重置后该用户所有会话失效且登录失败锁定解除
export const resetUserPassword = (id: number, data: ResetPasswordRequest) =>
  request.put(`/system/users/${id}/reset-password`, data)

/** 管理员重置指定用户的双重验证(清除验证器绑定并踢下线) */
export const resetUser2FA = (id: number) => request.put(`/system/users/${id}/reset-2fa`)

export const deleteUser = (id: number) => request.delete(`/system/users/${id}`)

// ---------- 角色管理 ----------

export const listRoles = (params?: PageParams) =>
  request.get<unknown, PageResult<SysRole>>('/system/roles', { params })

export const listAllRoles = () => request.get<unknown, SysRole[]>('/system/roles/all')

export const getRole = (id: number) => request.get<unknown, SysRole>(`/system/roles/${id}`)

export const createRole = (data: CreateRoleRequest) => request.post('/system/roles', data)

export const updateRole = (id: number, data: UpdateRoleRequest) =>
  request.put(`/system/roles/${id}`, data)

export const deleteRole = (id: number) => request.delete(`/system/roles/${id}`)

export const setRoleMenus = (id: number, menuIds: number[]) =>
  request.put(`/system/roles/${id}/menus`, { menu_ids: menuIds })

// ---------- 菜单管理 ----------

export const getMenuTree = () => request.get<unknown, SysMenu[]>('/system/menus/tree')

export const createMenu = (data: MenuPayload) => request.post('/system/menus', data)

export const updateMenu = (id: number, data: MenuPayload) =>
  request.put(`/system/menus/${id}`, data)

export const deleteMenu = (id: number) => request.delete(`/system/menus/${id}`)

// ---------- API 管理 ----------

export const listApis = (params?: PageParams) =>
  request.get<unknown, PageResult<SysAPI>>('/system/apis', { params })

export const listAllApis = () => request.get<unknown, SysAPI[]>('/system/apis/all')

export const createApi = (data: ApiPayload) => request.post('/system/apis', data)

export const updateApi = (id: number, data: ApiPayload) => request.put(`/system/apis/${id}`, data)

export const deleteApi = (id: number) => request.delete(`/system/apis/${id}`)

// ---------- 字典管理 ----------

export const listDicts = (params?: PageParams & { keyword?: string }) =>
  request.get<unknown, PageResult<SysDict>>('/system/dicts', { params })

export const listAllDicts = () => request.get<unknown, SysDict[]>('/system/dicts/all')

export const createDict = (data: DictPayload) => request.post('/system/dicts', data)

export const updateDict = (id: number, data: DictPayload) =>
  request.put(`/system/dicts/${id}`, data)

export const deleteDict = (id: number) => request.delete(`/system/dicts/${id}`)

// ---------- 系统配置 ----------

export const listConfigs = (group?: string) =>
  request.get<unknown, SysConfig[]>('/system/configs', { params: group ? { group } : {} })

export const createConfig = (data: CreateConfigRequest) => request.post('/system/configs', data)

export const updateConfig = (id: number, data: UpdateConfigRequest) =>
  request.put(`/system/configs/${id}`, data)

export const deleteConfig = (id: number) => request.delete(`/system/configs/${id}`)

export const batchUpdateConfigs = (items: { key: string; value: string }[]) =>
  request.put('/system/configs', { items })

export const refreshConfigCache = () => request.post('/system/configs/refresh')

// ---------- 安全与水印 ----------

/** 公开安全设置(免鉴权;布局层读水印开关) */
export const getPublicSettings = () => request.get<unknown, PublicSettings>('/system/public-settings')

/** 上报行为审计(截图/前端下载;登录用户均可调) */
export const reportAudit = (action: string, detail: string) =>
  request.post('/system/audit-logs', { action, detail })

export const listAuditLogs = (params?: AuditLogQuery) =>
  request.get<unknown, PageResult<SysAuditLog>>('/system/audit-logs', { params })

// ---------- 操作日志 ----------

export const listOperationLogs = (params?: OperationLogQuery) =>
  request.get<unknown, PageResult<SysOperationLog>>('/system/operation-logs', { params })

export const deleteOperationLog = (id: number) => request.delete(`/system/operation-logs/${id}`)

export const clearOperationLogs = () => request.delete('/system/operation-logs')

// ---------- 登录日志 ----------

export const listLoginLogs = (params?: LoginLogQuery) =>
  request.get<unknown, PageResult<SysLoginLog>>('/system/login-logs', { params })

// ---------- 数据重置(危险操作) ----------

/** 一键清理业务数据:清空客户/线索/商机/合同/跟进/员工/凭证/进销存等,系统配置不受影响 */
export const resetBusinessData = (confirm: string) =>
  request.post('/system/reset', { confirm })

// ---------- 第三方登录配置 ----------

export const listOauthConfigs = () =>
  request.get<unknown, SysOauthConfig[]>('/system/oauth-configs')

export const createOauthConfig = (data: OauthConfigPayload) =>
  request.post('/system/oauth-configs', data)

export const updateOauthConfig = (id: number, data: OauthConfigPayload) =>
  request.put(`/system/oauth-configs/${id}`, data)

export const deleteOauthConfig = (id: number) => request.delete(`/system/oauth-configs/${id}`)

/** 启用/禁用第三方登录 */
export const setOauthConfigEnable = (id: number, enabled: number) =>
  request.put(`/system/oauth-configs/${id}/enable`, { enabled })

// ---------- 天眼查 MCP 配置 ----------

/** 天眼查配置(api_key 不回显,endpoint 为脱敏尾段) */
export const getTianyanchaConfig = () =>
  request.get<unknown, TianyanchaConfig>('/system/tianyancha/config')

/** 保存天眼查配置(api_key 脱敏回显 ****尾4) */
export const updateTianyanchaConfig = (data: TianyanchaConfigPayload) =>
  request.put('/system/tianyancha/config', data)

// ---------- 站点信息 ----------

export const getSiteConfig = () => request.get<unknown, SysSiteConfig>('/system/site-config')

export const updateSiteConfig = (data: UpdateSiteConfigRequest) =>
  request.put('/system/site-config', data)

// ---------- 系统版本 ----------

/** 系统版本信息(免鉴权):「关于系统」弹窗与部署核验用 */
export const getVersion = () => request.get<unknown, SystemVersionInfo>('/system/version')

// ---------- 首页板块配置 ----------

export const getHomepageConfig = () =>
  request.get<unknown, { list: HomepageModule[] }>('/system/homepage-config')

export const toggleHomepageModule = (module: string, enabled: boolean) =>
  request.put('/system/homepage-config/toggle', { module, enabled })

export const syncHomepageFeatures = (module: string, itemIds: number[]) =>
  request.put('/system/homepage-config/sync', { module, item_ids: itemIds })

export const removeHomepageFeature = (id: number) =>
  request.delete(`/system/homepage-config/features/${id}`)

/** 单条精选开关+排序(业务列表页「上官网」用): featured=false 移出; sort 仅 featured=true 时生效 */
export const setHomepageFeature = (module: string, itemId: number, featured: boolean, sort?: number) =>
  request.put('/system/homepage-config/feature', {
    module,
    item_id: itemId,
    featured,
    ...(sort !== undefined ? { sort } : {}),
  })

// ---------- 文件存储(存储配置 + 文件列表) ----------

/** 存储配置列表(密钥已脱敏,形如 ****abcd) */
export const listStorageConfigs = () =>
  request.get<unknown, StorageConfig[]>('/system/storage/configs')

/** 新建存储配置 */
export const createStorageConfig = (data: StorageConfigPayload) =>
  request.post('/system/storage/configs', data)

/** 更新存储配置(密钥留空或 **** 开头表示不修改) */
export const updateStorageConfig = (id: number, data: StorageConfigPayload) =>
  request.put(`/system/storage/configs/${id}`, data)

/** 启用配置(同一时刻仅一个生效;切换仅影响新上传,无需重启) */
export const activateStorageConfig = (id: number) =>
  request.post(`/system/storage/configs/${id}/activate`)

/** 测试存储连通性(写入/读取探测文件) */
export const testStorageConfig = (id: number) =>
  request.post(`/system/storage/configs/${id}/test`)

/** 删除存储配置(当前生效配置后端会拒绝) */
export const deleteStorageConfig = (id: number) =>
  request.delete(`/system/storage/configs/${id}`)

/** 存储文件分页列表 */
/** 桶概览(当前生效存储:对象数/用量/地域;OSS 统计为前一日口径) */
export const getBucketInfo = () => request.get<unknown, BucketInfo>('/system/storage/bucket-info')

// ---------- AI 模型档案(P30) ----------

/** 模型档案列表(api_key 已脱敏,形如 ****abcd;kind 筛选 chat/embedding,不传=全部) */
export const listAiModels = (kind?: AiModelKind) =>
  request.get<unknown, AiModel[]>('/system/ai/models', { params: kind ? { kind } : undefined })

/** 新建模型档案 */
export const createAiModel = (data: AiModelPayload) => request.post('/system/ai/models', data)

/** 更新模型档案(api_key 传 **** 开头表示不修改) */
export const updateAiModel = (id: number, data: AiModelPayload) =>
  request.put(`/system/ai/models/${id}`, data)

/** 删除模型档案(默认档案后端会拒绝) */
export const deleteAiModel = (id: number) => request.delete(`/system/ai/models/${id}`)

/** 启用模型档案(热切换,立即生效,无需重启) */
export const activateAiModel = (id: number) => request.post(`/system/ai/models/${id}/activate`)

/** 拉取 OpenAI 兼容端点的可用模型列表(GET {base_url}/models;id>0 复用已存密钥,api_key 传明文则优先) */
export const listRemoteAiModels = (data: { id?: number; base_url?: string; api_key?: string }) =>
  request.post<unknown, { models: string[] }>('/system/ai/models/remote', data)

/** 当前生效模型(kind 默认 chat;source=env 表示仍走环境变量配置) */
export const getCurrentAiModel = (kind: AiModelKind = 'chat') =>
  request.get<unknown, AiCurrentModel>('/system/ai/models/current', { params: { kind } })

// ---------- 模型代理日志 ----------

/** 模型代理调用明细列表(分页;不含提示词/回复正文) */
export const listAiProxyLogs = (params?: AiProxyLogQuery) =>
  request.get<unknown, PageResult<AiProxyLog>>('/system/ai/proxy-logs', { params })

/** 模型代理调用日志详情(含 prompt_json / response_text) */
export const getAiProxyLog = (id: number) =>
  request.get<unknown, AiProxyLogDetail>(`/system/ai/proxy-logs/${id}`)

/** 模型代理用量统计(汇总/按员工/按日/按模型) */
export const getAiProxyStats = (params?: { start_time?: string; end_time?: string }) =>
  request.get<unknown, AiProxyStats>('/system/ai/proxy-stats', { params })

// ── 币种与汇率 ──
export const listCurrencies = (params?: { page?: number; page_size?: number }) =>
  request.get<unknown, PageResult<SysCurrency>>('/system/currencies', { params })
/** 启用币种简表:首屏异步预载的次要数据,失败静默回落基准币种(与 currency store 的降级语义一致) */
export const listEnabledCurrencies = () =>
  request.get<unknown, SysCurrency[]>('/system/currencies/enabled', { silent: true })
export const createCurrency = (data: Partial<SysCurrency>) => request.post('/system/currencies', data)
export const updateCurrency = (id: number, data: Partial<SysCurrency>) =>
  request.put(`/system/currencies/${id}`, data)
export const deleteCurrency = (id: number) => request.delete(`/system/currencies/${id}`)
