import { useEffect, useState } from 'react'
import { Button, Empty, Spin, Table } from 'antd'
import { useTranslation } from 'react-i18next'
import type { ColumnsType } from 'antd/es/table'
import { DictTag } from '../../../components/DictSelect'
import { getStageConfig, listOpportunities } from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import type { CrmOpportunity, StageDef } from '../../../types/crm'
import { formatMoney } from '../../../utils/format'
import OpportunityDetailDrawer from '../opportunity/DetailDrawer'
import OpportunityEditModal from '../opportunity/EditModal'

/** 客户详情 - 商机面板:点击商机名可打开商机详情抽屉(嵌套一层);头部支持快捷新建商机(客户锁定) */
export default function OpportunitiesPanel({ customerId, customerName }: { customerId: number; customerName?: string }) {
  const { t } = useTranslation('crmCustomer')
  const nickname = useUserStore((s) => s.nickname)
  const [list, setList] = useState<CrmOpportunity[]>([])
  const [loading, setLoading] = useState(false)
  const [viewId, setViewId] = useState<number | null>(null)
  const [quickOpen, setQuickOpen] = useState(false)
  const [stageOptions, setStageOptions] = useState<{ label: string; value: string }[]>([])

  useEffect(() => {
    setLoading(true)
    listOpportunities({ customer_id: customerId, page: 1, page_size: 50 })
      .then((res) => setList(res.list ?? []))
      .catch(() => setList([]))
      .finally(() => setLoading(false))
  }, [customerId])

  // 快捷新建所需的阶段下拉(与商机页同口径)
  useEffect(() => {
    getStageConfig('OPPORTUNITY')
      .then((res) => setStageOptions((res.stages ?? []).map((s: StageDef) => ({ label: s.label, value: s.key }))))
      .catch(() => {})
  }, [])

  const reloadList = () => {
    listOpportunities({ customer_id: customerId, page: 1, page_size: 50 })
      .then((res) => setList(res.list ?? []))
      .catch(() => setList([]))
  }

  const columns: ColumnsType<CrmOpportunity> = [
    {
      title: t('customer.opportunityPanel.col.name'),
      dataIndex: 'name',
      ellipsis: true,
      render: (v: string, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setViewId(r.id)}>
          {v}
        </Button>
      ),
    },
    {
      title: t('customer.opportunityPanel.col.stage'),
      dataIndex: 'stage',
      width: 100,
      render: (v: string) => <DictTag code="OPPORTUNITY_STAGE" value={v} />,
    },
    {
      title: t('customer.opportunityPanel.col.expectedAmount'),
      dataIndex: 'expected_amount',
      width: 120,
      align: 'right',
      render: (v: string) => (Number(v) > 0 ? formatMoney(v) : '-'),
    },
    {
      title: t('customer.opportunityPanel.col.expectedClose'),
      dataIndex: 'expected_close_date',
      width: 120,
      render: (v: string | null) => v || '-',
    },
    {
      title: t('customer.opportunityPanel.col.owner'),
      dataIndex: 'owner_id',
      width: 100,
      render: (v: number | null) => (v ? nickname(v) : '-'),
    },
  ]

  return (
    <Spin spinning={loading}>
      <Table<CrmOpportunity>
        rowKey="id"
        size="small"
        columns={columns}
        dataSource={list}
        pagination={list.length > 10 ? { pageSize: 10, size: 'small' } : false}
        locale={{ emptyText: <Empty description={t('customer.opportunityPanel.empty')} image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        title={() => (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button size="small" type="primary" onClick={() => setQuickOpen(true)}>
              新建商机
            </Button>
          </div>
        )}
      />
      <OpportunityEditModal
        open={quickOpen}
        editing={null}
        stageOptions={stageOptions}
        onOpenChange={setQuickOpen}
        onSuccess={reloadList}
        presetCustomer={{ id: customerId, name: customerName ?? '' }}
      />
      {/* 商机详情子抽屉(嵌套一层,内部不再下钻) */}
      <OpportunityDetailDrawer
        opportunityId={viewId}
        customerName={list.find((o) => o.id === viewId)?.name}
        open={viewId !== null}
        onClose={() => setViewId(null)}
      />
    </Spin>
  )
}
