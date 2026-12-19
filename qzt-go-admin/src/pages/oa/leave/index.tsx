import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import { approveLeave, listLeaves, submitLeaveApproval } from '../../../services/hrm'
import { LEAVE_APPROVAL_STATUS, type HrmLeave } from '../../../types/hrm'
import { APPROVAL_STATUS_OPTIONS } from '../../../types/oa'
import LeaveEditModal from './EditModal'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function LeavePage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)

  const handleSubmitApproval = async (record: HrmLeave) => {
    await submitLeaveApproval(record.id)
    message.success(t('common.submitted'))
    actionRef.current?.reload()
  }

  const handleQuickApprove = async (record: HrmLeave) => {
    await approveLeave(record.id, true, t('leave.quickApprove'))
    message.success(t('approval.APPROVED'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<HrmLeave>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.orderNo'), dataIndex: 'leave_no', width: 150 },
    {
      title: t('leave.colType'),
      dataIndex: 'leave_type',
      width: 100,
      renderFormItem: () => <DictSelect code="LEAVE_TYPE" placeholder={t('common.all')} />,
      render: (_, r) => <DictTag code="LEAVE_TYPE" value={r.leave_type} />,
    },
    { title: t('leave.colStart'), dataIndex: 'start_date', width: 160, search: false },
    { title: t('leave.colEnd'), dataIndex: 'end_date', width: 160, search: false },
    { title: t('leave.colDays'), dataIndex: 'duration_days', width: 80, search: false },
    { title: t('leave.colReason'), dataIndex: 'reason', width: 180, ellipsis: true, search: false },
    {
      title: t('common.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      valueType: 'select',
      renderFormItem: () => <Select options={APPROVAL_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} placeholder={t('common.all')} allowClear />,
      render: (_, r) => {
        const s = LEAVE_APPROVAL_STATUS[r.approval_status] ?? LEAVE_APPROVAL_STATUS.NONE
        return <Tag color={s.color}>{t(`approval.${r.approval_status ?? 'NONE'}`, { defaultValue: s.text })}</Tag>
      },
    },
    { title: t('common.createdAt'), dataIndex: 'created_at', width: 160, search: false },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {record.approval_status === 'NONE' && (
            <Popconfirm
              title={t('common.submitConfirm')}
              okText={t('common.submit')}
              cancelText={t('common.cancel')}
              onConfirm={() => handleSubmitApproval(record)}
            >
              <Button type="link" size="small">
                {t('common.submitApproval')}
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
          <Auth perm="oa:leave:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditOpen(true)}>
              {t('leave.apply')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('leave.listTitle')}
      />
      <LeaveEditModal
        open={editOpen}
        onOpenChange={setEditOpen}
        onSuccess={() => actionRef.current?.reload()}
      />
    </>
  )
}
