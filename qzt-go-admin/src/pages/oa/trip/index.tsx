import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { deleteTrip, listTrips, submitTripApproval } from '../../../services/oa'
import { APPROVAL_STATUS_MAP, APPROVAL_STATUS_OPTIONS, type OaBusinessTrip, canResubmitApproval} from '../../../types/oa'
import TripEditModal from './EditModal'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import { usePageGuide } from '../../../components/guide/usePageGuide'
import { GuideHelpButton } from '../../../components/guide/GuideHelpButton'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useMoney } from '../../../utils/format'
import { formatDateOnly } from '../../../utils/datetime'

export default function TripPage() {
  const { t } = useTranslation('oa')
  usePageGuide('oa.trip')
  const { message } = App.useApp()
  const money = useMoney()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const handleSubmit = async (record: OaBusinessTrip) => {
    await submitTripApproval(record.id)
    message.success(t('common.submitted'))
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deleteTrip(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaBusinessTrip>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.orderNo'), dataIndex: 'trip_no', width: 150 },
    { title: t('common.title'), dataIndex: 'title', width: 180, ellipsis: true },
    { title: t('trip.colDestination'), dataIndex: 'destination', width: 120 },
    { title: t('trip.colStart'), dataIndex: 'start_date', width: 120, search: false, render: (_, r) => formatDateOnly(r.start_date) },
    { title: t('trip.colEnd'), dataIndex: 'end_date', width: 120, search: false, render: (_, r) => formatDateOnly(r.end_date) },
    { title: t('trip.colTransport'), dataIndex: 'transport', width: 80, search: false },
    { title: t('trip.colBudget'), dataIndex: 'budget_amount', width: 100, search: false, render: (_, r) => (r.budget_amount ? money(r.budget_amount) : '-') },
    {
      title: t('common.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      valueType: 'select',
      renderFormItem: () => <Select options={APPROVAL_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} placeholder={t('common.all')} allowClear />,
      render: (_, r) => {
        const s = APPROVAL_STATUS_MAP[r.approval_status] ?? APPROVAL_STATUS_MAP.NONE
        return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: <span data-guide="action-column">{t('common.actions')}</span>,
      valueType: 'option',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {canResubmitApproval(record.approval_status) && (
            <Popconfirm title={t('common.submitConfirm')} okText={t('common.submit')} cancelText={t('common.cancel')} onConfirm={() => handleSubmit(record)}>
              <Button type="link" size="small">{t('common.submitApproval')}</Button>
            </Popconfirm>
          )}
          {canResubmitApproval(record.approval_status) && (
            <Auth perm="oa:trip:edit">
              <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('common.edit')}</Button>
            </Auth>
          )}
          {record.approval_status === 'NONE' && (
            <Auth perm="oa:trip:delete">
              <Popconfirm title={t('common.deleteConfirm')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => handleDelete(record.id)}>
                <Button type="link" size="small" danger>{t('common.delete')}</Button>
              </Popconfirm>
            </Auth>
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<OaBusinessTrip>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listTrips({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="oa:trip:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} data-guide="add" onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('trip.add')}</Button>
          </Auth>,
          <GuideHelpButton key="guide-help" />,
        ]}
        headerTitle={
          <Space align="center">
            <span>{t('trip.listTitle')}</span>
            <ApprovalFlowSetup formType="TRIP" label={t('trip.approvalFlow')} />
          </Space>
        }
      />
      <TripEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
    </>
  )
}
