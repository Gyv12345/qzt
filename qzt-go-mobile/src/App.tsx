import { Suspense, useEffect } from 'react'
import { ConfigProvider, SpinLoading } from 'antd-mobile'
import zhCN from 'antd-mobile/es/locales/zh-CN'
import enUS from 'antd-mobile/es/locales/en-US'
import dayjs from 'dayjs'
import { BrowserRouter } from 'react-router-dom'
import AppRoutes from './router'
import { fetchPublicConfigs } from './services/auth'
import { useThemeStore, watchSystemTheme } from './stores/theme'
import { useSettingsStore } from './stores/settings'
import { languageOf } from './i18n/languages'
import i18n from './i18n'

/** antd-mobile locale 模块名 → locale 对象(新增语言在此登记一行) */
const ANT_LOCALES: Record<string, typeof zhCN> = { 'zh-CN': zhCN, 'en-US': enUS }

const fallback = (
  <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <SpinLoading style={{ '--size': '48px' }} />
  </div>
)

export default function App() {
  // 初始化主题:从 localStorage 恢复模式并应用 body class
  const applyTheme = useThemeStore((s) => s.applyTheme)
  const language = useSettingsStore((s) => s.language)
  const langDef = languageOf(language)
  useEffect(() => {
    applyTheme()
    watchSystemTheme()
  }, [applyTheme])

  // 语言切换同步 i18next 与 dayjs locale(antd-mobile locale 在 ConfigProvider 取)
  useEffect(() => {
    i18n.changeLanguage(langDef.code)
    dayjs.locale(langDef.dayjs)
  }, [langDef.code, langDef.dayjs])

  useEffect(() => {
    // 启动引导:公共配置可覆盖站点标题
    fetchPublicConfigs().then((configs) => {
      const title = configs.site_name || configs.app_title || configs.title
      if (title) document.title = title
    })
  }, [])

  return (
    <ConfigProvider locale={ANT_LOCALES[langDef.antdMobile] ?? zhCN}>
      <BrowserRouter>
        <Suspense fallback={fallback}>
          <AppRoutes />
        </Suspense>
      </BrowserRouter>
    </ConfigProvider>
  )
}
