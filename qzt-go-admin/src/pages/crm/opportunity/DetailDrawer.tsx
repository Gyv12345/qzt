import { useEffect, useState } from 'react'
import { Button, Descriptions, Drawer, Spin, Table, Tabs, Tag, type TableProps } from 'antd'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import AttachmentsPanel from '../../../components/AttachmentsPanel'
import { DictTag } from '../../../components/DictSelect'
import FollowPanel from '../customer/FollowPanel'
import ContractEditModal, { type ContractPreset } from '../contract/EditModal'
import { getOpportunity, getOpportunityStageHistory } from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import type { CrmOpportunity, CrmStageRecord } from '../../../types/crm'
import { formatMoney } from '../../../utils/format'

interface DetailDrawerProps {
  /** 商机 ID,null 表示关闭 */
  opportunityId: number | null
  /** 客户名称(外部传入,避免重复请求;不传则显示 #id) */
  customerName?: string
  open: boolean
  onClose: () => void
}

/**
 * 商机详情抽屉:基本信息 + 跟进记录 + 阶段历史 + 附件。
 * 客户字段可点击,在新标签页打开客户列表页(避免与客户抽屉形成循环嵌套:
 * 客户→商机是抽屉内单向下钻,商机→客户走整页,拓扑保持 DAG)。
 */
