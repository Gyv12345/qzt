import { useEffect, useState } from 'react'
import { Table, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import type { ColumnsType } from 'antd/es/table'
import { getCustomerOwnerHistory } from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import type { CrmOwnerHistory } from '../../../types/crm'

const ACTION_MAP: Record<string, { textKey: string; color: string }> = {
  TAKE: { textKey: 'customer.ownerHistory.action.take', color: 'green' },
  RELEASE: { textKey: 'customer.ownerHistory.action.release', color: 'orange' },
  TRANSFER: { textKey: 'customer.ownerHistory.action.transfer', color: 'blue' },
  RECYCLE: { textKey: 'customer.ownerHistory.action.recycle', color: 'red' },
}

/** 客户详情 - 归属历史面板 */
export default function OwnerHistoryPanel({ customerId }: { customerId: number }) {
  const { t } = useTranslation('crmCustomer')
  const nickname = useUserStore((s) => s.nickname)
  const [list, setList] = useState<CrmOwnerHistory[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        setList((await getCustomerOwnerHistory(customerId)) || [])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [customerId])

  const columns: ColumnsType<CrmOwnerHistory> = [
    { title: t('customer.ownerHistory.col.time'), dataIndex: 'created_at', width: 170 },
    {
      title: t('customer.ownerHistory.col.action'),
      dataIndex: 'action',
      width: 90,
      render: (v: string) => {
        const item = ACTION_MAP[v]
        return item ? <Tag color={item.color}>{t(item.textKey)}</Tag> : <Tag>{v}</Tag>
      },
    },
    {
      title: t('customer.ownerHistory.col.newOwner'),
      dataIndex: 'owner_id',
      width: 110,
      render: (v: number | null) => nickname(v),
    },
    {
      title: t('customer.ownerHistory.col.operator'),
      dataIndex: 'operator_id',
      width: 110,
      render: (v: number) => nickname(v),
    },
    { title: t('customer.ownerHistory.col.reason'), dataIndex: 'reason', render: (v: string) => v || '-' },
  ]

  return (
    <Table<CrmOwnerHistory>
      rowKey="id"
      size="small"
      loading={loading}
      columns={columns}
      dataSource={list}
      pagination={false}
    />
  )
}
