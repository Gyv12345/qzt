import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { Toast } from 'antd-mobile'
import type { ApiResponse, LoginResult } from '../types'
import { useAuthStore } from '../stores/auth'
import { errorText } from './errorCode'

/** 不经过拦截器的裸实例,用于登录/刷新令牌 */
export const rawRequest = axios.create({ baseURL: '/prod-api', timeout: 15000 })

const request = axios.create({ baseURL: '/prod-api', timeout: 15000 })

request.interceptors.request.use((config) => {
  const { accessToken } = useAuthStore.getState()
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

/** 单飞的刷新令牌流程 */
let refreshing: Promise<boolean> | null = null

function tryRefresh(): Promise<boolean> {
  if (!refreshing) {
    const doRefresh = async (): Promise<boolean> => {
      const { refreshToken, setTokens } = useAuthStore.getState()
      if (!refreshToken) return false
      try {
        const res = await rawRequest.post<ApiResponse<LoginResult>>('/system/auth/refresh', {
          refresh_token: refreshToken,
        })
        if (res.data.code === 0) {
          setTokens(res.data.data)
          return true
        }
      } catch {
        // fallthrough
      }
      return false
    }
    refreshing = doRefresh().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

function toLogin() {
  useAuthStore.getState().clearAuth()
  if (window.location.pathname !== '/login') {
    window.location.href = '/login'
  }
}

interface RetriedConfig extends InternalAxiosRequestConfig {
  __retried?: boolean
}

request.interceptors.response.use(
  (response) => {
    const body = response.data as ApiResponse
    if (body && typeof body.code === 'number') {
      if (body.code === 0) return body.data
      const text = errorText(body.code, body.msg)
      Toast.show({ icon: 'fail', content: text })
      return Promise.reject(new Error(text))
    }
    return response.data
  },
  async (error: AxiosError<ApiResponse>) => {
    const { response, config } = error
    const retried = config as RetriedConfig | undefined
    const url = config?.url ?? ''

    // 登录/刷新接口的 401 直接走登录页逻辑
    const isAuthApi = url.includes('/system/auth/login') || url.includes('/system/auth/refresh')

    if (response?.status === 401 && retried && !retried.__retried && !isAuthApi) {
      retried.__retried = true
      const ok = await tryRefresh()
      if (ok) {
        const { accessToken } = useAuthStore.getState()
        retried.headers.Authorization = `Bearer ${accessToken}`
        return request(retried)
      }
      Toast.show({ content: errorText(10105) })
      toLogin()
      return Promise.reject(error)
    }

    if (response?.status === 401) {
      Toast.show({ content: errorText(10105) })
      toLogin()
    } else if (response?.status === 403) {
      Toast.show({ icon: 'fail', content: errorText(403, response.data?.msg) })
    } else {
      Toast.show({
        icon: 'fail',
        content: errorText(response?.status, response?.data?.msg),
      })
    }
    return Promise.reject(error)
  },
)

export default request
