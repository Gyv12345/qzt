/**
 * format.ts 全站公共格式化工具。
 * 集中金额/日期等展示逻辑,避免各页面各写一套(此前金额曾有 toFixed(2)、toLocaleString、裸拼接三种写法)。
 */
import { useCallback } from 'react'
import { useSettingsStore } from '../stores/settings'

/** 按开关格式化单个金额值:开=¥1,234.50(千分位),关=¥1234.50 */
function renderMoney(separator: boolean, v: string | number | null | undefined, symbol: string): string {
  const n = Number(v ?? 0)
  if (Number.isNaN(n)) return `${symbol}0.00`
  const body = separator
    ? n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : n.toFixed(2)
  return `${symbol}${body}`
}

/**
 * useMoney:订阅「金额千分位」设置的金额格式化 hook。
 * 页面组件体内 `const money = useMoney()`,渲染点统一 `money(x)`;
 * 开关切换时使用方自动重渲染,全站即时生效。
 */
export function useMoney(symbol = '¥') {
  const separator = useSettingsStore((s) => s.moneySeparator)
  return useCallback((v: string | number | null | undefined) => renderMoney(separator, v, symbol), [separator, symbol])
}

/**
 * formatMoney:非 hook 场景(工具函数/事件回调拼接)的兜底,读取设置即时快照。
 * 页面渲染请优先 useMoney()(切换开关后自动重渲染)。
 *
 * @param v 金额(后端 decimal 传 string,也可能 number/null)
 * @param symbol 货币符号,默认 ¥
 */
export function formatMoney(
  v: string | number | null | undefined,
  symbol = '¥',
): string {
  const separator = useSettingsStore.getState().moneySeparator
  return renderMoney(separator, v, symbol)
}
