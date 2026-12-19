import i18n from '../i18n'

/**
 * 后端错误码 → 界面语言。
 *
 * 后端信封 `{code,msg}` 的 code 是稳定错误码(见 qzt-go-server/pkg/xerror),
 * msg 目前多为中文自由文本。这里只对「通用、可确定语义」的码做映射,
 * 其余错误(表单校验等具体业务提示)保留后端 msg,避免吞掉细节。
 */
const CODE_KEYS: Record<number, string> = {
  // HTTP 协议级
  401: 'unauthorized',
  403: 'forbidden',
  404: 'notFound',
  429: 'tooMany',
  500: 'server',
  502: 'server',
  503: 'server',
  504: 'server',
  // xerror 系统/认证/账号常用码
  20101: 'tooMany',
  10101: 'unauthorized',
  10103: 'tokenInvalid',
  10105: 'tokenExpired',
  10108: 'loginLocked',
  10109: 'authFailed',
  10201: 'userNotFound',
  10207: 'duplicate',
  10208: 'pwdError',
}

/** 按错误码取当前语言文案;未知码回落后端 msg,再回落通用「请求失败」。 */
export function errorText(code?: number | null, fallback?: string): string {
  const key = code != null ? CODE_KEYS[code] : undefined
  if (key) {
    return i18n.t(`error.${key}`, { ns: 'common', defaultValue: fallback || undefined })
  }
  return fallback || i18n.t('error.requestFailed', { ns: 'common' })
}
