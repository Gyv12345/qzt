import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { deleteMeetingRoom, listMeetingRooms } from '../../../services/oa'
import { MEETING_ROOM_STATUS_MAP, type OaMeetingRoom } from '../../../types/oa'
import MeetingRoomEditModal from './EditModal'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function MeetingRoomPage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const handleDelete = async (id: number) => {
    await deleteMeetingRoom(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaMeetingRoom>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.name'), dataIndex: 'name', width: 160 },
    { title: t('meeting.colLocation'), dataIndex: 'location', width: 180, search: false, ellipsis: true },
    { title: t('meeting.colCapacity'), dataIndex: 'capacity', width: 90, search: false },
    { title: t('meeting.colEquipment'), dataIndex: 'equipment', width: 200, search: false, ellipsis: true },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 90,
      valueType: 'select',
      valueEnum: {
        ENABLED: { text: t('meeting.status.enabled') },
        DISABLED: { text: t('meeting.status.disabled') },
        MAINTENANCE: { text: t('meeting.status.maintenance') },
      },
      render: (_, r) => {
        const m = MEETING_ROOM_STATUS_MAP[r.status] ?? MEETING_ROOM_STATUS_MAP.ENABLED
        return <Tag color={m.color}>{t(m.textKey, { defaultValue: m.text })}</Tag>
      },
    },
    { title: t('common.remark'), dataIndex: 'remark', width: 200, search: false, ellipsis: true },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="oa:meetingroom:edit">
            <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('common.edit')}</Button>
          </Auth>
          <Auth perm="oa:meetingroom:delete">
            <Popconfirm title={t('common.deleteConfirm')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>{t('common.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<OaMeetingRoom>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listMeetingRooms({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="oa:meetingroom:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('meeting.add')}</Button>
          </Auth>,
        ]}
        headerTitle={t('meeting.listTitle')}
      />
      <MeetingRoomEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
    </>
  )
}
