import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Col, Divider, Form, Popconfirm, Space } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormRadio,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import ExportButtons from '../../../components/ExportButtons'
import CustomFieldItem, {
  buildFieldValueMap,
  fieldName,
  serializeFieldValues,
} from '../../../components/CustomFields'
import { listCustomFields } from '../../../services/crm'
import {
  createSupplier,
  deleteSupplier,
  getSupplier,
  listSuppliers,
  updateSupplier,
} from '../../../services/psi'
import type { CrmCustomField } from '../../../types/crm'
import type { PsiSupplier, PsiSupplierPayload } from '../../../types/psi'
import { pageIndexColumn } from '../../../components/IndexTag'

interface SupplierFormValues {
  name: string
  supplier_no?: string
  contact_person?: string
  phone?: string
  email?: string
  address?: string
  bank_name?: string
  bank_account?: string
  status: number
  remark?: string
}

// SUPPLIER 自定义字段定义(模块级惰性缓存;拉取失败静默为空数组,不阻塞主流程)
let supplierFieldsCache: CrmCustomField[] | null = null
const ensureSupplierFieldDefs = async (): Promise<CrmCustomField[]> => {
  if (supplierFieldsCache) return supplierFieldsCache
  try {
    supplierFieldsCache = await listCustomFields('SUPPLIER')
  } catch {
    supplierFieldsCache = []
  }
  return supplierFieldsCache
}

export default function SupplierPage() {
  const { t } = useTranslation('psi')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<SupplierFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PsiSupplier | null>(null)
  // 自定义字段定义与值(field_id -> value)
  const [customFields, setCustomFields] = useState<CrmCustomField[]>([])
  const [fieldValues, setFieldValues] = useState<Map<string, unknown>>(new Map())

  const ensureCustomFields = async () => {
    const defs = await ensureSupplierFieldDefs()
    setCustomFields(defs)
    return defs
  }

  const setFieldValue = (fieldId: string, value: unknown) => {
    setFieldValues((prev) => {
      const next = new Map(prev)
      if (value === undefined) next.delete(fieldId)
      else next.set(fieldId, value)
      return next
    })
  }

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: 1 })
    setFieldValues(new Map())
    ensureCustomFields()
    setModalOpen(true)
  }

  const openEdit = async (record: PsiSupplier) => {
    // 行数据填表单,详情接口取自定义字段值
    const [defs, detail] = await Promise.all([ensureCustomFields(), getSupplier(record.id)])
    setEditing(record)
    form.setFieldsValue({
      name: record.name,
      supplier_no: record.supplier_no,
      contact_person: record.contact_person,
      phone: record.phone,
      email: record.email,
      address: record.address,
      bank_name: record.bank_name,
      bank_account: record.bank_account,
      status: record.status,
      remark: record.remark,
    })
    setFieldValues(buildFieldValueMap(defs, detail.fields ?? {}))
    setModalOpen(true)
  }

  const handleSubmit = async (values: SupplierFormValues) => {
    const payload: PsiSupplierPayload = {
      name: values.name,
      supplier_no: values.supplier_no || undefined,
      contact_person: values.contact_person || undefined,
      phone: values.phone || undefined,
      email: values.email || undefined,
      address: values.address || undefined,
      bank_name: values.bank_name || undefined,
      bank_account: values.bank_account || undefined,
      status: values.status,
      remark: values.remark || undefined,
    }
    const fields = serializeFieldValues(fieldValues)
    // 编辑始终带上(便于清空),新建无值则不带 fields 键
    if (editing) payload.fields = fields
    else if (fields.length > 0) payload.fields = fields
    if (editing) {
      await updateSupplier(editing.id, payload)
      message.success(t('supplier.updated'))
    } else {
      await createSupplier(payload)
      message.success(t('supplier.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: PsiSupplier) => {
    await deleteSupplier(record.id)
    message.success(t('supplier.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<PsiSupplier>[] = [
    pageIndexColumn(actionRef),
    { title: t('common.name'), dataIndex: 'name', width: 180, search: false },
    { title: t('supplier.col.no'), dataIndex: 'supplier_no', width: 140, search: false },
    { title: t('supplier.col.contact'), dataIndex: 'contact_person', width: 110, search: false },
    { title: t('common.phone'), dataIndex: 'phone', width: 140, search: false },
    { title: t('common.email'), dataIndex: 'email', width: 180, search: false },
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
      title: t('common.createdAt'),
      dataIndex: 'created_at',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
    {
      title: t('common.keyword'),
      dataIndex: 'keyword',
      hideInTable: true,
      fieldProps: { placeholder: t('supplier.keywordPlaceholder') },
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="psi:supplier:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="psi:supplier:delete">
            <Popconfirm
              title={t('supplier.deleteConfirm')}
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
      <ProTable<PsiSupplier>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listSuppliers({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="psi:supplier:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('supplier.add')}
            </Button>
          </Auth>,
          <ExportButtons
            key="export"
            fileName={t('supplier.exportFileName')}
            columns={columns}
            fetchAll={async () => {
              const res = await listSuppliers({ page: 1, page_size: 1000 })
              return res.list
            }}
          />,
        ]}
        headerTitle={t('supplier.listTitle')}
      />
      <ModalForm<SupplierFormValues>
        title={editing ? t('supplier.editTitle') : t('supplier.add')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={720}
        grid
      >
        <ProFormText
          name="name"
          label={t('common.name')}
          rules={[{ required: true, message: t('supplier.form.nameMessage') }]}
          placeholder={t('supplier.form.namePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="supplier_no"
          label={t('supplier.col.no')}
          placeholder={t('supplier.form.noPlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormText name="contact_person" label={t('supplier.col.contact')} colProps={{ span: 12 }} />
        <ProFormText name="phone" label={t('common.phone')} colProps={{ span: 12 }} />
        <ProFormText name="email" label={t('common.email')} colProps={{ span: 12 }} />
        <ProFormText name="address" label={t('common.address')} colProps={{ span: 12 }} />
        <ProFormText name="bank_name" label={t('supplier.form.bankName')} colProps={{ span: 12 }} />
        <ProFormText name="bank_account" label={t('supplier.form.bankAccount')} colProps={{ span: 12 }} />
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
        <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 12 }} />
        {/* 自定义字段(设计器配置,SUPPLIER form_key);无定义时不渲染区块 */}
        {customFields.length > 0 && (
          <Col span={24}>
            <Divider plain orientation="left" style={{ margin: '8px 0 16px' }}>
              {t('supplier.customFields', { defaultValue: '自定义字段' })}
            </Divider>
          </Col>
        )}
        {customFields.map((f) => (
          <Col span={12} key={f.id}>
            <ProForm.Item label={fieldName(f)}>
              <CustomFieldItem
                field={f}
                value={fieldValues.get(f.id)}
                onChange={(v) => setFieldValue(f.id, v)}
              />
            </ProForm.Item>
          </Col>
        ))}
      </ModalForm>
    </>
  )
}
