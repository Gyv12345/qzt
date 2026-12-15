/** 全站金额展示格式化:¥1,234.50(千分位+两位小数);空值/非法值兜底 ¥0.00 */
export function money(v: string | number | null | undefined, symbol = '¥'): string {
  const n = Number(v ?? 0)
  if (Number.isNaN(n)) return `${symbol}0.00`
  return `${symbol}${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
