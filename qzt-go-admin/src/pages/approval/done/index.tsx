import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Tag, Typography } from 'antd'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { listMyProcessed } from '../../../services/approval'
import type { ApprovalTask } from '../../../types/approval'
import InstanceDrawer from '../InstanceDrawer'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function ApprovalDonePage() {
  const { t } = useTranslation('approval')
  const actionRef = useRef<ActionType>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerInstanceId, setDrawerInstanceId] = useState<number | null>(null)

  const openDetail = (record: ApprovalTask) => {
    setDrawerInstanceId(record.instance_id ?? null)
    setDrawerOpen(true)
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
      title: t('done.myAction'),
      dataIndex: 'action',
      width: 90,
      search: false,
      render: (_, record) =>
        record.action === 'APPROVE' ? (
          <Tag color="success">{t('shared.result.approve')}</Tag>
        ) : record.action === 'REJECT' ? (
          <Tag color="error">{t('shared.result.reject')}</Tag>
        ) : (
          <Tag>{record.action || '-'}</Tag>
        ),
    },
    {
      title: t('shared.columns.time'),
      dataIndex: 'created_at',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
    {
      title: t('shared.columns.actions'),
      valueType: 'option',
      width: 80,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" onClick={() => openDetail(record)}>
          {t('shared.actions.detail')}
        </Button>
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
          const res = await listMyProcessed({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        headerTitle={t('done.title')}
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
