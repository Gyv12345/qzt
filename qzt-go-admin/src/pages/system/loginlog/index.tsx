import { dateTimeRender } from '../../../utils/datetime'
import { useRef } from 'react'
import { Tag } from 'antd'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { listLoginLogs } from '../../../services/system'
import type { LoginLogQuery, SysLoginLog } from '../../../types'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function LoginLogPage() {
  const { t } = useTranslation('sysCore')
  const actionRef = useRef<ActionType>(null)

  const columns: ProColumns<SysLoginLog>[] = [
    pageIndexColumn(actionRef),
    { title: t('loginlog.username'), dataIndex: 'username', width: 140 },
    { title: t('loginlog.action'), dataIndex: 'action', width: 120, search: false },
    {
      title: t('loginlog.result'),
      dataIndex: 'success',
      width: 90,
      valueType: 'select',
      valueEnum: {
        true: { text: t('common.success') },
        false: { text: t('common.failure') },
      },
      render: (_, r) =>
        r.success ? <Tag color="green">{t('common.success')}</Tag> : <Tag color="red">{t('common.failure')}</Tag>,
    },
    { title: t('loginlog.ipAddress'), dataIndex: 'client_ip', width: 140 },
    {
      title: t('loginlog.region'),
      dataIndex: 'region',
      width: 200,
      search: false,
      render: (_, r) => r.region || '-',
    },
    {
      title: 'User-Agent',
      dataIndex: 'user_agent',
      width: 280,
      search: false,
      ellipsis: true,
      render: (_, r) => r.user_agent || '-',
    },
    {
      title: t('loginlog.time'),
      dataIndex: 'created_at',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
    {
      title: t('loginlog.failReason'),
      dataIndex: 'error_msg',
      width: 220,
      search: false,
      render: (_, r) => (!r.success ? r.error_msg || '-' : '-'),
    },
  ]

  return (
    <ProTable<SysLoginLog, LoginLogQuery>
      // 搜索条件快速变化时合并请求,减少无效后端压力
      debounceTime={300}
      rowKey="id"
      actionRef={actionRef}
      columns={columns}
      scroll={{ x: 'max-content' }}
      search={{ labelWidth: 'auto' }}
      request={async ({ current: page, pageSize, ...rest }) => {
        const res = await listLoginLogs({ page, page_size: pageSize, ...rest })
        return { data: res.list, total: res.total, success: true }
      }}
      pagination={{ defaultPageSize: 10, showSizeChanger: true }}
      headerTitle={t('loginlog.title')}
      options={false}
    />
  )
}
