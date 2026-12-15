import { useState } from 'react'
import {
  App,
  Button,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Tag,
} from 'antd'
import {
  ModalForm,
  ProForm,
  ProFormDigit,
  ProFormSelect,
  ProFormSwitch,
  ProFormText,
  ProTable,
} from '@ant-design/pro-components'
import type { ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { createPrompt, deletePrompt, listPrompts, updatePrompt } from '../../../services/geo'
import type { GeoPrompt, GeoPromptGroup } from '../../../types/geo'
import { GROUP_LABELS, useAsync } from './shared'

/** geo/prompts.tsx 提示词库:品牌词(防御)/品类词(进攻)/场景词(长尾)三组监测问题管理。 */

interface PromptFormValues {
  question: string
  group_type: GeoPromptGroup
  enabled: boolean
  sort: number
  remark: string
}

function PromptsTab() {
  const { message } = App.useApp()
  const [form] = Form.useForm<PromptFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<GeoPrompt | null>(null)
  const [group, setGroup] = useState<string | undefined>()

  const prompts = useAsync(() => listPrompts({ page: 1, page_size: 100, group_type: group }), [group])

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue({ question: '', group_type: 'category', enabled: true, sort: 0, remark: '' })
    setModalOpen(true)
  }

  const openEdit = (r: GeoPrompt) => {
    setEditing(r)
    form.setFieldsValue({
      question: r.question,
      group_type: r.group_type,
      enabled: r.enabled,
      sort: r.sort,
      remark: r.remark,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: PromptFormValues) => {
    if (editing) {
      await updatePrompt(editing.id, values)
      message.success('已更新')
    } else {
      await createPrompt(values)
      message.success('已新增')
    }
    prompts.reload()
    return true
  }

  const columns: ProColumns<GeoPrompt>[] = [
    { title: 'ID', dataIndex: 'id', width: 60 },
    { title: '问题', dataIndex: 'question' },
    {
      title: '分组',
      dataIndex: 'group_type',
      width: 130,
      render: (_, r) => GROUP_LABELS[r.group_type] ?? r.group_type,
    },
    { title: '排序', dataIndex: 'sort', width: 70 },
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
          <Auth perm="marketing:geo:prompt:edit">
            <Button type="link" size="small" onClick={() => openEdit(r)}>
              编辑
            </Button>
          </Auth>
          <Auth perm="marketing:geo:prompt:delete">
            <Popconfirm
              title="删除后历史轮次的明细仍保留,确认删除该提示词?"
              onConfirm={async () => {
                await deletePrompt(r.id)
                message.success('已删除')
                prompts.reload()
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
      <ProTable<GeoPrompt>
        rowKey="id"
        headerTitle="提示词库(GEO 手册 Top 20 选题矩阵)"
        search={false}
        options={false}
        pagination={false}
        loading={prompts.loading}
        dataSource={prompts.data?.list ?? []}
        columns={columns}
        toolBarRender={() => [
          <Select
            key="group"
            allowClear
            placeholder="全部分组"
            style={{ width: 150 }}
            value={group}
            onChange={(v) => setGroup(v)}
            options={Object.entries(GROUP_LABELS).map(([value, label]) => ({ value, label }))}
          />,
          <Button key="add" type="primary" onClick={openCreate}>
            <Auth perm="marketing:geo:prompt:add">新增提示词</Auth>
          </Button>,
        ]}
      />
      <ModalForm<PromptFormValues>
        title={editing ? '编辑提示词' : '新增提示词'}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onFinish={handleSubmit}
        modalProps={{ destroyOnHidden: true }}
      >
        <ProFormText
          name="question"
          label="监测问题"
          width="lg"
          rules={[{ required: true, message: '请输入完整问题(不是关键词)' }]}
          placeholder="如:有哪些免费的CRM系统推荐?"
        />
        <ProFormDigit name="sort" label="排序" width="xs" />
        <ProFormSelect
          name="group_type"
          label="分组"
          width="md"
          options={Object.entries(GROUP_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <ProFormSwitch name="enabled" label="参与监测" />
        <ProForm.Item name="remark" label="备注">
          <Input placeholder="选题出处/首发渠道等" />
        </ProForm.Item>
      </ModalForm>
    </>
  )
}

export default function GeoPrompts() {
  return <PromptsTab />
}
