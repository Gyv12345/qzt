import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Form, Space, Typography } from 'antd'
import { ThunderboltOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import AiSceneModal from '../../../components/ai/AiSceneModal'
import { useAiEnabled } from '../../../components/ai/useAiEnabled'
import { approveTask, listMyTodos, rejectTask } from '../../../services/approval'
import type { ApprovalTask } from '../../../types/approval'
import InstanceDrawer from '../InstanceDrawer'
import TransferModal from '../TransferModal'
import { pageIndexColumn } from '../../../components/IndexTag'

interface CommentFormValues {
  comment?: string
}

export default function ApprovalTodoPage() {
  const { t } = useTranslation('approval')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<CommentFormValues>()
  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [current, setCurrent] = useState<ApprovalTask | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerInstanceId, setDrawerInstanceId] = useState<number | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const aiEnabled = useAiEnabled()

  const openApprove = (record: ApprovalTask) => {
    setCurrent(record)
    form.resetFields()
    setApproveOpen(true)
  }

  const openReject = (record: ApprovalTask) => {
    setCurrent(record)
    form.resetFields()
    setRejectOpen(true)
  }

  const openTransfer = (record: ApprovalTask) => {
    setCurrent(record)
    setTransferOpen(true)
  }

  const openDetail = (record: ApprovalTask) => {
    setDrawerInstanceId(record.instance_id ?? null)
    setDrawerOpen(true)
  }

  const handleApprove = async (values: CommentFormValues) => {
    if (!current) return false
    await approveTask(current.id, values.comment || undefined)
    message.success(t('shared.status.approved'))
    actionRef.current?.reload()
    return true
  }

  const handleReject = async (values: CommentFormValues) => {
    if (!current) return false
    await rejectTask(current.id, values.comment || '')
    message.success(t('shared.status.rejected'))
    actionRef.current?.reload()
    return true
  }

  const columns: ProColumns<ApprovalTask>[] = [
    pageIndexColumn(actionRef),
    {
      title: t('shared.columns.type'),
      width: 100,
      search: false,
      render: (_, record) => record.instance?.form_type_label || record.instance?.type || '-',
    },
    {
      title: t('shared.columns.title'),
      width: 240,
      search: false,
      ellipsis: true,
      render: (_, record) => {
        const title = record.instance?.resource_title
        return title ? (
          <Typography.Link onClick={() => openDetail(record)}>{title}</Typography.Link>
        ) : (
          '-'
        )
      },
    },
    { title: t('shared.columns.round'), dataIndex: 'node_round', width: 70, search: false },
    {
      title: t('todo.arrivalTime'),
      dataIndex: 'created_at',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
    {
      title: t('shared.columns.actions'),
      valueType: 'option',
      width: 220,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="approval:todo:approve">
            <Button type="link" size="small" onClick={() => openApprove(record)}>
              {t('shared.actions.approve')}
            </Button>
          </Auth>
          <Auth perm="approval:todo:reject">
            <Button type="link" size="small" danger onClick={() => openReject(record)}>
              {t('shared.actions.reject')}
            </Button>
          </Auth>
          <Auth perm="approval:todo:transfer">
            <Button type="link" size="small" onClick={() => openTransfer(record)}>
              {t('shared.actions.transfer')}
            </Button>
          </Auth>
          <Button type="link" size="small" onClick={() => openDetail(record)}>
            {t('shared.actions.detail')}
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<ApprovalTask>
        // 搜索条件快速变化时合并请求,减少无效后端压力
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listMyTodos({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        headerTitle={t('todo.title')}
        toolBarRender={() =>
          aiEnabled
            ? [
                <Button key="ai" icon={<ThunderboltOutlined />} onClick={() => setAiOpen(true)}>
                  {t('todo.aiSummary')}
                </Button>,
              ]
            : []
        }
      />
      <ModalForm<CommentFormValues>
        title={t('todo.approveTitle')}
        form={form}
        open={approveOpen}
        onOpenChange={setApproveOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleApprove}
        width={480}
      >
        <ProFormTextArea
          name="comment"
          label={t('todo.commentLabel')}
          placeholder={t('todo.commentPlaceholder')}
          fieldProps={{ rows: 3 }}
        />
      </ModalForm>
      <ModalForm<CommentFormValues>
        title={t('todo.rejectTitle')}
        form={form}
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleReject}
        width={480}
      >
        <ProFormTextArea
          name="comment"
          label={t('todo.rejectReasonLabel')}
          placeholder={t('todo.rejectReason')}
          rules={[{ required: true, message: t('todo.rejectReason') }]}
          fieldProps={{ rows: 3 }}
        />
      </ModalForm>
      <InstanceDrawer
        instanceId={drawerInstanceId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onChanged={() => actionRef.current?.reload()}
      />
      <TransferModal
        open={transferOpen}
        task={transferOpen ? current : null}
        onClose={() => setTransferOpen(false)}
        onSuccess={() => {
          setTransferOpen(false)
          actionRef.current?.reload()
        }}
      />
      <AiSceneModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        scenario="approval-summary"
        title={t('todo.aiModalTitle')}
        description={t('todo.aiModalDesc')}
      />
    </>
  )
}
