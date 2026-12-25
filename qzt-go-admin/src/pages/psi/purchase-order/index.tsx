import { useTranslation } from 'react-i18next'
import OrderDocPage, { type OrderDocFormValues } from '../components/OrderDocPage'
import { usePageGuide } from '../../../components/guide/usePageGuide'
import {
  createPurchaseOrder,
  deletePurchaseOrder,
  getPurchaseOrder,
  listPurchaseOrders,
  stockInPurchaseOrder,
  updatePurchaseOrder,
  type PurchaseOrderQuery,
} from '../../../services/psi'
import type { PsiPurchaseOrder, PsiPurchaseOrderPayload } from '../../../types/psi'

const toPayload = (v: OrderDocFormValues): PsiPurchaseOrderPayload => ({
  supplier_id: v.party_id,
  warehouse_id: v.warehouse_id,
  order_date: v.order_date,
  expected_date: v.expected_date,
  discount_amount: v.discount_amount,
  fields: v.fields,
  items: v.items,
})

/** 采购单:供应商 + 仓库 + 预计到货 + 审批流,支持编辑/删除/采购入库 */
export default function PurchaseOrderPage() {
  const { t } = useTranslation('psi')
  usePageGuide('psi.purchase-order')
  return (
    <OrderDocPage<PsiPurchaseOrder>
      docName={t('purchaseOrder.name')}
      listTitle={t('purchaseOrder.listTitle')}
      addLabel={t('purchaseOrder.add')}
      dateLabel={t('purchaseOrder.dateLabel')}
      itemsLabel={t('purchaseOrder.itemsLabel')}
      party="supplier"
      customFormKey="PURCHASE_ORDER"
      showApproval
      statusLabels={{ 1: t('purchaseOrder.status.pendingIn'), 2: t('purchaseOrder.status.inbound'), 3: t('purchaseOrder.status.closed') }}
      showExpectedDate
      showDiscountInList
      guide
      detailItemExtra="received"
      detailFields={[
        { key: 'no' },
        { key: 'party' },
        { key: 'warehouse' },
        { key: 'date' },
        { key: 'expected' },
        { key: 'approval' },
        { key: 'totalQuantity' },
        { key: 'totalAmount' },
        { key: 'discount' },
        { key: 'createdAt' },
        { key: 'remark', span: 2 },
      ]}
      perms={{
        add: 'psi:purchase-order:add',
        edit: 'psi:purchase-order:edit',
        delete: 'psi:purchase-order:delete',
      }}
      service={{
        list: (p) => listPurchaseOrders(p as PurchaseOrderQuery),
        get: (id) => getPurchaseOrder(id),
        create: (v) => createPurchaseOrder(toPayload(v)),
        update: (id, v) => updatePurchaseOrder(id, toPayload(v)),
        remove: (id) => deletePurchaseOrder(id),
        stock: {
          perm: 'psi:purchase-order:stock-in',
          label: t('purchaseOrder.stockLabel'),
          confirmTitle: t('purchaseOrder.stockConfirm'),
          success: t('purchaseOrder.stockSuccess'),
          run: (id) => stockInPurchaseOrder(id),
        },
      }}
    />
  )
}
