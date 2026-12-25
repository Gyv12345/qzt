import { useTranslation } from 'react-i18next'
import OrderDocPage, { type OrderDocFormValues } from '../components/OrderDocPage'
import {
  createSalesOrder,
  deleteSalesOrder,
  getSalesOrder,
  listSalesOrders,
  stockOutSalesOrder,
  updateSalesOrder,
  type SalesOrderQuery,
} from '../../../services/psi'
import type { PsiSalesOrder, PsiSalesOrderPayload } from '../../../types/psi'

const toPayload = (v: OrderDocFormValues): PsiSalesOrderPayload => ({
  customer_id: v.party_id,
  contract_id: v.contract_id,
  warehouse_id: v.warehouse_id,
  order_date: v.order_date,
  discount_amount: v.discount_amount,
  fields: v.fields,
  items: v.items,
})

/** 销售单:客户 + 仓库 + 审批流,支持编辑/删除/销售出库 */
export default function SalesOrderPage() {
  const { t } = useTranslation('psi')
  return (
    <OrderDocPage<PsiSalesOrder>
      docName={t('salesOrder.name')}
      listTitle={t('salesOrder.listTitle')}
      addLabel={t('salesOrder.add')}
      dateLabel={t('salesOrder.dateLabel')}
      itemsLabel={t('salesOrder.itemsLabel')}
      party="customer"
      customFormKey="SALES_ORDER"
      contractEnabled
      showApproval
      statusLabels={{ 1: t('salesOrder.status.pendingOut'), 2: t('salesOrder.status.outbound'), 3: t('salesOrder.status.closed') }}
      showDiscountInList
      detailItemExtra="shipped"
      detailFields={[
        { key: 'no' },
        { key: 'party' },
        { key: 'warehouse' },
        { key: 'date' },
        { key: 'approval' },
        { key: 'createdAt' },
        { key: 'totalQuantity' },
        { key: 'totalAmount' },
        { key: 'discount' },
        { key: 'remark' },
      ]}
      perms={{
        add: 'psi:sales-order:add',
        edit: 'psi:sales-order:edit',
        delete: 'psi:sales-order:delete',
      }}
      service={{
        list: (p) => listSalesOrders(p as SalesOrderQuery),
        get: (id) => getSalesOrder(id),
        create: (v) => createSalesOrder(toPayload(v)),
        update: (id, v) => updateSalesOrder(id, toPayload(v)),
        remove: (id) => deleteSalesOrder(id),
        stock: {
          perm: 'psi:sales-order:stock-out',
          label: t('salesOrder.stockLabel'),
          confirmTitle: t('salesOrder.stockConfirm'),
          success: t('salesOrder.stockSuccess'),
          run: (id) => stockOutSalesOrder(id),
        },
      }}
    />
  )
}
