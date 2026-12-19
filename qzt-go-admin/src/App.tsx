import { Suspense, useEffect } from 'react'
import { App as AntdApp, ConfigProvider, Spin, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import enUS from 'antd/locale/en_US'
import dayjs from 'dayjs'
import { BrowserRouter } from 'react-router-dom'
import AppRoutes from './router'
import { fetchPublicConfigs } from './services/auth'
import { useSettingsStore } from './stores/settings'
import { GuideProvider } from './components/guide/GuideProvider'
import { setMessageApi } from './utils/feedback'
import { languageOf } from './i18n/languages'
import i18n from './i18n'

/** antd locale 模块名 → 实际 locale 对象(新增语言在此登记一行) */
const ANT_LOCALES: Record<string, typeof zhCN> = { zh_CN: zhCN, en_US: enUS }

const fallback = (
  <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <Spin size="large" />
  </div>
)

/** 把 antd App 上下文的 message 注入全局,axios 拦截器等非组件代码的提示才走主题 */
function FeedbackBridge() {
  const { message } = AntdApp.useApp()
  useEffect(() => {
    setMessageApi(message)
  }, [message])
  return null
}

export default function App() {
  // 单字段订阅:任一设置变化只重渲染 App 本身(此处必要,ConfigProvider 需这些 token),
  // 避免无 selector 整体订阅导致 store 任意字段变更都触发重渲染
  const colorPrimary = useSettingsStore((s) => s.colorPrimary)
  const colorInfo = useSettingsStore((s) => s.colorInfo)
  const borderRadius = useSettingsStore((s) => s.borderRadius)
  // 外观模式三态:light/dark/auto;auto 由 store 里的 systemDark(prefers-color-scheme 实时值)派生,
  // selector 返回 boolean,仅在有效暗色翻转时重渲染
  const isDark = useSettingsStore((s) => (s.themeMode === 'auto' ? s.systemDark : s.themeMode === 'dark'))
  const compactMode = useSettingsStore((s) => s.compactMode)
  const colorWeak = useSettingsStore((s) => s.colorWeak)
  const language = useSettingsStore((s) => s.language)
  const langDef = languageOf(language)

  // 语言切换时同步 dayjs locale(antd locale 在下方 ConfigProvider 直接取)
  useEffect(() => {
    dayjs.locale(langDef.dayjs)
    i18n.changeLanguage(langDef.code)
  }, [langDef.dayjs, langDef.code])

  useEffect(() => {
    // 启动引导:公共配置可覆盖站点标题
    fetchPublicConfigs().then((configs) => {
      const title = configs.site_name || configs.app_title || configs.title
      if (title) document.title = title
    })
  }, [])

  // 深色 / 色弱模式:给 body 挂 class,配合 basic-layout.css 适配自定义布局;
  // 同步 html[data-theme] 供第三方组件的暗色变量消费(frappe-gantt.css 用 html[data-theme=dark])
  useEffect(() => {
    document.body.classList.toggle('qzt-theme-dark', isDark)
    document.body.classList.toggle('qzt-theme-weak', colorWeak)
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  }, [isDark, colorWeak])

  return (
    <ConfigProvider
      locale={ANT_LOCALES[langDef.antd] ?? zhCN}
      theme={{
        // cssVar:全部 token 以 --ant-* CSS 变量落盘,页面内联样式可用 var() 引用并随明暗自动翻转
        cssVar: true,
        // algorithm 支持数组:基础(明/暗) + 可选叠加紧凑算法
        algorithm: [
          isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          ...(compactMode ? [antdTheme.compactAlgorithm] : []),
        ],
        token: {
          colorPrimary,
          colorInfo,
          borderRadius,
          // 数据后台推荐:Fira Sans(西文) + 系统中文回退栈;金额/数字用等宽见全局 .num 类
          fontFamily:
            "'Fira Sans','Inter',system-ui,-apple-system,'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif",
        },
      }}
    >
      <AntdApp>
        <FeedbackBridge />
        <BrowserRouter>
          {/* 向导系统:需要 router + antd 上下文,置于 Suspense 外对全局生效 */}
          <GuideProvider>
            <Suspense fallback={fallback}>
              <AppRoutes />
            </Suspense>
          </GuideProvider>
        </BrowserRouter>
      </AntdApp>
    </ConfigProvider>
  )
}
