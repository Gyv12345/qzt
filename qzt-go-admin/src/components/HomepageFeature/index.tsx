import { useCallback, useEffect, useState } from 'react'
import { InputNumber, Switch } from 'antd'
import type { ProColumns } from '@ant-design/pro-components'
import { usePerm } from '../Auth'
import { getHomepageConfig, setHomepageFeature } from '../../services/system'

/** 首页精选板块的模块标识(与后端 validModules 一致) */
export type HomepageModuleKey = 'product' | 'partner' | 'team'

/** 排序输入: 本地态, blur/回车才提交(避免逐字请求) */
function SortInput({
  value,
  disabled,
  onCommit,
}: {
  value: number
  disabled?: boolean
  onCommit: (value: number) => void
}) {
  const [val, setVal] = useState<number | null>(value)
  useEffect(() => setVal(value), [value])

  const commit = () => {
    if (val != null && val !== value) onCommit(val)
  }

  return (
    <InputNumber
      size="small"
      min={0}
      max={9999}
      precision={0}
      value={val}
      disabled={disabled}
      onChange={(v) => setVal(v)}
      onBlur={commit}
      onPressEnter={commit}
      style={{ width: 72 }}
    />
  )
}

/**
 * 业务列表页「上官网」开关 + 官网排序 列(仅超管: 依赖 system:homepage:list 权限码, 无权限返回空列)。
 * 状态来自 GET /system/homepage-config 的该模块精选列表; 开关/改排序走 PUT /system/homepage-config/feature。
 */
export function useHomepageFeatureColumns<T extends { id: number }>(
  module: HomepageModuleKey,
  labels: { featured: string; sort: string },
): ProColumns<T>[] {
  const hasPerm = usePerm()
  const canManage = hasPerm('system:homepage:list')
  const [sorts, setSorts] = useState<Map<number, number>>(new Map())
  const [savingId, setSavingId] = useState<number | null>(null)

  const reload = useCallback(async () => {
    try {
      const res = await getHomepageConfig()
      const mod = (res.list || []).find((m) => m.module === module)
      setSorts(new Map((mod?.features || []).map((f) => [f.item_id, f.sort])))
    } catch {
      // 拉取精选状态失败不阻塞业务列表
    }
  }, [module])

  useEffect(() => {
    if (canManage) reload()
  }, [canManage, reload])

  const save = async (itemId: number, featured: boolean, sort?: number) => {
    setSavingId(itemId)
    try {
      await setHomepageFeature(module, itemId, featured, sort)
      await reload()
    } catch {
      // 错误提示由请求拦截器统一处理
    } finally {
      setSavingId(null)
    }
  }

  if (!canManage) return []

  return [
    {
      title: labels.featured,
      dataIndex: 'homepage_featured',
      search: false,
      width: 90,
      render: (_, record) => (
        <Switch
          size="small"
          checked={sorts.has(record.id)}
          loading={savingId === record.id}
          onChange={(checked) => {
            void save(record.id, checked)
          }}
        />
      ),
    },
    {
      title: labels.sort,
      dataIndex: 'homepage_sort',
      search: false,
      width: 100,
      tooltip: '数字越小越靠前',
      render: (_, record) =>
        sorts.has(record.id) ? (
          <SortInput
            value={sorts.get(record.id) as number}
            disabled={savingId === record.id}
            onCommit={(v) => {
              void save(record.id, true, v)
            }}
          />
        ) : (
          '-'
        ),
    },
  ] as ProColumns<T>[]
}

export default useHomepageFeatureColumns
