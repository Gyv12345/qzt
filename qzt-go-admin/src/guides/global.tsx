import type { PageGuide } from './types'

/** 全局布局引导:介绍顶栏/模块切换/侧边栏,登录后首次自动弹出(title/description 为 layout ns 的 i18n key,渲染处翻译) */
export const globalGuide: PageGuide = {
  key: 'global',
  title: 'guides.global.title',
  tour: [
    {
      selector: '[data-guide="global:module-nav"]',
      title: 'guides.global.tour.moduleNav.title',
      description: 'guides.global.tour.moduleNav.desc',
    },
    {
      selector: '[data-guide="global:side-primary"]',
      title: 'guides.global.tour.sideNav.title',
      description: 'guides.global.tour.sideNav.desc',
    },
    {
      selector: '[data-guide="global:message"]',
      title: 'guides.global.tour.message.title',
      description: 'guides.global.tour.message.desc',
    },
    {
      selector: '[data-guide="global:settings"]',
      title: 'guides.global.tour.settings.title',
      description: 'guides.global.tour.settings.desc',
    },
    {
      selector: '[data-guide="global:help"]',
      title: 'guides.global.tour.help.title',
      description: 'guides.global.tour.help.desc',
    },
  ],
  help: [],
}
