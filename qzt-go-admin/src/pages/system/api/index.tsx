import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { App, Button, Col, Form, Input, Popconfirm, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ProForm,
  ModalForm,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { createApi, deleteApi, listApis, updateApi } from '../../../services/system'
import type { SysAPI } from '../../../types'
import { pageIndexColumn } from '../../../components/IndexTag'

interface ApiFormValues {
  path: string
  method: string
  group: string
  description?: string
}

const methodColors: Record<string, string> = {
  GET: 'green',
  POST: 'geekblue',
  PUT: 'orange',
  DELETE: 'red',
  PATCH: 'purple',
}

const methodOptions = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].map((m) => ({
  label: m,
  value: m,
}))

export default function ApiPage() {
  const { t } = useTranslation('sysCore')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<ApiFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SysAPI | null>(null)

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    setModalOpen(true)
  }

  const openEdit = (record: SysAPI) => {
    setEditing(record)
    form.setFieldsValue({
      path: record.path,
      method: record.method,
      group: record.group,
      description: record.description,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: ApiFormValues) => {
    const payload = {
      path: values.path,
      method: values.method,
      group: values.group,
      description: values.description,
    }
    if (editing) {
      await updateApi(editing.id, payload)
      message.success(t('api.updated'))
    } else {
      await createApi(payload)
      message.success(t('api.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: SysAPI) => {
    await deleteApi(record.id)
    message.success(t('api.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<SysAPI>[] = [
    pageIndexColumn(actionRef),
    {
      title: t('api.method'),
      dataIndex: 'method',
      width: 90,
      render: (_, r) => <Tag color={methodColors[r.method] ?? 'default'}>{r.method}</Tag>,
    },
    { title: t('api.path'), dataIndex: 'path', width: 280 },
    {
      title: t('api.group'),
      dataIndex: 'group',
      width: 120,
      render: (_, r) => <Tag>{r.group}</Tag>,
    },
    {
      title: t('api.description'),
      dataIndex: 'description',
      width: 220,
      ellipsis: true,
      render: (_, r) => r.description || '-',
    },
    { title: t('common.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170 },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="system:api:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="system:api:delete">
            <Popconfirm
              title={t('api.deleteConfirm')}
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
      <ProTable<SysAPI>
        // 搜索条件快速变化时合并请求,减少无效后端压力
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        search={false}
        request={async ({ current, pageSize }) => {
          const res = await listApis({ page: current, page_size: pageSize })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="system:api:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('api.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('api.listTitle')}
      />
      <ModalForm<ApiFormValues>
        title={editing ? t('api.editTitle') : t('api.addTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <ProFormText
          name="path"
          label={t('api.path')}
          rules={[{ required: true, message: t('api.pathRequired') }]}
          placeholder={t('api.pathPlaceholder')}
          colProps={{ span: 12 }}
        />
        <Col span={12}>
          <ProForm.Item
            name="method"
            label={t('api.method')}
            rules={[{ required: true, message: t('api.methodRequired') }]}
          >
            <Select placeholder={t('api.methodPlaceholder')} options={methodOptions} />
          </ProForm.Item>
        </Col>
        <ProFormText
          name="group"
          label={t('api.group')}
          rules={[{ required: true, message: t('api.groupRequired') }]}
          placeholder={t('api.groupPlaceholder')}
          colProps={{ span: 12 }}
        />
        <Col span={24}>
          <ProForm.Item name="description" label={t('api.description')}>
            <Input.TextArea rows={3} placeholder={t('api.descriptionPlaceholder')} />
          </ProForm.Item>
        </Col>
      </ModalForm>
    </>
  )
}
