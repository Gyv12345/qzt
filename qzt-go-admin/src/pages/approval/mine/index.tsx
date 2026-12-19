import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Space, Tag, Typography } from 'antd'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { listMyInitiated, revokeApprovalInstance } from '../../../services/approval'
import type { ApprovalInstance } from '../../../types/approval'
import InstanceDrawer from '../InstanceDrawer'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function ApprovalMinePage() {
  const { t } = useTranslation('approval')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerInstanceId, setDrawerInstanceId] = useState<number | null>(null)

  const openDetail = (record: ApprovalInstance) => {
    setDrawerInstanceId(record.id)
    setDrawerOpen(true)
  }

  const handleRevoke = async (record: ApprovalInstance) => {
    await revokeApprovalInstance(record.id)
    message.success(t('shared.status.revoked'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<ApprovalInstance>[] = [
    pageIndexColumn(actionRef),
    {
      title: t('shared.columns.type'),
      dataIndex: 'form_type_label',
      width: 100,
      search: false,
      render: (_, record) => record.form_type_label || record.type || '-',
    },
    {
      title: t('shared.columns.title'),
      dataIndex: 'resource_title',
      width: 240,
      search: false,
      ellipsis: true,
      render: (_, record) =>
        record.resource_title ? (
          <Typography.Link onClick={() => openDetail(record)}>{record.resource_title}</Typography.Link>
        ) : (
          '-'
        ),
    },
    {
      title: t('shared.columns.status'),
      dataIndex: 'approval_status',
      width: 100,
      search: false,
      render: (_, record) => {
        switch (record.approval_status) {
          case 'PENDING':
          case 'APPROVING':
            return <Tag color="processing">{t('shared.status.inApproval')}</Tag>
          case 'APPROVED':
            return <Tag color="success">{t('shared.status.approved')}</Tag>
          case 'REJECTED':
          case 'UNAPPROVED':
            return <Tag color="error">{t('shared.status.rejected')}</Tag>
          case 'REVOKED':
            return <Tag>{t('shared.status.revoked')}</Tag>
          default:
            return <Tag>{record.approval_status || '-'}</Tag>
        }
      },
    },
    {
      title: t('shared.columns.submitTime'),
      dataIndex: 'submit_time',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
    {
      title: t('shared.columns.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {(record.approval_status === 'PENDING' || record.approval_status === 'APPROVING') && (
            <Auth perm="approval:mine:revoke">
              <Popconfirm
                title={t('mine.revokeConfirm')}
                okText={t('shared.actions.revoke')}
                cancelText={t('shared.actions.cancel')}
                onConfirm={() => handleRevoke(record)}
              >
                <Button type="link" size="small" danger>
                  {t('shared.actions.revoke')}
                </Button>
              </Popconfirm>
            </Auth>
          )}
          <Button type="link" size="small" onClick={() => openDetail(record)}>
            {t('shared.actions.detail')}
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<ApprovalInstance>
        // 搜索条件快速变化时合并请求,减少无效后端压力
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listMyInitiated({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        headerTitle={t('mine.title')}
      />
      <InstanceDrawer
        instanceId={drawerInstanceId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onChanged={() => actionRef.current?.reload()}
      />
    </>
  )
}
