import { TabBar } from 'antd-mobile'
import { AppOutline, MessageOutline, UserOutline } from 'antd-mobile-icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

const tabs = [
  { key: '/home', i18nKey: 'common:tab.home', icon: <AppOutline /> },
  { key: '/messages', i18nKey: 'common:tab.messages', icon: <MessageOutline /> },
  { key: '/mine', i18nKey: 'common:tab.mine', icon: <UserOutline /> },
]

export default function TabBarLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation('common')

  // 当前路径可能不是某个 tab(如详情页),此时不高亮任何 tab
  const activeKey = tabs.some((t) => t.key === location.pathname) ? location.pathname : ''

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', background: 'var(--bg)' }}>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <Outlet />
      </div>
      <TabBar activeKey={activeKey} onChange={(key) => navigate(key)}>
        {tabs.map((item) => (
          <TabBar.Item key={item.key} icon={item.icon} title={t(item.i18nKey)} />
        ))}
      </TabBar>
    </div>
  )
}
