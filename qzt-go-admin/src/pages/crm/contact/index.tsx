import { useRef, useState } from 'react'
import { App, Button, Col, Form, Popconfirm, Space, Switch, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import {
  ProForm,
  ModalForm,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import CustomerSelect from '../../../components/CustomerSelect'
import ExportButtons from '../../../components/ExportButtons'
import {
  createContact,
  deleteContact,
  listContacts,
  updateContact,
  type CrmContactListItem,
} from '../../../services/crm'
import type { CrmContactPayload } from '../../../types/crm'
import { maskPhone, maskEmail } from '../../../utils/mask'
import DetailDrawer from './DetailDrawer'
import { pageIndexColumn } from '../../../components/IndexTag'

interface ContactFormValues {
  name: string
  customer_id: number
  phone?: string
  email?: string
  position?: string
  department?: string
  is_key_decision_maker: boolean
  status: boolean
  remark?: string
}

export default function ContactPage() {
  const { t } = useTranslation('crmCustomer')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<ContactFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmContactListItem | null>(null)
  const [detailTarget, setDetailTarget] = useState<CrmContactListItem | null>(null)

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ is_key_decision_maker: false, status: true })
    setModalOpen(true)
  }

  const openEdit = (record: CrmContactListItem) => {
    setEditing(record)
    form.setFieldsValue({
      name: record.name,
      customer_id: record.customer_id,
      phone: record.phone || undefined,
      email: record.email || undefined,
      position: record.position || undefined,
      department: record.department || undefined,
      is_key_decision_maker: record.is_key_decision_maker === 1,
      status: record.status === 1,
      remark: record.remark || undefined,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: ContactFormValues) => {
    const payload: CrmContactPayload = {
      customer_id: values.customer_id,
      name: values.name,
      phone: values.phone,
      email: values.email,
      position: values.position,
      department: values.department,
      is_key_decision_maker: values.is_key_decision_maker ? 1 : 0,
      status: values.status ? 1 : 2,
      remark: values.remark,
    }
    if (editing) {
      await updateContact(editing.id, payload)
      message.success(t('contact.message.updated'))
    } else {
      // 全局新增:后端按 payload.customer_id 归属
      await createContact(values.customer_id, payload)
      message.success(t('contact.message.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: CrmContactListItem) => {
    await deleteContact(record.id)
    message.success(t('contact.message.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<CrmContactListItem>[] = [
    pageIndexColumn(actionRef),
    {
      title: t('contact.list.searchKeyword'),
      dataIndex: 'keyword',
      hideInTable: true,
      fieldProps: { placeholder: t('contact.list.keywordPlaceholder') },
    },
    {
      title: t('contact.list.col.name'),
      dataIndex: 'name',
      width: 120,
      search: false,
      render: (v, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setDetailTarget(r)}>
          {v}
        </Button>
      ),
    },
    { title: t('contact.list.col.customer'), dataIndex: 'customer_name', width: 180, search: false, ellipsis: true },
    { title: t('contact.list.col.position'), dataIndex: 'position', width: 120, search: false, render: (v) => v || '-' },
    { title: t('contact.list.col.department'), dataIndex: 'department', width: 120, search: false, render: (v) => v || '-' },
    { title: t('contact.list.col.phone'), dataIndex: 'phone', width: 140, search: false, render: (v) => maskPhone(v as string) || '-' },
    { title: t('contact.list.col.email'), dataIndex: 'email', width: 200, search: false, ellipsis: true, render: (v) => maskEmail(v as string) || '-' },
    {
      title: t('contact.list.col.decisionMaker'),
      dataIndex: 'is_key_decision_maker',
      width: 90,
      search: false,
      render: (_, r) => (r.is_key_decision_maker === 1 ? <Tag color="gold">{t('common.yes')}</Tag> : t('common.no')),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 90,
      search: false,
      valueEnum: {
        1: { text: t('common.normal'), status: 'Success' },
        2: { text: t('common.disabled'), status: 'Default' },
      },
    },
    {
      title: t('common.operation'),
      valueType: 'option',
      width: 170,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => setDetailTarget(record)}>
            {t('common.detail')}
          </Button>
          <Auth perm="crm:contact:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:contact:delete">
            <Popconfirm
              title={t('contact.list.deleteConfirm')}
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
      <ProTable<CrmContactListItem>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        headerTitle={t('contact.list.headerTitle')}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const res = await listContacts({
            page: current,
            page_size: pageSize,
            keyword: rest.keyword as string | undefined,
          })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="crm:contact:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('contact.list.add')}
            </Button>
          </Auth>,
          <ExportButtons
            key="export"
            fileName={t('contact.list.exportFileName')}
            columns={columns}
            fetchAll={async () => {
              const res = await listContacts({ page: 1, page_size: 1000 })
              return res.list
            }}
          />,
        ]}
      />

      <ModalForm<ContactFormValues>
        title={editing ? t('contact.form.editTitle') : t('contact.form.createTitle')}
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
          label={t('contact.form.name')}
          rules={[{ required: true, message: t('contact.form.nameRequired') }]}
          colProps={{ span: 12 }}
        />
        <Col span={12}>
          <ProForm.Item
            name="customer_id"
            label={t('contact.form.customer')}
            rules={[{ required: true, message: t('contact.form.customerRequired') }]}
          >
            <CustomerSelect />
          </ProForm.Item>
        </Col>
        <ProFormText name="phone" label={t('contact.form.phone')} colProps={{ span: 12 }} />
        <ProFormText
          name="email"
          label={t('contact.form.email')}
          rules={[{ type: 'email', message: t('contact.form.emailInvalid') }]}
          colProps={{ span: 12 }}
        />
        <ProFormText name="position" label={t('contact.form.position')} colProps={{ span: 12 }} />
        <ProFormText name="department" label={t('contact.form.department')} colProps={{ span: 12 }} />
        <Col span={12}>
          <ProForm.Item name="is_key_decision_maker" label={t('contact.form.keyDecisionMaker')} valuePropName="checked">
            <Switch checkedChildren={t('common.yes')} unCheckedChildren={t('common.no')} />
          </ProForm.Item>
        </Col>
        <Col span={12}>
          <ProForm.Item name="status" label={t('common.status')} valuePropName="checked">
            <Switch checkedChildren={t('common.normal')} unCheckedChildren={t('common.disabled')} />
          </ProForm.Item>
        </Col>
        <ProFormTextArea name="remark" label={t('contact.form.remark')} fieldProps={{ rows: 3 }} colProps={{ span: 24 }} />
      </ModalForm>

      {/* 联系人详情抽屉 */}
      <DetailDrawer
        contact={detailTarget}
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
      />
    </>
  )
}
