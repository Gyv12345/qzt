import { useEffect, useState } from 'react'
import { Descriptions, Drawer, Spin, Table, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import { DictTag } from '../../../components/DictSelect'
import { getExpense } from '../../../services/oa'
import { APPROVAL_STATUS_MAP, type OaExpenseDetail } from '../../../types/oa'
import { useMoney } from '../../../utils/format'
import { formatDateTime, formatDateOnly } from '../../../utils/datetime'

interface DetailDrawerProps {
  open: boolean
  expenseId: number | null
  onOpenChange: (open: boolean) => void
}

export default function ExpenseDetailDrawer({ open, expenseId, onOpenChange }: DetailDrawerProps) {
  const { t } = useTranslation('oa')
  const [detail, setDetail] = useState<OaExpenseDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const money = useMoney()

  useEffect(() => {
    if (!open || !expenseId) return
    setLoading(true)
    getExpense(expenseId)
      .then(setDetail)
      .finally(() => setLoading(false))
  }, [open, expenseId])

  const e = detail?.expense
  const statusInfo = e ? APPROVAL_STATUS_MAP[e.approval_status] ?? APPROVAL_STATUS_MAP.NONE : APPROVAL_STATUS_MAP.NONE

  const columns = [
    { title: t('expense.itemType'), dataIndex: 'item_type', width: 120 },
    { title: t('expense.amount'), dataIndex: 'amount', width: 120, render: (v: string) => money(v) },
    { title: t('expense.date'), dataIndex: 'occur_date', width: 120 },
    { title: t('expense.invoiceNo'), dataIndex: 'invoice_no', width: 120 },
    { title: t('expense.remark'), dataIndex: 'remark' },
  ]

  return (
    <Drawer
      title={t('expense.detailTitle')}
      open={open}
      onClose={() => onOpenChange(false)}
      width={680}
      destroyOnHidden
    >
      {loading ? (
        <div style={{ textAlign: 'center', paddingTop: 80 }}>
          <Spin size="large" />
        </div>
      ) : detail && e ? (
        <>
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label={t('expense.no')}>{e.expense_no}</Descriptions.Item>
            <Descriptions.Item label={t('expense.approvalStatusTitle')}>
              <Tag color={statusInfo.color}>{t(`expense.approvalStatus.${e.approval_status}`, { defaultValue: statusInfo.text })}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('expense.titleLabel')} span={2}>{e.title}</Descriptions.Item>
            <Descriptions.Item label={t('expense.expenseType')}>
              <DictTag code="EXPENSE_TYPE" value={e.expense_type} />
            </Descriptions.Item>
            <Descriptions.Item label={t('expense.amount')}>{money(e.amount)}</Descriptions.Item>
            <Descriptions.Item label={t('expense.occurDate')}>{formatDateOnly(e.occur_date)}</Descriptions.Item>
            <Descriptions.Item label={t('expense.paymentStatus')}>
              {e.payment_status === 1 ? <Tag color="success">{t('expense.paid')}</Tag> : <Tag>{t('expense.unpaid')}</Tag>}
            </Descriptions.Item>
            <Descriptions.Item label={t('expense.createdAt')}>{formatDateTime(e.created_at)}</Descriptions.Item>
            <Descriptions.Item label={t('expense.updatedAt')}>{formatDateTime(e.updated_at)}</Descriptions.Item>
            {e.description && (
              <Descriptions.Item label={t('expense.description')} span={2}>{e.description}</Descriptions.Item>
            )}
          </Descriptions>

          <h3 style={{ marginTop: 24, marginBottom: 12 }}>{t('expense.items')}</h3>
          <Table
            size="small"
            rowKey="id"
            dataSource={detail.items}
            columns={columns}
            pagination={false}
            scroll={{ x: 'max-content' }}
          />
        </>
      ) : (
        <div style={{ textAlign: 'center', paddingTop: 80, color: 'var(--ant-color-text-tertiary)' }}>{t('expense.noData')}</div>
      )}
    </Drawer>
  )
}
