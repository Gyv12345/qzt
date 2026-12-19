import { useTranslation } from 'react-i18next'
import OrderDocPage, { type OrderDocFormValues } from '../components/OrderDocPage'
import {
  createSalesReturn,
  getSalesReturn,
  listSalesReturns,
  stockInSalesReturn,
  type SalesReturnQuery,
} from '../../../services/psi'
import type { PsiReturnOrder, PsiSalesOrderPayload } from '../../../types/psi'

const toPayload = (v: OrderDocFormValues): PsiSalesOrderPayload => ({
  customer_id: v.party_id,
  warehouse_id: v.warehouse_id,
  order_date: v.order_date,
  discount_amount: v.discount_amount,
  items: v.items,
})

/** 销售退货单:仅新增 + 退货入库(无编辑/删除/审批) */
export default function SalesReturnPage() {
  const { t } = useTranslation('psi')
  return (
    <OrderDocPage<PsiReturnOrder>
      docName={t('returns.sales.name')}
      listTitle={t('returns.sales.listTitle')}
      addLabel={t('returns.sales.add')}
      dateLabel={t('returns.sales.dateLabel')}
      itemsLabel={t('returns.sales.itemsLabel')}
      party="customer"
      statusLabels={{ 1: t('returns.sales.status.pendingIn'), 2: t('returns.sales.status.finished') }}
      createMessage={t('returns.sales.created')}
      drawerWidth={720}
      detailFields={[
        { key: 'no' },
        { key: 'party' },
        { key: 'warehouse' },
        { key: 'date' },
        { key: 'totalQuantity' },
        { key: 'totalAmount' },
        { key: 'createdAt' },
        { key: 'remark' },
      ]}
      perms={{ add: 'psi:sales-return:add' }}
      service={{
        list: (p) => listSalesReturns(p as SalesReturnQuery),
        get: (id) => getSalesReturn(id),
        create: (v) => createSalesReturn(toPayload(v)),
        stock: {
          perm: 'psi:sales-return:stock-in',
          label: t('returns.sales.stockLabel'),
          confirmTitle: t('returns.sales.stockConfirm'),
          success: t('returns.sales.stockSuccess'),
          run: (id) => stockInSalesReturn(id),
        },
      }}
    />
  )
}
