import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState, type Key } from 'react'
import { App, Button, Col, Form, Modal, Popconfirm, Radio, Space, Spin, Switch, Tree, type TreeProps } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import type { DataNode } from 'antd/es/tree'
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
import Auth from '../../../components/Auth'
import { useTranslation } from 'react-i18next'
import {
  createRole,
  deleteRole,
  getMenuTree,
  getRole,
  listRoles,
  setRoleMenus,
  updateRole,
} from '../../../services/system'
import type { SysMenu, SysRole } from '../../../types'
import { pageIndexColumn } from '../../../components/IndexTag'

interface RoleFormValues {
  name: string
  code: string
  sort: number
  status: boolean
  data_scope: number
  remark?: string
}

/** SysMenu 树递归映射为 Tree 的 DataNode */
const toTreeData = (menus: SysMenu[]): DataNode[] =>
  menus.map((m) => ({
    title: m.name,
    key: m.id,
    children: m.children?.length ? toTreeData(m.children) : undefined,
  }))

/** 收集树中所有叶子节点(无 children)的 id */
const collectLeafIds = (menus: SysMenu[]): number[] =>
  menus.flatMap((m) => (m.children?.length ? collectLeafIds(m.children) : [m.id]))

/** 构建 菜单id → 父菜单id 映射,用于提交时补全祖先链 */
const buildParentMap = (menus: SysMenu[], parent?: number): Map<number, number> => {
  const map = new Map<number, number>()
  for (const m of menus) {
    if (parent !== undefined) map.set(m.id, parent)
    if (m.children?.length) {
      for (const [k, v] of buildParentMap(m.children, m.id)) map.set(k, v)
    }
  }
  return map
}

