import type { PageGuide } from './types'

/** CRM 客户管理页引导(title/description/帮助项为 layout ns 的 i18n key,渲染处翻译) */
export const customerGuide: PageGuide = {
  key: 'crm.customer',
  title: 'guides.crm.title',
  tour: [
    {
      selector: '[data-guide="add"]',
      title: 'guides.crm.tour.add.title',
      description: 'guides.crm.tour.add.desc',
    },
    {
      selector: '.ant-pro-table-search',
      title: 'guides.crm.tour.search.title',
      description: 'guides.crm.tour.search.desc',
    },
    {
      selector: '[data-guide="import"]',
      title: 'guides.crm.tour.import.title',
      description: 'guides.crm.tour.import.desc',
    },
    {
      selector: '[data-guide="action-column"]',
      title: 'guides.crm.tour.rowActions.title',
      description: 'guides.crm.tour.rowActions.desc',
    },
  ],
  help: [
    {
      title: 'guides.crm.help.operations.title',
      items: [
        'guides.crm.help.operations.add',
        'guides.crm.help.operations.filter',
        'guides.crm.help.operations.importExport',
        'guides.crm.help.operations.releaseToPool',
      ],
    },
    {
      title: 'guides.crm.help.concepts.title',
      items: [
        'guides.crm.help.concepts.privateSea',
        'guides.crm.help.concepts.publicSea',
      ],
    },
  ],
}