export default function DetailDrawer({ opportunityId, customerName, open, onClose }: DetailDrawerProps) {
  const { t } = useTranslation('crmDeal')
  const nickname = useUserStore((s) => s.nickname)
  const [detail, setDetail] = useState<CrmOpportunity | null>(null)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState<CrmStageRecord[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  // 已成交商机「转合同」(详情页右上角入口)
  const [contractPreset, setContractPreset] = useState<ContractPreset | null>(null)

  useEffect(() => {
    if (!open || !opportunityId) {
      setDetail(null)
      setHistory([])
      return
    }
    setLoading(true)
    getOpportunity(opportunityId)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoading(false))
    setHistoryLoading(true)
    getOpportunityStageHistory(opportunityId)
      .then((res) => setHistory(res ?? []))
      .catch(() => setHistory([]))
      .finally(() => setHistoryLoading(false))
  }, [open, opportunityId])

  const o = detail

  const historyColumns: TableProps<CrmStageRecord>['columns'] = [
    {
      title: t('opp.history.fromStage'),
      dataIndex: 'from_stage',
      width: 110,
      render: (v: string) => (v ? <DictTag code="OPPORTUNITY_STAGE" value={v} /> : t('opp.history.new')),
    },
    {
      title: t('opp.history.toStage'),
      dataIndex: 'to_stage',
      width: 110,
      render: (v: string) => <DictTag code="OPPORTUNITY_STAGE" value={v} />,
    },
    {
      title: t('opp.history.operator'),
      dataIndex: 'operator_id',
      width: 100,
      render: (v: number) => nickname(v),
    },
    { title: t('opp.history.reason'), dataIndex: 'reason', width: 160, render: (v: string) => v || '-' },
    {
      title: t('opp.history.lostReason'),
      dataIndex: 'lost_reason',
      width: 130,
      render: (v: string) => <DictTag code="OPPORTUNITY_LOST_REASON" value={v} />,
    },
    {
      title: t('opp.history.changeTime'),
      dataIndex: 'created_at',
      width: 170,
      render: (v: string | null) => v || '-',
    },
  ]

  return (
    <Drawer
      title={o ? t('opp.detail.title', { name: o.name }) : t('opp.detail.titlePlain')}
      width={640}
      open={open}
      onClose={onClose}
      destroyOnHidden
      extra={
        o?.stage === 'WON' ? (
          <Auth perm="crm:contract:add">
            <Button
              type="primary"
              size="small"
              onClick={() =>
                setContractPreset({
                  customer_id: o.customer_id,
                  opportunity_id: o.id,
                  name: o.name,
                  owner_id: o.owner_id ?? undefined,
                  total_amount: o.expected_amount ? Number(o.expected_amount) : undefined,
                  customer_name: customerName ?? `#${o.customer_id}`,
                  owner_name: o.owner_id ? nickname(o.owner_id) : undefined,
                })
              }
            >
              {t('opp.list.toContract')}
            </Button>
          </Auth>
        ) : undefined
      }
    >
      <Spin spinning={loading && !o}>
        {o && (
          <Tabs
            items={[
              {
                key: 'info',
                label: t('common.basicInfo'),
                children: (
                  <Descriptions
                    bordered
                    size="small"
                    column={2}
                    items={[
                      { key: 'no', label: t('opp.fields.oppNo'), children: o.opportunity_no || '-' },
                      { key: 'name', label: t('opp.fields.oppName'), children: o.name },
                      {
                        key: 'customer',
                        label: t('common.customer'),
                        children: (
                          <Button
                            type="link"
                            size="small"
                            style={{ padding: 0 }}
                            onClick={() =>
                              window.open(`/crm/customer?customer_id=${o.customer_id}`, '_blank')
                            }
                          >
                            {customerName ?? `#${o.customer_id}`}
                          </Button>
                        ),
                      },
                      {
                        key: 'amount',
                        label: t('opp.fields.expectedAmount'),
                        children: o.expected_amount ? formatMoney(o.expected_amount) : '-',
                      },
                      {
                        key: 'stage',
                        label: t('common.stage'),
                        children: <DictTag code="OPPORTUNITY_STAGE" value={o.stage} />,
                      },
                      {
                        key: 'days_in_stage',
                        label: t('opp.fields.daysInStage'),
                        children:
                          o.days_in_stage === null || o.days_in_stage === undefined
                            ? t('opp.notRecorded')
                            : t('opp.daysUnit', { days: o.days_in_stage }),
                      },
                      {
                        key: 'is_stagnant',
                        label: t('opp.fields.stageStatus'),
                        children: o.is_stagnant ? <Tag color="warning">{t('opp.stagnant')}</Tag> : '-',
                      },
                      {
                        key: 'probability',
                        label: t('opp.fields.probability'),
                        children:
                          o.probability !== null && o.probability !== undefined
                            ? `${o.probability}%`
                            : '-',
                      },
                      {
                        key: 'close_date',
                        label: t('opp.fields.expectedCloseDate'),
                        children: o.expected_close_date ?? '-',
                      },
                      { key: 'owner', label: t('common.owner'), children: nickname(o.owner_id) },
                      {
                        key: 'description',
                        label: t('common.description'),
                        span: 2,
                        children: o.description || '-',
                      },
                      { key: 'created_at', label: t('common.createdAt'), children: o.created_at },
                      { key: 'updated_at', label: t('common.updatedAt'), children: o.updated_at },
                    ]}
                  />
                ),
              },
              {
                key: 'follow',
                label: t('opp.detail.follow'),
                children: <FollowPanel opportunityId={o.id} customerId={o.customer_id} />,
              },
              {
                key: 'history',
                label: t('opp.list.stageHistory'),
                children: (
                  <Table<CrmStageRecord>
                    rowKey="id"
                    size="small"
                    loading={historyLoading}
                    dataSource={history}
                    columns={historyColumns}
                    scroll={{ x: 780 }}
                    pagination={false}
                  />
                ),
              },
              {
                key: 'attachments',
                label: t('common.attachments'),
                children: (
                  <AttachmentsPanel
                    bizType="OPPORTUNITY"
                    resourceId={o.id}
                    uploadPerm="crm:opportunity:edit"
                    deletePerm="crm:opportunity:edit"
                  />
                ),
              },
            ]}
          />
        )}
      </Spin>
      {/* 已成交转合同(预填新建) */}
      <ContractEditModal
        open={!!contractPreset}
        editing={null}
        preset={contractPreset ?? undefined}
        onOpenChange={(v) => {
          if (!v) setContractPreset(null)
        }}
        onSuccess={onClose}
      />
    </Drawer>
  )
}
