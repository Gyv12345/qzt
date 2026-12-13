import { useRef, useState } from 'react'
import { App, Button, Modal, Popconfirm, Select, Space, Tag } from 'antd'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import dayjs from 'dayjs'
import Auth from '../../../components/Auth'
import {
  bindExternalContact,
  deleteExternalContact,
  listExternalContacts,
  syncExternalContacts,
  unbindExternalContact,
  type ScrmExternalQuery,
} from '../../../services/scrm'
import { listContacts, listCustomers, type CustomerQuery } from '../../../services/crm'
import type { ScrmExternalContact } from '../../../types/scrm'

/**
 * 企微客户:企微「客户联系」外部联系人镜像列表(每日 job 同步,可手动触发)。
 * 绑定状态:未绑定(待认领)/自动(备注手机号撞库命中)/手动(人工指定 CRM 客户)。
 */

const ADD_WAY_LABELS: Record<number, string> = {
  1: '扫码', 2: '搜手机号', 3: '名片分享', 4: '搜索群', 5: '群成员', 6: '接口',
  8: '群聊', 10: '成员共享', 12: '二维码名片', 13: '其他',
}

function bindStatusTag(status: number) {
  if (status === 1) return <Tag color="green">自动绑定</Tag>
  if (status === 2) return <Tag color="blue">手动绑定</Tag>
  return <Tag color="orange">未绑定</Tag>
}

function fmtTs(t?: number) {
  if (!t) return '-'
  return dayjs(t * 1000).format('YYYY-MM-DD HH:mm')
}

/** 绑定弹窗:搜索 CRM 客户 → 选联系人(可空) → 提交绑定。 */
function BindModal({
  record,
  onClose,
  onDone,
}: {
  record: ScrmExternalContact | null
  onClose: () => void
  onDone: () => void
}) {
  const { message } = App.useApp()
  const [customerOpts, setCustomerOpts] = useState<{ label: string; value: number }[]>([])
  const [customerId, setCustomerId] = useState<number | undefined>()
  const [contactOpts, setContactOpts] = useState<{ label: string; value: number }[]>([])
  const [contactId, setContactId] = useState<number | undefined>()
  const [saving, setSaving] = useState(false)

  const searchCustomers = async (kw: string) => {
    const res = await listCustomers({ keyword: kw, page: 1, page_size: 20 } as CustomerQuery)
    setCustomerOpts(res.list.map((c) => ({ label: c.name, value: c.id })))
  }

  const pickCustomer = async (id: number) => {
    setCustomerId(id)
    setContactId(undefined)
    const res = await listContacts({ customer_id: id, page: 1, page_size: 50 })
    setContactOpts(res.list.map((c) => ({ label: c.name + (c.phone ? ` · ${c.phone}` : ''), value: c.id })))
  }

  const submit = async () => {
    if (!record || !customerId) return
    setSaving(true)
    try {
      await bindExternalContact(record.id, customerId, contactId)
      message.success('已绑定')
      onDone()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!record}
      title="绑定 CRM 客户"
      onCancel={onClose}
      onOk={submit}
      okButtonProps={{ disabled: !customerId, loading: saving }}
      destroyOnHidden
    >
      {record && (
        <div style={{ marginBottom: 12, color: '#888' }}>
          企微客户:{record.name || record.remark || record.external_userid}
          {record.remark_phones ? ` · 手机号 ${record.remark_phones}` : ''}
        </div>
      )}
      <Select
        showSearch
        allowClear
        style={{ width: '100%', marginBottom: 12 }}
        placeholder="搜索并选择 CRM 客户"
        filterOption={false}
        onSearch={searchCustomers}
        onFocus={() => customerOpts.length === 0 && searchCustomers('')}
        onChange={(v) => v ? pickCustomer(v) : (setCustomerId(undefined), setContactId(undefined), setContactOpts([]))}
        options={customerOpts}
        value={customerId}
      />
      <Select
        showSearch
        allowClear
        style={{ width: '100%' }}
        placeholder="选择联系人(可选)"
        optionFilterProp="label"
        onChange={(v) => setContactId(v)}
        options={contactOpts}
        value={contactId}
        disabled={!customerId}
      />
    </Modal>
  )
}

