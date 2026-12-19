import { useTranslation } from 'react-i18next'
import OrderDocPage, { type OrderDocFormValues } from '../components/OrderDocPage'
import {
  createPurchaseReturn,
  getPurchaseReturn,
  listPurchaseReturns,
  stockOutPurchaseReturn,
  type PurchaseReturnQuery,
} from '../../../services/psi'
import type { PsiPurchaseOrderPayload, PsiReturnOrder } from '../../../types/psi'

const toPayload = (v: OrderDocFormValues): PsiPurchaseOrderPayload => ({
  supplier_id: v.party_id,
  warehouse_id: v.warehouse_id,
  order_date: v.order_date,
  discount_amount: v.discount_amount,
  items: v.items,
})

/** 采购退货单:仅新增 + 退货出库(无编辑/删除/审批) */
export default function PurchaseReturnPage() {
  const { t } = useTranslation('psi')
  return (
    <OrderDocPage<PsiReturnOrder>
      docName={t('returns.purchase.name')}
      listTitle={t('returns.purchase.listTitle')}
      addLabel={t('returns.purchase.add')}
      dateLabel={t('returns.purchase.dateLabel')}
      itemsLabel={t('returns.purchase.itemsLabel')}
      party="supplier"
      statusLabels={{ 1: t('returns.purchase.status.pendingOut'), 2: t('returns.purchase.status.finished') }}
      createMessage={t('returns.purchase.created')}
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
      perms={{ add: 'psi:purchase-return:add' }}
      service={{
        list: (p) => listPurchaseReturns(p as PurchaseReturnQuery),
        get: (id) => getPurchaseReturn(id),
        create: (v) => createPurchaseReturn(toPayload(v)),
        stock: {
          perm: 'psi:purchase-return:stock-out',
          label: t('returns.purchase.stockLabel'),
          confirmTitle: t('returns.purchase.stockConfirm'),
          success: t('returns.purchase.stockSuccess'),
          run: (id) => stockOutPurchaseReturn(id),
        },
      }}
    />
  )
}
