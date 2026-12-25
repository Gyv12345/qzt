import type { ReactNode } from 'react'
import { useAuthStore } from '../stores/auth'

/**
 * 按权限码决定是否渲染子节点(与 admin 按钮权限一致)。
 * 无权限时不渲染,避免出现点击后必然 403 的虚摆按钮。
 * 权限码粒度见 sys_menu(type=2),如 crm:customer:add、hrm:employee:edit。
 */
export default function PermGate({ perm, children }: { perm: string; children: ReactNode }) {
  const hasPerm = useAuthStore((s) => s.hasPerm)
  if (!hasPerm(perm)) return null
  return <>{children}</>
}
