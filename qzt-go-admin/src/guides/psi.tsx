import type { PageGuide } from './types'

/** PSI 采购单页引导(title/description/帮助项为 layout ns 的 i18n key,渲染处翻译) */
export const purchaseOrderGuide: PageGuide = {
  key: 'psi.purchase-order',
  title: 'guides.psi.title',
  tour: [
    {
      selector: '[data-guide="add"]',
      title: 'guides.psi.tour.add.title',
      description: 'guides.psi.tour.add.desc',
    },
    {
      selector: '.ant-pro-table-search',
      title: 'guides.psi.tour.search.title',
      description: 'guides.psi.tour.search.desc',
    },
    {
      selector: '[data-guide="action-column"]',
      title: 'guides.psi.tour.rowActions.title',
      description: 'guides.psi.tour.rowActions.desc',
    },
  ],
  help: [
    {
      title: 'guides.psi.help.operations.title',
      items: [
        'guides.psi.help.operations.add',
        'guides.psi.help.operations.detailRows',
        'guides.psi.help.operations.statusFlow',
      ],
    },
  ],
}
