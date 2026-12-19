import { useEffect, useState } from 'react'
import { App, Button, Form, Input, Popconfirm, Space, Switch, Table, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { ModalForm, ProFormText } from '@ant-design/pro-components'
import type { ColumnsType } from 'antd/es/table'
import {
  createContact,
  deleteContact,
  listCustomerContacts,
  updateContact,
} from '../../../services/crm'
import type { CrmContact } from '../../../types/crm'

interface ContactFormValues {
  name: string
  phone?: string
  email?: string
  position?: string
  department?: string
  is_key_decision_maker?: boolean
  remark?: string
}

/** 客户详情 - 联系人面板 */
export default function ContactsPanel({ customerId }: { customerId: number }) {
  const { t } = useTranslation('crmCustomer')
  const { message } = App.useApp()
  const [list, setList] = useState<CrmContact[]>([])
  const [loading, setLoading] = useState(false)
  const [form] = Form.useForm<ContactFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmContact | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      setList(await listCustomerContacts(customerId))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ is_key_decision_maker: false })
    setModalOpen(true)
  }

  const openEdit = (record: CrmContact) => {
    setEditing(record)
    form.setFieldsValue({
      name: record.name,
      phone: record.phone,
      email: record.email,
      position: record.position,
      department: record.department,
      is_key_decision_maker: record.is_key_decision_maker === 1,
      remark: record.remark,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: ContactFormValues) => {
    const payload = {
      name: values.name,
      phone: values.phone,
      email: values.email,
      position: values.position,
      department: values.department,
      is_key_decision_maker: values.is_key_decision_maker ? 1 : 0,
      remark: values.remark,
    }
    if (editing) {
      await updateContact(editing.id, payload)
      message.success(t('customer.contacts.message.updated'))
    } else {
      await createContact(customerId, payload)
      message.success(t('customer.contacts.message.created'))
    }
    load()
    return true
  }

  const handleDelete = async (record: CrmContact) => {
    await deleteContact(record.id)
    message.success(t('customer.contacts.message.deleted'))
    load()
  }

  const columns: ColumnsType<CrmContact> = [
    { title: t('customer.contacts.col.name'), dataIndex: 'name', width: 110 },
    { title: t('customer.contacts.col.position'), dataIndex: 'position', width: 110, render: (v: string) => v || '-' },
    { title: t('customer.contacts.col.department'), dataIndex: 'department', width: 110, render: (v: string) => v || '-' },
    { title: t('customer.contacts.col.phone'), dataIndex: 'phone', width: 140, render: (v: string) => v || '-' },
    { title: t('customer.contacts.col.email'), dataIndex: 'email', ellipsis: true, render: (v: string) => v || '-' },
    {
      title: t('customer.contacts.col.keyDecisionMaker'),
      dataIndex: 'is_key_decision_maker',
      width: 100,
      render: (v: number) => (v === 1 ? <Tag color="gold">{t('common.yes')}</Tag> : t('common.no')),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 80,
      render: (v: number) =>
        v === 1 ? <Tag color="success">{t('common.normal')}</Tag> : <Tag>{t('common.disabled')}</Tag>,
    },
    {
      title: t('common.operation'),
      width: 110,
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            {t('common.edit')}
          </Button>
          <Popconfirm
            title={t('customer.contacts.deleteConfirm')}
            okText={t('common.delete')}
            okButtonProps={{ danger: true }}
            cancelText={t('common.cancel')}
            onConfirm={() => handleDelete(record)}
          >
            <Button type="link" size="small" danger>
              {t('common.delete')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <>
      <div style={{ marginBottom: 12, textAlign: 'right' }}>
        <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openCreate}>
          {t('customer.contacts.add')}
        </Button>
      </div>
      <Table<CrmContact>
        rowKey="id"
        size="small"
        loading={loading}
        columns={columns}
        dataSource={list}
        pagination={false}
        scroll={{ x: 'max-content' }}
      />
      <ModalForm<ContactFormValues>
        title={editing ? t('customer.contacts.editTitle') : t('customer.contacts.createTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={480}
      >
        <ProFormText
          name="name"
          label={t('customer.contacts.form.name')}
          rules={[{ required: true, message: t('customer.contacts.form.nameRequired') }]}
        />
        <ProFormText name="phone" label={t('customer.contacts.form.phone')} />
        <ProFormText
          name="email"
          label={t('customer.contacts.form.email')}
          rules={[{ type: 'email', message: t('customer.contacts.form.emailInvalid') }]}
        />
        <ProFormText name="position" label={t('customer.contacts.form.position')} />
        <ProFormText name="department" label={t('customer.contacts.form.department')} />
        <Form.Item name="is_key_decision_maker" label={t('customer.contacts.form.keyDecisionMaker')} valuePropName="checked">
          <Switch checkedChildren={t('common.yes')} unCheckedChildren={t('common.no')} />
        </Form.Item>
        <Form.Item name="remark" label={t('customer.contacts.form.remark')}>
          <Input.TextArea rows={3} />
        </Form.Item>
      </ModalForm>
    </>
  )
}
