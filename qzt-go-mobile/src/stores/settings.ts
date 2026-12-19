import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_LANGUAGE } from '../i18n/languages'

/** 语言/时区/币种偏好(移动端;时区空=自动跟随设备) */
export interface AppSettings {
  language: string
  timezone: string
  displayCurrency: string
}

interface SettingsState extends AppSettings {
  setSettings: (patch: Partial<AppSettings>) => void
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: DEFAULT_LANGUAGE,
  timezone: '',
  displayCurrency: 'CNY',
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setSettings: (patch) => set(patch),
    }),
    { name: 'qzt-mobile:settings', version: 1 },
  ),
)
