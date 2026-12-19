import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Modal, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import ReactMarkdown from 'react-markdown'
import { resourceUrlTransform } from '../../../utils/resource'
import Auth from '../../../components/Auth'
import { deleteMessage, listInbox, listOutbox, markAllMessagesRead, markMessageRead } from '../../../services/oa'
import type { OaMessage } from '../../../types/oa'
import MessageEditModal from './EditModal'
import { pageIndexColumn } from '../../../components/IndexTag'
import { formatDateTime, dateTimeRender } from '../../../utils/datetime'

export default function MessagePage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('inbox')
  const [previewing, setPreviewing] = useState<OaMessage | null>(null)

  const handleDelete = async (id: number) => {
    await deleteMessage(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  const handleMarkRead = async (id: number) => {
    await markMessageRead(id)
    actionRef.current?.reload()
  }

  const handleMarkAllRead = async () => {
    await markAllMessagesRead()
    message.success(t('message.allRead'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaMessage>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.title'), dataIndex: 'title', width: 200, ellipsis: true,
      render: (_, r) => (
        <a onClick={() => { setPreviewing(r); if (r.is_read === 0) handleMarkRead(r.id) }}>
          {r.is_read === 0 && activeTab === 'inbox' ? <strong>{r.title}</strong> : r.title}
        </a>
      ),
    },
    {
      title: t('message.colFormat'),
      dataIndex: 'content_type',
      width: 70,
      search: false,
      render: (_, r) => r.content_type === 'markdown' ? <Tag color="blue">MD</Tag> : <Tag>{t('message.formatText')}</Tag>,
    },
    {
      title: activeTab === 'inbox' ? t('message.colSender') : t('message.colReceiver'),
      dataIndex: activeTab === 'inbox' ? 'sender_id' : 'receiver_id',
      width: 80,
      search: false,
      render: (_, r) => (activeTab === 'inbox' ? r.sender_id : r.receiver_id) === 0 ? t('message.system') : (activeTab === 'inbox' ? r.sender_id : r.receiver_id),
    },
    {
      title: t('common.status'),
      dataIndex: 'is_read',
      width: 70,
      search: false,
      render: (_, r) => r.is_read === 0 ? <Tag color="error">{t('message.unread')}</Tag> : <Tag>{t('message.read')}</Tag>,
    },
    { title: t('message.colTime'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 160, search: false },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => { setPreviewing(record); if (record.is_read === 0) handleMarkRead(record.id) }}>{t('message.view')}</Button>
          {activeTab === 'inbox' && (
            <Popconfirm title={t('common.deleteConfirm')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<OaMessage>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        search={false}
        request={async (params) => {
          const { current, pageSize } = params
          const fn = activeTab === 'inbox' ? listInbox : listOutbox
          const data = await fn({ page: current || 1, page_size: pageSize || 10 })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          activeTab === 'inbox' ? (
            <Button key="readall" onClick={handleMarkAllRead}>{t('message.allRead')}</Button>
          ) : null,
          <Auth perm="oa:message:send" key="send">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditOpen(true)}>{t('message.write')}</Button>
          </Auth>,
        ]}
        headerTitle={
          <Space>
            <Button type={activeTab === 'inbox' ? 'primary' : 'default'} onClick={() => { setActiveTab('inbox'); actionRef.current?.reload() }}>{t('message.inbox')}</Button>
            <Button type={activeTab === 'outbox' ? 'primary' : 'default'} onClick={() => { setActiveTab('outbox'); actionRef.current?.reload() }}>{t('message.outbox')}</Button>
          </Space>
        }
      />
      <MessageEditModal open={editOpen} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />

      {/* 消息详情 */}
      <Modal
        title={previewing?.title}
        open={!!previewing}
        onCancel={() => setPreviewing(null)}
        footer={null}
        width={640}
        destroyOnHidden
      >
        {previewing && (
          <div>
            <div style={{ marginBottom: 12, color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>
              {previewing.sender_id === 0 ? t('message.systemMessage') : t('message.senderId', { id: previewing.sender_id })} · {formatDateTime(previewing.created_at)}
            </div>
            {previewing.content_type === 'markdown' ? (
              <div className="markdown-body" style={{ overflowX: 'auto' }}>
                <ReactMarkdown urlTransform={resourceUrlTransform}>{previewing.content}</ReactMarkdown>
              </div>
            ) : (
              <div style={{ whiteSpace: 'pre-wrap' }}>{previewing.content}</div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
