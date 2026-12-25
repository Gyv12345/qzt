import { Empty, Skeleton } from 'antd'
import type { ReactNode } from 'react'

/**
 * 页面级加载骨架:路由懒加载 / 页面切换时的统一兜底。
 * 取代居中 Spin,加载过程不再闪烁空白。
 */
export function PageSkeleton() {
  return (
    <div style={{ padding: 24, maxWidth: 1200 }}>
      <Skeleton.Input active style={{ width: 220, height: 28, marginBottom: 20 }} />
      <Skeleton active title={false} paragraph={{ rows: 2 }} />
      <Skeleton active paragraph={{ rows: 6 }} style={{ marginTop: 24 }} />
    </div>
  )
}

/** 统一空状态:列表 / 区块无数据时使用,保持与 antd 表格空态一致。 */
export function EmptyState({ description }: { description?: ReactNode }) {
  return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description} />
}
