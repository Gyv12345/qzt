import { App, Dropdown } from 'antd'
import type { MenuProps } from 'antd'
import { QuestionCircleOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useGuide } from '../guide/GuideProvider'
import { pageGuides } from '../../guides'

/**
 * 顶栏全局帮助入口:重新查看全局/本页引导,或重置所有引导(恢复自动弹)。
 */
export default function HelpGuide() {
  const { message, modal } = App.useApp()
  const { t } = useTranslation('layout')
  const { pageKey, startTour, openHelp, resetAll } = useGuide()

  const currentPage = pageKey ? pageGuides[pageKey] : undefined

  const items: MenuProps['items'] = [
    { key: 'global', label: t('helpGuide.viewTour') },
    // 当前页有向导内容时才提供本页入口
    ...(currentPage
      ? [
          { key: 'page-tour', label: t('helpGuide.viewPageTour', { page: t(currentPage.title) }) },
          { key: 'page-help', label: t('helpGuide.viewPageHelp', { page: t(currentPage.title) }) },
        ]
      : []),
    { type: 'divider' },
    { key: 'reset', label: t('helpGuide.resetAll') },
  ]

  const onClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'global') startTour('global')
    else if (key === 'page-tour') startTour(pageKey)
    else if (key === 'page-help') openHelp(pageKey)
    else if (key === 'reset') {
      modal.confirm({
        title: t('helpGuide.resetConfirmTitle'),
        content: t('helpGuide.resetConfirmContent'),
        okText: t('helpGuide.resetOk'),
        onOk: () => {
          resetAll()
          message.success(t('helpGuide.resetDone'))
        },
      })
    }
  }

  return (
    <Dropdown menu={{ items, onClick }} placement="bottomRight">
      <span className="qzt-header-icon" data-guide="global:help">
        <QuestionCircleOutlined />
      </span>
    </Dropdown>
  )
}
