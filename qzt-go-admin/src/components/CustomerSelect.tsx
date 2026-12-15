import { useEffect, useMemo, useState } from 'react'
import { Select, type SelectProps } from 'antd'
import { listCustomers } from '../services/crm'

interface CustomerSelectProps extends Omit<SelectProps, 'options' | 'loading'> {
  /** 额外选项(如转单场景预填值的显示 label,远程列表可能不含) */
  extraOptions?: { label: string; value: number }[]
}

/** 客户下拉选择(加载前 100 个客户,本地过滤) */
export default function CustomerSelect({ extraOptions, ...props }: CustomerSelectProps) {
  const [options, setOptions] = useState<{ label: string; value: number }[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    listCustomers({ page: 1, page_size: 100 })
      .then((res) => {
        setOptions((res.list ?? []).map((c) => ({ label: c.name, value: c.id })))
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const merged = useMemo(
    () => (extraOptions ? [...extraOptions, ...options.filter((o) => !extraOptions.some((e) => e.value === o.value))] : options),
    [extraOptions, options],
  )

  return (
    <Select
      allowClear
      showSearch
      optionFilterProp="label"
      placeholder="选择客户"
      loading={loading}
      options={merged}
      {...props}
    />
  )
}