export default function RolePage() {
  const { message } = App.useApp()
  const { t } = useTranslation('sysCore')
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<RoleFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SysRole | null>(null)

  // 菜单授权
  const [menuModalOpen, setMenuModalOpen] = useState(false)
  const [menuRole, setMenuRole] = useState<SysRole | null>(null)
  const [treeData, setTreeData] = useState<DataNode[]>([])
  const [checkedKeys, setCheckedKeys] = useState<Key[]>([])
  /** 菜单 id → 父菜单 id,提交时据此补全祖先链 */
  const parentMapRef = useRef<Map<number, number>>(new Map())
  const [menuLoading, setMenuLoading] = useState(false)
  const [menuSaving, setMenuSaving] = useState(false)

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ sort: 0, status: true, data_scope: 1 } as Partial<RoleFormValues>)
    setModalOpen(true)
  }

  /** 数据权限选项(文案走 i18n) */
  const dataScopeOptions = [
    { label: t('role.dataScopeAll'), value: 1 },
    { label: t('role.dataScopeDept'), value: 3 },
    { label: t('role.dataScopeDeptSub'), value: 4 },
    { label: t('role.dataScopeSelf'), value: 5 },
  ]

  const openEdit = (record: SysRole) => {
    setEditing(record)
    form.setFieldsValue({
      name: record.name,
      code: record.code,
      sort: record.sort,
      status: record.status === 1,
      data_scope: record.data_scope ?? 1,
      remark: record.remark,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: RoleFormValues) => {
    const payload = {
      name: values.name,
      sort: values.sort,
      status: values.status ? 1 : 0,
      data_scope: values.data_scope,
      remark: values.remark,
    }
    if (editing) {
      await updateRole(editing.id, payload)
      message.success(t('role.updated'))
    } else {
      await createRole({ ...payload, code: values.code })
      message.success(t('role.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: SysRole) => {
    await deleteRole(record.id)
    message.success(t('role.deleted'))
    actionRef.current?.reload()
  }

  const openMenuModal = async (record: SysRole) => {
    setMenuRole(record)
    setMenuModalOpen(true)
    setMenuLoading(true)
    setCheckedKeys([])
    try {
      const [menus, role] = await Promise.all([getMenuTree(), getRole(record.id)])
      setTreeData(toTreeData(menus))
      parentMapRef.current = buildParentMap(menus)
      // 仅勾选叶子节点,避免 antd 父子联动导致父节点带出全选;
      // 祖先链(目录/页面)在提交时由 handleMenuSubmit 补全
      const leafIds = new Set(collectLeafIds(menus))
      const assigned = (role.menus ?? []).map((m) => m.id).filter((id) => leafIds.has(id))
      setCheckedKeys(assigned)
    } finally {
      setMenuLoading(false)
    }
  }

  const handleTreeCheck: TreeProps['onCheck'] = (checked) => {
    setCheckedKeys(Array.isArray(checked) ? checked : checked.checked)
  }

  const handleMenuSubmit = async () => {
    if (!menuRole) return
    setMenuSaving(true)
    try {
      // 提交集合 = 勾选节点 + 其全部祖先(目录/页面)。只授叶子不授祖先会导致
      // 菜单树断链,角色侧栏看不到该菜单且路由不注册(页面 404)
      const ids = new Set<number>(checkedKeys.map(Number))
      for (const key of checkedKeys) {
        let cur = Number(key)
        while (parentMapRef.current.has(cur)) {
          const parent = parentMapRef.current.get(cur)!
          ids.add(parent)
          cur = parent
        }
      }
      await setRoleMenus(menuRole.id, [...ids])
      message.success(t('role.menuSaved'))
      setMenuModalOpen(false)
    } finally {
      setMenuSaving(false)
    }
  }

  const columns: ProColumns<SysRole>[] = [
    pageIndexColumn(actionRef),
    { title: t('common.name'), dataIndex: 'name', width: 140 },
    { title: t('role.code'), dataIndex: 'code', width: 140 },
    { title: t('common.sort'), dataIndex: 'sort', width: 70 },
    {
      title: t('role.dataScope'),
      dataIndex: 'data_scope',
      width: 130,
      valueEnum: {
        1: { text: t('role.scopeAll') },
        3: { text: t('role.scopeDept') },
        4: { text: t('role.scopeDeptSub') },
        5: { text: t('role.scopeSelf') },
      },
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
    { title: t('common.remark'), dataIndex: 'remark', width: 200, ellipsis: true },
    { title: t('common.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170 },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 220,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="system:role:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          {record.code !== 'super_admin' && (
            <Auth perm="system:role:edit">
              <Button type="link" size="small" onClick={() => openMenuModal(record)}>
                {t('role.menuAuth')}
              </Button>
            </Auth>
          )}
          {record.code !== 'super_admin' && (
            <Auth perm="system:role:delete">
              <Popconfirm
                title={t('role.deleteConfirm')}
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
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<SysRole>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        search={false}
        request={async ({ current, pageSize }) => {
          const res = await listRoles({ page: current, page_size: pageSize })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="system:role:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('role.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('role.listTitle')}
      />
      <ModalForm<RoleFormValues>
        title={editing ? t('role.editTitle') : t('role.addTitle')}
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
          label={t('common.name')}
          rules={[{ required: true, message: t('role.nameRequired') }]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="code"
          label={t('role.code')}
          disabled={!!editing}
          rules={[{ required: true, message: t('role.codeRequired') }]}
          placeholder={t('role.codePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormDigit
          name="sort"
          label={t('common.sort')}
          min={0}
          fieldProps={{ precision: 0 }}
          initialValue={0}
          colProps={{ span: 12 }}
        />
        <Col span={12}>
          <ProForm.Item name="status" label={t('common.status')} valuePropName="checked">
            <Switch checkedChildren={t('common.statusActive')} unCheckedChildren={t('common.statusInactive')} />
          </ProForm.Item>
        </Col>
        <Col span={24}>
          <ProForm.Item
            name="data_scope"
            label={t('role.dataScope')}
            rules={[{ required: true, message: t('role.dataScopeRequired') }]}
          >
            <Radio.Group options={dataScopeOptions} optionType="button" buttonStyle="solid" />
          </ProForm.Item>
        </Col>
        <ProFormTextArea name="remark" label={t('common.remark')} colProps={{ span: 24 }} />
      </ModalForm>
      <Modal
        title={menuRole ? t('role.menuAuthTitle', { name: menuRole.name }) : t('role.menuAuth')}
        open={menuModalOpen}
        onCancel={() => setMenuModalOpen(false)}
        onOk={handleMenuSubmit}
        confirmLoading={menuSaving}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        maskClosable={false}
        destroyOnHidden
        width={480}
      >
        <Spin spinning={menuLoading}>
          <Tree
            checkable
            defaultExpandAll
            treeData={treeData}
            checkedKeys={checkedKeys}
            onCheck={handleTreeCheck}
          />
        </Spin>
      </Modal>
    </>
  )
}
