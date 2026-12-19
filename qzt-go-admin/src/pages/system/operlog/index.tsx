import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { App, Badge, Button, Descriptions, Drawer, Popconfirm, Space, Tag, Typography } from 'antd'
import { ClearOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import dayjs from 'dayjs'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import {
  clearOperationLogs,
  deleteOperationLog,
  listOperationLogs,
} from '../../../services/system'
import type { OperationLogQuery, SysOperationLog } from '../../../types'
import { pageIndexColumn } from '../../../components/IndexTag'

const LongText = ({ text }: { text: string }) =>
  text ? (
    <Typography.Paragraph
      copyable={{ text }}
      style={{
        maxHeight: 200,
        overflow: 'auto',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-all',
        marginBottom: 0,
      }}
    >
      {text}
    </Typography.Paragraph>
  ) : (
    <span>-</span>
  )

export default function OperLogPage() {
  const { t } = useTranslation('sysCore')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [current, setCurrent] = useState<SysOperationLog | null>(null)

  const openDetail = (record: SysOperationLog) => {
    setCurrent(record)
    setDetailOpen(true)
  }

  const handleDelete = async (record: SysOperationLog) => {
    await deleteOperationLog(record.id)
    message.success(t('operlog.deleted'))
    actionRef.current?.reload()
  }

  const handleClear = async () => {
    await clearOperationLogs()
    message.success(t('operlog.cleared'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<SysOperationLog>[] = [
    pageIndexColumn(actionRef),
    { title: t('operlog.username'), dataIndex: 'username', hideInTable: true },
    { title: t('operlog.module'), dataIndex: 'module', hideInTable: true },
    { title: 'IP', dataIndex: 'client_ip', hideInTable: true },
    { title: t('operlog.keyword'), dataIndex: 'keyword', hideInTable: true },
    {
      title: t('operlog.result'),
      dataIndex: 'success',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        true: { text: t('common.success') },
        false: { text: t('common.failure') },
      },
    },
    {
      title: t('operlog.time'),
      dataIndex: 'time_range',
      hideInTable: true,
      valueType: 'dateTimeRange',
    },
    { title: t('operlog.username'), dataIndex: 'username', width: 100, search: false },
    {
      title: t('operlog.module'),
      dataIndex: 'module',
      width: 110,
      search: false,
      render: (_, r) => <Tag>{r.module}</Tag>,
    },
    { title: t('operlog.action'), dataIndex: 'action', width: 160, search: false },
    {
      title: t('operlog.request'),
      dataIndex: 'method',
      width: 200,
      search: false,
      render: (_, r) => (
        <span>
          <Tag color="blue">{r.method}</Tag>
          {r.path}
        </span>
      ),
    },
    { title: 'IP', dataIndex: 'client_ip', width: 120, search: false },
    {
      title: t('operlog.region'),
      dataIndex: 'region',
      width: 180,
      search: false,
      render: (_, r) => r.region || '-',
    },
    {
      title: t('operlog.result'),
      dataIndex: 'success',
      search: false,
      width: 80,
      render: (_, r) =>
        r.success ? <Badge status="success" text={t('common.success')} /> : <Badge status="error" text={t('common.failure')} />,
    },
    { title: t('operlog.httpStatus'), dataIndex: 'status', search: false, width: 80 },
    { title: t('operlog.bizCode'), dataIndex: 'biz_code', search: false, width: 80 },
    {
      title: t('operlog.latency'),
      dataIndex: 'latency_ms',
      search: false,
      width: 90,
      render: (_, r) => `${r.latency_ms} ms`,
    },
    { title: t('operlog.time'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, search: false, width: 170 },
    {
      title: t('operlog.action'),
      valueType: 'option',
      width: 130,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => openDetail(record)}>
            {t('operlog.detail')}
          </Button>
          <Auth perm="system:operlog:delete">
            <Popconfirm
              title={t('operlog.deleteConfirm')}
              okText={t('common.delete')}
              okButtonProps={{ danger: true }}
              cancelText={t('common.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger>
                {t('common.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<SysOperationLog, OperationLogQuery & { time_range?: string[] }>
        // 搜索条件快速变化时合并请求,减少无效后端压力
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current: page, pageSize, time_range, ...rest }) => {
          const params: OperationLogQuery = { page, page_size: pageSize, ...rest }
          if (time_range?.length === 2) {
            params.start_time = dayjs(time_range[0]).format('YYYY-MM-DD HH:mm:ss')
            params.end_time = dayjs(time_range[1]).format('YYYY-MM-DD HH:mm:ss')
          }
          const res = await listOperationLogs(params)
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="system:operlog:clear" key="clear">
            <Popconfirm
              title={t('operlog.clearConfirm')}
              okText={t('operlog.clear')}
              okButtonProps={{ danger: true }}
              cancelText={t('common.cancel')}
              onConfirm={handleClear}
            >
              <Button danger icon={<ClearOutlined />}>
                {t('operlog.clearLogs')}
              </Button>
            </Popconfirm>
          </Auth>,
        ]}
        headerTitle={t('operlog.title')}
      />
      <Drawer
        title={t('operlog.detailTitle')}
        width={640}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {current && (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="ID">{current.id}</Descriptions.Item>
              <Descriptions.Item label="Trace ID">
                <Typography.Text copyable>{current.trace_id}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label={t('operlog.user')}>
                {current.username} (ID: {current.user_id})
              </Descriptions.Item>
              <Descriptions.Item label={t('operlog.moduleAction')}>
                {current.module} / {current.action}
              </Descriptions.Item>
              <Descriptions.Item label={t('operlog.request')}>
                <Tag color="blue">{current.method}</Tag>
                {current.route}
              </Descriptions.Item>
              <Descriptions.Item label={t('operlog.path')}>{current.path}</Descriptions.Item>
              <Descriptions.Item label="IP">{current.client_ip}</Descriptions.Item>
              <Descriptions.Item label={t('operlog.region')}>{current.region || '-'}</Descriptions.Item>
              <Descriptions.Item label="User-Agent">{current.user_agent || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('operlog.result')}>
                {current.success ? (
                  <Badge status="success" text={t('common.success')} />
                ) : (
                  <Badge status="error" text={t('common.failure')} />
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('operlog.httpStatus')}>{current.status}</Descriptions.Item>
              <Descriptions.Item label={t('operlog.bizCode')}>{current.biz_code}</Descriptions.Item>
              <Descriptions.Item label={t('operlog.latency')}>{current.latency_ms} ms</Descriptions.Item>
              <Descriptions.Item label={t('operlog.targetId')}>{current.target_id || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('operlog.time')}>{current.created_at}</Descriptions.Item>
            </Descriptions>
            <Typography.Title level={5} style={{ marginTop: 16 }}>
              {t('operlog.reqParams')}
            </Typography.Title>
            <LongText text={current.req_params} />
            <Typography.Title level={5} style={{ marginTop: 16 }}>
              {t('operlog.respParams')}
            </Typography.Title>
            <LongText text={current.resp_params} />
            <Typography.Title level={5} style={{ marginTop: 16 }}>
              {t('operlog.errorMsg')}
            </Typography.Title>
            <LongText text={current.error_msg} />
          </>
        )}
      </Drawer>
    </>
  )
}
