import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * 多标签布局(keep-alive,切走的页面不卸载)下,从子页面返回列表时强制刷新一次。
 *
 * 场景:列表页 → 编辑器/详情页(同前缀子路由)→ 返回。页面组件始终挂载,
 * ProTable 不会重新请求,列表停在旧数据。用法:
 *
 *   useReloadOnReturn(actionRef, '/kb/document')
 *
 * @param actionRef ProTable 的 actionRef(可为 undefined)
 * @param listPath  列表页路径;路由切回该路径时调用 reload
 */
export function useReloadOnReturn(
  actionRef: { current?: { reload?: () => void } | null },
  listPath: string,
) {
  const location = useLocation()
  const prevPathRef = useRef(location.pathname)
  useEffect(() => {
    const prev = prevPathRef.current
    prevPathRef.current = location.pathname
    if (prev !== location.pathname && location.pathname === listPath) {
      actionRef.current?.reload?.()
    }
  }, [location.pathname, listPath, actionRef])
}
