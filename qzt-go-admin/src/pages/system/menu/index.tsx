import { useRef, useState } from 'react'
import { App, Button, Col, Form, Popconfirm, Select, Space, Tag, TreeSelect } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ProForm,
  ModalForm,
  ProFormDependency,
  ProFormDigit,
  ProFormRadio,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { useTranslation } from 'react-i18next'
import MenuIcon, { iconOptions } from '../../../components/MenuIcon'
import { fetchUserInfo } from '../../../services/auth'
import { createMenu, deleteMenu, getMenuTree, listAllApis, updateMenu } from '../../../services/system'
import type { MenuPayload, MenuType, SysMenu } from '../../../types'
import { DEFAULT_LANGUAGE, LANGUAGES } from '../../../i18n/languages'
import { menuName } from '../../../utils/menu'

/** 除默认语言外的界面可选语言(每语言一个名称输入框;新增语言在 languages.ts 注册后自动出现) */
const I18N_LANGS = LANGUAGES.filter((l) => l.code !== DEFAULT_LANGUAGE)

interface MenuFormValues {
  parent_id?: number
  type: MenuType
  name: string
  /** 多语言菜单名称:lang -> name */
  i18n?: Record<string, string>
  icon?: string
  path?: string
  component?: string
  permission?: string
  api_ids?: number[]
  sort: number
  visible: number
  status: number
}

interface MenuTreeNode {
  title: string
  value: number
  children?: MenuTreeNode[]
}

const typeMap: Record<MenuType, { color: string; textKey: string }> = {
  0: { color: 'blue', textKey: 'menu.type.directory' },
  1: { color: 'green', textKey: 'menu.type.menu' },
  2: { color: 'orange', textKey: 'menu.type.button' },
}

const toTreeData = (menus: SysMenu[], typeText: Record<number, string>): MenuTreeNode[] =>
  menus.map((m) => ({
    title: `${menuName(m)}(${typeText[m.type]})`,
    value: m.id,
    children: m.children?.length ? toTreeData(m.children, typeText) : undefined,
  }))

