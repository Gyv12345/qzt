import { describe, expect, it } from 'vitest'
import { dateTimeRender, formatDateOnly, formatDateTime } from './datetime'

describe('formatDateTime', () => {
  it('空值返回 -', () => {
    expect(formatDateTime(undefined)).toBe('-')
    expect(formatDateTime('')).toBe('-')
  })

  it('纯日期不换算', () => {
    expect(formatDateTime('2026-12-16')).toBe('2026-12-16')
  })

  it('按服务器时区解释再换到目标时区', () => {
    // 默认服务器时区 Asia/Shanghai(UTC+8):13:19:41 → UTC 05:19
    expect(formatDateTime('2026-12-16 13:19:41', { tz: 'UTC' })).toBe('2026-12-16 05:19')
    expect(formatDateTime('2026-12-16 13:19:41', { tz: 'Asia/Shanghai' })).toBe('2026-12-16 13:19')
  })

  it('无法解析的原样返回', () => {
    expect(formatDateTime('not-a-date')).toBe('not-a-date')
  })
})

describe('formatDateOnly', () => {
  it('截取日期部分', () => {
    expect(formatDateOnly('2026-08-04T00:00:00+08:00')).toBe('2026-08-04')
    expect(formatDateOnly(null)).toBe('-')
  })
})

describe('dateTimeRender', () => {
  it('按 dataIndex 取原始值并换算时区', () => {
    const entity = { created_at: '2026-12-16 13:19:41' }
    const schema = { dataIndex: 'created_at' } as never
    expect(dateTimeRender('fallback', entity, 0, undefined, schema)).toBe('2026-12-16 05:19')
  })

  it('取不到值时回退默认渲染', () => {
    const fallback = 'fallback'
    expect(dateTimeRender(fallback, {}, 0, undefined, { dataIndex: 'missing' } as never)).toBe(fallback)
  })
})