export default function ScrmExternalPage() {
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [bindTarget, setBindTarget] = useState<ScrmExternalContact | null>(null)
  const [syncing, setSyncing] = useState(false)

  const handleSync = async () => {
    setSyncing(true)
    try {
      const res = await syncExternalContacts()
      message.success(`同步完成:客户 ${res.external_cnt} 个,upsert ${res.upserted} 条,自动绑定 ${res.auto_bound} 条`)
      if (res.errors.length > 0) message.warning(`${res.errors.length} 条非致命错误,详见后端日志`)
      actionRef.current?.reload()
    } finally {
      setSyncing(false)
    }
  }

  const handleUnbind = async (id: number) => {
    await unbindExternalContact(id)
    message.success('已解绑,回到待认领')
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deleteExternalContact(id)
    message.success('已删除,后续同步不再拉取该联系人')
    actionRef.current?.reload()
  }

  const columns: ProColumns<ScrmExternalContact>[] = [
    {
      title: '绑定状态',
      dataIndex: 'bind_status',
      hideInTable: true,
      renderFormItem: () => (
        <Select
          allowClear
          placeholder="全部状态"
          options={[
            { label: '未绑定', value: 0 },
            { label: '自动绑定', value: 1 },
            { label: '手动绑定', value: 2 },
          ]}
        />
      ),
    },
    { title: '关键词', dataIndex: 'keyword', hideInTable: true },
    // ---- 展示列 ----
    { title: '企微昵称', dataIndex: 'name', width: 150, search: false, ellipsis: true },
    { title: '备注', dataIndex: 'remark', width: 130, search: false, ellipsis: true },
    { title: '企业', dataIndex: 'remark_corp_name', width: 150, search: false, ellipsis: true, render: (_, r) => r.remark_corp_name || r.corp_name || '-' },
    { title: '手机号', dataIndex: 'remark_phones', width: 130, search: false },
    { title: '来源', dataIndex: 'add_way', width: 90, search: false, render: (_, r) => ADD_WAY_LABELS[r.add_way] || '-' },
    { title: '跟进员工', dataIndex: 'follow_userid', width: 110, search: false, ellipsis: true },
    { title: '添加时间', dataIndex: 'add_time', width: 140, search: false, render: (_, r) => fmtTs(r.add_time) },
    { title: '绑定状态', dataIndex: 'bind_status_col', width: 100, search: false, render: (_, r) => bindStatusTag(r.bind_status) },
    {
      title: '关联客户',
      dataIndex: 'customer_name',
      width: 180,
      search: false,
      ellipsis: true,
      render: (_, r) => (r.customer_id ? `${r.customer_name}(联系人:${r.contact_name || '-'})` : '-'),
    },
    { title: '最近同步', dataIndex: 'last_sync_at', width: 140, search: false, render: (_, r) => fmtTs(r.last_sync_at) },
    {
      title: '操作',
      valueType: 'option',
      width: 130,
      fixed: 'right',
      render: (_, r) => (
        <Space size={0}>
          {r.bind_status === 0 ? (
            <Auth perm="scrm:external:list">
              <Button type="link" size="small" onClick={() => setBindTarget(r)}>
                绑定
              </Button>
            </Auth>
          ) : (
            <Auth perm="scrm:external:list">
              <Popconfirm
                title="确认解绑该企微客户?"
                okText="解绑"
                okButtonProps={{ danger: true }}
                cancelText="取消"
                onConfirm={() => handleUnbind(r.id)}
              >
                <Button type="link" size="small" danger>
                  解绑
                </Button>
              </Popconfirm>
            </Auth>
          )}
          <Auth perm="scrm:external:list">
            <Popconfirm
              title="确认删除该企微客户镜像?"
              description="删除后不再从企微同步该联系人"
              okText="删除"
              okButtonProps={{ danger: true }}
              cancelText="取消"
              onConfirm={() => handleDelete(r.id)}
            >
              <Button type="link" size="small" danger>
                删除
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<ScrmExternalContact>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const res = await listExternalContacts({
            page: current,
            page_size: pageSize,
            ...(rest as ScrmExternalQuery),
          })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        headerTitle="企微客户同步"
        options={false}
        toolBarRender={() => [
          <Auth perm="scrm:external:list" key="sync">
            <Button type="primary" loading={syncing} onClick={handleSync}>
              立即同步
            </Button>
          </Auth>,
        ]}
      />
      <BindModal
        record={bindTarget}
        onClose={() => setBindTarget(null)}
        onDone={() => {
          setBindTarget(null)
          actionRef.current?.reload()
        }}
      />
    </>
  )
}
