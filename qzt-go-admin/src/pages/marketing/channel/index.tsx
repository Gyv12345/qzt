import { useRef, useState } from 'react'
import {
  Button,
  Input,
  message,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Typography,
} from 'antd'
import { CopyOutlined, PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import {
  createFormChannel,
  deleteFormChannel,
  listFormChannels,
  updateFormChannel,
} from '../../../services/marketing'
import type { MarketingFormChannel } from '../../../types/marketing'

// channel/index.tsx P3 表单渠道管理。
// 每个渠道生成一条提交 URL(POST JSON 即接入),任意落地页/外部表单系统可用;
// 线索进「线索池」人工查重后转 CRM。

/** 提交地址按当前 admin 域名拼接(/prod-api 反代到后端) */
const submitURL = (token: string) => `${window.location.origin}/prod-api/marketing/public/forms/${token}`

interface EditState {
  open: boolean
  record?: MarketingFormChannel
}

export default function MarketingChannelPage() {
  const actionRef = useRef<ActionType | undefined>(undefined)
  const [edit, setEdit] = useState<EditState>({ open: false })
  const [name, setName] = useState('')
  const [remark, setRemark] = useState('')
  const [saving, setSaving] = useState(false)

  const openCreate = () => {
    setName('')
    setRemark('')
    setEdit({ open: true })
  }

  const openEdit = (r: MarketingFormChannel) => {
    setName(r.name)
    setRemark(r.remark ?? '')
    setEdit({ open: true, record: r })
  }

  const onSave = async () => {
    if (!name.trim()) {
      message.warning('请填写渠道名')
      return
    }
    setSaving(true)
    try {
      if (edit.record) {
        await updateFormChannel(edit.record.id, { name: name.trim(), remark: remark.trim() })
        message.success('渠道已更新')
      } else {
        await createFormChannel({ name: name.trim(), remark: remark.trim() })
        message.success('渠道已创建,复制提交地址到你的表单系统即可接入')
      }
      setEdit({ open: false })
      actionRef.current?.reload()
    } finally {
      setSaving(false)
    }
  }

  const onToggle = async (r: MarketingFormChannel, enabled: boolean) => {
    await updateFormChannel(r.id, { name: r.name, remark: r.remark, enabled: enabled ? 1 : 0 })
    message.success(enabled ? '已启用' : '已停用(公开提交将拒绝)')
    actionRef.current?.reload()
  }

  const onCopyURL = async (r: MarketingFormChannel) => {
    await navigator.clipboard.writeText(submitURL(r.token))
    message.success('提交地址已复制')
  }

  const columns: ProColumns<MarketingFormChannel>[] = [
    { title: 'ID', dataIndex: 'id', width: 70, search: false },
    { title: '渠道名', dataIndex: 'name', width: 160 },
    {
      title: '状态',
      dataIndex: 'enabled',
      width: 90,
      search: false,
      render: (_, r) => (
        <Switch size="small" checked={r.enabled === 1} onChange={(v) => onToggle(r, v)} />
      ),
    },
    {
      title: '提交地址',
      dataIndex: 'token',
      width: 260,
      search: false,
      render: (_, r) => (
        <Space size={4}>
          <Typography.Text code ellipsis style={{ maxWidth: 190 }}>
            {submitURL(r.token)}
          </Typography.Text>
          <Button type="link" size="small" icon={<CopyOutlined />} onClick={() => onCopyURL(r)}>
            复制
          </Button>
        </Space>
      ),
    },
    { title: '备注', dataIndex: 'remark', search: false, ellipsis: true },
    { title: '创建时间', dataIndex: 'created_at', width: 160, search: false },
    {
      title: '操作',
      valueType: 'option',
      width: 120,
      render: (_, r) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(r)}>
            编辑
          </Button>
          <Popconfirm
            title="删除后该渠道提交地址立即失效,池内已收线索保留。确认删除?"
            onConfirm={async () => {
              await deleteFormChannel(r.id)
              message.success('已删除')
              actionRef.current?.reload()
            }}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<MarketingFormChannel>
        headerTitle="表单渠道"
        rowKey="id"
        actionRef={actionRef}
        search={false}
        options={false}
        pagination={{ defaultPageSize: 20 }}
        request={async () => {
          const list = await listFormChannels()
          return { data: Array.isArray(list) ? list : [], total: Array.isArray(list) ? list.length : 0, success: true }
        }}
        toolBarRender={() => [
          <Button key="add" type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建渠道
          </Button>,
        ]}
        columns={columns}
      />
      <Modal
        title={edit.record ? '编辑渠道' : '新建渠道'}
        open={edit.open}
        onCancel={() => setEdit({ open: false })}
        onOk={onSave}
        confirmLoading={saving}
        okText="保存"
      >
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Input
            placeholder="渠道名,如:落地页A / 活动报名表(转 CRM 时作为线索来源)"
            value={name}
            maxLength={64}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            placeholder="备注(投放位置/落地页说明,可空)"
            value={remark}
            maxLength={255}
            onChange={(e) => setRemark(e.target.value)}
          />
          {!edit.record && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              创建后系统生成一条专属提交地址,把它接到你的落地页表单(H5 form/外链跳转)即可收线索:
              表单提交 POST JSON <Typography.Text code>{'{ name, phone, email?, company?, message?, source_url? }'}</Typography.Text>
            </Typography.Text>
          )}
        </Space>
      </Modal>
    </>
  )
}
