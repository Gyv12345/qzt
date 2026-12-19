import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { App, Button, Col, Form, Input, InputNumber, Popconfirm, Space, Switch } from 'antd'
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import {
  ProForm,
  ModalForm,
  ProFormDigit,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { createDict, deleteDict, listDicts, updateDict } from '../../../services/system'
import type { SysDict } from '../../../types'
import { pageIndexColumn } from '../../../components/IndexTag'
import { DEFAULT_LANGUAGE, LANGUAGES } from '../../../i18n/languages'
import { useSettingsStore } from '../../../stores/settings'

/** 除默认语言外的界面可选语言(每语言一个显示名输入框;新增语言在 languages.ts 注册后自动出现) */
const I18N_LANGS = LANGUAGES.filter((l) => l.code !== DEFAULT_LANGUAGE)

interface DictItemFormValues {
  label: string
  value: string
  sort?: number
  status: boolean
  remark?: string
  /** 多语言显示名:lang -> label */
  i18n?: Record<string, string>
}

interface DictFormValues {
  name: string
  code: string
  sort?: number
  status: boolean
  remark?: string
  /** 多语言字典名称:lang -> name */
  i18n?: Record<string, string>
  items?: DictItemFormValues[]
}

export default function DictPage() {
  const { t } = useTranslation('sysPlatform')
  const lang = useSettingsStore((s) => s.language)
  /** 字典名当前语言显示:优先 i18n 覆盖,缺失回落中文 */
  const dictName = (d: SysDict) => d.i18n?.find((x) => x.lang === lang)?.name || d.name
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<DictFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SysDict | null>(null)

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: true, items: [] } as Partial<DictFormValues>)
    setModalOpen(true)
  }

  const openEdit = (record: SysDict) => {
    setEditing(record)
    form.setFieldsValue({
      name: record.name,
      code: record.code,
      sort: record.sort,
      status: record.status === 1,
      remark: record.remark,
      i18n: Object.fromEntries(I18N_LANGS.map((l) => [l.code, record.i18n?.find((x) => x.lang === l.code)?.name ?? ''])),
      items:
        record.items?.map((item) => ({
          label: item.label,
          value: item.value,
          sort: item.sort,
          status: item.status === 1,
          remark: item.remark,
          i18n: Object.fromEntries(I18N_LANGS.map((l) => [l.code, item.i18n?.find((x) => x.lang === l.code)?.label ?? ''])),
        })) ?? [],
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: DictFormValues) => {
    const payload = {
      name: values.name,
      code: values.code,
      sort: values.sort,
      status: values.status ? 1 : 0,
      remark: values.remark,
      i18n: I18N_LANGS.map((l) => ({ lang: l.code, name: values.i18n?.[l.code] ?? '' })).filter((x) => x.name),
      items: (values.items ?? []).map((item) => ({
        label: item.label,
        value: item.value,
        sort: item.sort ?? 0,
        status: item.status ? 1 : 0,
        remark: item.remark,
        i18n: I18N_LANGS.map((l) => ({ lang: l.code, label: item.i18n?.[l.code] ?? '' })).filter((x) => x.label),
      })),
    }
    if (editing) {
      await updateDict(editing.id, payload)
      message.success(t('dict.messages.updated'))
    } else {
      await createDict(payload)
      message.success(t('dict.messages.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: SysDict) => {
    await deleteDict(record.id)
    message.success(t('dict.messages.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<SysDict>[] = [
    pageIndexColumn(actionRef),
    { title: t('dict.columns.keyword'), dataIndex: 'keyword', hideInTable: true },
    { title: t('dict.columns.name'), dataIndex: 'name', width: 160, search: false, render: (_, r) => dictName(r) },
    { title: t('dict.columns.code'), dataIndex: 'code', width: 180, search: false },
    {
      title: t('dict.columns.items'),
      dataIndex: 'items',
      search: false,
      render: (_, r) => t('dict.columns.itemsCount', { n: r.items?.length ?? 0 }),
    },
    {
      title: t('dict.columns.status'),
      dataIndex: 'status',
      width: 80,
      search: false,
      valueEnum: {
        1: { text: t('dict.columns.normal'), status: 'Success' },
        0: { text: t('dict.columns.disabled'), status: 'Default' },
      },
    },
    { title: t('dict.columns.sort'), dataIndex: 'sort', width: 70, search: false },
    { title: t('dict.columns.remark'), dataIndex: 'remark', width: 200, ellipsis: true, search: false },
    { title: t('dict.columns.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170, search: false },
    {
      title: t('dict.columns.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="system:dict:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('dict.columns.edit')}
            </Button>
          </Auth>
          <Auth perm="system:dict:delete">
            <Popconfirm
              title={t('dict.columns.deleteConfirm')}
              okText={t('dict.columns.okDelete')}
              okButtonProps={{ danger: true }}
              cancelText={t('dict.columns.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger>
                {t('dict.columns.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<SysDict>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, keyword }) => {
          const res = await listDicts({ page: current, page_size: pageSize, keyword })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="system:dict:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('dict.toolbar.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('dict.toolbar.title')}
      />
      <ModalForm<DictFormValues>
        title={editing ? t('dict.modal.edit') : t('dict.modal.create')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={760}
        grid
      >
        <ProFormText
          name="name"
          label={t('dict.form.name')}
          rules={[{ required: true, message: t('dict.form.nameRequired') }]}
          placeholder={t('dict.form.namePlaceholder')}
          colProps={{ span: 12 }}
        />
        {I18N_LANGS.map((l) => (
          <ProFormText
            key={l.code}
            name={['i18n', l.code]}
            label={l.label}
            placeholder={t('dict.form.nameI18nPlaceholder', { lang: l.label })}
            colProps={{ span: 12 }}
          />
        ))}
        <ProFormText
          name="code"
          label={t('dict.form.code')}
          disabled={!!editing}
          rules={[{ required: true, message: t('dict.form.codeRequired') }]}
          placeholder={t('dict.form.codePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormDigit
          name="sort"
          label={t('dict.form.sort')}
          min={0}
          fieldProps={{ precision: 0 }}
          colProps={{ span: 12 }}
        />
        <Col span={12}>
          <ProForm.Item name="status" label={t('dict.form.status')} valuePropName="checked">
            <Switch checkedChildren={t('dict.form.normal')} unCheckedChildren={t('dict.form.disabled')} />
          </ProForm.Item>
        </Col>
        <ProFormTextArea name="remark" label={t('dict.form.remark')} placeholder={t('dict.form.remarkPlaceholder')} colProps={{ span: 24 }} />
        <ProForm.Item label={t('dict.form.items')} colProps={{ span: 24 }}>
          <Form.List name="items">
            {(fields, { add, remove }) => (
              <>
                {fields.map((field) => (
                  <Space key={field.key} align="baseline" wrap style={{ display: 'flex', marginBottom: 8 }}>
                    <ProForm.Item
                      name={[field.name, 'label']}
                      rules={[{ required: true, message: t('dict.item.displayRequired') }]}
                      noStyle
                    >
                      <Input placeholder={t('dict.item.displayPlaceholder')} style={{ width: 120 }} />
                    </ProForm.Item>
                    {I18N_LANGS.map((l) => (
                      <ProForm.Item key={l.code} name={[field.name, 'i18n', l.code]} noStyle>
                        <Input placeholder={t('dict.item.i18nPlaceholder', { lang: l.code })} style={{ width: 120 }} />
                      </ProForm.Item>
                    ))}
                    <ProForm.Item
                      name={[field.name, 'value']}
                      rules={[{ required: true, message: t('dict.item.valueRequired') }]}
                      noStyle
                    >
                      <Input placeholder={t('dict.item.valuePlaceholder')} style={{ width: 110 }} />
                    </ProForm.Item>
                    <ProForm.Item name={[field.name, 'sort']} noStyle>
                      <InputNumber placeholder={t('dict.item.sortPlaceholder')} style={{ width: 64 }} min={0} precision={0} />
                    </ProForm.Item>
                    <ProForm.Item name={[field.name, 'status']} valuePropName="checked" noStyle>
                      <Switch />
                    </ProForm.Item>
                    <ProForm.Item name={[field.name, 'remark']} noStyle>
                      <Input placeholder={t('dict.item.remarkPlaceholder')} style={{ width: 110 }} />
                    </ProForm.Item>
                    <MinusCircleOutlined onClick={() => remove(field.name)} />
                  </Space>
                ))}
                <ProForm.Item>
                  <Button
                    type="dashed"
                    block
                    icon={<PlusOutlined />}
                    onClick={() => add({ sort: 0, status: true })}
                  >
                    {t('dict.item.add')}
                  </Button>
                </ProForm.Item>
              </>
            )}
          </Form.List>
        </ProForm.Item>
      </ModalForm>
    </>
  )
}
