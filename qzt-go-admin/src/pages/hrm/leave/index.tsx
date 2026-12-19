import { useRef, useState } from 'react'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import { approveLeave, listLeaves, submitLeaveApproval } from '../../../services/hrm'
import { LEAVE_APPROVAL_STATUS, type HrmLeave } from '../../../types/hrm'
import LeaveEditModal from './EditModal'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function LeavePage() {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)

  const handleSubmitApproval = async (record: HrmLeave) => {
    await submitLeaveApproval(record.id)
    message.success(t('leave.submitted'))
    actionRef.current?.reload()
  }

  const handleQuickApprove = async (record: HrmLeave) => {
    await approveLeave(record.id, true, '快速通过')
    message.success(t('leave.quickPassed'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<HrmLeave>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('leave.no'), dataIndex: 'leave_no', width: 150 },
    {
      title: t('leave.type'),
      dataIndex: 'leave_type',
      width: 100,
      renderFormItem: () => <DictSelect code="LEAVE_TYPE" placeholder={t('leave.placeholderAll')} />,
      render: (_, r) => <DictTag code="LEAVE_TYPE" value={r.leave_type} />,
    },
    { title: t('leave.start'), dataIndex: 'start_date', width: 160, search: false },
    { title: t('leave.end'), dataIndex: 'end_date', width: 160, search: false },
    { title: t('leave.days'), dataIndex: 'duration_days', width: 80, search: false },
    { title: t('leave.reason'), dataIndex: 'reason', width: 180, ellipsis: true, search: false },
    {
      title: t('leave.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      render: (_, r) => {
        const s = LEAVE_APPROVAL_STATUS[r.approval_status] ?? LEAVE_APPROVAL_STATUS.NONE
        const key = r.approval_status === 'PENDING' ? 'apNone' : `ap${r.approval_status.charAt(0)}${r.approval_status.slice(1).toLowerCase()}`
        return <Tag color={s.color}>{t(`leave.${key}`, { defaultValue: s.text })}</Tag>
      },
    },
    { title: t('leave.createdAt'), dataIndex: 'created_at', width: 160, search: false },
    {
      title: t('leave.actions'),
      valueType: 'option',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {record.approval_status === 'NONE' && (
            <Popconfirm
              title={t('leave.submitConfirm')}
              okText={t('leave.submit')}
              cancelText={t('leave.cancel')}
              onConfirm={() => handleSubmitApproval(record)}
            >
              <Button type="link" size="small">
                {t('leave.submitApproval')}
              </Button>
            </Popconfirm>
          )}
          {record.approval_status === 'NONE' && (
            <Button type="link" size="small" onClick={() => handleQuickApprove(record)}>
              {t('leave.quickApprove')}
            </Button>
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<HrmLeave>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listLeaves({
            page: current || 1,
            page_size: pageSize || 10,
            ...rest,
          })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="hrm:leave:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditOpen(true)}>
              {t('leave.apply')}
            </Button>
          </Auth>,
        ]}
        headerTitle={
          <Space align="center">
            <span>{t('leave.title')}</span>
            <ApprovalFlowSetup formType="LEAVE" label={t('leave.approvalSetup')} />
          </Space>
        }
      />
      <LeaveEditModal
        open={editOpen}
        onOpenChange={setEditOpen}
        onSuccess={() => actionRef.current?.reload()}
      />
    </>
  )
}
