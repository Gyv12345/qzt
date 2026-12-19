import { useEffect, useMemo } from 'react'
import { Select, type SelectProps } from 'antd'
import { useUserStore } from '../stores/users'

interface UserSelectProps extends Omit<SelectProps, 'options'> {
  /** 额外选项(如转单场景预填值的显示 label) */
  extraOptions?: { label: string; value: number }[]
}

/** 系统用户下拉选择(用于负责人/转移对象等) */
export default function UserSelect({ extraOptions, ...props }: UserSelectProps) {
  // 用户缓存启动期异步加载,这里兜底补拉(load 内部幂等)
  const loaded = useUserStore((s) => s.loaded)
  useEffect(() => {
    if (!loaded) useUserStore.getState().load().catch(() => {})
  }, [loaded])
  const options = useUserStore((s) => s.options)()
  const merged = useMemo(
    () => (extraOptions ? [...extraOptions, ...options.filter((o) => !extraOptions.some((e) => e.value === o.value))] : options),
    [extraOptions, options],
  )
  return (
    <Select
      allowClear
      showSearch
      optionFilterProp="label"
      placeholder="选择用户"
      options={merged}
      {...props}
    />
  )
}
