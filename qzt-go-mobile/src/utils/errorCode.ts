import i18n from '../i18n'

/**
 * 后端错误码 → 界面语言(与 admin 端 src/utils/errorCode.ts 同口径)。
 * 只映射通用、语义确定的码;其余保留后端 msg,避免吞掉表单校验等具体提示。
 */
const CODE_KEYS: Record<number, string> = {
  401: 'unauthorized',
  403: 'forbidden',
  404: 'notFound',
  429: 'tooMany',
  500: 'server',
  502: 'server',
  503: 'server',
  504: 'server',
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
