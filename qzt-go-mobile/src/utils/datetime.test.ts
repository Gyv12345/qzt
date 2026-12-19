import { describe, expect, it } from 'vitest'
import { formatDateOnly, formatDateTime } from './datetime'

describe('formatDateTime', () => {
  it('空值与纯日期', () => {
    expect(formatDateTime(undefined)).toBe('-')
    expect(formatDateTime('2026-12-16')).toBe('2026-12-16')
  })

  it('按服务器时区解释并换算到用户时区', () => {
    // 测试进程 TZ=UTC,服务器时区默认 Asia/Shanghai(UTC+8)
    expect(formatDateTime('2026-12-16 13:19:41')).toBe('2026-12-16 05:19')
  })

  it('非法时间原样返回', () => {
    expect(formatDateTime('not-a-date')).toBe('not-a-date')
  })
})

describe('formatDateOnly', () => {
  it('只取日期部分', () => {
    expect(formatDateOnly('2026-08-04T00:00:00+08:00')).toBe('2026-08-04')
    expect(formatDateOnly(null)).toBe('-')
  })
})
