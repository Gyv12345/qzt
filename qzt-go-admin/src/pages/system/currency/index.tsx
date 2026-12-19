import { useRef, useState } from 'react'
import { App, Button, Popconfirm, Space, Switch } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormDigit,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { createCurrency, deleteCurrency, listCurrencies, updateCurrency } from '../../../services/system'
import type { SysCurrency } from '../../../types'
import { pageIndexColumn } from '../../../components/IndexTag'

interface CurrencyFormValues {
  code: string
  name: string
  symbol?: string
  rate_to_base: number
  sort?: number
  status: boolean
}

export default function CurrencyPage() {
  const { t } = useTranslation('sysPlatform')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SysCurrency | null>(null)

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (record: SysCurrency) => {
    setEditing(record)
    setModalOpen(true)
  }

  const handleSubmit = async (values: CurrencyFormValues) => {
    const payload = {
      code: values.code,
      name: values.name,
      symbol: values.symbol,
      rate_to_base: values.rate_to_base,
      sort: values.sort ?? 0,
      status: values.status ? 1 : 0,
    }
    if (editing) {
      await updateCurrency(editing.id, payload)
      message.success(t('currency.messages.updated'))
    } else {
      await createCurrency(payload)
      message.success(t('currency.messages.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: SysCurrency) => {
    await deleteCurrency(record.id)
    message.success(t('currency.messages.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<SysCurrency>[] = [
    pageIndexColumn(actionRef),
    { title: t('currency.columns.code'), dataIndex: 'code', width: 90, search: false },
    { title: t('currency.columns.name'), dataIndex: 'name', width: 140, search: false },
    { title: t('currency.columns.symbol'), dataIndex: 'symbol', width: 80, search: false },
    {
      title: t('currency.columns.rate'),
      dataIndex: 'rate_to_base',
      width: 130,
      search: false,
      render: (_, r) => (r.is_base === 1 ? t('currency.columns.baseRate') : String(r.rate_to_base)),
    },
    {
      title: t('currency.columns.base'),
      dataIndex: 'is_base',
      width: 80,
      search: false,
      render: (_, r) => (r.is_base === 1 ? t('currency.columns.baseYes') : '-'),
    },
    {
      title: t('currency.columns.status'),
      dataIndex: 'status',
      width: 80,
      search: false,
      valueEnum: {
        1: { text: t('currency.columns.enabled'), status: 'Success' },
        0: { text: t('currency.columns.disabled'), status: 'Default' },
      },
    },
    { title: t('currency.columns.sort'), dataIndex: 'sort', width: 70, search: false },
    {
      title: t('currency.columns.actions'),
      valueType: 'option',
      width: 130,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="system:currency:edit">
            <Button type="link" size="small" disabled={record.is_base === 1} onClick={() => openEdit(record)}>
              {t('currency.columns.edit')}
            </Button>
          </Auth>
          <Auth perm="system:currency:delete">
            <Popconfirm
              title={t('currency.columns.deleteConfirm')}
              okText={t('currency.columns.okDelete')}
              okButtonProps={{ danger: true }}
              cancelText={t('currency.columns.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger disabled={record.is_base === 1}>
                {t('currency.columns.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<SysCurrency>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize }) => {
          const res = await listCurrencies({ page: current, page_size: pageSize })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="system:currency:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('currency.toolbar.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('currency.toolbar.title')}
      />
      <ModalForm<CurrencyFormValues>
        title={editing ? t('currency.modal.edit', { code: editing.code }) : t('currency.modal.create')}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open)
          if (!open) setEditing(null)
        }}
        onFinish={handleSubmit}
        width={480}
        initialValues={
          editing
            ? {
                code: editing.code,
                name: editing.name,
                symbol: editing.symbol,
                rate_to_base: editing.rate_to_base,
                sort: editing.sort,
                status: editing.status === 1,
              }
            : { rate_to_base: 1, sort: 0, status: true }
        }
        key={editing?.id ?? 'new'}
      >
        <ProFormText
          name="code"
          label={t('currency.form.code')}
          disabled={!!editing}
          rules={[{ required: true, message: t('currency.form.codeRequired') }]}
          placeholder={t('currency.form.codePlaceholder')}
        />
        <ProFormText
          name="name"
          label={t('currency.form.name')}
          rules={[{ required: true, message: t('currency.form.nameRequired') }]}
          placeholder={t('currency.form.namePlaceholder')}
        />
        <ProFormText name="symbol" label={t('currency.form.symbol')} placeholder={t('currency.form.symbolPlaceholder')} />
        <ProFormDigit
          name="rate_to_base"
          label={t('currency.form.rate')}
          min={0.00000001}
          fieldProps={{ precision: 8 }}
          rules={[{ required: true, message: t('currency.form.rateRequired') }]}
          extra={t('currency.form.rateExtra')}
        />
        <ProFormDigit name="sort" label={t('currency.form.sort')} min={0} fieldProps={{ precision: 0 }} />
        <ProForm.Item name="status" valuePropName="checked" label={t('currency.form.status')}>
          <Switch />
        </ProForm.Item>
      </ModalForm>
    </>
  )
}
