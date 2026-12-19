import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import type { ProColumns } from '@ant-design/pro-components'
import type { ReactNode } from 'react'

/**
 * datetime.ts 全站时间展示工具。
 *
 * 背景:后端时间字符串不带偏移(如 "2026-12-16 13:19:41",原生端按此格式严格解析,
 * 不能改接口格式),时区为服务器进程时区(public-settings 下发的 server_timezone)。
 * 展示时按「服务器时区解释 → 用户时区显示」换算;纯日期字段(YYYY-MM-DD)不换算。
 */
dayjs.extend(utc)
dayjs.extend(timezone)

/** 服务器时区(启动时由 public-settings 注入;缺省按上海) */
let serverTimezone = 'Asia/Shanghai'

export function setServerTimezone(tz?: string | null) {
  if (tz && /\//.test(tz)) serverTimezone = tz
}

export function getServerTimezone(): string {
  return serverTimezone
}

/** 用户时区:手动覆盖优先,否则浏览器/设备时区 */
export function getUserTimezone(override?: string | null): string {
  if (override) return override
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || serverTimezone
  } catch {
    return serverTimezone
  }
}

/** 所有可选时区(设置面板下拉用;浏览器不支持枚举时给常用列表) */
export function listTimezones(): string[] {
  const anyIntl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] }
  try {
    const all = anyIntl.supportedValuesOf?.('timeZone')
    if (all?.length) return all
  } catch {
    // ignore
  }
  return ['Asia/Shanghai', 'Asia/Tokyo', 'Asia/Singapore', 'Europe/Berlin', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'UTC']
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export interface FormatOptions {
  /** 用户时区覆盖(不传=自动) */
  tz?: string | null
  /** 输出格式(默认 YYYY-MM-DD HH:mm) */
  format?: string
}

/**
 * 格式化后端时间字符串并换算到用户时区。
 * - 空值返回 '-' / fallback
 * - 纯日期(YYYY-MM-DD)不换算,按原样显示
 * - 无法解析时原样返回,避免把后端值吞掉
 */
export function formatDateTime(value?: string | null, opts: FormatOptions = {}): string {
  if (!value) return '-'
  const raw = String(value).trim()
  if (DATE_ONLY.test(raw)) return raw
  let d
  try {
    d = dayjs.tz(raw, serverTimezone)
  } catch {
    // 非法时间字符串时 timezone 插件会抛 RangeError:原样返回后端值
    return raw
  }
  if (!d.isValid()) return raw
  try {
    const converted = d.tz(getUserTimezone(opts.tz))
    return converted.isValid() ? converted.format(opts.format ?? 'YYYY-MM-DD HH:mm') : raw
  } catch {
    // 无法解析的时间原样返回,避免把后端值吞掉或抛 RangeError
    return raw
  }
}

/** 只要日期部分(纯日期字段/日期时间都适用),不换算 */
export function formatDateOnly(value?: string | null): string {
  if (!value) return '-'
  return String(value).slice(0, 10)
}

/**
 * ProTable 列渲染:配合 valueType:'dateTime' 使用,替代其无时区换算的裸渲染。
 * 取 schema.dataIndex 对应的原始值,按「服务器时区解释 → 用户时区显示」;
 * 取不到值时回退默认渲染 dom。
 */
export function dateTimeRender<T extends object>(
  dom: ReactNode,
  entity: T,
  _index: number,
  _action?: unknown,
  schema?: ProColumns<T>,
): ReactNode {
  const key = schema?.dataIndex
  const raw = typeof key === 'string' ? (entity as Record<string, unknown>)[key] : undefined
  if (typeof raw !== 'string' || !raw) return dom
  return formatDateTime(raw)
}
