/**
 * format.ts 全站公共格式化工具。
 * 集中金额/日期等展示逻辑,避免各页面各写一套(此前金额曾有 toFixed(2)、toLocaleString、裸拼接三种写法)。
 */
import { useCallback } from 'react'
import { useSettingsStore } from '../stores/settings'
import { useCurrencyStore } from '../stores/currency'

/**
 * 按显示币种格式化单个金额值。
 * 记账口径:单据金额为基准币种(is_base=1,恒 CNY);显示层按 settings.displayCurrency
 * 换算(基准币金额 ÷ 该币对基准换算率),符号取显示币种;显示币种为基准币或币种
 * 未加载/未知时,原样显示基准符号。
 */
function renderMoney(separator: boolean, v: string | number | null | undefined, symbol: string): string {
  const n = Number(v ?? 0)
  if (Number.isNaN(n)) return `${symbol}0.00`
  const curStore = useCurrencyStore.getState()
  const display = useSettingsStore.getState().displayCurrency
  let shown = n
  let sym = symbol
  const base = curStore.baseCode()
  if (display && display !== base) {
    const cur = curStore.of(display)
    if (cur) {
      shown = n / cur.rate_to_base
      sym = cur.symbol || display
    }
  }
  const body = separator
    ? shown.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : shown.toFixed(2)
  return `${sym}${body}`
}

/**
 * useMoney:订阅「金额千分位 + 显示币种」设置的金额格式化 hook。
 * 页面组件体内 `const money = useMoney()`,渲染点统一 `money(x)`;
 * 开关/币种切换时使用方自动重渲染,全站即时生效。
 */
export function useMoney(symbol = '¥') {
  const separator = useSettingsStore((s) => s.moneySeparator)
  const displayCurrency = useSettingsStore((s) => s.displayCurrency)
  const currencies = useCurrencyStore((s) => s.currencies)
  return useCallback(
    (v: string | number | null | undefined) => renderMoney(separator, v, symbol),
    [separator, symbol, displayCurrency, currencies],
  )
}

/**
 * formatMoney:非 hook 场景(工具函数/事件回调拼接)的兜底,读取设置即时快照。
 * 页面渲染请优先 useMoney()(切换开关/币种后自动重渲染)。
 *
 * @param v 金额(后端 decimal 传 string,也可能 number/null)
 * @param symbol 基准币种符号,默认 ¥
 */
export function formatMoney(
  v: string | number | null | undefined,
  symbol = '¥',
): string {
  const separator = useSettingsStore.getState().moneySeparator
  return renderMoney(separator, v, symbol)
}

/** 商机阶段英文 code → 中文(工作台与大屏共用,未知阶段原样显示) */
export const STAGE_LABELS: Record<string, string> = {
  LEAD: '线索',
  NEGOTIATION: '洽谈',
  PROPOSAL: '方案',
  WON: '赢单',
  LOST: '输单',
}

/** 商机阶段展示名(未知阶段回退原值) */
export const stageLabel = (stage: string) => STAGE_LABELS[stage] ?? stage
