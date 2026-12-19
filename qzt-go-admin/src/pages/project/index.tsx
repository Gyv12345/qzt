import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Progress, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../components/Auth'
import UserSelect from '../../components/UserSelect'
import { deleteProject, listProjects, updateProject } from '../../services/project'
import { PROJECT_STATUS, PRIORITY_MAP, type ProjProject } from '../../types/project'
import ProjectEditModal from './EditModal'
import ProjectDetailDrawer from './DetailDrawer'
import { pageIndexColumn } from '../../components/IndexTag'

export default function ProjectPage() {
  const { t } = useTranslation('project')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  const openDetail = (id: number) => {
    setDetailId(id)
    setDetailOpen(true)
  }

  const handleDelete = async (id: number) => {
    await deleteProject(id)
    message.success(t('list.deleted'))
    actionRef.current?.reload()
  }

  const handleStatusChange = async (id: number, status: number) => {
    await updateProject(id, { status })
    message.success(t('list.statusUpdated'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<ProjProject>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    {
      title: t('list.projectNo'),
      dataIndex: 'project_no',
      width: 140,
      render: (_, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => openDetail(r.id)}>
          {r.project_no}
        </Button>
      ),
    },
    { title: t('list.name'), dataIndex: 'name', width: 200, ellipsis: true },
    { title: t('list.customer'), dataIndex: 'customer_name', width: 140, ellipsis: true, search: false },
    {
      title: t('list.status'),
      dataIndex: 'status',
      width: 100,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        Object.entries(PROJECT_STATUS).map(([k, v]) => [k, { text: t(v.textKey) }]),
      ),
      render: (_, r) => {
        const s = PROJECT_STATUS[r.status] || PROJECT_STATUS[1]
        return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: t('list.priority'),
      dataIndex: 'priority',
      width: 80,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        Object.entries(PRIORITY_MAP).map(([k, v]) => [k, { text: t(v.textKey) }]),
      ),
      render: (_, r) => {
        const p = PRIORITY_MAP[r.priority] || PRIORITY_MAP[2]
        return <Tag color={p.color}>{t(p.textKey, { defaultValue: p.text })}</Tag>
      },
    },
    {
      title: t('list.progress'),
      dataIndex: 'progress',
      width: 140,
      search: false,
      render: (_, r) => <Progress percent={r.progress} size="small" />,
    },
    { title: t('list.start'), dataIndex: 'start_date', width: 110, search: false, render: (_, r) => r.start_date?.slice(0, 10) || '-' },
    { title: t('list.end'), dataIndex: 'end_date', width: 110, search: false, render: (_, r) => r.end_date?.slice(0, 10) || '-' },
    {
      title: t('list.manager'),
      dataIndex: 'manager_id',
      width: 120,
      renderFormItem: () => <UserSelect placeholder={t('list.all')} />,
      render: (_, r) => r.manager_name || (r.manager_id ? t('list.userRef', { id: r.manager_id }) : '-'),
    },
    {
      title: t('list.actions'),
      valueType: 'option',
      width: 180,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => openDetail(record.id)}>{t('list.detail')}</Button>
          <Auth perm="project:edit">
            <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('list.edit')}</Button>
          </Auth>
          {record.status === 1 && (
            <Popconfirm title={t('list.startConfirm')} onConfirm={() => handleStatusChange(record.id, 2)}>
              <Button type="link" size="small">{t('list.startAction')}</Button>
            </Popconfirm>
          )}
          {record.status === 2 && (
            <Popconfirm title={t('list.finishConfirm')} onConfirm={() => handleStatusChange(record.id, 4)}>
              <Button type="link" size="small">{t('list.finishAction')}</Button>
            </Popconfirm>
          )}
          <Auth perm="project:delete">
            <Popconfirm title={t('list.deleteConfirm')} okText={t('list.delete')} okButtonProps={{ danger: true }} cancelText={t('list.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>{t('list.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<ProjProject>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listProjects({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="project:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>
              {t('list.new')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('list.header')}
      />
      <ProjectEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
      <ProjectDetailDrawer open={detailOpen} projectId={detailId} onOpenChange={setDetailOpen} />
    </>
  )
}
