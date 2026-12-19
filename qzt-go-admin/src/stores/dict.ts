import { create } from 'zustand'
import type { SysDict, SysDictItem } from '../types'
import { listAllDicts } from '../services/system'
import { useSettingsStore } from './settings'

interface DictState {
  dicts: SysDict[]
  loaded: boolean
  load: () => Promise<void>
  /** 字典选项(按当前界面语言取 label,缺失回落中文) */
  options: (code: string) => { label: string; value: string }[]
  /** 值 -> 显示名(按当前界面语言取 label,缺失回落中文) */
  label: (code: string, value: string | number | null | undefined) => string
}

/** 字典项当前语言显示文本:优先 i18n 覆盖,缺失回落中文 label */
function itemLabel(item: SysDictItem, lang: string): string {
  const hit = item.i18n?.find((x) => x.lang === lang)
  return hit?.label || item.label
}

export const useDictStore = create<DictState>()((set, get) => ({
  dicts: [],
  loaded: false,

  load: async () => {
    if (get().loaded) return
    const dicts = await listAllDicts()
    set({ dicts: dicts ?? [], loaded: true })
  },

  options: (code) => {
    const lang = useSettingsStore.getState().language
    const dict = get().dicts.find((d) => d.code === code)
    return (dict?.items ?? [])
      .filter((i) => i.status === 1)
      .sort((a, b) => a.sort - b.sort)
      .map((i) => ({ label: itemLabel(i, lang), value: i.value }))
  },

  label: (code, value) => {
    if (value === null || value === undefined || value === '') return '-'
    const lang = useSettingsStore.getState().language
    const dict = get().dicts.find((d) => d.code === code)
    const item = dict?.items?.find((i) => i.value === String(value))
    return item ? itemLabel(item, lang) : String(value)
  },
}))

/** 字典选项 hook(需确保 dict store 已加载;订阅语言,切换语言自动刷新) */
export function useDictOptions(code: string) {
  useSettingsStore((s) => s.language)
  return useDictStore((s) => s.options)(code)
}

/** 字典显示名 hook(订阅语言,切换语言自动刷新) */
export function useDictLabel(code: string, value: string | number | null | undefined) {
  useSettingsStore((s) => s.language)
  return useDictStore((s) => s.label)(code, value)
}
