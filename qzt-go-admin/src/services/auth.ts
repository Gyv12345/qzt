import { rawRequest } from '../utils/request'
import request from '../utils/request'
import { useAuthStore } from '../stores/auth'
import type {
  ApiResponse,
  ChangePasswordRequest,
  CreateApiKeyResult,
  CaptchaResult,
  CreateConnectCodeResult,
  LoginResult,
  McpToolset,
  SysApiKey,
  SysMenu,
  SysUser,
  Setup2FAResult,
  UpdateProfileRequest,
} from '../types'

/** 登录入参(验证码开关开启时 captcha 必填) */
export interface LoginPayload {
  username: string
  password: string
  captcha_id?: string
  captcha_code?: string
}

/** 登录:need_2fa=true 时返回票据不写 token,由调用方走 login2FA */
export async function login(payload: LoginPayload): Promise<LoginResult> {
  const res = await rawRequest.post<ApiResponse<LoginResult>>('/system/auth/login', payload)
  const body = res.data
  if (body.code !== 0) {
    throw new Error(body.msg || '登录失败')
  }
  if (!body.data.need_2fa) {
    useAuthStore.getState().setTokens(body.data)
  }
  return body.data
}

/** 2FA 登录二次验证,成功后写入 token */
export async function login2FA(ticket: string, code: string, trustDevice = false): Promise<LoginResult> {
  const res = await rawRequest.post<ApiResponse<LoginResult>>('/system/auth/login/2fa', { ticket, code, trust_device: trustDevice })
  const body = res.data
  if (body.code !== 0) {
    throw new Error(body.msg || '二次验证失败')
  }
  useAuthStore.getState().setTokens(body.data)
  return body.data
}

/** 获取登录图形验证码 */
export const getCaptcha = () =>
  rawRequest.get<ApiResponse<CaptchaResult>>('/system/auth/captcha').then((r) => r.data.data!)

/** 加载当前用户资料、权限、菜单树 */
export async function fetchUserInfo(): Promise<void> {
  const [profile, permissions, menus] = await Promise.all([
    request.get<unknown, SysUser>('/system/auth/profile'),
    request.get<unknown, string[]>('/system/auth/permissions'),
    request.get<unknown, SysMenu[]>('/system/menus/user'),
  ])
  useAuthStore.getState().setUserInfo({ profile, permissions, menus })
}

/** 登出(忽略后端调用失败) */
export async function logout(): Promise<void> {
  try {
    await request.post('/system/auth/logout')
  } catch {
    // 即使失败也清理本地状态
  }
  useAuthStore.getState().clearAuth()
}

/** 启动引导:拉取公共配置(免鉴权) */
export async function fetchPublicConfigs(): Promise<Record<string, string>> {
  try {
    const res = await rawRequest.get<ApiResponse<Record<string, string>>>('/api/configs/public')
    if (res.data.code === 0) return res.data.data ?? {}
  } catch {
    // 忽略,引导配置非必需
  }
  return {}
}

// ---------- 个人中心(仅 JWT 鉴权,无 RBAC) ----------

/** 修改个人信息,返回更新后的用户对象 */
export const updateProfile = (data: UpdateProfileRequest) =>
  request.put<unknown, SysUser>('/system/auth/profile', data)

/** 修改密码(成功后后端使全部会话失效,前端需重新登录) */
export const changePassword = (data: ChangePasswordRequest) =>
  request.put('/system/auth/password', data)

/** 生成 2FA 绑定密钥(一次性展示 secret 与 otpauth URL) */
export const setup2FA = () =>
  request.post<unknown, Setup2FAResult>('/system/auth/2fa/setup', {})

/** 确认开启 2FA(成功后后端踢下线,前端需重新登录) */
export const enable2FA = (secret: string, code: string) =>
  request.put('/system/auth/2fa/enable', { secret, code })

/** 关闭 2FA(需密码确认,成功后后端踢下线) */
export const disable2FA = (password: string) =>
  request.post('/system/auth/2fa/disable', { password })

