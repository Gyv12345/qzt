import { useEffect, useState } from 'react'
import { App, Button, Descriptions, Drawer, Popconfirm, Space, Tabs, Tag } from 'antd'
import { PrinterOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import AttachmentsPanel from '../../../components/AttachmentsPanel'
import Auth from '../../../components/Auth'
import { DictTag } from '../../../components/DictSelect'
import OpportunityDetailDrawer from '../opportunity/DetailDrawer'
import {
  archiveContract,
  getContract,
  getContractPaymentSummary,
  listContractItems,
  listPaymentRecords,
  unarchiveContract,
} from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import { useMoney } from '../../../utils/format'
import { formatDateTime } from '../../../utils/datetime'
import type {
  CrmContract,
  CrmContractItem,
  CrmCustomer,
  CrmPaymentRecord,
  CrmPaymentSummary,
} from '../../../types/crm'
import { APPROVAL_STATUS } from './constants'
import PaymentPanel from './PaymentPanel'
import ItemsPanel from './ItemsPanel'
import ChangesPanel from './ChangesPanel'
import PrintModal from './PrintModal'
import InstanceDrawer from '../../approval/InstanceDrawer'
import { getApprovalInstanceByResource } from '../../../services/approval'

interface DetailDrawerProps {
  open: boolean
  contract: CrmContract | null
  /** 客户 id -> 名称(列表页加载,共享给基本信息 Tab) */
  customerMap: Map<number, string>
  onOpenChange: (open: boolean) => void
  /** 点击客户名打开客户详情抽屉 */
  onViewCustomer: (customer: CrmCustomer) => void
  /** 回款增删改后刷新合同列表(已回款金额会变化) */
  onPaymentsChanged: () => void
  /** 「转销售单」(可选;父级挂 SalesOrderModal 承接) */
  onConvertSalesOrder?: (contract: CrmContract) => void
}

/** 仅已完结阶段可归档 */
const ARCHIVABLE_STAGES = ['COMPLETED', 'TERMINATED']

/** 合同详情抽屉:基本信息 / 回款管理 / 产品明细 / 附件,以及套打文档入口 */
export default function ContractDetailDrawer({
  open,
  contract,
  customerMap,
  onOpenChange,
  onViewCustomer,
  onPaymentsChanged,
  onConvertSalesOrder,
}: DetailDrawerProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const nickname = useUserStore((s) => s.nickname)

  // 变更/归档后从后端重拉的详情,优先于列表行数据展示
  const [fresh, setFresh] = useState<CrmContract | null>(null)
  const [archiving, setArchiving] = useState(false)

  // 审批详情抽屉(审批状态 Tag 点击打开,仅审批中)
  const [approvalId, setApprovalId] = useState<number | null>(null)
  const [approvalOpen, setApprovalOpen] = useState(false)
  const [approvalOpening, setApprovalOpening] = useState(false)

  /** 点审批状态:按资源查最近一次审批实例,打开审批详情抽屉 */
  const openApprovalDetail = async () => {
    if (!detail || approvalOpening) return
    setApprovalOpening(true)
    try {
      const inst = await getApprovalInstanceByResource('CONTRACT', detail.id)
      if (inst?.id) {
        setApprovalId(inst.id)
        setApprovalOpen(true)
      } else {
        message.warning(t('contract.detail.noApprovalRecord'))
      }
    } catch {
      message.warning(t('contract.detail.noApprovalRecord'))
    } finally {
      setApprovalOpening(false)
    }
  }

  // 回款数据
  const [summary, setSummary] = useState<CrmPaymentSummary | null>(null)
  const [records, setRecords] = useState<CrmPaymentRecord[]>([])
  const [paymentLoading, setPaymentLoading] = useState(false)

  // 产品明细
  const [items, setItems] = useState<CrmContractItem[]>([])
  const [itemLoading, setItemLoading] = useState(false)

  // 套打文档 / 关联商机详情
  const [printOpen, setPrintOpen] = useState(false)
  const [viewOpportunityId, setViewOpportunityId] = useState<number | null>(null)

  const loadPayments = async (contractId: number) => {
    setPaymentLoading(true)
    try {
      const [s, r] = await Promise.all([
        getContractPaymentSummary(contractId),
        listPaymentRecords(contractId),
      ])
      setSummary(s)
      setRecords(r ?? [])
    } finally {
      setPaymentLoading(false)
    }
  }

  const loadItems = async (contractId: number) => {
    setItemLoading(true)
    try {
      const list = await listContractItems(contractId)
      setItems(list ?? [])
    } finally {
      setItemLoading(false)
    }
  }

  // 抽屉打开时加载回款数据与产品明细
  useEffect(() => {
    if (open && contract) {
      setFresh(null)
      loadPayments(contract.id).catch(() => {})
      loadItems(contract.id).catch(() => {})
    }
  }, [open, contract])

  /** 回款增删改后重新拉取,并刷新合同列表 */
  const refreshPayments = async () => {
    if (!contract) return
    await loadPayments(contract.id)
    onPaymentsChanged()
  }

  /** 变更/归档成功后:重拉详情 + 刷新合同列表 */
  const refreshAfterChange = async () => {
    if (!contract) return
    const latest = await getContract(contract.id)
    setFresh(latest)
    onPaymentsChanged()
  }

  /** 明细增删改 / 手改合同金额后:重拉明细 + 详情(两者金额联动) + 刷新合同列表 */
  const refreshItems = async () => {
    if (!contract) return
    await Promise.all([loadItems(contract.id), refreshAfterChange()])
  }

  const handleToggleArchive = async (record: CrmContract) => {
    setArchiving(true)
    try {
      if (record.archived_at) {
        await unarchiveContract(record.id)
        message.success(t('contract.detail.unarchiveSuccess'))
      } else {
        await archiveContract(record.id)
        message.success(t('contract.detail.archiveSuccess'))
      }
      await refreshAfterChange()
    } finally {
      setArchiving(false)
    }
  }

  // 列表行数据 + 变更/归档后重拉的数据,优先取后者
  const detail: CrmContract | null = fresh ?? contract
  const canArchive = !!detail && ARCHIVABLE_STAGES.includes(detail.stage || '')

  return (
    <>
      <Drawer
        width={860}
        open={open}
        onClose={() => onOpenChange(false)}
        title={detail ? t('contract.detail.title', { name: detail.name }) : t('contract.detail.titlePlain')}
        extra={
          detail && (
            <Space size={8}>
              {/* 转销售单:进销存创建关联合同的销售单(客户/合同/明细预填) */}
              <Auth perm="psi:sales-order:add">
                <Button style={{ color: '#52c41a' }} onClick={() => onConvertSalesOrder?.(detail)}>
                  {t('contract.toSalesOrder')}
                </Button>
              </Auth>
              {/* 归档:仅 COMPLETED/TERMINATED 可归档;已归档的合同任何状态都可取消归档 */}
              {canArchive && !detail.archived_at && (
                <Auth perm="crm:contract:edit">
                  <Popconfirm
                    title={t('contract.detail.archiveConfirm')}
                    description={t('contract.detail.archiveDesc')}
                    okText={t('contract.detail.archive')}
                    cancelText={t('common.cancel')}
                    onConfirm={() => handleToggleArchive(detail)}
                  >
                    <Button loading={archiving}>{t('contract.detail.archive')}</Button>
                  </Popconfirm>
                </Auth>
              )}
              {!!detail.archived_at && (
                <Auth perm="crm:contract:edit">
                  <Popconfirm
                    title={t('contract.detail.unarchiveConfirm')}
                    description={t('contract.detail.unarchiveDesc')}
                    okText={t('contract.detail.confirm')}
                    cancelText={t('contract.detail.dontCancel')}
                    onConfirm={() => handleToggleArchive(detail)}
                  >
                    <Button loading={archiving}>{t('contract.detail.unarchive')}</Button>
                  </Popconfirm>
                </Auth>
              )}
              <Auth perm="crm:contractTemplate:list">
                <Button icon={<PrinterOutlined />} onClick={() => setPrintOpen(true)}>
                  {t('contract.detail.printDoc')}
                </Button>
              </Auth>
            </Space>
          )
        }
      >
        {detail && (
          <Tabs
            items={[
              {
                key: 'info',
                label: t('common.basicInfo'),
                children: (
                  <Descriptions
                    bordered
                    column={2}
                    size="small"
                    items={[
                      { key: 'contract_no', label: t('common.contractNo'), children: detail.contract_no || '-' },
                      { key: 'name', label: t('common.contractName'), children: detail.name },
                      {
                        key: 'customer',
                        label: t('common.customer'),
                        children: (
                          <Button
                            type="link"
                            size="small"
                            style={{ padding: 0 }}
                            onClick={() =>
                              onViewCustomer({
                                id: detail.customer_id,
                                name: customerMap.get(detail.customer_id) ?? '',
                              } as CrmCustomer)
                            }
                          >
                            {customerMap.get(detail.customer_id) ?? `#${detail.customer_id}`}
                          </Button>
                        ),
                      },
                      {
                        key: 'opportunity_id',
                        label: t('contract.detail.oppLabel'),
                        children: detail.opportunity_id ? (
                          <Button
                            type="link"
                            size="small"
                            style={{ padding: 0 }}
                            onClick={() => setViewOpportunityId(detail.opportunity_id!)}
                          >
                            #{detail.opportunity_id}
                          </Button>
                        ) : (
                          '-'
                        ),
                      },
                      {
                        key: 'total_amount',
                        label: t('common.contractAmount'),
                        children: money(detail.total_amount),
                      },
                      {
                        key: 'received_amount',
                        label: t('common.receivedAmount'),
                        children: (
                          <span style={{ color: '#52c41a' }}>{money(detail.received_amount)}</span>
                        ),
                      },
                      {
                        key: 'stage',
                        label: t('common.stage'),
                        children: <DictTag code="CONTRACT_STAGE" value={detail.stage} />,
                      },
                      {
                        key: 'approval_status',
                        label: t('contract.list.approvalStatus'),
                        children: (
                          <Tag
                            color={(APPROVAL_STATUS[detail.approval_status] ?? APPROVAL_STATUS.NONE).color}
                            style={detail.approval_status === 'APPROVING' ? { cursor: 'pointer' } : undefined}
                            onClick={() => detail.approval_status === 'APPROVING' && openApprovalDetail()}
                          >
                            {t((APPROVAL_STATUS[detail.approval_status] ?? APPROVAL_STATUS.NONE).text)}
                            {detail.approval_status === 'APPROVING' && ' ›'}
                          </Tag>
                        ),
                      },
                      {
                        key: 'owner',
                        label: t('common.owner'),
                        children: nickname(detail.owner_id),
                      },
                      { key: 'signed_date', label: t('common.signedDate'), children: detail.signed_date ?? '-' },
                      { key: 'start_date', label: t('common.startDate'), children: detail.start_date ?? '-' },
                      { key: 'end_date', label: t('common.endDate'), children: detail.end_date ?? '-' },
                      { key: 'title_id', label: t('contract.detail.titleId'), children: detail.title_id ?? '-' },
                      { key: 'category', label: t('common.category'), children: detail.category || '-' },
                      {
                        key: 'archived',
                        label: t('common.archiveStatus'),
                        span: 2,
                        children: detail.archived_at ? (
                          <Space size={8}>
                            <Tag color="default">{t('common.archived')}</Tag>
                            <span>
                              {formatDateTime(detail.archived_at)}
                              {detail.archived_by_name ? ` · ${detail.archived_by_name}` : ''}
                            </span>
                          </Space>
                        ) : (
                          <Tag color="processing">{t('common.unarchived')}</Tag>
                        ),
                      },
                      {
                        key: 'content',
                        label: t('contract.edit.content'),
                        span: 2,
                        children: detail.content || '-',
                      },
                      { key: 'created_at', label: t('common.createdAt'), children: detail.created_at },
                      { key: 'updated_at', label: t('common.updatedAt'), children: detail.updated_at },
                    ]}
                  />
                ),
              },
              {
                key: 'payment',
                label: t('contract.detail.paymentTab'),
                children: (
                  <PaymentPanel
                    key={detail.id}
                    contract={detail}
                    summary={summary}
                    records={records}
                    loading={paymentLoading}
                    onRefresh={refreshPayments}
                  />
                ),
              },
              {
                key: 'items',
                label: t('contract.detail.itemsTab'),
                children: (
                  <ItemsPanel
                    key={detail.id}
                    contract={detail}
                    items={items}
                    loading={itemLoading}
                    onChanged={refreshItems}
                  />
                ),
              },
              {
                key: 'changes',
                label: t('contract.detail.changesTab'),
                children: (
                  <ChangesPanel key={detail.id} contract={detail} onChanged={refreshAfterChange} />
                ),
              },
              {
                key: 'attachments',
                label: t('common.attachments'),
                children: (
                  <AttachmentsPanel
                    bizType="CONTRACT"
                    resourceId={detail.id}
                    uploadPerm="crm:contract:edit"
                    deletePerm="crm:contract:edit"
                  />
                ),
              },
            ]}
          />
        )}
      </Drawer>

      {/* 审批详情抽屉(点审批状态打开;加签/退回等操作后刷新合同详情) */}
      <InstanceDrawer
        instanceId={approvalId}
        open={approvalOpen}
        onClose={() => setApprovalOpen(false)}
        onChanged={refreshAfterChange}
      />

      {/* 套打文档预览 */}
      {printOpen && detail && <PrintModal contractId={detail.id} onClose={() => setPrintOpen(false)} />}

      {/* 商机详情抽屉(点击详情中的关联商机打开) */}
      <OpportunityDetailDrawer
        opportunityId={viewOpportunityId}
        customerName={detail ? customerMap.get(detail.customer_id) : undefined}
        open={!!viewOpportunityId}
        onClose={() => setViewOpportunityId(null)}
      />
    </>
  )
}
