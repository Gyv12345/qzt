import { useEffect, useMemo, useRef, useState } from 'react'
import { App, Button, Popconfirm, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import CustomerSelect from '../../../components/CustomerSelect'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import ExportButtons from '../../../components/ExportButtons'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import { pushApproval } from '../../../services/approval'
import {
  deleteContract,
  listContracts,
  listCustomers,
} from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import { useMoney } from '../../../utils/format'
import type { CrmContract, CrmCustomer } from '../../../types/crm'
import CustomerDetailDrawer from '../customer/DetailDrawer'
import ContractEditModal from './EditModal'
import ContractDetailDrawer from './DetailDrawer'
import SalesOrderModal from './SalesOrderModal'
import { APPROVAL_STATUS } from './constants'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function ContractPage() {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const actionRef = useRef<ActionType>(null)
  const nickname = useUserStore((s) => s.nickname)

  // 合同新增/编辑
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmContract | null>(null)

  // 客户 id -> 名称(列表展示)
  const [customers, setCustomers] = useState<CrmCustomer[]>([])
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers])

  // 客户详情抽屉(点击关联对象打开)
  const [viewCustomer, setViewCustomer] = useState<CrmCustomer | null>(null)

  // 详情抽屉
  const [detail, setDetail] = useState<CrmContract | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  // 合同「转销售单」弹窗
  const [salesOrderFor, setSalesOrderFor] = useState<CrmContract | null>(null)
  const openSalesOrder = (record: CrmContract) => setSalesOrderFor(record)

  useEffect(() => {
    listCustomers({ page: 1, page_size: 100 })
      .then((res) => setCustomers(res.list ?? []))
      .catch(() => {})
  }, [])

  // ---------- 合同 CRUD ----------

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (record: CrmContract) => {
    setEditing(record)
    setModalOpen(true)
  }

  const handleDelete = async (record: CrmContract) => {
    await deleteContract(record.id)
    message.success(t('contract.list.deleted'))
    actionRef.current?.reload()
  }

  const openDetail = (record: CrmContract) => {
    setDetail(record)
    setDrawerOpen(true)
  }

  /** 提交审批:走审批模块 CONTRACT 流程(需先在审批中心启用流程) */
  const handlePushApproval = async (record: CrmContract) => {
    await pushApproval({ form_type: 'CONTRACT', resource_id: record.id })
    message.success(t('contract.list.approvalSubmitted'))
    actionRef.current?.reload()
  }

  // ---------- 列表 ----------

  const columns: ProColumns<CrmContract>[] = [
    pageIndexColumn(actionRef),
    { title: t('common.contractName'), dataIndex: 'keyword', hideInTable: true },
    {
      title: t('common.customer'),
      dataIndex: 'customer_id',
      hideInTable: true,
      renderFormItem: () => <CustomerSelect />,
    },
    {
      title: t('common.stage'),
      dataIndex: 'stage',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="CONTRACT_STAGE" placeholder={t('common.selectStage')} />,
    },
    {
      title: t('common.category'),
      dataIndex: 'category',
      hideInTable: true,
      colSize: 1,
      fieldProps: { placeholder: t('contract.list.inputCategory') },
    },
    {
      title: t('common.archiveStatus'),
      dataIndex: 'archived',
      hideInTable: true,
      initialValue: 'no',
      renderFormItem: () => (
        <Select
          placeholder={t('common.archiveStatus')}
          options={[
            { value: 'no', label: t('common.unarchived') },
            { value: 'yes', label: t('common.archived') },
            { value: 'all', label: t('contract.list.archiveAll') },
          ]}
        />
      ),
    },
    {
      title: t('common.contractNo'),
      dataIndex: 'contract_no',
      width: 140,
      search: false,
      render: (_, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => openDetail(r)}>
          {r.contract_no || '-'}
        </Button>
      ),
    },
    {
      title: t('common.contractName'),
      dataIndex: 'name',
      width: 240,
      search: false,
      ellipsis: true,
      render: (_, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => openDetail(r)}>
          {r.name}
        </Button>
      ),
    },
    {
      title: t('common.customer'),
      dataIndex: 'customer_id',
      width: 140,
      search: false,
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          style={{ padding: 0 }}
          onClick={() =>
            setViewCustomer({ id: r.customer_id, name: customerMap.get(r.customer_id) ?? '' } as CrmCustomer)
          }
        >
          {customerMap.get(r.customer_id) ?? `#${r.customer_id}`}
        </Button>
      ),
    },
    {
      title: t('common.category'),
      dataIndex: 'category',
      width: 100,
      search: false,
      render: (_, r) =>
        r.archived_at ? (
          <Space size={4}>
            {r.category}
            <Tag color="default">{t('common.archived')}</Tag>
          </Space>
        ) : (
          r.category || '-'
        ),
    },
    {
      title: t('common.contractAmount'),
      dataIndex: 'total_amount',
      width: 120,
      search: false,
      align: 'right',
      render: (_, r) => money(r.total_amount),
    },
    {
      title: t('common.receivedAmount'),
      dataIndex: 'received_amount',
      width: 120,
      search: false,
      align: 'right',
      render: (_, r) => <span style={{ color: '#52c41a' }}>{money(r.received_amount)}</span>,
    },
    {
      title: t('common.stage'),
      dataIndex: 'stage',
      width: 120,
      search: false,
      render: (_, r) => <DictTag code="CONTRACT_STAGE" value={r.stage} />,
    },
    {
      title: t('contract.list.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      search: false,
      render: (_, r) => {
        const s = APPROVAL_STATUS[r.approval_status] ?? APPROVAL_STATUS.NONE
        return <Tag color={s.color}>{t(s.text)}</Tag>
      },
    },
    {
      title: t('common.signedDate'),
      dataIndex: 'signed_date',
      width: 110,
      search: false,
      render: (_, r) => r.signed_date ?? '-',
    },
    {
      title: t('common.owner'),
      dataIndex: 'owner_id',
      width: 100,
      search: false,
      render: (_, r) => nickname(r.owner_id),
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 280,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="psi:sales-order:add">
            <Button type="link" size="small" style={{ color: '#52c41a' }} onClick={() => openSalesOrder(record)}>
              {t('contract.toSalesOrder')}
            </Button>
          </Auth>
          {!['APPROVING', 'PROCESSING', 'APPROVED'].includes(record.approval_status) && (
            <Auth perm="crm:contract:edit">
              <Popconfirm
                title={t('contract.list.pushApprovalConfirm')}
                description={t('contract.list.pushApprovalDesc')}
                okText={t('contract.list.submit')}
                cancelText={t('common.cancel')}
                onConfirm={() => handlePushApproval(record)}
              >
                <Button type="link" size="small">
                  {t('contract.list.pushApproval')}
                </Button>
              </Popconfirm>
            </Auth>
          )}
          <Auth perm="crm:contract:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:contract:delete">
            <Popconfirm
              title={t('contract.list.deleteConfirm')}
              okText={t('common.delete')}
              okButtonProps={{ danger: true }}
              cancelText={t('common.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger>
                {t('common.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<CrmContract>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listContracts({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="crm:contract:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('contract.list.add')}
            </Button>
          </Auth>,
          <ExportButtons
            key="export"
            fileName={t('contract.list.exportFileName')}
            columns={columns}
            fetchAll={async () => {
              const res = await listContracts({ page: 1, page_size: 1000 })
              return res.list
            }}
          />,
        ]}
        headerTitle={
          <Space align="center">
            <span>{t('contract.list.title')}</span>
            <ApprovalFlowSetup formType="CONTRACT" label={t('contract.list.approvalLabel')} />
          </Space>
        }
      />

      {/* 新增/编辑合同 */}
      <ContractEditModal
        open={modalOpen}
        editing={editing}
        onOpenChange={setModalOpen}
        onSuccess={() => actionRef.current?.reload()}
      />

      {/* 合同详情抽屉 */}
      <ContractDetailDrawer
        open={drawerOpen}
        contract={detail}
        customerMap={customerMap}
        onOpenChange={setDrawerOpen}
        onViewCustomer={setViewCustomer}
        onPaymentsChanged={() => actionRef.current?.reload()}
        onConvertSalesOrder={(c) => setSalesOrderFor(c)}
      />

      {/* 合同转销售单(客户/合同/明细预填) */}
      <SalesOrderModal
        contract={salesOrderFor}
        customerName={salesOrderFor ? customerMap.get(salesOrderFor.customer_id) : undefined}
        open={!!salesOrderFor}
        onOpenChange={(v) => {
          if (!v) setSalesOrderFor(null)
        }}
        onSuccess={() => actionRef.current?.reload()}
      />

      {/* 客户详情抽屉(点击列表/详情中的客户名打开) */}
      <CustomerDetailDrawer
        customer={viewCustomer}
        open={!!viewCustomer}
        onClose={() => setViewCustomer(null)}
      />
    </>
  )
}
