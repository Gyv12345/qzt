import { useEffect, useMemo, useRef } from 'react'
import { Dropdown } from 'antd'
import { CloseOutlined, RedoOutlined } from '@ant-design/icons'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { HOME_TAB, useTabsStore } from '../../stores/tabs'
import { useAuthStore } from '../../stores/auth'
import { resolveTabTitle } from '../../utils/menu'

/** 内容区顶部的多 Tab 栏:单击切换、hover 出现关闭按钮、右键菜单(刷新/关闭/关闭其他/关闭全部) */
export default function TabBar() {
  const { t } = useTranslation('layout')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const menus = useAuthStore((s) => s.menus)
  const tabs = useTabsStore((s) => s.tabs)
  const closeTab = useTabsStore((s) => s.close)
  const closeOthers = useTabsStore((s) => s.closeOthers)
  const closeAllTabs = useTabsStore((s) => s.closeAll)
  const refreshTab = useTabsStore((s) => s.refresh)
  /** 激活 Tab 自动滚入视野(Tab 多时横向溢出场景) */
  const activeRef = useRef<HTMLDivElement | null>(null)
  /** Tab 栏容器:滚动条已隐藏,鼠标滚轮纵向增量转横向滚动(Tab 多时的主要滚动方式) */
  const barRef = useRef<HTMLDivElement | null>(null)

  const titles = useMemo(() => {
    const map: Record<string, string> = {}
    for (const path of tabs) map[path] = resolveTabTitle(menus, path)
    return map
  }, [menus, tabs])

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname])

  /** 关闭 Tab;关闭的是当前激活 Tab 时跳到相邻 Tab(优先左侧) */
  const onClose = (path: string) => {
    if (path === HOME_TAB) return
    const idx = tabs.indexOf(path)
    closeTab(path)
    if (path === pathname) {
      navigate(tabs[idx - 1] ?? tabs[idx + 1] ?? HOME_TAB)
    }
  }

  return (
    <div
      className="qzt-tabbar"
      role="tablist"
      ref={barRef}
      onWheel={(e) => {
        // 滚动条已隐藏:纵向滚轮增量转 Tab 栏横向滚动(shift+滚轮浏览器本就映射横向,取绝对值防双倍)
        if (!barRef.current) return
        const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX
        if (delta !== 0) barRef.current.scrollLeft += delta
      }}
    >
      {tabs.map((path) => {
        const active = path === pathname
        const closable = path !== HOME_TAB
        return (
          <Dropdown
            key={path}
            trigger={['contextMenu']}
            menu={{
              items: [
                { key: 'refresh', icon: <RedoOutlined />, label: t('tabBar.refresh') },
                ...(closable ? [{ key: 'close', icon: <CloseOutlined />, label: t('tabBar.close') }] : []),
                { type: 'divider' },
                { key: 'closeOthers', label: t('tabBar.closeOthers') },
                { key: 'closeAll', label: t('tabBar.closeAll') },
              ],
              onClick: ({ key }) => {
                if (key === 'refresh') {
                  refreshTab(path)
                } else if (key === 'close') {
                  onClose(path)
                } else if (key === 'closeOthers') {
                  closeOthers(path)
                  if (pathname !== HOME_TAB && pathname !== path) navigate(path)
                } else if (key === 'closeAll') {
                  closeAllTabs()
                  if (pathname !== HOME_TAB) navigate(HOME_TAB)
                }
              },
            }}
          >
            <div
              ref={active ? activeRef : undefined}
              className={`qzt-tab${active ? ' active' : ''}`}
              role="tab"
              aria-selected={active}
              title={titles[path]}
              tabIndex={0}
              onClick={() => {
                if (path !== pathname) navigate(path)
              }}
              onKeyDown={(e) => {
                // 键盘可达:Enter/Space 切换该 Tab(关闭按钮自身的回车不冒泡到这里导航)
                if (e.target !== e.currentTarget) return
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  if (path !== pathname) navigate(path)
                }
              }}
            >
              <span className="qzt-tab-title">{titles[path]}</span>
              {closable && (
                <button
                  type="button"
                  className="qzt-tab-close"
                  aria-label={t('tabBar.close')}
                  onClick={(e) => {
                    e.stopPropagation()
                    onClose(path)
                  }}
                >
                  <CloseOutlined />
                </button>
              )}
            </div>
          </Dropdown>
        )
      })}
    </div>
  )
}
