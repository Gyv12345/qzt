import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import AiSceneModal from '../../../components/ai/AiSceneModal'
import { splitDailyReport } from '../../../components/ai/splitDailyReport'
import { useAiEnabled } from '../../../components/ai/useAiEnabled'
import { deleteWorkLog, listWorkLogs } from '../../../services/oa'
import { LOG_TYPE_MAP, type OaWorkLog } from '../../../types/oa'
import WorkLogEditModal from './EditModal'
import { pageIndexColumn } from '../../../components/IndexTag'
import { formatDateOnly } from '../../../utils/datetime'

export default function WorkLogPage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [prefill, setPrefill] = useState<{ content?: string; plan?: string } | undefined>()
  const [aiOpen, setAiOpen] = useState(false)
  const aiEnabled = useAiEnabled()

  const handleDelete = async (id: number) => {
    await deleteWorkLog(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  const openCreate = (prefill?: { content?: string; plan?: string }) => {
    setPrefill(prefill)
    setEditingId(null)
    setEditOpen(true)
  }

  // AI 日报拆成「今日完成」「明日计划」两个表单字段,直接带进新建日志
  const fillFromAiReport = (output: string) => {
    setAiOpen(false)
    openCreate(splitDailyReport(output))
  }

  const columns: ProColumns<OaWorkLog>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.orderNo'), dataIndex: 'log_no', width: 150, search: false },
    {
      title: t('common.type'),
      dataIndex: 'log_type',
      width: 80,
      valueType: 'select',
      valueEnum: {
        DAILY: { text: t('workLog.type.daily') },
        WEEKLY: { text: t('workLog.type.weekly') },
        MONTHLY: { text: t('workLog.type.monthly') },
      },
      render: (_, r) => { const m = LOG_TYPE_MAP[r.log_type]; return <Tag>{m ? t(m.textKey, { defaultValue: m.text }) : r.log_type}</Tag> },
    },
    {
      title: t('common.date'),
      dataIndex: 'log_date',
      width: 120,
      valueType: 'date',
      render: (_, r) => formatDateOnly(r.log_date),
    },
    { title: t('workLog.colToday'), dataIndex: 'content', width: 250, ellipsis: true, search: false },
    { title: t('workLog.colPlan'), dataIndex: 'plan', width: 250, ellipsis: true, search: false },
    { title: t('workLog.colProblems'), dataIndex: 'problems', width: 200, ellipsis: true, search: false },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="oa:worklog:edit">
            <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('common.edit')}</Button>
          </Auth>
          <Auth perm="oa:worklog:delete">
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
      <ProTable<OaWorkLog>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listWorkLogs({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          aiEnabled && (
            <Button key="ai" icon={<ThunderboltOutlined />} onClick={() => setAiOpen(true)}>
              {t('workLog.aiDaily')}
            </Button>
          ),
          <Auth perm="oa:worklog:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>{t('workLog.add')}</Button>
          </Auth>,
        ]}
        headerTitle={t('workLog.listTitle')}
      />
      <WorkLogEditModal
        open={editOpen}
        editingId={editingId}
        prefill={prefill}
        onOpenChange={setEditOpen}
        onSuccess={() => {
          setPrefill(undefined)
          actionRef.current?.reload()
        }}
      />
      <AiSceneModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        scenario="daily-report"
        title={t('workLog.aiDaily')}
        description={t('workLog.aiDesc')}
        renderActions={(output) => (
          <Auth perm="oa:worklog:add">
            <Button type="primary" onClick={() => fillFromAiReport(output)}>
              {t('workLog.fillToLog')}
            </Button>
          </Auth>
        )}
      />
    </>
  )
}
