import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import { useSettingsStore } from '../stores/settings'

/**
 * datetime.ts 移动端时间展示工具(与 admin 端 src/utils/datetime.ts 同款口径)。
 *
 * 背景:后端时间字符串不带偏移(如 "2026-12-16 13:19:41"),时区为服务器进程时区。
 * 展示时按「服务器时区解释 → 用户时区显示」换算;纯日期字段(YYYY-MM-DD)不换算。
 *
 * 服务器时区口径:admin 端的 server_timezone 由 /system/public-settings 下发;
 * 移动端 /api/configs/public 仅返回 sys_config 的 is_public 项,不含 server_timezone,
 * 因此本文件暂不从接口取服务器时区,保持默认 Asia/Shanghai(setServerTimezone
 * 保留供未来接线)。用户在设置面板手动选择的时区优先;时区为空 = 设备时区,
 * 多数用户设备时区与服务器时区一致,显示不变。
 */
dayjs.extend(utc)
dayjs.extend(timezone)

/** 服务器时区(缺省按上海;移动端暂未从接口下发,见文件头口径说明) */
let serverTimezone = 'Asia/Shanghai'

export function setServerTimezone(tz?: string | null) {
  if (tz && /\//.test(tz)) serverTimezone = tz
}

/** 用户时区:设置面板手动时区优先,否则设备时区;显式传 override 再优先 */
export function getUserTimezone(override?: string | null): string {
  if (override) return override
  const manual = useSettingsStore.getState().timezone
  if (manual) return manual
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || serverTimezone
  } catch {
    return serverTimezone
  }
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export interface FormatOptions {
  /** 用户时区覆盖(不传=自动取设置面板/设备时区) */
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
    return raw
  }
}

/** 只要日期部分(纯日期字段/日期时间都适用),不换算 */
export function formatDateOnly(value?: string | null): string {
  if (!value) return '-'
  return String(value).slice(0, 10)
}
