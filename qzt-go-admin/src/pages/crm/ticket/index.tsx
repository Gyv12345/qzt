import { useRef, useState } from 'react'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { deleteTicket, listTickets } from '../../../services/crm'
import { TICKET_STATUS, TICKET_PRIORITY, type CrmTicket } from '../../../types/crm'
import TicketEditModal from './EditModal'
import TicketDetailDrawer from './DetailDrawer'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function TicketPage() {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  const openDetail = (id: number) => { setDetailId(id); setDetailOpen(true) }

  const handleDelete = async (id: number) => {
    await deleteTicket(id)
    message.success(t('ticket.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<CrmTicket>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    {
      title: t('ticket.no'), dataIndex: 'ticket_no', width: 140,
      render: (_, r) => <Button type="link" size="small" style={{ padding: 0 }} onClick={() => openDetail(r.id)}>{r.ticket_no}</Button>,
    },
    { title: t('shared.title'), dataIndex: 'title', width: 200, ellipsis: true },
    { title: t('shared.customer'), dataIndex: 'customer_name', width: 140, ellipsis: true, search: false },
    { title: t('shared.contact'), dataIndex: 'contact_name', width: 90, search: false },
    {
      title: t('shared.priority'), dataIndex: 'priority', width: 80,
      valueType: 'select',
      valueEnum: Object.fromEntries(Object.entries(TICKET_PRIORITY).map(([k, v]) => [k, { text: t(v.textKey, { defaultValue: v.text }) }])),
      render: (_, r) => { const p = TICKET_PRIORITY[r.priority] || TICKET_PRIORITY[2]; return <Tag color={p.color}>{t(p.textKey, { defaultValue: p.text })}</Tag> },
    },
    {
      title: t('shared.status'), dataIndex: 'status', width: 100,
      valueType: 'select',
      valueEnum: Object.fromEntries(Object.entries(TICKET_STATUS).map(([k, v]) => [k, { text: t(v.textKey, { defaultValue: v.text }) }])),
      render: (_, r) => { const s = TICKET_STATUS[r.status] || TICKET_STATUS[1]; return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> },
    },
    { title: t('shared.createdAt'), dataIndex: 'created_at', width: 160, search: false },
    {
      title: t('shared.actions'), valueType: 'option', width: 140, fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => openDetail(record.id)}>{t('ticket.detail')}</Button>
          {record.status !== 4 && (
            <Auth perm="crm:ticket:edit">
              <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('shared.edit')}</Button>
            </Auth>
          )}
          <Auth perm="crm:ticket:delete">
            <Popconfirm title={t('ticket.deleteConfirm')} okText={t('shared.delete')} okButtonProps={{ danger: true }} cancelText={t('shared.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>{t('shared.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<CrmTicket>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listTickets({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="crm:ticket:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('ticket.add')}</Button>
          </Auth>,
        ]}
        headerTitle={t('ticket.listTitle')}
      />
      <TicketEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
      <TicketDetailDrawer open={detailOpen} ticketId={detailId} onOpenChange={setDetailOpen} onSuccess={() => actionRef.current?.reload()} />
    </>
  )
}
