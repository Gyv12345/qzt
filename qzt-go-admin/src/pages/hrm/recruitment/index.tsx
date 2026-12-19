import { useRef, useState } from 'react'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { deleteJob, listJobs, updateJob } from '../../../services/hrm'
import { JOB_STATUS, type HrmJob } from '../../../types/hrm'
import JobEditModal from './JobEditModal'
import CandidateDrawer from './CandidateDrawer'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function RecruitmentPage() {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [jobDetailId, setJobDetailId] = useState<number | null>(null)
  const [candOpen, setCandOpen] = useState(false)

  const handleStatusChange = async (id: number, status: number) => {
    await updateJob(id, { status })
    message.success(t('recruitment.statusUpdated'))
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deleteJob(id)
    message.success(t('recruitment.deleted'))
    actionRef.current?.reload()
  }

  const JOB_STATUS_KEY: Record<number, string> = { 1: 'jobDraft', 2: 'jobOpen', 3: 'jobPaused', 4: 'jobClosed', 5: 'jobFilled' }
  const jobStatusText = (n: number, fallback: string) => t(`recruitment.${JOB_STATUS_KEY[n] ?? 'jobDraft'}`, { defaultValue: fallback })

  const columns: ProColumns<HrmJob>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('recruitment.jobNo'), dataIndex: 'job_no', width: 140 },
    {
      title: t('recruitment.jobTitle'), dataIndex: 'title', width: 180,
      render: (_, r) => <Button type="link" size="small" style={{ padding: 0 }} onClick={() => { setJobDetailId(r.id); setCandOpen(true) }}>{r.title}</Button>,
    },
    { title: t('recruitment.dept'), dataIndex: 'dept_name', width: 120, search: false },
    { title: t('recruitment.headcount'), dataIndex: 'headcount', width: 60, search: false },
    { title: t('recruitment.salary'), dataIndex: 'salary_range', width: 120, search: false },
    { title: t('recruitment.education'), dataIndex: 'education', width: 80, search: false },
    {
      title: t('recruitment.status'), dataIndex: 'status', width: 100,
      valueType: 'select',
      valueEnum: Object.fromEntries(Object.entries(JOB_STATUS).map(([k, v]) => [k, { text: jobStatusText(Number(k), v.text) }])),
      render: (_, r) => { const s = JOB_STATUS[r.status] || JOB_STATUS[1]; return <Tag color={s.color}>{jobStatusText(Number(r.status), s.text)}</Tag> },
    },
    {
      title: t('recruitment.actions'), valueType: 'option', width: 200, fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => { setJobDetailId(record.id); setCandOpen(true) }}>{t('recruitment.candidates')}</Button>
          <Auth perm="hrm:recruitment:edit">
            <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('recruitment.edit')}</Button>
          </Auth>
          {record.status === 1 && (
            <Popconfirm title={t('recruitment.publishConfirm')} onConfirm={() => handleStatusChange(record.id, 2)}>
              <Button type="link" size="small">{t('recruitment.publish')}</Button>
            </Popconfirm>
          )}
          {record.status === 2 && (
            <Popconfirm title={t('recruitment.closeConfirm')} onConfirm={() => handleStatusChange(record.id, 4)}>
              <Button type="link" size="small">{t('recruitment.close')}</Button>
            </Popconfirm>
          )}
          <Auth perm="hrm:recruitment:delete">
            <Popconfirm title={t('recruitment.deleteConfirm')} okText={t('recruitment.delete')} okButtonProps={{ danger: true }} cancelText={t('recruitment.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>{t('recruitment.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<HrmJob>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listJobs({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="hrm:recruitment:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('recruitment.addJob')}</Button>
          </Auth>,
        ]}
        headerTitle={t('recruitment.title')}
      />
      <JobEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
      <CandidateDrawer open={candOpen} jobId={jobDetailId} onOpenChange={setCandOpen} />
    </>
  )
}
