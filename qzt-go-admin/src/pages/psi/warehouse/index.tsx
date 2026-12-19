import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Col, Form, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormDigit,
  ProFormRadio,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import ExportButtons from '../../../components/ExportButtons'
import UserSelect from '../../../components/UserSelect'
import {
  createWarehouse,
  deleteWarehouse,
  listWarehouses,
  updateWarehouse,
} from '../../../services/psi'
import { useUserStore } from '../../../stores/users'
import type { PsiWarehouse, PsiWarehousePayload } from '../../../types/psi'
import { pageIndexColumn } from '../../../components/IndexTag'

interface WarehouseFormValues {
  code: string
  name: string
  address?: string
  manager_id?: number
  phone?: string
  sort?: number
  status: number
  is_default: number
  remark?: string
}

export default function WarehousePage() {
  const { t } = useTranslation('psi')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<WarehouseFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PsiWarehouse | null>(null)
  const nickname = useUserStore((s) => s.nickname)

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: 1, is_default: 0, sort: 0 })
    setModalOpen(true)
  }

  const openEdit = (record: PsiWarehouse) => {
    setEditing(record)
    form.setFieldsValue({
      code: record.code,
      name: record.name,
      address: record.address,
      manager_id: record.manager_id ?? undefined,
      phone: record.phone,
      sort: record.sort,
      status: record.status,
      is_default: record.is_default,
      remark: record.remark,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: WarehouseFormValues) => {
    const payload: PsiWarehousePayload = {
      code: values.code,
      name: values.name,
      address: values.address || undefined,
      manager_id: values.manager_id || undefined,
      phone: values.phone || undefined,
      sort: values.sort ?? 0,
      status: values.status,
      is_default: values.is_default,
      remark: values.remark || undefined,
    }
    if (editing) {
      await updateWarehouse(editing.id, payload)
      message.success(t('warehouse.updated'))
    } else {
      await createWarehouse(payload)
      message.success(t('warehouse.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: PsiWarehouse) => {
    await deleteWarehouse(record.id)
    message.success(t('warehouse.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<PsiWarehouse>[] = [
    pageIndexColumn(actionRef),
    { title: t('warehouse.col.code'), dataIndex: 'code', width: 120, search: false },
    { title: t('common.name'), dataIndex: 'name', width: 160, search: false },
    { title: t('common.address'), dataIndex: 'address', width: 200, search: false },
    {
      title: t('warehouse.col.manager'),
      dataIndex: 'manager_id',
      width: 110,
      search: false,
      render: (_, record) => nickname(record.manager_id),
    },
    { title: t('common.phone'), dataIndex: 'phone', width: 140, search: false },
    { title: t('warehouse.col.sort'), dataIndex: 'sort', width: 70, search: false },
    {
      title: t('warehouse.col.isDefault'),
      dataIndex: 'is_default',
      width: 90,
      search: false,
      render: (_, record) =>
        record.is_default === 1 ? <Tag color="green">{t('common.yes')}</Tag> : <Tag>{t('common.no')}</Tag>,
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 90,
      valueEnum: {
        1: { text: t('common.enabled'), status: 'Success' },
        0: { text: t('common.disabled'), status: 'Default' },
      },
    },
    {
      title: t('common.keyword'),
      dataIndex: 'keyword',
      hideInTable: true,
      fieldProps: { placeholder: t('warehouse.keywordPlaceholder') },
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="psi:warehouse:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="psi:warehouse:delete">
            <Popconfirm
              title={t('warehouse.deleteConfirm')}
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
      <ProTable<PsiWarehouse>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listWarehouses({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="psi:warehouse:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('warehouse.add')}
            </Button>
          </Auth>,
          <ExportButtons
            key="export"
            fileName={t('warehouse.exportFileName')}
            columns={columns}
            fetchAll={async () => {
              const res = await listWarehouses({ page: 1, page_size: 1000 })
              return res.list
            }}
          />,
        ]}
        headerTitle={t('warehouse.listTitle')}
      />
      <ModalForm<WarehouseFormValues>
        title={editing ? t('warehouse.editTitle') : t('warehouse.add')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={720}
        grid
      >
        <ProFormText
          name="code"
          label={t('warehouse.col.code')}
          rules={[{ required: true, message: t('warehouse.form.codeMessage') }]}
          placeholder={t('warehouse.form.codePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="name"
          label={t('common.name')}
          rules={[{ required: true, message: t('warehouse.form.nameMessage') }]}
          placeholder={t('warehouse.form.namePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormText name="address" label={t('common.address')} colProps={{ span: 12 }} />
        <Col span={12}>
          <ProForm.Item name="manager_id" label={t('warehouse.col.manager')}>
            <UserSelect placeholder={t('warehouse.form.managerPlaceholder')} />
          </ProForm.Item>
        </Col>
        <ProFormText name="phone" label={t('common.phone')} colProps={{ span: 12 }} />
        <ProFormDigit
          name="sort"
          label={t('warehouse.col.sort')}
          min={0}
          fieldProps={{ precision: 0 }}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group
          name="status"
          label={t('common.status')}
          rules={[{ required: true, message: t('common.selectStatus') }]}
          options={[
            { label: t('common.enabled'), value: 1 },
            { label: t('common.disabled'), value: 0 },
          ]}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group
          name="is_default"
          label={t('warehouse.col.isDefault')}
          rules={[{ required: true, message: t('warehouse.form.defaultMessage') }]}
          options={[
            { label: t('common.yes'), value: 1 },
            { label: t('common.no'), value: 0 },
          ]}
          colProps={{ span: 12 }}
        />
        <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 12 }} />
      </ModalForm>
    </>
  )
}
