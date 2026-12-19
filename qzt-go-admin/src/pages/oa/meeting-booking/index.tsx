import { useRef, useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { deleteMeetingBooking, listMeetingBookings, listMeetingRooms, submitMeetingBookingApproval } from '../../../services/oa'
import { APPROVAL_STATUS_MAP, type OaMeetingBooking, type OaMeetingRoom, canResubmitApproval} from '../../../types/oa'
import MeetingBookingEditModal from './EditModal'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import { pageIndexColumn } from '../../../components/IndexTag'
import { formatDateTime } from '../../../utils/datetime'

export default function MeetingBookingPage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [rooms, setRooms] = useState<OaMeetingRoom[]>([])

  useEffect(() => {
    listMeetingRooms({ page: 1, page_size: 100 }).then((res) => setRooms(res.list || []))
  }, [])

  const roomMap = new Map(rooms.map((r) => [r.id, r.name]))

  const handleSubmit = async (record: OaMeetingBooking) => {
    await submitMeetingBookingApproval(record.id)
    message.success(t('common.submitted'))
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deleteMeetingBooking(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaMeetingBooking>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.orderNo'), dataIndex: 'booking_no', width: 160, search: false },
    { title: t('common.title'), dataIndex: 'title', width: 200, ellipsis: true },
    {
      title: t('meetingBooking.colRoom'),
      dataIndex: 'room_id',
      width: 120,
      valueType: 'select',
      valueEnum: Object.fromEntries(rooms.map((r) => [r.id, { text: r.name }])),
      render: (_, r) => roomMap.get(r.room_id) || r.room_id,
    },
    { title: t('meetingBooking.colStart'), dataIndex: 'start_time', width: 170, search: false, render: (_, r) => formatDateTime(r.start_time) },
    { title: t('meetingBooking.colEnd'), dataIndex: 'end_time', width: 170, search: false, render: (_, r) => formatDateTime(r.end_time) },
    { title: t('meetingBooking.colAttendees'), dataIndex: 'attendees', width: 70, search: false },
    {
      title: t('common.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      valueType: 'select',
      valueEnum: {
        NONE: { text: t('approval.NONE') },
        APPROVING: { text: t('approval.APPROVING') },
        APPROVED: { text: t('approval.APPROVED') },
        UNAPPROVED: { text: t('approval.UNAPPROVED') },
        REVOKED: { text: t('approval.REVOKED') },
      },
      render: (_, r) => {
        const s = APPROVAL_STATUS_MAP[r.approval_status] ?? APPROVAL_STATUS_MAP.NONE
        return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 180,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {canResubmitApproval(record.approval_status) && (
            <Popconfirm title={t('common.submitConfirm')} okText={t('common.submit')} cancelText={t('common.cancel')} onConfirm={() => handleSubmit(record)}>
              <Button type="link" size="small">{t('common.submitApproval')}</Button>
            </Popconfirm>
          )}
          {canResubmitApproval(record.approval_status) && (
            <Auth perm="oa:meeting:edit">
              <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('common.edit')}</Button>
            </Auth>
          )}
          {record.approval_status === 'NONE' && (
            <Auth perm="oa:meeting:delete">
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
      <ProTable<OaMeetingBooking>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listMeetingBookings({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="oa:meeting:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('meetingBooking.add')}</Button>
          </Auth>,
        ]}
        headerTitle={
          <Space align="center">
            <span>{t('meetingBooking.listTitle')}</span>
            <ApprovalFlowSetup formType="MEETING_BOOKING" label={t('meetingBooking.approvalFlow')} />
          </Space>
        }
      />
      <MeetingBookingEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
    </>
  )
}