/** 获取企业微信绑定二维码 URL(企业微信未启用时业务报错) */
export const getWecomBindQrcode = () =>
  request.get<unknown, { url: string; state: string }>('/system/auth/wecom/bind-qrcode')

/** 企业微信绑定回调(公开接口,跨设备扫码用,无需JWT) */
export const bindWecomCallback = (data: { code: string; state: string }) =>
  request.post('/system/auth/wecom/bind-callback', data)

/** 查询企业微信绑定状态(桌面端轮询用) */
export const checkWecomBindStatus = () =>
  request.get<unknown, { bound: boolean; wecom_user_id: string }>('/system/auth/wecom/bind-status')

/** 解绑企业微信 */
export const unbindWecom = () => request.delete('/system/auth/wecom/bind')

// ---------- API Key ----------

export const listApiKeys = () => request.get<unknown, SysApiKey[]>('/system/api-keys')

/** MCP 工具集目录(含各集工具数,勾选 UI 数据源) */
export const getApiKeyToolsets = () =>
  request.get<unknown, McpToolset[]>('/system/api-keys/toolsets')

/** 创建 API Key,明文密钥仅在响应中返回一次;toolsets 为空数组 = 不限制 */
export const createApiKey = (name: string, toolsets: string[] = []) =>
  request.post<unknown, CreateApiKeyResult>('/system/api-keys', { name, toolsets })

/** 更新 API Key(名称/工具集,只传要改的字段) */
export const updateApiKey = (id: number, data: { name?: string; toolsets?: string[] }) =>
  request.put(`/system/api-keys/${id}`, data)

export const deleteApiKey = (id: number) => request.delete(`/system/api-keys/${id}`)

export const disableApiKey = (id: number) => request.put(`/system/api-keys/${id}/disable`)

/** 生成 MCP 连接授权码(10 分钟有效、一次性),供 WorkBuddy 等客户端激活脚本兑换全量 Key */
export const createConnectCode = () =>
  request.post<unknown, CreateConnectCodeResult>('/system/api-keys/connect-codes')

// ---------- 企业微信扫码登录(免鉴权) ----------

export interface WecomLoginStatusResult {
  status: 'waiting' | 'success' | 'expired' | 'error'
  message?: string
  access_token?: string
  refresh_token?: string
  access_expire?: number
  user_id?: number
  username?: string
  nickname?: string
}

/** 查询已启用的第三方登录渠道(免鉴权,登录页判断显隐) */
export async function listEnabledOauth(): Promise<string[]> {
  try {
    const res = await rawRequest.get<
      ApiResponse<Array<{ provider: string; enabled: number; name?: string }>>
    >('/system/oauth-configs/enabled')
    if (res.data.code === 0) {
      return (res.data.data ?? []).map((c) => c.provider)
    }
  } catch {
    // 忽略,登录入口显隐非必需
  }
  return []
}

/** 获取企业微信扫码登录授权 URL(免鉴权)。mode: scan 桌面轮询出码 / app 手机同步登录 */
export async function getWecomLoginQrcode(
  mode: 'scan' | 'app' = 'scan',
): Promise<{ url: string; state: string }> {
  const res = await rawRequest.get<ApiResponse<{ url: string; state: string }>>(
    '/system/auth/wecom/qrcode',
    { params: { mode } },
  )
  const body = res.data
  if (body.code !== 0) {
    throw new Error(body.msg || '获取企业微信登录链接失败')
  }
  return body.data
}

/** 桌面端轮询扫码登录状态(免鉴权) */
export async function pollWecomLoginStatus(state: string): Promise<WecomLoginStatusResult> {
  const res = await rawRequest.get<ApiResponse<WecomLoginStatusResult>>(
    '/system/auth/wecom/login-status',
    { params: { state } },
  )
  const body = res.data
  if (body.code !== 0) {
    throw new Error(body.msg || '查询登录状态失败')
  }
  return body.data
}
