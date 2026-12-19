import { useSettingsStore } from '../stores/settings'

/**
 * 全站金额展示格式化。
 * 记账口径:单据金额为基准币种(恒 CNY);显示层按 settings.displayCurrency
 * 换算(基准币金额 ÷ 该币对基准换算率)。移动端暂无币种档案缓存,内置
 * 兜底换算表(与后端 sys_currency 种子同源);币种上线维护后如需精确值,
 * 由后续版本接入 /system/currencies/enabled 拉取。空值/非法值兜底 ¥0.00。
 */
/** 兜底换算率(1 该币 = N CNY),与后端 sys_currency 种子同源 */
const RATES: Record<string, number> = {
  CNY: 1,
  USD: 7.2,
  EUR: 7.8,
  JPY: 0.048,
  HKD: 0.92,
  GBP: 9.1,
}

const SYMBOLS: Record<string, string> = {
  CNY: '¥',
  USD: '$',
  EUR: '€',
  JPY: '¥',
  HKD: 'HK$',
  GBP: '£',
}

export function money(v: string | number | null | undefined, symbol = '¥'): string {
  const n = Number(v ?? 0)
  if (Number.isNaN(n)) return `${symbol}0.00`
  let shown = n
  let sym = symbol
  const display = useSettingsStore.getState().displayCurrency || 'CNY'
  if (display !== 'CNY') {
    const rate = RATES[display]
    if (rate) {
      shown = n / rate
      sym = SYMBOLS[display] ?? display
    }
  }
  return `${sym}${shown.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
