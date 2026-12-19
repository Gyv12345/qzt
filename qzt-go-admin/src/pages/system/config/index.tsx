import { useRef, useState } from 'react'
import { App, Button, Col, Form, Input, Popconfirm, Select, Space, Switch, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ProForm,
  ModalForm,
  ProFormDigit,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import {
  batchUpdateConfigs,
  createConfig,
  deleteConfig,
  listConfigs,
  refreshConfigCache,
  updateConfig,
} from '../../../services/system'
import type { SysConfig } from '../../../types'
import { pageIndexColumn } from '../../../components/IndexTag'

interface ConfigFormValues {
  name: string
  key: string
  value?: string
  type?: string
  group?: string
  options?: string
  is_public?: boolean
  sort?: number
  remark?: string
}

const typeOptions = ['string', 'number', 'boolean', 'json'].map((v) => ({ label: v, value: v }))

export default function ConfigPage() {
  const { t } = useTranslation('sysPlatform')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<ConfigFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SysConfig | null>(null)
  const [currentGroup, setCurrentGroup] = useState('')
  const [groupOptions, setGroupOptions] = useState<{ label: string; value: string }[]>([])
  const groupsLoadedRef = useRef(false)
  const editedRef = useRef<Map<string, string>>(new Map())

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ type: 'string', is_public: false, sort: 0 } as Partial<ConfigFormValues>)
    setModalOpen(true)
  }

  const openEdit = (record: SysConfig) => {
    setEditing(record)
    form.setFieldsValue({
      name: record.name,
      key: record.key,
      value: record.value,
      type: record.type || 'string',
      group: record.group,
      options: record.options,
      is_public: record.is_public,
      sort: record.sort,
      remark: record.remark,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: ConfigFormValues) => {
    const payload = {
      name: values.name,
      value: values.value,
      type: values.type,
      group: values.group,
      options: values.options,
      is_public: values.is_public,
      sort: values.sort,
      remark: values.remark,
    }
    if (editing) {
      await updateConfig(editing.id, payload)
      message.success(t('config.messages.updated'))
    } else {
      await createConfig({ ...payload, key: values.key })
      message.success(t('config.messages.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: SysConfig) => {
    await deleteConfig(record.id)
    message.success(t('config.messages.deleted'))
    actionRef.current?.reload()
  }

  const handleBatchSave = async () => {
    const edited = editedRef.current
    if (edited.size === 0) {
      message.info(t('config.messages.nothingToSave'))
      return
    }
    await batchUpdateConfigs([...edited].map(([key, value]) => ({ key, value })))
    edited.clear()
    message.success(t('config.messages.saved'))
    actionRef.current?.reload()
  }

  const handleRefreshCache = async () => {
    await refreshConfigCache()
    message.success(t('config.messages.cacheRefreshed'))
  }

  const columns: ProColumns<SysConfig>[] = [
    pageIndexColumn(actionRef),
    { title: t('config.columns.name'), dataIndex: 'name', width: 160 },
    { title: t('config.columns.key'), dataIndex: 'key', width: 220, copyable: true, ellipsis: true },
    {
      title: t('config.columns.value'),
      dataIndex: 'value',
      width: 260,
      render: (_, record) => (
        <Input
          defaultValue={record.value}
          disabled={!record.editable}
          onChange={(e) => {
            const v = e.target.value
            if (v === record.value) {
              editedRef.current.delete(record.key)
            } else {
              editedRef.current.set(record.key, v)
            }
          }}
        />
      ),
    },
    {
      title: t('config.columns.type'),
      dataIndex: 'type',
      width: 90,
      render: (_, record) => <Tag>{record.type || 'string'}</Tag>,
    },
    {
      title: t('config.columns.group'),
      dataIndex: 'group',
      width: 120,
      render: (_, record) => (record.group ? <Tag color="blue">{record.group}</Tag> : '-'),
    },
    {
      title: t('config.columns.public'),
      dataIndex: 'is_public',
      width: 70,
      render: (_, record) =>
        record.is_public ? <Tag color="green">{t('config.columns.public')}</Tag> : <Tag>{t('config.columns.private')}</Tag>,
    },
    {
      title: t('config.columns.builtin'),
      dataIndex: 'builtin',
      width: 70,
      render: (_, record) => (record.builtin ? <Tag color="orange">{t('config.columns.yes')}</Tag> : <Tag>{t('config.columns.no')}</Tag>),
    },
    { title: t('config.columns.sort'), dataIndex: 'sort', width: 70 },
    { title: t('config.columns.remark'), dataIndex: 'remark', width: 160, ellipsis: true },
    {
      title: t('config.columns.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="system:config:edit">
            <Button
              type="link"
              size="small"
              disabled={!record.editable}
              onClick={() => openEdit(record)}
            >
              {t('config.columns.edit')}
            </Button>
          </Auth>
          <Auth perm="system:config:delete">
            <Popconfirm
              title={t('config.columns.deleteConfirm')}
              okText={t('config.columns.okDelete')}
              okButtonProps={{ danger: true }}
              cancelText={t('config.columns.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger disabled={record.builtin}>
                {t('config.columns.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<SysConfig>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        search={false}
        pagination={false}
        request={async () => {
          const data = await listConfigs(currentGroup || undefined)
          if (!groupsLoadedRef.current) {
            groupsLoadedRef.current = true
            const all = await listConfigs()
            const groups = [...new Set(all.map((c) => c.group).filter(Boolean))]
            setGroupOptions(groups.map((g) => ({ label: g, value: g })))
          }
          return { data, success: true }
        }}
        toolBarRender={() => [
          <Select
            key="group"
            allowClear
            placeholder={t('config.toolbar.allGroups')}
            style={{ width: 160 }}
            options={groupOptions}
            value={currentGroup || undefined}
            onChange={(v) => {
              setCurrentGroup(v ?? '')
              actionRef.current?.reload()
            }}
          />,
          <Auth perm="system:config:add" key="add">
            <Button icon={<PlusOutlined />} onClick={openCreate}>
              {t('config.toolbar.add')}
            </Button>
          </Auth>,
          <Auth perm="system:config:edit" key="save">
            <Button type="primary" onClick={handleBatchSave}>
              {t('config.toolbar.save')}
            </Button>
          </Auth>,
          <Auth perm="system:config:edit" key="refresh">
            <Button onClick={handleRefreshCache}>{t('config.toolbar.refresh')}</Button>
          </Auth>,
        ]}
        headerTitle={t('config.toolbar.title')}
      />
      <ModalForm<ConfigFormValues>
        title={editing ? t('config.modal.edit') : t('config.modal.create')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <ProFormText
          name="name"
          label={t('config.form.name')}
          rules={[{ required: true, message: t('config.form.nameRequired') }]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="key"
          label={t('config.form.key')}
          disabled={!!editing}
          rules={[{ required: true, message: t('config.form.keyRequired') }]}
          placeholder={t('config.form.keyPlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormSelect
          name="type"
          label={t('config.form.type')}
          options={typeOptions}
          placeholder={t('config.form.typePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormText name="group" label={t('config.form.group')} placeholder={t('config.form.groupPlaceholder')} colProps={{ span: 12 }} />
        <ProFormTextArea name="value" label={t('config.form.value')} placeholder={t('config.form.valuePlaceholder')} colProps={{ span: 24 }} />
        <ProFormTextArea name="options" label={t('config.form.options')} placeholder={t('config.form.optionsPlaceholder')} colProps={{ span: 24 }} />
        <Col span={12}>
          <ProForm.Item name="is_public" label={t('config.form.public')} valuePropName="checked">
            <Switch checkedChildren={t('config.form.public')} unCheckedChildren={t('config.form.private')} />
          </ProForm.Item>
        </Col>
        <ProFormDigit
          name="sort"
          label={t('config.form.sort')}
          min={0}
          fieldProps={{ precision: 0 }}
          colProps={{ span: 12 }}
        />
        <ProFormTextArea name="remark" label={t('config.form.remark')} colProps={{ span: 24 }} />
      </ModalForm>
    </>
  )
}
