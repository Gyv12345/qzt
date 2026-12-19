import { dateTimeRender } from '../../../utils/datetime'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  App,
  Button,
  Drawer,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  type TableProps,
} from 'antd'
import { AppstoreOutlined, PlusOutlined, UnorderedListOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import CustomerSelect from '../../../components/CustomerSelect'
import { DictTag } from '../../../components/DictSelect'
import ExportButtons from '../../../components/ExportButtons'
import CustomerDetailDrawer from '../customer/DetailDrawer'
import ContractEditModal, { type ContractPreset } from '../contract/EditModal'
import OpportunityDetailDrawer from './DetailDrawer'
import OpportunityEditModal from './EditModal'
import StageChangeModal from './StageChangeModal'
import BoardView from './BoardView'
import {
  deleteOpportunity,
  getOpportunityBoard,
  getOpportunityStageHistory,
  getStageConfig,
  listCustomers,
  listOpportunities,
} from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import type {
  CrmCustomer,
  CrmOpportunity,
  CrmStageRecord,
  StageDef,
} from '../../../types/crm'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useMoney } from '../../../utils/format'

export default function OpportunityPage() {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const nickname = useUserStore((s) => s.nickname)
  const actionRef = useRef<ActionType>(null)

  const [view, setView] = useState<'list' | 'board'>('list')
  const [stageDefs, setStageDefs] = useState<StageDef[]>([])
  const [customerMap, setCustomerMap] = useState<Record<number, string>>({})

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmOpportunity | null>(null)

  const [stageTarget, setStageTarget] = useState<CrmOpportunity | null>(null)
  const [stageDestination, setStageDestination] = useState<string | undefined>()

  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyList, setHistoryList] = useState<CrmStageRecord[]>([])
  const [historyFor, setHistoryFor] = useState<CrmOpportunity | null>(null)

  const [board, setBoard] = useState<Record<string, CrmOpportunity[]>>({})
  const [boardLoading, setBoardLoading] = useState(false)

  // 已成交商机「转合同」:页内打开合同新建弹窗(客户/商机/金额预填)
  const [contractPreset, setContractPreset] = useState<ContractPreset | null>(null)

  // 客户详情抽屉(跨页面复用) / 商机详情抽屉
  const [viewCustomer, setViewCustomer] = useState<CrmCustomer | null>(null)
  const [viewOpportunity, setViewOpportunity] = useState<CrmOpportunity | null>(null)

  // 阶段配置挂载时加载一次,列表搜索/表单/看板共用
  useEffect(() => {
    getStageConfig('OPPORTUNITY')
      .then((res) => setStageDefs(res.stages ?? []))
      .catch(() => {})
  }, [])

  // 客户 id -> 名称 map(自建,同跟进页)
  useEffect(() => {
    listCustomers({ page: 1, page_size: 100 })
      .then((res) => {
        const map: Record<number, string> = {}
        ;(res.list ?? []).forEach((c) => {
          map[c.id] = c.name
        })
        setCustomerMap(map)
      })
      .catch(() => {})
  }, [])

  const sortedStages = useMemo(() => [...stageDefs].sort((a, b) => a.sort - b.sort), [stageDefs])
  const stageOptions = useMemo(
    () => stageDefs.map((s) => ({ label: s.label, value: s.key })),
    [stageDefs],
  )

  const loadBoard = () => {
    setBoardLoading(true)
    getOpportunityBoard()
      .then((res) => setBoard(res ?? {}))
      .catch(() => {})
      .finally(() => setBoardLoading(false))
  }

  useEffect(() => {
    if (view === 'board') loadBoard()
  }, [view])

  /** 按当前视图刷新列表或看板 */
  const refreshActive = () => {
    if (view === 'board') loadBoard()
    else actionRef.current?.reload()
  }

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (record: CrmOpportunity) => {
    setEditing(record)
    setModalOpen(true)
  }

  const handleDelete = async (record: CrmOpportunity) => {
    await deleteOpportunity(record.id)
    message.success(t('opp.list.deleted'))
    actionRef.current?.reload()
  }

  const openHistory = (record: CrmOpportunity) => {
    setHistoryFor(record)
    setHistoryOpen(true)
    setHistoryLoading(true)
    getOpportunityStageHistory(record.id)
      .then((res) => setHistoryList(res ?? []))
      .catch(() => {})
      .finally(() => setHistoryLoading(false))
  }

  /** 看板卡片快捷流转:与列表统一走阶段弹窗,由弹窗提交 */
  const handleBoardStageChange = (record: CrmOpportunity, stage: string) => {
    setStageDestination(stage)
    setStageTarget(record)
  }

  const openStageChange = (record: CrmOpportunity) => {
    setStageDestination(undefined)
    setStageTarget(record)
  }

  /** 已成交商机一键转合同:预填客户/商机/名称/负责人/金额 */
  const openConvertToContract = (record: CrmOpportunity) => {
    setContractPreset({
      customer_id: record.customer_id,
      opportunity_id: record.id,
      name: record.name,
      owner_id: record.owner_id ?? undefined,
      total_amount: record.expected_amount ? Number(record.expected_amount) : undefined,
      customer_name: record.customer_name || customerMap[record.customer_id] || `#${record.customer_id}`,
      owner_name: record.owner_id ? nickname(record.owner_id) : undefined,
    })
  }

  const columns: ProColumns<CrmOpportunity>[] = [
    pageIndexColumn(actionRef),
    { title: t('opp.list.keyword'), dataIndex: 'keyword', hideInTable: true },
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
      renderFormItem: () => <Select allowClear placeholder={t('common.selectStage')} options={stageOptions} />,
    },
    { title: t('opp.fields.oppNo'), dataIndex: 'opportunity_no', width: 140, search: false, render: (v) => v || '-' },
    {
      title: t('opp.fields.oppName'),
      dataIndex: 'name',
      width: 220,
      search: false,
      render: (_, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setViewOpportunity(r)}>
          {r.name}
        </Button>
      ),
    },
    {
      title: t('common.customer'),
      key: 'customer_name',
      dataIndex: 'customer_id',
      width: 140,
      search: false,
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          style={{ padding: 0 }}
          onClick={() =>
            setViewCustomer({
              id: r.customer_id,
              name: r.customer_name || customerMap[r.customer_id] || '',
            } as CrmCustomer)
          }
        >
          {r.customer_name || customerMap[r.customer_id] || `#${r.customer_id}`}
        </Button>
      ),
    },
    {
      title: t('opp.fields.expectedAmount'),
      dataIndex: 'expected_amount',
      width: 110,
      search: false,
      render: (_, r) => (r.expected_amount ? money(r.expected_amount) : '-'),
    },
    {
      title: t('common.stage'),
      key: 'stage_tag',
      dataIndex: 'stage',
      search: false,
      width: 100,
      render: (_, r) => <DictTag code="OPPORTUNITY_STAGE" value={r.stage} />,
    },
    {
      title: t('opp.fields.daysInStage'),
      dataIndex: 'days_in_stage',
      search: false,
      width: 100,
      render: (_, r) =>
        r.days_in_stage === null || r.days_in_stage === undefined
          ? t('opp.notRecorded')
          : t('opp.daysUnit', { days: r.days_in_stage }),
    },
    {
      title: t('opp.fields.stageStatus'),
      dataIndex: 'is_stagnant',
      search: false,
      width: 90,
      render: (_, r) => (r.is_stagnant ? <Tag color="warning">{t('opp.stagnant')}</Tag> : '-'),
    },
    {
      title: t('opp.fields.probability'),
      dataIndex: 'probability',
      search: false,
      width: 90,
      render: (_, r) => (r.probability !== null && r.probability !== undefined ? `${r.probability}%` : '-'),
    },
    {
      title: t('opp.fields.expectedCloseDate'),
      dataIndex: 'expected_close_date',
      valueType: 'date',
      search: false,
      width: 110,
    },
    {
      title: t('common.owner'),
      dataIndex: 'owner_id',
      search: false,
      width: 100,
      render: (_, r) => nickname(r.owner_id),
    },
    { title: t('common.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, search: false, width: 170 },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 280,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <Auth perm="crm:opportunity:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:opportunity:edit">
            <Button type="link" size="small" onClick={() => openStageChange(record)}>
              {t('opp.list.stageFlow')}
            </Button>
          </Auth>
          {record.stage === 'WON' && (
            <Auth perm="crm:contract:add">
              <Button type="link" size="small" style={{ color: '#52c41a' }} onClick={() => openConvertToContract(record)}>
                {t('opp.list.toContract')}
              </Button>
            </Auth>
          )}
          <Button type="link" size="small" onClick={() => openHistory(record)}>
            {t('opp.list.stageHistory')}
          </Button>
          <Auth perm="crm:opportunity:delete">
            <Popconfirm
              title={t('opp.list.deleteConfirm')}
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
    <>
      <div style={{ marginBottom: 16 }}>
        <Segmented
          value={view}
          onChange={(v) => setView(v as 'list' | 'board')}
          options={[
            { label: t('opp.list.viewList'), value: 'list', icon: <UnorderedListOutlined /> },
            { label: t('opp.list.viewBoard'), value: 'board', icon: <AppstoreOutlined /> },
          ]}
        />
      </div>
      {view === 'list' ? (
        <ProTable<CrmOpportunity>
          rowKey="id"
          actionRef={actionRef}
          columns={columns}
          scroll={{ x: 'max-content' }}
          headerTitle={t('opp.list.title')}
          request={async ({ current, pageSize, ...rest }) => {
            const res = await listOpportunities({ page: current, page_size: pageSize, ...rest })
            return { data: res.list, total: res.total, success: true }
          }}
          pagination={{ defaultPageSize: 10, showSizeChanger: true }}
          toolBarRender={() => [
            <Auth perm="crm:opportunity:add" key="add">
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                {t('opp.list.add')}
              </Button>
            </Auth>,
            <ExportButtons
              key="export"
              fileName={t('opp.list.exportFileName')}
              columns={columns}
              fetchAll={async () => {
                const res = await listOpportunities({ page: 1, page_size: 1000 })
                return res.list
              }}
            />,
          ]}
        />
      ) : (
        <BoardView
          stages={sortedStages}
          board={board}
          loading={boardLoading}
          customerMap={customerMap}
          onEdit={openEdit}
          onStageChange={handleBoardStageChange}
          onConvert={openConvertToContract}
        />
      )}

      {/* 新增/编辑商机 */}
      <OpportunityEditModal
        open={modalOpen}
        editing={editing}
        stageOptions={stageOptions}
        defaultStage={sortedStages[0]?.key}
        onOpenChange={setModalOpen}
        onSuccess={refreshActive}
      />

      {/* 阶段流转 */}
      <StageChangeModal
        target={stageTarget}
        stageDefs={sortedStages}
        initialStage={stageDestination}
        onClose={() => {
          setStageTarget(null)
          setStageDestination(undefined)
        }}
        onSuccess={refreshActive}
      />

      {/* 已成交商机转合同(预填新建) */}
      <ContractEditModal
        open={!!contractPreset}
        editing={null}
        preset={contractPreset ?? undefined}
        onOpenChange={(v) => {
          if (!v) setContractPreset(null)
        }}
        onSuccess={refreshActive}
      />

      {/* 阶段历史 */}
      <Drawer
        title={historyFor ? t('opp.list.historyTitle', { name: historyFor.name }) : t('opp.list.stageHistory')}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        width={560}
      >
        <Table<CrmStageRecord>
          rowKey="id"
          size="small"
          loading={historyLoading}
          dataSource={historyList}
          columns={historyColumns}
          scroll={{ x: 780 }}
          pagination={false}
        />
      </Drawer>

      {/* 客户详情抽屉(点击列表客户名打开) */}
      <CustomerDetailDrawer
        customer={viewCustomer}
        open={!!viewCustomer}
        onClose={() => setViewCustomer(null)}
      />
      {/* 商机详情抽屉(点击列表商机名称打开) */}
      <OpportunityDetailDrawer
        opportunityId={viewOpportunity?.id ?? null}
        customerName={viewOpportunity ? customerMap[viewOpportunity.customer_id] : undefined}
        open={!!viewOpportunity}
        onClose={() => setViewOpportunity(null)}
      />
    </>
  )
}
