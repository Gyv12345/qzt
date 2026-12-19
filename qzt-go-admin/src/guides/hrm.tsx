import type { PageGuide } from './types'

/** HRM 员工档案页引导(title/description/帮助项为 layout ns 的 i18n key,渲染处翻译) */
export const employeeGuide: PageGuide = {
  key: 'hrm.employee',
  title: 'guides.hrm.title',
  tour: [
    {
      selector: '[data-guide="add"]',
      title: 'guides.hrm.tour.add.title',
      description: 'guides.hrm.tour.add.desc',
    },
    {
      selector: '.ant-pro-table-search',
      title: 'guides.hrm.tour.search.title',
      description: 'guides.hrm.tour.search.desc',
    },
    {
      selector: '[data-guide="action-column"]',
      title: 'guides.hrm.tour.rowActions.title',
      description: 'guides.hrm.tour.rowActions.desc',
    },
  ],
  help: [
    {
      title: 'guides.hrm.help.operations.title',
      items: [
        'guides.hrm.help.operations.add',
        'guides.hrm.help.operations.org',
        'guides.hrm.help.operations.resign',
      ],
    },
  ],
}
