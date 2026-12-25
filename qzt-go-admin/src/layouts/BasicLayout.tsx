import { useEffect, useMemo, useRef, useState, Suspense, lazy } from 'react'
import { Avatar, Badge, Button, Descriptions, Divider, Drawer, Dropdown, Modal, Result, Spin, Tag, Timeline, Tooltip, theme as antdTheme, Watermark } from 'antd'
import {
  LogoutOutlined,
  SettingOutlined,
  UserOutlined,
  AppstoreOutlined,
  DownOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
  ClockCircleOutlined,
  FileDoneOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
} from '@ant-design/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../stores/auth'
import { fetchUserInfo, logout } from '../services/auth'
import { getPublicSettings, getSiteConfig, getVersion, reportAudit } from '../services/system'
import { listMyTodos } from '../services/approval'
import type { SysMenu, SysSiteConfig, SystemVersionInfo } from '../types'
import { CHANGELOG } from '../config/changelog'
import MenuIcon from '../components/MenuIcon'
import ErrorBoundary from '../components/ErrorBoundary'
import { PageSkeleton } from '../components/StateViews'
import MessageBox from '../components/layout/MessageBox'
import NotificationHandler from '../components/layout/NotificationHandler'
import LayoutSettings from '../components/layout/LayoutSettings'
import TabBar from '../components/layout/TabBar'
import HelpGuide from '../components/layout/HelpGuide'
// AI 悬浮球懒加载:它带的 echarts/react-markdown 不应进首屏主包
const AiFloatChat = lazy(() => import('../components/AiFloatChat'))
import NotFound from '../pages/error/404'
import { buildPageMap } from '../router/pages'
import { useSettingsStore } from '../stores/settings'
import { useTabsStore } from '../stores/tabs'
import { findChain, menuHasPath, menuName, visibleMenus } from '../utils/menu'

import './basic-layout.css'
import { setServerTimezone } from '../utils/datetime'

/** 菜单树中第一个可跳转的叶子路径 */
function firstLeafPath(menu: SysMenu): string | null {
  if (menu.type === 1 && menu.path) return menu.path
  for (const child of visibleMenus(menu.children)) {
    const p = firstLeafPath(child)
    if (p) return p
  }
  return null
}

/** 判断是否为「后台设置」模块(路径以 /system 开头) */
function isSystemModule(menu: SysMenu): boolean {
  if (menu.path?.startsWith('/system')) return true
  return (menu.children ?? []).some(isSystemModule)
}

/** 窄屏断点:低于此宽度时二级侧栏改为浮层(≤768px 由 index.html 跳移动端) */
const NARROW_QUERY = '(max-width: 1279px)'

/** 站点信息子集:顶栏 logo/名称 + 「关于系统」联系方式 */
type SiteCfgLite = Pick<
  SysSiteConfig,
  'site_name' | 'logo_url' | 'contact_phone' | 'contact_email' | 'contact_address' | 'work_hours'
>

/** 模块级缓存:布局重复挂载(登录跳转等)时避免闪烁 */
let siteCfgCache: SiteCfgLite | null = null