export default function MenuPage() {
  const { message } = App.useApp()
  const { t } = useTranslation('sysCore')
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<MenuFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SysMenu | null>(null)
  const [treeData, setTreeData] = useState<MenuTreeNode[]>([])
  const [apiOptions, setApiOptions] = useState<{ label: string; value: number }[]>([])
  // 类型文案(组件内构造,随语言切换)
  const typeText: Record<number, string> = {
    0: t('menu.type.directory'),
    1: t('menu.type.menu'),
    2: t('menu.type.button'),
  }

  const loadOptions = async () => {
    const [tree, apis] = await Promise.all([getMenuTree(), listAllApis()])
    setTreeData(toTreeData(tree, typeText))
    setApiOptions(apis.map((a) => ({ label: `${a.method} ${a.path} ${a.description}`, value: a.id })))
  }

  const openCreate = (parent?: SysMenu) => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({
      parent_id: parent?.id,
      type: parent ? ((parent.type === 0 ? 1 : 2) as MenuType) : 0,
      sort: 0,
      visible: 1,
      status: 1,
    })
    setModalOpen(true)
  }

  const openEdit = (record: SysMenu) => {
    setEditing(record)
    form.setFieldsValue({
      parent_id: record.parent_id === 0 ? undefined : record.parent_id,
      type: record.type,
      name: record.name,
      i18n: Object.fromEntries(I18N_LANGS.map((l) => [l.code, record.i18n?.find((x) => x.lang === l.code)?.name ?? ''])),
      icon: record.icon || undefined,
      path: record.path || undefined,
      component: record.component || undefined,
      permission: record.permission || undefined,
      api_ids: record.apis?.map((a) => a.id) ?? [],
      sort: record.sort,
      visible: record.visible,
      status: record.status,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: MenuFormValues) => {
    const payload: MenuPayload = {
      parent_id: values.parent_id ?? 0,
      name: values.name,
      path: values.path,
      component: values.component,
      icon: values.icon,
      sort: values.sort ?? 0,
      type: values.type,
      permission: values.permission,
      visible: values.visible,
      status: values.status,
      api_ids: values.api_ids,
      i18n: I18N_LANGS.map((l) => ({ lang: l.code, name: values.i18n?.[l.code] ?? '' })).filter((x) => x.name),
    }
    if (editing) {
      await updateMenu(editing.id, payload)
      message.success(t('menu.updated'))
    } else {
      await createMenu(payload)
      message.success(t('menu.created'))
    }
    actionRef.current?.reload()
    fetchUserInfo().catch(() => {})
    return true
  }

  const handleDelete = async (record: SysMenu) => {
    await deleteMenu(record.id)
    message.success(t('menu.deleted'))
    actionRef.current?.reload()
    fetchUserInfo().catch(() => {})
  }

  const columns: ProColumns<SysMenu>[] = [
    {
      title: t('menu.colName'),
      dataIndex: 'name',
      width: 200,
      render: (_, r) => (
        <Space size={4}>
          <MenuIcon icon={r.icon} />
          {menuName(r)}
        </Space>
      ),
    },
    {
      title: t('common.type'),
      dataIndex: 'type',
      width: 80,
      render: (_, r) => <Tag color={typeMap[r.type].color}>{typeText[r.type]}</Tag>,
    },
    { title: t('menu.path'), dataIndex: 'path', width: 180, render: (_, r) => r.path || '-' },
    { title: t('menu.component'), dataIndex: 'component', width: 180, render: (_, r) => r.component || '-' },
    { title: t('menu.permission'), dataIndex: 'permission', width: 180, render: (_, r) => r.permission || '-' },
    { title: t('common.sort'), dataIndex: 'sort', width: 70 },
    {
      title: t('menu.visible'),
      dataIndex: 'visible',
      width: 80,
      render: (_, r) => (r.visible === 1 ? <Tag color="green">{t('menu.show')}</Tag> : <Tag>{t('menu.hide')}</Tag>),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 80,
      valueEnum: {
        1: { text: t('common.statusActive'), status: 'Success' },
        0: { text: t('common.statusInactive'), status: 'Default' },
      },
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 190,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          {record.type !== 2 && (
            <Auth perm="system:menu:add">
              <Button type="link" size="small" onClick={() => openCreate(record)}>
                {t('menu.addChild')}
              </Button>
            </Auth>
          )}
          <Auth perm="system:menu:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="system:menu:delete">
            <Popconfirm
              title={t('menu.deleteConfirm')}
              description={t('menu.deleteDesc')}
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
      <ProTable<SysMenu>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        search={false}
        pagination={false}
        expandable={{ defaultExpandAllRows: true }}
        request={async () => {
          const tree = await getMenuTree()
          return { data: tree, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="system:menu:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
              {t('menu.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('menu.listTitle')}
      />
      <ModalForm<MenuFormValues>
        title={editing ? t('menu.editTitle') : t('menu.addTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open)
          if (open) loadOptions()
        }}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <Col span={24}>
          <ProForm.Item name="parent_id" label={t('menu.parent')}>
            <TreeSelect
              treeData={treeData}
              treeDefaultExpandAll
              allowClear
              placeholder={t('menu.parentPlaceholder')}
            />
          </ProForm.Item>
        </Col>
        <ProFormRadio.Group
          name="type"
          label={t('common.type')}
          initialValue={0}
          rules={[{ required: true, message: t('menu.typeRequired') }]}
          fieldProps={{ optionType: 'button' }}
          options={[
            { label: t('menu.type.directory'), value: 0 },
            { label: t('menu.type.menu'), value: 1 },
            { label: t('menu.type.button'), value: 2 },
          ]}
          colProps={{ span: 24 }}
        />
        <ProFormText
          name="name"
          label={t('common.name')}
          rules={[{ required: true, message: t('menu.nameRequired') }]}
          placeholder={t('menu.namePlaceholder')}
          colProps={{ span: 12 }}
        />
        {I18N_LANGS.map((l) => (
          <ProFormText
            key={l.code}
            name={['i18n', l.code]}
            label={l.label}
            placeholder={t('menu.nameI18nPlaceholder', { lang: l.label })}
            colProps={{ span: 12 }}
          />
        ))}
        <ProFormDependency name={['type']}>
          {({ type }) => (
            <>
              {type !== 2 && (
                <Col span={12}>
                  <ProForm.Item name="icon" label={t('menu.icon')}>
                    <Select
                      showSearch
                      allowClear
                      placeholder={t('menu.iconPlaceholder')}
                      options={iconOptions}
                      optionRender={(option) => (
                        <Space size={4}>
                          <MenuIcon icon={String(option.value)} />
                          {option.label}
                        </Space>
                      )}
                    />
                  </ProForm.Item>
                </Col>
              )}
              {type !== 2 && (
                <ProFormText
                  name="path"
                  label={t('menu.path')}
                  placeholder={t('menu.pathPlaceholder')}
                  colProps={{ span: 12 }}
                />
              )}
              {type === 1 && (
                <ProFormText
                  name="component"
                  label={t('menu.component')}
                  placeholder={t('menu.componentPlaceholder')}
                  colProps={{ span: 12 }}
                />
              )}
              {type !== 0 && (
                <ProFormText
                  name="permission"
                  label={t('menu.permission')}
                  placeholder={t('menu.permissionPlaceholder')}
                  colProps={{ span: 12 }}
                />
              )}
              {type === 1 && (
                <Col span={24}>
                  <ProForm.Item name="api_ids" label={t('menu.relatedApi')}>
                    <Select mode="multiple" allowClear placeholder={t('menu.relatedApiPlaceholder')} options={apiOptions} />
                  </ProForm.Item>
                </Col>
              )}
            </>
          )}
        </ProFormDependency>
        <ProFormDigit
          name="sort"
          label={t('common.sort')}
          initialValue={0}
          min={0}
          fieldProps={{ precision: 0 }}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group
          name="visible"
          label={t('menu.visible')}
          initialValue={1}
          options={[
            { label: t('menu.show'), value: 1 },
            { label: t('menu.hide'), value: 0 },
          ]}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group
          name="status"
          label={t('common.status')}
          initialValue={1}
          options={[
            { label: t('common.statusActive'), value: 1 },
            { label: t('common.statusInactive'), value: 0 },
          ]}
          colProps={{ span: 12 }}
        />
      </ModalForm>
    </>
  )
}
