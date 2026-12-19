import type { PageGuide } from './types'

/** OA 出差申请页引导(title/description/帮助项为 layout ns 的 i18n key,渲染处翻译) */
export const tripGuide: PageGuide = {
  key: 'oa.trip',
  title: 'guides.oa.title',
  tour: [
    {
      selector: '[data-guide="add"]',
      title: 'guides.oa.tour.add.title',
      description: 'guides.oa.tour.add.desc',
    },
    {
      selector: '.ant-pro-table-search',
      title: 'guides.oa.tour.search.title',
      description: 'guides.oa.tour.search.desc',
    },
    {
      selector: '[data-guide="action-column"]',
      title: 'guides.oa.tour.rowActions.title',
      description: 'guides.oa.tour.rowActions.desc',
    },
  ],
  help: [
    {
      title: 'guides.oa.help.operations.title',
      items: [
        'guides.oa.help.operations.add',
        'guides.oa.help.operations.approvalStatus',
      ],
    },
  ],
}
