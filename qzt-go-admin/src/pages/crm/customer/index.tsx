import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { App, Button, Col, Form, Input, Popconfirm, Select, Space } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import {
  ProForm,
  ModalForm,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import DedupAlert from '../../../components/DedupAlert'
import { useHomepageFeatureColumns } from '../../../components/HomepageFeature'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import ExportButtons from '../../../components/ExportButtons'
import ImportButton from '../../../components/ImportButton'
import UserSelect from '../../../components/UserSelect'
import { usePageGuide } from '../../../components/guide/usePageGuide'
import { GuideHelpButton } from '../../../components/guide/GuideHelpButton'
import {
  createCustomer,
  deleteCustomer,
  getCustomer,
  listCustomers,
  listCustomFields,
  listEnabledPools,
  releaseCustomer,
  transferCustomer,
  updateCustomer,
  type CustomerQuery,
} from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import type { CrmCustomField, CrmCustomer, CrmCustomerPayload } from '../../../types/crm'
import CustomFieldItem, { buildFieldValueMap, fieldName, serializeFieldValues } from '../../../components/CustomFields'
import DetailDrawer from './DetailDrawer'
import { pageIndexColumn } from '../../../components/IndexTag'

interface CustomerFormValues {
  name: string
  customer_no?: string
  level?: string
  source?: string
  industry?: string
  status?: number
  owner_id?: number
}

export default function CustomerPage() {
  usePageGuide('crm.customer')
  const { t } = useTranslation('crmCustomer')
  const { message } = App.useApp()
  const statusOptions = [
    { label: t('customer.status.normal'), value: 1 },
    { label: t('customer.status.frozen'), value: 2 },
    { label: t('customer.status.churned'), value: 3 },
  ]
  const actionRef = useRef<ActionType>(null)
  // 首页精选(仅超管可见): 上官网开关 + 官网排序(客户=官网合作伙伴)
  const homepageColumns = useHomepageFeatureColumns<CrmCustomer>('partner', {
    featured: t('common.showOnHomepage'),
    sort: t('common.homepageSort'),
  })
  const nickname = useUserStore((s) => s.nickname)
  const [form] = Form.useForm<CustomerFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmCustomer | null>(null)
  // 表单内客户名称(查重提示联动)
  const watchName = Form.useWatch('name', form)
  // 自定义字段定义与值(field_id -> value)
  const [customFields, setCustomFields] = useState<CrmCustomField[]>([])
  const [fieldValues, setFieldValues] = useState<Map<string, unknown>>(new Map())
  // 释放/转移/详情
  const [releaseTarget, setReleaseTarget] = useState<CrmCustomer | null>(null)
  const [transferTarget, setTransferTarget] = useState<CrmCustomer | null>(null)
  const [detailCustomer, setDetailCustomer] = useState<CrmCustomer | null>(null)
  const [poolOptions, setPoolOptions] = useState<{ label: string; value: number }[]>([])

  const ensureCustomFields = async () => {
    if (customFields.length) return customFields
    const defs = await listCustomFields('CUSTOMER')
    setCustomFields(defs)
    return defs
  }

  const loadPools = async () => {
    const pools = await listEnabledPools()
    setPoolOptions(pools.map((p) => ({ label: p.name, value: p.id })))
  }

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    setFieldValues(new Map())
    ensureCustomFields()
    setModalOpen(true)
  }

  const openEdit = async (record: CrmCustomer) => {
    const defs = await ensureCustomFields()
    const detail = await getCustomer(record.id)
    setEditing(detail.customer)
    form.setFieldsValue({
      name: detail.customer.name,
      customer_no: detail.customer.customer_no || undefined,
      level: detail.customer.level || undefined,
      source: detail.customer.source || undefined,
      industry: detail.customer.industry || undefined,
      status: detail.customer.status,
    })
    setFieldValues(buildFieldValueMap(defs, detail.fields ?? {}))
    setModalOpen(true)
  }

  const handleSubmit = async (values: CustomerFormValues) => {
    const payload: CrmCustomerPayload = {
      name: values.name,
      customer_no: values.customer_no,
      level: values.level,
      source: values.source,
      industry: values.industry,
      fields: serializeFieldValues(fieldValues),
    }
    if (editing) {
      await updateCustomer(editing.id, { ...payload, status: values.status })
      message.success(t('customer.message.updated'))
    } else {
      await createCustomer({ ...payload, owner_id: values.owner_id })
      message.success(t('customer.message.created'))
    }
    actionRef.current?.reload()
    // React 19 下 ModalForm onFinish 返回 true 的自动关闭链路失效,显式关闭
    setModalOpen(false)
    return true
  }

  const handleDelete = async (record: CrmCustomer) => {
    await deleteCustomer(record.id)
    message.success(t('customer.message.deleted'))
    actionRef.current?.reload()
  }

  const setFieldValue = (fieldId: string, value: unknown) => {
    setFieldValues((prev) => {
      const next = new Map(prev)
      if (value === undefined) next.delete(fieldId)
      else next.set(fieldId, value)
      return next
    })
  }

  const columns: ProColumns<CrmCustomer>[] = [
    // ---- 隐藏搜索列 ----
    pageIndexColumn(actionRef),
    { title: t('customer.label.name'), dataIndex: 'keyword', hideInTable: true },
    {
      title: t('customer.label.level'),
      dataIndex: 'level',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="CUSTOMER_LEVEL" />,
    },
    {
      title: t('customer.label.source'),
      dataIndex: 'source',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="CUSTOMER_SOURCE" />,
    },
    {
      title: t('customer.label.status'),
      dataIndex: 'status',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        1: { text: t('customer.status.normal') },
        2: { text: t('customer.status.frozen') },
        3: { text: t('customer.status.churned') },
      },
    },
    {
      title: t('customer.label.industry'),
      dataIndex: 'industry',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="INDUSTRY" />,
    },
    // ---- 可见列 ----
    {
      title: t('customer.label.no'),
      dataIndex: 'customer_no',
      width: 150,
      search: false,
      render: (_, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setDetailCustomer(r)}>
          {r.customer_no || '-'}
        </Button>
      ),
    },
    {
      title: t('customer.label.name'),
      dataIndex: 'name',
      width: 220,
      search: false,
      render: (_, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setDetailCustomer(r)}>
          {r.name}
        </Button>
      ),
    },
    {
      title: t('customer.label.level'),
      dataIndex: 'level',
      search: false,
      width: 90,
      render: (_, r) => <DictTag code="CUSTOMER_LEVEL" value={r.level} />,
    },
    {
      title: t('customer.label.source'),
      dataIndex: 'source',
      search: false,
      width: 100,
      render: (_, r) => <DictTag code="CUSTOMER_SOURCE" value={r.source} />,
    },
    {
      title: t('customer.label.industry'),
      dataIndex: 'industry',
      search: false,
      width: 110,
      render: (_, r) => <DictTag code="INDUSTRY" value={r.industry} />,
    },
    {
      title: t('customer.label.status'),
      dataIndex: 'status',
      search: false,
      width: 80,
      valueEnum: {
        1: { text: t('customer.status.normal'), status: 'Success' },
        2: { text: t('customer.status.frozen'), status: 'Warning' },
        3: { text: t('customer.status.churned'), status: 'Default' },
      },
    },
    {
      title: t('customer.label.owner'),
      dataIndex: 'owner_id',
      search: false,
      width: 100,
      render: (_, r) => nickname(r.owner_id) || '-',
    },
    {
      title: t('customer.label.lastFollowAt'),
      dataIndex: 'follow_time',
      search: false,
      valueType: 'dateTime', render: dateTimeRender,
      width: 160,
    },
    {
      title: t('customer.label.createdAt'),
      dataIndex: 'created_at',
      search: false,
      valueType: 'dateTime', render: dateTimeRender,
      width: 160,
    },
    ...homepageColumns,
    {
      title: <span data-guide="action-column">{t('common.operation')}</span>,
      valueType: 'option',
      width: 260,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0} wrap>
          <Button type="link" size="small" onClick={() => setDetailCustomer(record)}>
            {t('common.detail')}
          </Button>
          <Auth perm="crm:customer:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:customer:release">
            <Button type="link" size="small" onClick={() => setReleaseTarget(record)}>
              {t('customer.list.action.release')}
            </Button>
          </Auth>
          <Auth perm="crm:customer:transfer">
            <Button type="link" size="small" onClick={() => setTransferTarget(record)}>
              {t('customer.list.action.transfer')}
            </Button>
          </Auth>
          <Auth perm="crm:customer:delete">
            <Popconfirm
              title={t('customer.list.deleteConfirm')}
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
      <ProTable<CrmCustomer>
        // 搜索条件快速变化时合并请求,减少无效后端压力
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const res = await listCustomers({
            page: current,
            page_size: pageSize,
            pool_filter: 'PRIVATE',
            ...(rest as CustomerQuery),
          })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="crm:customer:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate} data-guide="add">
              {t('customer.list.add')}
            </Button>
          </Auth>,
          <ExportButtons
            key="export"
            fileName={t('customer.list.exportFileName')}
            columns={columns}
            fetchAll={async () => {
              const res = await listCustomers({ page: 1, page_size: 1000, pool_filter: 'PRIVATE' })
              return res.list
            }}
          />,
          <ImportButton key="import" bizType="customer" onImported={() => actionRef.current?.reload()} data-guide="import" />,
          <GuideHelpButton key="guide-help" />,
        ]}
        headerTitle={t('customer.list.headerTitle')}
      />

      {/* 新增/编辑客户 */}
      <ModalForm<CustomerFormValues>
        title={editing ? t('customer.form.editTitle') : t('customer.form.createTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <Col span={24}>
          <DedupAlert name={watchName} excludeType="CUSTOMER" excludeId={editing?.id} />
        </Col>
        <ProFormText
          name="name"
          label={t('customer.label.name')}
          rules={[{ required: true, message: t('customer.form.nameRequired') }]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="customer_no"
          label={t('customer.form.no')}
          placeholder={t('customer.form.noPlaceholder')}
          colProps={{ span: 12 }}
        />
        <Col span={12}>
          <ProForm.Item name="level" label={t('customer.label.level')}>
            <DictSelect code="CUSTOMER_LEVEL" placeholder={t('customer.form.levelPlaceholder')} />
          </ProForm.Item>
        </Col>
        <Col span={12}>
          <ProForm.Item name="source" label={t('customer.label.source')}>
            <DictSelect code="CUSTOMER_SOURCE" placeholder={t('customer.form.sourcePlaceholder')} />
          </ProForm.Item>
        </Col>
        <Col span={12}>
          <ProForm.Item name="industry" label={t('customer.label.industry')}>
            <DictSelect code="INDUSTRY" placeholder={t('customer.form.industryPlaceholder')} />
          </ProForm.Item>
        </Col>
        {editing && (
          <Col span={12}>
            <ProForm.Item name="status" label={t('customer.label.status')}>
              <Select options={statusOptions} placeholder={t('customer.form.statusPlaceholder')} />
            </ProForm.Item>
          </Col>
        )}
        {!editing && (
          <Col span={12}>
            <ProForm.Item name="owner_id" label={t('customer.label.owner')}>
              <UserSelect placeholder={t('customer.form.ownerPlaceholder')} />
            </ProForm.Item>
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

      {/* 释放到公海 */}
      <ModalForm<{ pool_id: number; reason?: string }>
        title={releaseTarget ? t('customer.release.titleWithName', { name: releaseTarget.name }) : t('customer.release.title')}
        open={!!releaseTarget}
        onOpenChange={(open) => {
          if (!open) setReleaseTarget(null)
          else loadPools()
        }}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={async (values) => {
          if (!releaseTarget) return false
          await releaseCustomer(releaseTarget.id, { pool_id: values.pool_id, reason: values.reason })
          message.success(t('customer.message.released'))
          actionRef.current?.reload()
          return true
        }}
        width={420}
      >
        <ProForm.Item
          name="pool_id"
          label={t('customer.release.pool')}
          rules={[{ required: true, message: t('customer.release.poolRequired') }]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            options={poolOptions}
            placeholder={t('customer.release.poolPlaceholder')}
          />
        </ProForm.Item>
        <ProForm.Item name="reason" label={t('customer.release.reason')}>
          <Input.TextArea rows={3} placeholder={t('customer.release.reasonPlaceholder')} />
        </ProForm.Item>
      </ModalForm>

      {/* 转移客户 */}
      <ModalForm<{ to_user_id: number }>
        title={transferTarget ? t('customer.transfer.titleWithName', { name: transferTarget.name }) : t('customer.transfer.title')}
        open={!!transferTarget}
        onOpenChange={(open) => {
          if (!open) setTransferTarget(null)
        }}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={async (values) => {
          if (!transferTarget) return false
          await transferCustomer(transferTarget.id, values.to_user_id)
          message.success(t('customer.message.transferred'))
          actionRef.current?.reload()
          return true
        }}
        width={420}
      >
        <ProForm.Item
          name="to_user_id"
          label={t('customer.transfer.newOwner')}
          rules={[{ required: true, message: t('customer.transfer.newOwnerRequired') }]}
        >
          <UserSelect placeholder={t('customer.transfer.newOwnerPlaceholder')} />
        </ProForm.Item>
      </ModalForm>

      {/* 客户详情抽屉 */}
      <DetailDrawer
        customer={detailCustomer}
        open={!!detailCustomer}
        onClose={() => setDetailCustomer(null)}
      />
    </>
  )
}
