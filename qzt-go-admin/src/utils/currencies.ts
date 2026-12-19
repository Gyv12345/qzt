/**
 * 币种注册表(P0 前端展示用;P3 起由后端 sys_currency 驱动,此表仅作兜底)。
 */
export interface CurrencyDef {
  code: string
  symbol: string
  name: string
}

export const CURRENCIES: CurrencyDef[] = [
  { code: 'CNY', symbol: '¥', name: '人民币' },
  { code: 'USD', symbol: '$', name: '美元' },
  { code: 'EUR', symbol: '€', name: '欧元' },
  { code: 'JPY', symbol: '¥', name: '日元' },
  { code: 'HKD', symbol: 'HK$', name: '港币' },
  { code: 'GBP', symbol: '£', name: '英镑' },
]

export const DEFAULT_CURRENCY = 'CNY'

export function currencyOf(code: string | undefined): CurrencyDef {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0]
}
