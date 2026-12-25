import { useCallback, useState } from 'react'
import { InfiniteScroll, List, NavBar, PullToRefresh, SearchBar, Tag, FloatingBubble } from 'antd-mobile'
import { AddOutline } from 'antd-mobile-icons'
import { useNavigate } from 'react-router-dom'
import { listExpenses } from '../../services/oa'
import type { OaExpense } from '../../types/oa'
import { useInfiniteList } from '../../hooks/useInfiniteList'
import { APPROVAL_STATUS, EXPENSE_TYPE } from '../../types/oa'
import ExpenseFormSheet from '../../components/ExpenseFormSheet'
import { money } from '../../utils/money'
import PermGate from '../../components/PermGate'

export default function ExpenseList() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [showNew, setShowNew] = useState(false)

  const fetcher = useCallback(
    (params: { page: number; page_size: number }) =>
      listExpenses({ ...params, approval_status: keyword || undefined }),
    [keyword],
  )

  const { list, hasMore, loadMore, refresh } = useInfiniteList<OaExpense>(fetcher, { page_size: 20 }, [keyword])

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100%' }}>
      <NavBar onBack={() => navigate(-1)}>报销管理</NavBar>
      <div style={{ padding: 8, background: 'var(--bg-card)' }}>
        <SearchBar placeholder="搜索审批状态" onSearch={setKeyword} onClear={() => setKeyword('')} />
      </div>

      <PullToRefresh onRefresh={refresh}>
        <List>
          {list.map((e) => {
            const s = APPROVAL_STATUS[e.approval_status] || APPROVAL_STATUS.NONE
            return (
              <List.Item
                key={e.id}
                onClick={() => navigate(`/expense/${e.id}`)}
                description={
                  <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                    {e.expense_no} · {EXPENSE_TYPE[e.expense_type] || e.expense_type}
                  </span>
                }
                extra={
                  <span>
                    <div style={{ textAlign: 'right', fontWeight: 600, color: 'var(--brand)' }}>{money(e.amount)}</div>
                    <Tag color={s.color} fill="outline" style={{ marginTop: 4 }}>{s.text}</Tag>
                  </span>
                }
              >
                {e.title}
              </List.Item>
            )
          })}
          {list.length === 0 && <List.Item><span style={{ color: 'var(--text-tertiary)' }}>暂无报销</span></List.Item>}
        </List>
        <InfiniteScroll loadMore={loadMore} hasMore={hasMore} />
      </PullToRefresh>

      <PermGate perm="oa:expense:add"><FloatingBubble style={{ '--size': '48px' } as any} onClick={() => setShowNew(true)}>
        <AddOutline fontSize={24} />
      </FloatingBubble></PermGate>

      <ExpenseFormSheet
        visible={showNew}
        onClose={() => setShowNew(false)}
        onSubmitted={() => refresh()}
      />
    </div>
  )
}