export default function BasicLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation('layout')
  const userLoaded = useAuthStore((s) => s.userLoaded)
  const menus = useAuthStore((s) => s.menus)
  /** 界面语言:菜单名按此取 i18n 覆盖(缺失回落中文) */
  const lang = useSettingsStore((s) => s.language)
  const profile = useAuthStore((s) => s.profile)
  // 水印文案:昵称(用户名),同全局用户下拉展示格式;profile 未加载时不渲染水印
  const wmText = profile ? `${profile.nickname || profile.username}(${profile.username})` : ''
  /** 多 Tab 模式:Tab 列表/挂载记录/刷新计数(keep-alive 渲染用) */
  const multiTab = useSettingsStore((s) => s.multiTab)
  /** 内容全屏:隐藏顶栏/侧栏/Tab 栏,只留内容区(Esc 退出) */
  const contentFullscreen = useSettingsStore((s) => s.contentFullscreen)
  const toggleContentFullscreen = useSettingsStore((s) => s.toggleContentFullscreen)
  /** 页面水印全局开关:管理员在「安全与水印」页管控(公开设置接口读取),个人设置抽屉不再提供 */
  const [wmEnabled, setWmEnabled] = useState(false)
  /** 水印字色透明度(安全与水印页可调,0.01~0.30,缺省 0.08) */
  const [wmOpacity, setWmOpacity] = useState(0.08)
  /** AI 助手全局开关:关=不挂悬浮球(组件自身也读 /api/ai/models,但双保险省一次请求) */
  const [aiChatEnabled, setAiChatEnabled] = useState(true)
  // 水印字色随明暗模式切换(深色下黑字不可见)
  const isDark = useSettingsStore((s) => (s.themeMode === 'auto' ? s.systemDark : s.themeMode === 'dark'))
  const tabs = useTabsStore((s) => s.tabs)
  const tabMounted = useTabsStore((s) => s.mounted)
  const refreshSeq = useTabsStore((s) => s.refreshSeq)
  const openTab = useTabsStore((s) => s.open)
  /** antd 设计令牌:联系方式图标跟随主题色 */
  const { token } = antdTheme.useToken()
  const [loading, setLoading] = useState(!userLoaded)
  const [error, setError] = useState(false)
  /** 左侧第二列展开的分组 id(用户点击分组但未跳转时也需要展开) */
  const [expandedGroupId, setExpandedGroupId] = useState<number | null>(null)
  /** 窄屏(<1280px)下二级侧栏浮层是否展开:点击一级分组打开,点叶子/遮罩/路由变化关闭 */
  const [secondaryOpen, setSecondaryOpen] = useState(false)
  /** 当前是否窄屏:二级侧栏改为浮层交互(≥1280px 维持双列常驻) */
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia(NARROW_QUERY).matches)
  /** 本次路由变化来自「点击分组」时保留浮层,避免导航后立即被关闭 */
  const keepSecondaryRef = useRef(false)
  /** 站点信息:顶栏 logo/名称取自「系统设置-站点信息」,未配置时回退默认样式 */
  const [siteCfg, setSiteCfg] = useState<SiteCfgLite | null>(siteCfgCache)
  /** 「关于系统」弹窗:每次打开重新拉取版本信息 */
  const [aboutOpen, setAboutOpen] = useState(false)
  /** 「版本说明」抽屉:时间轴展示各版本新增功能与修复 */
  const [changelogOpen, setChangelogOpen] = useState(false)
  const [verInfo, setVerInfo] = useState<SystemVersionInfo | null>(null)
  const [verErr, setVerErr] = useState(false)
  /** 我的审批待办数:顶栏快捷入口角标(挂载+路由切换+2 分钟轮询刷新) */
  const [approvalTodoCount, setApprovalTodoCount] = useState<number | null>(null)
  /** 有审批中心菜单权限才显示顶栏快捷入口 */
  const canApproval = menuHasPath(menus, '/approval')

  useEffect(() => {
    if (siteCfgCache) return
    getSiteConfig()
      .then((cfg) => {
        siteCfgCache = {
          site_name: cfg.site_name,
          logo_url: cfg.logo_url,
          contact_phone: cfg.contact_phone,
          contact_email: cfg.contact_email,
          contact_address: cfg.contact_address,
          work_hours: cfg.work_hours,
        }
        setSiteCfg(siteCfgCache)
      })
      .catch(() => {})
  }, [])

  const load = () => {
    setLoading(true)
    setError(false)
    fetchUserInfo()
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!userLoaded) load()
    // 页面水印全局开关(免鉴权公开设置;读取失败不阻塞,水印保持关闭)
    getPublicSettings()
      .then((cfg) => {
        setWmEnabled(!!cfg?.watermark_enabled)
        if (cfg?.watermark_opacity) setWmOpacity(cfg.watermark_opacity)
        // AI 助手开关:缺省字段(旧后端)视为开启,由组件自身 /api/ai/models 兜底
        if ('ai_chat_enabled' in (cfg ?? {})) setAiChatEnabled(!!cfg?.ai_chat_enabled)
        // 服务器时区:时间展示按「服务器时区解释 → 用户时区显示」换算
        setServerTimezone(cfg?.server_timezone)
      })
      .catch(() => {})
  }, [userLoaded])

  // 截图审计:监听 PrintScreen 键上报(尽力而为——浏览器无法感知系统级截图工具,
  // 如 Win+Shift+S / QQ·微信截图;日志在「安全与水印」页查询)
  useEffect(() => {
    let last = 0
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'PrintScreen') return
      const now = Date.now()
      if (now - last < 1500) return // 防抖:连按只报一次
      last = now
      reportAudit('screenshot', 'PrintScreen 键截图').catch(() => {})
    }
    window.addEventListener('keyup', onKey)
    return () => window.removeEventListener('keyup', onKey)
  }, [])

  // 审批待办角标:挂载/路由切换/2 分钟轮询刷新(仅在有审批菜单权限时拉取)
  const lastTodoFetchRef = useRef(0)
  useEffect(() => {
    if (!userLoaded || !canApproval) return
    let alive = true
    const loadTodoCount = () => {
      // 路由切换会重跑本 effect;60 秒内不重复请求,靠轮询兜底
      const now = Date.now()
      if (now - lastTodoFetchRef.current < 60_000) return
      lastTodoFetchRef.current = now
      listMyTodos({ page: 1, page_size: 1 })
        .then((r) => {
          if (alive) setApprovalTodoCount(r.total ?? 0)
        })
        .catch(() => {})
    }
    loadTodoCount()
    const timer = window.setInterval(loadTodoCount, 120_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [userLoaded, canApproval, location.pathname])

  /** 一级菜单 = 模块,拆分为业务模块与后台设置 */
  const { businessModules, systemModule } = useMemo(() => {
    const top = visibleMenus(menus)
    const system = top.find(isSystemModule) ?? null
    return {
      businessModules: top.filter((m) => m !== system),
      systemModule: system,
    }
  }, [menus])

  const allModules = useMemo(
    () => (systemModule ? [...businessModules, systemModule] : businessModules),
    [businessModules, systemModule],
  )

  /** 当前路径命中的菜单链 */
  const chain = useMemo(() => findChain(allModules, location.pathname), [allModules, location.pathname])

  /** Tab 面板的 path → 页面组件映射(组件走全局 lazy 缓存,实例稳定保证 keep-alive) */
  const pageMap = useMemo(() => buildPageMap(menus), [menus])

  // 菜单变化(菜单被删/权限回收)后清理失效 Tab:持久化恢复的旧路径不再有页面映射,
  // 留着只会显示成路径名(如已下线的 /system/desktop-devices)
  const closeTab = useTabsStore((s) => s.close)
  useEffect(() => {
    if (!menus.length) return
    for (const p of tabs) {
      if (!pageMap.has(p)) closeTab(p)
    }
  }, [menus, pageMap, tabs, closeTab])

  // 进入新页面时打开对应 Tab('/' 由 index 路由重定向到 /dashboard,不作为 Tab)
  useEffect(() => {
    if (multiTab && location.pathname !== '/') openTab(location.pathname)
  }, [multiTab, location.pathname, openTab])

  /** 首页(个人主页)路径:不展示左侧菜单 */
  const isHome = location.pathname === '/' || location.pathname === '/dashboard'

  /** 当前激活模块:优先取路径命中,否则取第一个业务模块 */
  const activeModule = chain?.module ?? businessModules[0] ?? systemModule ?? null

  // 路由变化时,让第二列展开的分组跟随当前页面
  useEffect(() => {
    if (chain?.group) setExpandedGroupId(chain.group.id)
  }, [chain])

  // 窄屏断点监听:跨过 1280px 时切换双列/浮层两种形态
  useEffect(() => {
    const mql = window.matchMedia(NARROW_QUERY)
    const onChange = (e: MediaQueryListEvent) => setIsNarrow(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  // 路由变化关闭窄屏浮层(点击分组引起的导航除外)
  useEffect(() => {
    if (keepSecondaryRef.current) {
      keepSecondaryRef.current = false
      return
    }
    setSecondaryOpen(false)
  }, [location.pathname])

  // 内容全屏时按 Esc 退出
  useEffect(() => {
    if (!contentFullscreen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggleContentFullscreen()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [contentFullscreen, toggleContentFullscreen])

  /** 当前模块下的二级菜单(分组或直接页面) */
  const moduleChildren = useMemo(
    () => (activeModule && activeModule.type !== 1 ? visibleMenus(activeModule.children) : []),
    [activeModule],
  )

  const groups = moduleChildren.filter((c) => c.type === 0 && visibleMenus(c.children).length > 0)
  const hasGroups = groups.length > 0

  /** 当前命中直接页面(非分组下叶子),如 PSI 报表:此状态下不展示第二列 */
  const isDirectLeaf = !!chain && chain.group === null

  /** 第二列展示的分组:当前命中 > 用户已展开 > 第一个分组 */
  const secondaryGroup = isDirectLeaf
    ? null
    : (chain?.group ?? null) ??
      groups.find((g) => g.id === expandedGroupId) ??
      groups[0] ??
      null
  const secondaryLeaves = secondaryGroup ? visibleMenus(secondaryGroup.children) : []

  const goModule = (module: SysMenu) => {
    const path = firstLeafPath(module)
    if (path) navigate(path)
  }

  /** 打开「关于系统」弹窗并加载版本信息 */
  const openAbout = () => {
    setAboutOpen(true)
    setVerInfo(null)
    setVerErr(false)
    getVersion()
      .then(setVerInfo)
      .catch(() => setVerErr(true))
  }

  /** 打开「版本说明」抽屉(时间轴);顺带刷新运行版本用于「当前运行」标记 */
  const openChangelog = () => {
    setChangelogOpen(true)
    if (!verInfo) {
      getVersion()
        .then(setVerInfo)
        .catch(() => {})
    }
  }

  const onPrimaryClick = (item: SysMenu) => {
    if (item.type === 1 && item.path) {
      // 直接页面:窄屏下收起可能已打开的二级浮层
      setSecondaryOpen(false)
      navigate(item.path)
    } else {
      // 点击分组:展开第二列,同时跳到该分组第一个页面
      setExpandedGroupId(item.id)
      const path = firstLeafPath(item)
      if (isNarrow) {
        setSecondaryOpen(true)
        // 若会触发导航,标记保留浮层(否则路由变化 effect 立刻把它关掉)
        if (path && path !== location.pathname) keepSecondaryRef.current = true
      }
      if (path) navigate(path)
    }
  }

  /** 页面级 Suspense 兜底(多 Tab 面板与单页模式共用):统一骨架屏 */
  const pageLoading = <PageSkeleton />

  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" tip={t('loading.user')}>
          <div style={{ width: 200, height: 60 }} />
        </Spin>
      </div>
    )
  }

  if (error) {
    return (
      <Result
        status="error"
        title={t('loading.userFailed')}
        subTitle={t('loading.userFailedTip')}
        extra={
          <Button type="primary" onClick={load}>
            {t('loading.reload')}
          </Button>
        }
      />
    )
  }

  // 面包屑:当前页面的模块→分组→页面 导航链(可逐级点击);挪出顶栏,置于内容区顶部左侧,首页与全屏态不显示
  const breadcrumbNav =
    !isHome && !contentFullscreen && chain?.module ? (
      <nav className="qzt-breadcrumb" aria-label={t('breadcrumb.label')}>
        <button type="button" className="qzt-bc-item" onClick={() => onPrimaryClick(chain.module!)}>
          {menuName(chain.module, lang)}
        </button>
        {chain.group && (
          <>
            <span className="qzt-bc-sep">/</span>
            <button type="button" className="qzt-bc-item" onClick={() => setExpandedGroupId(chain.group!.id)}>
              {menuName(chain.group, lang)}
            </button>
          </>
        )}
        {chain.leaf && (
          <>
            <span className="qzt-bc-sep">/</span>
            <span className="qzt-bc-item current">{menuName(chain.leaf, lang)}</span>
          </>
        )}
      </nav>
    ) : null

  return (
    <div className={`qzt-layout${contentFullscreen ? ' is-fullscreen' : ''}`}>
      <header className="qzt-header">
        <button
          type="button"
          className="qzt-logo"
          onClick={() => navigate('/dashboard')}
        >
          {siteCfg?.logo_url ? (
            <img src={siteCfg.logo_url} alt={siteCfg?.site_name || 'logo'} className="qzt-logo-img" />
          ) : (
            <div className="qzt-logo-mark">Q</div>
          )}
          <div className="qzt-logo-title">{siteCfg?.site_name || t('header.defaultSiteName')}</div>
        </button>

        <div className="qzt-module-nav" data-guide="global:module-nav">
          <Dropdown
            overlayClassName="qzt-module-dropdown"
            menu={{
              items: businessModules.map((m) => ({
                key: String(m.id),
                label: menuName(m, lang),
                icon: <MenuIcon icon={m.icon} />,
              })),
              selectable: true,
              selectedKeys: activeModule ? [String(activeModule.id)] : [],
              onClick: ({ key }) => {
                const m = businessModules.find((x) => String(x.id) === key)
                if (m) goModule(m)
              },
            }}
          >
            <button className="qzt-module-trigger" type="button">
              <AppstoreOutlined />
              <span>{activeModule ? menuName(activeModule, lang) : t('header.selectModule')}</span>
              <DownOutlined style={{ fontSize: 10 }} />
            </button>
          </Dropdown>
        </div>

        <div className="qzt-header-right">
          <Tooltip title={contentFullscreen ? t('header.exitContentFullscreenTip') : t('header.contentFullscreen')}>
            <button
              className="qzt-header-icon-btn"
              type="button"
              aria-label={contentFullscreen ? t('header.exitContentFullscreen') : t('header.contentFullscreen')}
              onClick={toggleContentFullscreen}
            >
              {contentFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
            </button>
          </Tooltip>
          {canApproval && (
            <Tooltip title={approvalTodoCount ? t('header.approvalCenterTodo', { n: approvalTodoCount }) : t('header.approvalCenter')}>
              <button
                className="qzt-header-icon-btn"
                type="button"
                aria-label={t('header.approvalCenter')}
                onClick={() => navigate('/approval/todo')}
              >
                <Badge count={approvalTodoCount ?? 0} size="small" offset={[-2, 2]}>
                  <FileDoneOutlined style={{ fontSize: 16 }} />
                </Badge>
              </button>
            </Tooltip>
          )}
          <MessageBox />
          <LayoutSettings />
          <HelpGuide />
          <Dropdown
            menu={{
              items: [
                { key: 'profile', icon: <UserOutlined />, label: t('userMenu.profile') },
                ...(systemModule
                  ? [
                      { type: 'divider' as const },
                      { key: 'settings', icon: <SettingOutlined />, label: t('userMenu.settings') },
                      { type: 'divider' as const },
                    ]
                  : [{ type: 'divider' as const }]),
                { key: 'changelog', icon: <HistoryOutlined />, label: t('userMenu.changelog') },
                { key: 'about', icon: <InfoCircleOutlined />, label: t('userMenu.about') },
                { key: 'logout', icon: <LogoutOutlined />, label: t('userMenu.logout'), danger: true },
              ],
              onClick: async ({ key }) => {
                if (key === 'profile') {
                  navigate('/profile')
                } else if (key === 'settings' && systemModule) {
                  goModule(systemModule)
                } else if (key === 'changelog') {
                  openChangelog()
                } else if (key === 'about') {
                  openAbout()
                } else if (key === 'logout') {
                  await logout()
                  navigate('/login', { replace: true })
                }
              },
            }}
          >
            <button type="button" className="qzt-user">
              <Avatar size="small" src={profile?.avatar || undefined} icon={<UserOutlined />} />
              <span>{profile?.nickname || profile?.username}</span>
            </button>
          </Dropdown>
        </div>
      </header>

      <div className="qzt-body">
        {/* 首页(个人中心)不展示左侧菜单 */}
        {!isHome && moduleChildren.length > 0 && (
          <>
            {/* 第一列:分组 / 页面 */}
            <aside className={`qzt-side-primary${hasGroups ? '' : ' wide'}`} data-guide="global:side-primary">
              {moduleChildren.map((item) => {
                const isActive =
                  item.type === 1
                    ? chain?.leaf === item
                    : secondaryGroup === item
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`qzt-side-item${isActive ? ' active' : ''}`}
                    onClick={() => onPrimaryClick(item)}
                  >
                    <MenuIcon icon={item.icon} />
                    <span>{menuName(item, lang)}</span>
                  </button>
                )
              })}
            </aside>

            {/* 第二列:分组下的页面。窄屏(<1280px)时为浮层,由一级分组点击打开 */}
            {hasGroups && secondaryGroup && (
              <aside
                className={`qzt-side-secondary${isNarrow ? ' is-overlay' : ''}${isNarrow && !secondaryOpen ? ' is-hidden' : ''}`}
                key={secondaryGroup.id}
              >
                <div className="qzt-side-group-title">{menuName(secondaryGroup, lang)}</div>
                {secondaryLeaves.map((leaf) => (
                  <button
                    key={leaf.id}
                    type="button"
                    className={`qzt-side-leaf${chain?.leaf === leaf ? ' active' : ''}`}
                    onClick={() => leaf.path && navigate(leaf.path)}
                  >
                    {menuName(leaf, lang)}
                  </button>
                ))}
              </aside>
            )}
            {/* 窄屏浮层的遮罩:点击关闭(全屏态下浮层与遮罩都被隐藏) */}
            {isNarrow && secondaryOpen && !contentFullscreen && (
              <div className="qzt-side-mask" onClick={() => setSecondaryOpen(false)} />
            )}
          </>
        )}

        {/* 页面水印:接管 .qzt-content 原本的 flex 位置(包装层 flex:1),内容=当前登录用户 */}
        <Watermark
          className="qzt-watermark"
          content={wmEnabled && wmText ? wmText : ''}
          style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}
          font={{ fontSize: 14, color: isDark ? `rgba(255,255,255,${wmOpacity})` : `rgba(0,0,0,${wmOpacity})` }}
          gap={[110, 110]}
          rotate={-22}
          zIndex={9}
        >
        <main className={`qzt-content${multiTab ? ' with-tabs' : ''}`}>
          {/* '/' 仍走 Outlet:让 index 路由的 <Navigate to="/dashboard"> 完成重定向后再进多 Tab 渲染 */}
          {multiTab && location.pathname !== '/' ? (
            <>
              <TabBar />
              {breadcrumbNav}
              {/* open 生效前的一帧把当前页临时并入渲染,避免新 Tab 首帧空白 */}
              {(tabs.includes(location.pathname) || location.pathname === '/'
                ? tabs
                : [...tabs, location.pathname]
              ).map((path) => {
                // 持久化恢复但本会话未访问过的 Tab 先不挂载,首次激活时再挂载,
                // 避免刷新页面时所有恢复的 Tab 同时发起数据请求
                if (!tabMounted.includes(path) && path !== location.pathname) return null
                const Page = pageMap.get(path)
                return (
                  <div
                    key={`${path}#${refreshSeq[path] ?? 0}`}
                    className="qzt-tabpane"
                    style={{ display: path === location.pathname ? undefined : 'none' }}
                  >
                    <ErrorBoundary>
                      <Suspense fallback={pageLoading}>
                        {/* 菜单下线等导致映射缺失时兜底 404 */}
                        {Page ? <Page /> : <NotFound />}
                      </Suspense>
                    </ErrorBoundary>
                  </div>
                )
              })}
            </>
          ) : (
            <>
              {breadcrumbNav}
              <ErrorBoundary>
                <Suspense fallback={pageLoading}>
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </>
          )}
        </main>
        </Watermark>

        {/* 内容全屏态:顶栏随 is-fullscreen 一起隐藏,悬浮钮是屏幕上唯一可见的出口(Esc 同效) */}
        {contentFullscreen && (
          <Tooltip title={t('header.exitContentFullscreenTip')}>
            <button
              className="qzt-fs-exit"
              type="button"
              aria-label={t('header.exitContentFullscreen')}
              onClick={toggleContentFullscreen}
            >
              <FullscreenExitOutlined />
            </button>
          </Tooltip>
        )}
      </div>

      {/* 版本说明:时间轴展示各版本新增功能与修复(CHANGELOG 最新在前;运行版本绿色高亮) */}
      <Drawer
        title={t('changelog.title')}
        open={changelogOpen}
        width={520}
        onClose={() => setChangelogOpen(false)}
        styles={{ body: { paddingInline: 20 } }}
      >
        <Timeline
          items={CHANGELOG.map((e) => {
            const running = verInfo?.version === e.version
            return {
              color: running ? 'green' : 'blue',
              children: (
                <div style={{ paddingBottom: 8 }}>
                  <div>
                    <Tag color={running ? 'success' : 'processing'} style={{ fontFamily: 'monospace' }}>
                      {e.version}
                    </Tag>
                    <span style={{ color: token.colorTextTertiary, fontSize: 12 }}>{e.date}</span>
                    {running && <Tag color="green" style={{ marginLeft: 4 }}>{t('changelog.running')}</Tag>}
                  </div>
                  <div style={{ margin: '4px 0 6px', fontWeight: 600 }}>{e.title}</div>
                  {e.features.length > 0 && (
                    <div style={{ marginBottom: 4 }}>
                      <Tag color="success">{t('changelog.added')}</Tag>
                      {e.features.map((f, i) => (
                        <div key={i} style={{ fontSize: 13, lineHeight: '20px' }}>· {f}</div>
                      ))}
                    </div>
                  )}
                  {e.fixes.length > 0 && (
                    <div>
                      <Tag color="warning">{t('changelog.fixed')}</Tag>
                      {e.fixes.map((f, i) => (
                        <div key={i} style={{ color: token.colorTextSecondary, fontSize: 13, lineHeight: '20px' }}>· {f}</div>
                      ))}
                    </div>
                  )}
                </div>
              ),
            }
          })}
        />
        <Divider plain style={{ margin: '4px 0 12px' }} />
        <div style={{ color: token.colorTextTertiary, fontSize: 12 }}>
          {t('changelog.note')}
        </div>
      </Drawer>

      {/* 关于系统:展示后端构建版本信息(来自免鉴权接口 /system/version) */}
      <Modal
        title={t('about.title')}
        open={aboutOpen}
        footer={null}
        width={440}
        onCancel={() => setAboutOpen(false)}
      >
        {verErr ? (
          <Result status="warning" title={t('about.loadFailed')} style={{ padding: '24px 0' }} />
        ) : verInfo ? (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('about.systemVersion')}>{verInfo.version}</Descriptions.Item>
            <Descriptions.Item label={t('about.gitCommit')}>{verInfo.git_commit}</Descriptions.Item>
            <Descriptions.Item label={t('about.buildTime')}>{verInfo.build_time}</Descriptions.Item>
            <Descriptions.Item label={t('about.goVersion')}>{verInfo.go_version}</Descriptions.Item>
          </Descriptions>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
            <Spin />
          </div>
        )}

        {/* 联系方式:取自「系统设置-站点信息」,字段全部为空时整段隐藏(适配私有化部署) */}
        {siteCfg && (siteCfg.contact_phone || siteCfg.contact_email || siteCfg.contact_address || siteCfg.work_hours) && (
          <>
            <Divider plain style={{ margin: '16px 0 12px' }}>
              {t('about.contactUs')}
            </Divider>
            <div className="about-contact">
              {siteCfg.contact_phone && (
                <div className="about-contact-item">
                  <PhoneOutlined style={{ color: token.colorPrimary }} />
                  <span className="k">{t('about.phone')}</span>
                  <span>{siteCfg.contact_phone}</span>
                </div>
              )}
              {siteCfg.contact_email && (
                <div className="about-contact-item">
                  <MailOutlined style={{ color: token.colorPrimary }} />
                  <span className="k">{t('about.email')}</span>
                  <span>{siteCfg.contact_email}</span>
                </div>
              )}
              {siteCfg.contact_address && (
                <div className="about-contact-item">
                  <EnvironmentOutlined style={{ color: token.colorPrimary }} />
                  <span className="k">{t('about.address')}</span>
                  <span>{siteCfg.contact_address}</span>
                </div>
              )}
              {siteCfg.work_hours && (
                <div className="about-contact-item">
                  <ClockCircleOutlined style={{ color: token.colorPrimary }} />
                  <span className="k">{t('about.workHours')}</span>
                  <span>{siteCfg.work_hours}</span>
                </div>
              )}
            </div>
          </>
        )}
      </Modal>

      {/* 全局 AI 悬浮球(P34):ai.chat_enabled=0 时不挂载;组件内 /api/ai/models 再兜底一层;/bigscreen 不进本布局天然无球 */}
      {aiChatEnabled && (
        <Suspense fallback={null}>
          <AiFloatChat />
        </Suspense>
      )}

      <NotificationHandler />
    </div>
  )
}
