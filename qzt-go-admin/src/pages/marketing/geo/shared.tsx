import { useCallback, useEffect, useRef, useState } from 'react'
import type { GeoPromptGroup } from '../../../types/geo'

// shared.tsx GEO 五页(看板/提示词/平台/选题/信源)共享小件:分组标签/运行状态/百分比/异步拉取 hook。

export const GROUP_LABELS: Record<GeoPromptGroup, string> = {
  brand: '品牌词(防御)',
  category: '品类词(进攻)',
  scenario: '场景词(长尾)',
}

export const RUN_STATUS: Record<string, { color: string; label: string }> = {
  running: { color: 'processing', label: '执行中' },
  done: { color: 'success', label: '已完成' },
  failed: { color: 'error', label: '失败' },
}

export const pct = (v: number) => `${(v * 100).toFixed(1)}%`

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(false)
  // fn 引用不参与 run 的依赖(调用方常传内联箭头函数,每次渲染都是新引用,
  // 若直接依赖会无限重发请求);需要随某状态重新拉取时,显式把该状态放进 deps。
  const fnRef = useRef(fn)
  fnRef.current = fn
  const run = useCallback(() => {
    setLoading(true)
    fnRef.current().then(setData).catch(() => setData(null)).finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ...deps])
  return { data, loading, reload: run }
}
