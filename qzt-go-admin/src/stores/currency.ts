import { create } from 'zustand'
import { listEnabledCurrencies } from '../services/system'
import type { SysCurrency } from '../types'

/**
 * 币种 store:启用币种缓存 + 换算率查询。
 * 系统以基准币种(is_base=1,恒 CNY)记账;显示层按 settings.displayCurrency 换算。
 */
interface CurrencyState {
  currencies: SysCurrency[]
  loaded: boolean
  load: () => Promise<void>
  /** 基准币种 code(is_base=1,缺省 CNY) */
  baseCode: () => string
  /** 指定 code 的换算率(1 该币 = rate 基准币);未知币种返回 1 */
  rateOf: (code: string) => number
  /** 指定 code 的币种档案;未知返回 undefined */
  of: (code: string) => SysCurrency | undefined
}

export const useCurrencyStore = create<CurrencyState>()((set, get) => ({
  currencies: [],
  loaded: false,

  load: async () => {
    if (get().loaded) return
    try {
      const list = await listEnabledCurrencies()
      set({ currencies: list ?? [], loaded: true })
    } catch {
      // 拉取失败保持未加载,下次再试;展示回落基准币种
    }
  },

  baseCode: () => get().currencies.find((c) => c.is_base === 1)?.code ?? 'CNY',

  rateOf: (code) => get().currencies.find((c) => c.code === code)?.rate_to_base ?? 1,

  of: (code) => get().currencies.find((c) => c.code === code),
}))
