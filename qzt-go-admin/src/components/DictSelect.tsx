import { useEffect } from 'react'
import { Select, Tag, type SelectProps } from 'antd'
import { useDictStore } from '../stores/dict'

/** 字典数据自愈:缓存未就绪时补拉(启动期改为异步加载,组件可能先于数据渲染;load 内部幂等) */
function useEnsureDicts() {
  const loaded = useDictStore((s) => s.loaded)
  useEffect(() => {
    if (!loaded) useDictStore.getState().load().catch(() => {})
  }, [loaded])
}

interface DictSelectProps extends Omit<SelectProps, 'options'> {
  /** 字典 code,如 CUSTOMER_LEVEL */
  code: string
}

/** 字典下拉选择 */
export default function DictSelect({ code, ...rest }: DictSelectProps) {
  useEnsureDicts()
  const options = useDictStore((s) => s.options)(code)
  return <Select allowClear showSearch optionFilterProp="label" options={options} {...rest} />
}

interface DictTagProps {
  code: string
  value: string | number | null | undefined
  color?: string
}

/** 字典值显示(标签) */
export function DictTag({ code, value, color }: DictTagProps) {
  useEnsureDicts()
  const label = useDictStore((s) => s.label)(code, value)
  if (label === '-') return <>-</>
  return <Tag color={color}>{label}</Tag>
}
