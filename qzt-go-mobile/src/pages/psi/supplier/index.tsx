import { useCallback, useState } from 'react'
import { Dialog, FloatingBubble, InfiniteScroll, List, NavBar, PullToRefresh, SearchBar, Tag, Toast } from 'antd-mobile'
import { AddOutline } from 'antd-mobile-icons'
import { useNavigate } from 'react-router-dom'
import { deleteSupplier, getSupplier, listSuppliers } from '../../../services/psi'
import { PSI_STATUS_TEXT, type PsiSupplier } from '../../../types/psi'
import { useInfiniteList } from '../../../hooks/useInfiniteList'
import SupplierFormSheet from '../../../components/SupplierFormSheet'
import PermGate from '../../../components/PermGate'

export default function SupplierList() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [editing, setEditing] = useState<PsiSupplier | null>(null)
  const fetcher = useCallback(
    (params: { page: number; page_size: number }) =>
      listSuppliers({ ...params, keyword: keyword || undefined }),
    [keyword],
  )
  const { list, hasMore, loadMore, refresh } = useInfiniteList<PsiSupplier>(fetcher, { page_size: 20 }, [keyword])

  const onDelete = async (s: PsiSupplier) => {
    const ok = await Dialog.confirm({ content: `确定删除供应商「${s.name}」?` })
    if (!ok) return
    try {
      await deleteSupplier(s.id)
      Toast.show({ icon: 'success', content: '已删除' })
      refresh()
    } catch {
    }
  }

  // 编辑前拉详情(含自定义字段值,列表接口不返回 fields)
  const onEdit = (s: PsiSupplier) => {
    getSupplier(s.id)
      .then((d) => setEditing(d))
      .catch(() => {})
  }

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100%' }}>
      <NavBar onBack={() => navigate(-1)}>供应商</NavBar>
      <div style={{ padding: 8, background: 'var(--bg-card)' }}>
        <SearchBar placeholder="搜索供应商" onSearch={setKeyword} onClear={() => setKeyword('')} />
      </div>
      <PullToRefresh onRefresh={refresh}>
        <List>
          {list.map((s) => (
            <List.Item
              key={s.id}
              onClick={() => navigate(`/psi/supplier/${s.id}`)}
              description={
                <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                  {s.supplier_no}
                  {s.contact_person ? ` · ${s.contact_person}` : ''}
                  {s.phone ? ` · ${s.phone}` : ''}
                </span>
              }
              extra={
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <Tag color={s.status === 1 ? 'success' : 'default'} fill="outline">{PSI_STATUS_TEXT[s.status] || '-'}</Tag>
                  <div style={{ fontSize: 12 }}>
                    <PermGate perm="psi:supplier:edit"><a style={{ color: 'var(--brand)' }} onClick={(e) => { e.stopPropagation(); onEdit(s) }}>编辑</a></PermGate>
                    <span style={{ color: 'var(--text-tertiary)', margin: '0 6px' }}>/</span>
                    <PermGate perm="psi:supplier:delete"><a style={{ color: '#ff4d4f' }} onClick={(e) => { e.stopPropagation(); onDelete(s) }}>删除</a></PermGate>
                  </div>
                </div>
              }
            >
              {s.name}
            </List.Item>
          ))}
          {list.length === 0 && <List.Item><span style={{ color: 'var(--text-tertiary)' }}>暂无供应商</span></List.Item>}
        </List>
        <InfiniteScroll loadMore={loadMore} hasMore={hasMore} />
      </PullToRefresh>

      <PermGate perm="psi:supplier:add"><FloatingBubble style={{ '--size': '48px' } as any} onClick={() => setShowNew(true)}>
        <AddOutline fontSize={24} />
      </FloatingBubble></PermGate>

      <SupplierFormSheet
        visible={showNew || !!editing}
        detail={editing}
        onClose={() => {
          setShowNew(false)
          setEditing(null)
        }}
        onSubmitted={refresh}
      />
    </div>
  )
}
