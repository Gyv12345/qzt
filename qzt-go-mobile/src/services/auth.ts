import { rawRequest } from '../utils/request'
import request from '../utils/request'
import { useAuthStore } from '../stores/auth'
import type { ApiResponse, LoginResult, SysMenu, SysUser } from '../types'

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
  rawRequest.get<ApiResponse<{ captcha_id: string; image: string }>>('/system/auth/captcha').then((r) => r.data.data!)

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

/** 更新个人资料(昵称/头像/邮箱/手机) */
export function updateProfile(data: {
  nickname?: string
  email?: string
  phone?: string
  avatar?: string
}) {
  return request.put('/system/auth/profile', data)
}

/** 修改密码 */
export function changePassword(data: { old_password: string; new_password: string }) {
  return request.put('/system/auth/password', data)
}

// ---------- 企业微信扫码登录(免鉴权) ----------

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

/** 获取企业微信扫码登录授权 URL(免鉴权)。mode: scan 桌面轮询出码 / app 手机企微内同步登录 */
export async function getWecomLoginQrcode(
  mode: 'scan' | 'app' = 'app',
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

// ---------- 微信服务号(免登录 + 通知绑定) ----------

/** 获取微信网页授权登录 URL(免鉴权,仅在微信内置浏览器内可静默授权) */
export async function getWechatLoginURL(): Promise<string> {
  const res = await rawRequest.get<ApiResponse<{ url: string }>>(
    '/system/auth/wechat/login-url',
  )
  const body = res.data
  if (body.code !== 0) {
    throw new Error(body.msg || '获取微信登录链接失败')
  }
  return body.data.url
}

/** 获取微信绑定授权 URL(需登录态,微信浏览器内跳转) */
export function getWechatBindURL(): Promise<{ url: string; state: string }> {
  return request.get<unknown, { url: string; state: string }>('/system/auth/wechat/bind-url')
}

/** 用微信授权 code 绑定到当前用户 */
export function wechatBind(code: string, state: string): Promise<void> {
  return request.post('/system/auth/wechat/bind', { code, state })
}

/** 解绑微信服务号 */
export function wechatUnbind(): Promise<void> {
  return request.delete('/system/auth/wechat/bind')
}

/** 查询当前用户微信绑定状态 */
export function getWechatBindStatus(): Promise<{ bound: boolean; openid: string }> {
  return request.get<unknown, { bound: boolean; openid: string }>(
    '/system/auth/wechat/bind-status',
  )
}
