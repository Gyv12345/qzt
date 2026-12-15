import { useState } from 'react'
import {
  App,
  Button,
  Form,
  Input,
  Popconfirm,
  Space,
  Tag,
} from 'antd'
import {
  ModalForm,
  ProForm,
  ProFormSwitch,
  ProFormText,
  ProTable,
} from '@ant-design/pro-components'
import type { ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { createPlatform, deletePlatform, listPlatforms, updatePlatform } from '../../../services/geo'
import type { GeoPlatform } from '../../../types/geo'
import { useAsync } from './shared'

/** geo/platforms.tsx 平台管理:监测所用 AI 引擎的 API 档案(OpenAI 兼容协议),启用后参与监测。 */

interface PlatformFormValues {
  name: string
  base_url: string
  api_key: string
  model: string
  enabled: boolean
  remark: string
}

function PlatformsTab() {
  const { message } = App.useApp()
  const [form] = Form.useForm<PlatformFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<GeoPlatform | null>(null)

  const platforms = useAsync(() => listPlatforms())

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue({ name: '', base_url: 'https://api.deepseek.com', api_key: '', model: '', enabled: true, remark: '' })
    setModalOpen(true)
  }

  const openEdit = (r: GeoPlatform) => {
    setEditing(r)
    form.setFieldsValue({
      name: r.name,
      base_url: r.base_url,
      api_key: '',
      model: r.model,
      enabled: r.enabled,
      remark: r.remark,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: PlatformFormValues) => {
    if (editing) {
      await updatePlatform(editing.id, values)
      message.success('已更新')
    } else {
      await createPlatform(values)
      message.success('已新增,记得启用后参与监测')
    }
    platforms.reload()
    return true
  }

  const columns: ProColumns<GeoPlatform>[] = [
    { title: 'ID', dataIndex: 'id', width: 60 },
    { title: '平台', dataIndex: 'name', width: 130 },
    { title: 'API 地址', dataIndex: 'base_url', ellipsis: true },
    { title: '模型', dataIndex: 'model', width: 150 },
    {
      title: 'API Key',
      width: 130,
      render: (_, r) => (r.api_key_set ? <Tag color="success">{r.api_key_mask}</Tag> : <Tag color="warning">未配置</Tag>),
    },
    {
      title: '启用',
      dataIndex: 'enabled',
      width: 80,
      render: (_, r) => (r.enabled ? <Tag color="success">启用</Tag> : <Tag>停用</Tag>),
    },
    { title: '备注', dataIndex: 'remark', ellipsis: true },
    {
      title: '操作',
      width: 130,
      render: (_, r) => (
        <Space>
          <Auth perm="marketing:geo:platform:edit">
            <Button type="link" size="small" onClick={() => openEdit(r)}>
              编辑
            </Button>
          </Auth>
          <Auth perm="marketing:geo:platform:delete">
            <Popconfirm
              title="确认删除该平台?(历史轮次明细保留)"
              onConfirm={async () => {
                await deletePlatform(r.id)
                message.success('已删除')
                platforms.reload()
              }}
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
      <ProTable<GeoPlatform>
        rowKey="id"
        headerTitle="被监测的 AI 平台(OpenAI 兼容 API)"
        search={false}
        options={false}
        pagination={false}
        loading={platforms.loading}
        dataSource={platforms.data?.list ?? []}
        columns={columns}
        toolBarRender={() => [
          <Button key="add" type="primary" onClick={openCreate}>
            <Auth perm="marketing:geo:platform:add">新增平台</Auth>
          </Button>,
        ]}
      />
      <ModalForm<PlatformFormValues>
        title={editing ? `编辑平台:${editing.name}` : '新增平台'}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onFinish={handleSubmit}
        modalProps={{ destroyOnHidden: true }}
      >
        <ProFormText name="name" label="平台名" width="sm" rules={[{ required: true }]} placeholder="如:DeepSeek / 通义千问 / 豆包(方舟)" />
        <ProFormText
          name="model"
          label="模型名"
          width="sm"
          rules={[{ required: true }]}
          placeholder="如:deepseek-chat / qwen-plus"
        />
        <ProFormText
          name="base_url"
          label="API 根地址(OpenAI 兼容)"
          rules={[{ required: true }]}
          placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
        />
        <ProForm.Item
          name="api_key"
          label="API Key"
          extra={editing ? '留空保留原值' : '仅存服务端,页面只显示掩码'}
        >
          <Input.Password placeholder={editing && editing.api_key_set ? editing.api_key_mask : 'sk-...'} />
        </ProForm.Item>
        <ProFormSwitch name="enabled" label="参与监测" />
        <ProForm.Item name="remark" label="备注">
          <Input />
        </ProForm.Item>
      </ModalForm>
    </>
  )
}

export default function GeoPlatforms() {
  return <PlatformsTab />
}
