import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Resource } from 'i18next'
import { useSettingsStore } from '../stores/settings'
import { DEFAULT_LANGUAGE } from './languages'

/**
 * i18n 初始化。
 * 资源目录自动注册:src/locales/<语言码>/<命名空间>.json(新增语言只加目录)。
 * 语言取自设置面板(stores/settings),缺省简体中文;缺失词条回落默认语言。
 */
const modules = import.meta.glob('../locales/*/*.json', { eager: true }) as Record<
  string,
  { default: Record<string, unknown> }
>

const resources: Resource = {}
for (const [path, mod] of Object.entries(modules)) {
  const m = path.match(/locales\/([^/]+)\/([^/]+)\.json$/)
  if (!m) continue
  const [, lang, ns] = m
  resources[lang] ??= {}
  resources[lang][ns] = mod.default as Resource[string][string]
}

i18n.use(initReactI18next).init({
  resources,
  lng: useSettingsStore.getState().language || DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
})

export default i18n
