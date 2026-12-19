import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState, type Key } from 'react'
import { Alert, App, Button, Popconfirm, Space, Tabs, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { ModalForm, ProForm, ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import ExportButtons from '../../../components/ExportButtons'
import UserSelect from '../../../components/UserSelect'
import { batchAssignLeads, convertLead, deleteLead, listLeads, type LeadQuery } from '../../../services/lead'
import { useUserStore } from '../../../stores/users'
import type { CrmLead } from '../../../types/lead'
import LeadEditModal from './EditModal'
import LeadDetailDrawer from './DetailDrawer'
import ReleaseModal from './ReleaseModal'
import TransferModal from './TransferModal'
import OwnerHistoryModal from './OwnerHistoryModal'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function LeadPage() {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const nickname = useUserStore((s) => s.nickname)

  // Tab 切换:'active'=工作线索(排除已转换) 'converted'=已转换
  const [tab, setTab] = useState<'active' | 'converted'>('active')

  // 新增/编辑弹窗
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmLead | null>(null)

  // 释放/转移/归属历史/详情
  const [releaseTarget, setReleaseTarget] = useState<CrmLead | null>(null)
  const [transferTarget, setTransferTarget] = useState<CrmLead | null>(null)
  const [historyTarget, setHistoryTarget] = useState<CrmLead | null>(null)
  const [detailTarget, setDetailTarget] = useState<CrmLead | null>(null)

  // 批量分配(表格勾选 + 分配弹窗)
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([])
  const [assignOpen, setAssignOpen] = useState(false)

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (record: CrmLead) => {
    setEditing(record)
    setModalOpen(true)
  }

  const handleDelete = async (record: CrmLead) => {
    await deleteLead(record.id)
    message.success(t('lead.list.deleted'))
    actionRef.current?.reload()
  }

  const handleConvert = async (record: CrmLead) => {
    const customer = await convertLead(record.id)
    message.success(t('lead.list.convertedSuccess', { id: customer.id }))
    actionRef.current?.reload()
  }

  // 批量分配:成功后清空勾选并刷新列表
  const handleBatchAssign = async (toUserId: number) => {
    const res = await batchAssignLeads({ ids: selectedRowKeys.map(Number), to_user_id: toUserId })
    message.success(
      res.failed
        ? t('lead.list.assignedWithFailed', { assigned: res.assigned, failed: res.failed })
        : t('lead.list.assigned', { assigned: res.assigned }),
    )
    setSelectedRowKeys([])
    actionRef.current?.reload()
  }

  const columns: ProColumns<CrmLead>[] = [
    pageIndexColumn(actionRef),
    { title: t('shared.leadName'), dataIndex: 'keyword', hideInTable: true },
    {
      title: t('shared.level'),
      dataIndex: 'level',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="LEAD_LEVEL" />,
    },
    {
      title: t('shared.source'),
      dataIndex: 'source',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="LEAD_SOURCE" />,
    },
    {
      title: t('shared.status'),
      dataIndex: 'status',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        1: { text: t('lead.status.new') },
        2: { text: t('lead.status.following') },
        3: { text: t('lead.status.converted') },
        4: { text: t('lead.status.invalid') },
      },
    },
    {
      title: t('shared.industry'),
      dataIndex: 'industry',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="INDUSTRY" />,
    },
    // 可见列
    {
      title: t('lead.list.no'),
      dataIndex: 'lead_no',
      width: 140,
      search: false,
      render: (v, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setDetailTarget(r)}>
          {v || '-'}
        </Button>
      ),
    },
    {
      title: t('shared.leadName'),
      dataIndex: 'name',
      width: 200,
      search: false,
      render: (_, r) => (
        <Space size={4}>
          <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setDetailTarget(r)}>
            {r.name}
          </Button>
          {r.status === 3 && <Tag color="green">{t('lead.status.converted')}</Tag>}
        </Space>
      ),
    },
    { title: t('shared.contact'), dataIndex: 'contact_name', width: 100, search: false },
    { title: t('shared.phone'), dataIndex: 'phone', width: 130, search: false },
    { title: t('shared.company'), dataIndex: 'company', width: 140, search: false, ellipsis: true },
    {
      title: t('shared.level'),
      dataIndex: 'level',
      search: false,
      width: 80,
      render: (_, r) => <DictTag code="LEAD_LEVEL" value={r.level} />,
    },
    {
      title: t('lead.list.score'),
      dataIndex: 'score',
      search: false,
      width: 80,
      render: (_, r) =>
        r.score ? (
          <Tag color={r.score >= 80 ? 'red' : r.score >= 60 ? 'orange' : 'default'}>{r.score}</Tag>
        ) : (
          '-'
        ),
    },
    {
      title: t('shared.source'),
      dataIndex: 'source',
      search: false,
      width: 90,
      render: (_, r) => <DictTag code="LEAD_SOURCE" value={r.source} />,
    },
    {
      title: t('shared.status'),
      dataIndex: 'status',
      search: false,
      width: 80,
      valueEnum: {
        1: { text: t('lead.status.new'), status: 'Processing' },
        2: { text: t('lead.status.following'), status: 'Warning' },
        3: { text: t('lead.status.converted'), status: 'Success' },
        4: { text: t('lead.status.invalid'), status: 'Default' },
      },
    },
    {
      title: t('shared.owner'),
      dataIndex: 'owner_id',
      search: false,
      width: 90,
      render: (_, r) => nickname(r.owner_id) || '-',
    },
    {
      title: t('shared.createdAt'),
      dataIndex: 'created_at',
      search: false,
      valueType: 'dateTime', render: dateTimeRender,
      width: 160,
    },
    {
      title: t('shared.actions'),
      valueType: 'option',
      width: 280,
      fixed: 'right',
      render: (_, record) => {
        // 已转换 Tab 下只留只读操作,防误操作已转化线索
        const converted = tab === 'converted'
        return (
          <Space size={0} wrap>
            <Button type="link" size="small" onClick={() => setHistoryTarget(record)}>
              {t('lead.list.records')}
            </Button>
            <Auth perm="crm:lead:edit">
              <Button type="link" size="small" onClick={() => openEdit(record)}>
                {t('shared.edit')}
              </Button>
            </Auth>
            {!converted && (
              <Auth perm="crm:lead:release">
                <Button type="link" size="small" onClick={() => setReleaseTarget(record)}>
                  {t('lead.list.release')}
                </Button>
              </Auth>
            )}
            {!converted && (
              <Auth perm="crm:lead:transfer">
                <Button type="link" size="small" onClick={() => setTransferTarget(record)}>
                  {t('lead.list.transfer')}
                </Button>
              </Auth>
            )}
            {!converted && record.converted_customer_id === null && record.status !== 3 && (
              <Auth perm="crm:lead:convert">
                <Popconfirm
                  title={t('lead.list.convertConfirm')}
                  okText={t('lead.list.convert')}
                  cancelText={t('shared.cancel')}
                  onConfirm={() => handleConvert(record)}
                >
                  <Button type="link" size="small">
                    {t('lead.list.toCustomer')}
                  </Button>
                </Popconfirm>
              </Auth>
            )}
            <Auth perm="crm:lead:delete">
              <Popconfirm
                title={t('lead.list.deleteConfirm')}
                okText={t('shared.delete')}
                okButtonProps={{ danger: true }}
                cancelText={t('shared.cancel')}
                onConfirm={() => handleDelete(record)}
              >
                <Button type="link" size="small" danger>
                  {t('shared.delete')}
                </Button>
              </Popconfirm>
            </Auth>
          </Space>
        )
      },
    },
  ]

  return (
    <>
      <Tabs
        activeKey={tab}
        onChange={(k) => {
          setTab(k as 'active' | 'converted')
          setSelectedRowKeys([])
          actionRef.current?.reload()
        }}
        items={[
          { key: 'active', label: t('lead.list.tabActive') },
          { key: 'converted', label: t('lead.list.tabConverted') },
        ]}
      />
      <ProTable<CrmLead>
        // 搜索条件快速变化时合并请求,减少无效后端压力
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        rowSelection={{ selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys) }}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const res = await listLeads({
            page: current,
            page_size: pageSize,
            pool_filter: 'PRIVATE',
            converted: tab === 'converted' ? '1' : '0',
            ...(rest as LeadQuery),
          })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          tab === 'active' && (
            <Auth key="add" perm="crm:lead:add">
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                {t('lead.list.add')}
              </Button>
            </Auth>
          ),
          tab === 'active' && (
            <Auth key="batchAssign" perm="crm:lead:batch_assign">
              <Button disabled={selectedRowKeys.length === 0} onClick={() => setAssignOpen(true)}>
                {t('lead.list.batchAssign')}
              </Button>
            </Auth>
          ),
          <ExportButtons
            key="export"
            fileName={t('lead.list.exportName')}
            columns={columns}
            fetchAll={async () => {
              const res = await listLeads({
                page: 1,
                page_size: 1000,
                pool_filter: 'PRIVATE',
                converted: tab === 'converted' ? '1' : '0',
              })
              return res.list
            }}
          />,
        ]}
        headerTitle={t('lead.list.title')}
      />

      {/* 新增/编辑线索 */}
      <LeadEditModal
        open={modalOpen}
        editing={editing}
        onOpenChange={setModalOpen}
        onSuccess={() => actionRef.current?.reload()}
      />

      {/* 释放到公海 */}
      <ReleaseModal
        target={releaseTarget}
        onClose={() => setReleaseTarget(null)}
        onSuccess={() => actionRef.current?.reload()}
      />

      {/* 转移线索 */}
      <TransferModal
        target={transferTarget}
        onClose={() => setTransferTarget(null)}
        onSuccess={() => actionRef.current?.reload()}
      />

      {/* 批量分配 */}
      <ModalForm<{ to_user_id: number }>
        title={t('lead.list.batchAssignTitle')}
        open={assignOpen}
        onOpenChange={setAssignOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        width={440}
        onFinish={async (values) => {
          await handleBatchAssign(values.to_user_id)
          return true
        }}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={t('lead.list.assignTip')}
        />
        <div style={{ marginBottom: 16, color: '#888' }}>
          {t('lead.list.selectedCount', { count: selectedRowKeys.length })}
        </div>
        <ProForm.Item
          name="to_user_id"
          label={t('lead.list.assignTo')}
          rules={[{ required: true, message: t('lead.list.assignUserRequired') }]}
        >
          <UserSelect placeholder={t('lead.list.assignUserPlaceholder')} />
        </ProForm.Item>
      </ModalForm>

      {/* 归属历史 */}
      <OwnerHistoryModal target={historyTarget} onClose={() => setHistoryTarget(null)} />

      {/* 线索详情抽屉 */}
      <LeadDetailDrawer
        lead={detailTarget}
        onClose={() => setDetailTarget(null)}
        onEdit={(lead) => {
          setDetailTarget(null)
          openEdit(lead)
        }}
      />
    </>
  )
}
