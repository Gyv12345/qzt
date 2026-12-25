import { dateTimeRender } from '../../../utils/datetime'
import { useEffect, useMemo, useRef, useState } from 'react'
import { App, Button, Input, Popconfirm, Space, Spin, Tag, Tree } from 'antd'
import { PlusOutlined, SwapOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { useHomepageFeatureColumns } from '../../../components/HomepageFeature'
import { deleteUser, listAllUsers, resetUser2FA } from '../../../services/system'
import { getDepartmentTree } from '../../../services/hrm'
import type { HrmDepartment } from '../../../types/hrm'
import type { SysUser } from '../../../types'
import { maskPhone, maskEmail } from '../../../utils/mask'
import { ALL_DEPT_KEY, NONE_DEPT_KEY, collectDeptAndSub, deptToTreeNodes } from './deptTree'
import UserEditModal from './UserEditModal'
import HandoverModal from './HandoverModal'
import ResetPasswordModal from './ResetPasswordModal'
import './index.css'
import { pageIndexColumn } from '../../../components/IndexTag'

/** 系统用户管理:左侧部门树 + 右侧用户表格(前端按部门/关键词过滤) */
export default function UserPage() {
  const { message } = App.useApp()
  const { t, i18n } = useTranslation('sysCore')
  const actionRef = useRef<ActionType>(null)
  // 首页精选(仅超管可见): 上官网开关 + 官网排序(用户=官网团队成员)
  const homepageColumns = useHomepageFeatureColumns<SysUser>('team', {
    featured: t('common.showOnHomepage'),
    sort: t('common.homepageSort'),
  })
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SysUser | null>(null)
  const [deptTree, setDeptTree] = useState<HrmDepartment[]>([])
  const [treeLoading, setTreeLoading] = useState(true)
  const [selectedKey, setSelectedKey] = useState<number>(ALL_DEPT_KEY)

  // 全量用户缓存(供左侧部门树前端过滤用)
  const [allUsers, setAllUsers] = useState<SysUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)

  // 离职交接
  const [handoverTarget, setHandoverTarget] = useState<SysUser | null>(null)
  // 重置密码
  const [resetPwdTarget, setResetPwdTarget] = useState<SysUser | null>(null)
  const [keyword, setKeyword] = useState('')

  // 拉全量用户(供前端按部门/关键词过滤)
  const reloadUsers = async () => {
    setUsersLoading(true)
    try {
      const list = await listAllUsers()
      setAllUsers(list)
    } finally {
      setUsersLoading(false)
    }
  }

  useEffect(() => {
    setTreeLoading(true)
    getDepartmentTree()
      .then((tree) => setDeptTree(tree))
      .catch(() => {})
      .finally(() => setTreeLoading(false))
    reloadUsers()
  }, [])

  // 左侧部门树节点(含「全部部门」「未分配部门」虚拟节点):由 deptTree + 当前语言派生,
  // 切中英文时随 i18n.language 重算(原先在挂载 effect 里一次性算好,切语言后虚拟节点文案不更新)
  const treeNodes = useMemo(
    () => deptToTreeNodes(deptTree, { all: t('user.deptTree.all'), none: t('user.deptTree.none') }),
    [deptTree, t, i18n.language],
  )

  // 部门名映射
  const deptNameMap = useMemo(() => {
    const map = new Map<number, string>()
    const walk = (list: HrmDepartment[]) => {
      for (const d of list) {
        map.set(d.id, d.name)
        if (d.children?.length) walk(d.children)
      }
    }
    walk(deptTree)
    return map
  }, [deptTree])

  // 按选中部门 + 关键词过滤后的用户列表
  const filteredUsers = useMemo(() => {
    let list = allUsers
    if (selectedKey === NONE_DEPT_KEY) {
      list = list.filter((u) => u.dept_id == null)
    } else if (selectedKey !== ALL_DEPT_KEY) {
      const ids = collectDeptAndSub(deptTree, selectedKey)
      list = list.filter((u) => u.dept_id != null && ids.has(u.dept_id))
    }
    const kw = keyword.trim().toLowerCase()
    if (kw) {
      list = list.filter(
        (u) =>
          u.username.toLowerCase().includes(kw) ||
          u.nickname.toLowerCase().includes(kw) ||
          (u.email || '').toLowerCase().includes(kw) ||
          (u.phone || '').toLowerCase().includes(kw),
      )
    }
    return list
  }, [allUsers, selectedKey, deptTree, keyword])

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (record: SysUser) => {
    setEditing(record)
    setModalOpen(true)
  }

  // 重置双重验证(清除验证器绑定,踢下线;用户丢失验证器的兜底)
  const handleReset2FA = async (record: SysUser) => {
    try {
      await resetUser2FA(record.id)
      message.success(t('user.reset2faSuccess'))
      reloadUsers()
    } catch {
      // 错误已由拦截器提示
    }
  }

  const handleDelete = async (record: SysUser) => {
    await deleteUser(record.id)
    message.success(t('user.deleted'))
    reloadUsers()
  }

  const columns: ProColumns<SysUser>[] = [
    pageIndexColumn(actionRef),
    { title: t('user.username'), dataIndex: 'username', width: 120 },
    { title: t('user.nickname'), dataIndex: 'nickname', width: 120 },
    {
      title: t('user.dept'),
      dataIndex: 'dept_id',
      width: 140,
      render: (_, r) => (r.dept_id ? deptNameMap.get(r.dept_id) ?? `#${r.dept_id}` : <Tag>{t('user.unassigned')}</Tag>),
    },
    { title: t('user.email'), dataIndex: 'email', width: 180, render: (_, r) => maskEmail(r.email) || '-' },
    { title: t('user.phone'), dataIndex: 'phone', width: 130, render: (_, r) => maskPhone(r.phone) || '-' },
    {
      title: t('user.roles'),
      dataIndex: 'roles',
      width: 160,
      render: (_, r) =>
        r.roles?.length ? (
          <>
            {r.roles.map((role) => (
              <Tag color="blue" key={role.id}>
                {role.name}
              </Tag>
            ))}
          </>
        ) : (
          '-'
        ),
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
    { title: t('common.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170 },
    ...homepageColumns,
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 250,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="system:user:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="system:user:resetPwd">
            {record.id !== 1 && (
              <Button type="link" size="small" onClick={() => setResetPwdTarget(record)}>
                {t('user.resetPwd')}
              </Button>
            )}
            {record.id !== 1 && record.totp_enabled === 1 && (
              <Popconfirm
                title={t('user.reset2faConfirm')}
                description={t('user.reset2faDesc')}
                okText={t('common.reset')}
                okButtonProps={{ danger: true }}
                onConfirm={() => handleReset2FA(record)}
              >
                <Button type="link" size="small">
                  {t('user.reset2fa')}
                </Button>
              </Popconfirm>
            )}
          </Auth>
          {record.username !== 'admin' && (
            <Button
              type="link"
              size="small"
              icon={<SwapOutlined />}
              onClick={() => {
                setHandoverTarget(record)
              }}
            >
              {t('user.handover')}
            </Button>
          )}
          {record.id !== 1 && (
            <Auth perm="system:user:delete">
              <Popconfirm
                title={t('user.deleteConfirm')}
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

  // 当前选中的部门标题(用于右侧表格 headerTitle)
  const currentDeptTitle =
    selectedKey === ALL_DEPT_KEY
      ? t('user.deptAll')
      : selectedKey === NONE_DEPT_KEY
        ? t('user.deptNone')
        : deptNameMap.get(selectedKey) ?? t('user.deptFallback', { id: selectedKey })

  return (
    <div className="qzt-user-layout">
      {/* 左侧:部门树 */}
      <div className="qzt-user-sider">
        <div className="qzt-user-sider-header">
          <span>{t('user.orgDepts')}</span>
        </div>
        <Spin spinning={treeLoading}>
          <Tree
            blockNode
            defaultExpandAll
            defaultSelectedKeys={[ALL_DEPT_KEY]}
            treeData={treeNodes}
            onSelect={(keys) => {
              const key = keys[0]
              if (typeof key === 'number') setSelectedKey(key)
            }}
          />
        </Spin>
      </div>

      {/* 右侧:用户表格 */}
      <div className="qzt-user-main">
        <ProTable<SysUser>
          // 搜索条件快速变化时合并请求,减少无效后端压力
          debounceTime={300}
          rowKey="id"
          actionRef={actionRef}
          columns={columns}
          scroll={{ x: 'max-content' }}
          search={false}
          loading={usersLoading}
          dataSource={filteredUsers}
          pagination={{ defaultPageSize: 10, showSizeChanger: true }}
          toolBarRender={() => [
            <Input.Search
              key="search"
              allowClear
              placeholder={t('user.searchPlaceholder')}
              style={{ width: 240 }}
              onSearch={(v) => setKeyword(v)}
            />,
            <Auth perm="system:user:add" key="add">
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                {t('user.add')}
              </Button>
            </Auth>,
          ]}
          headerTitle={t('user.listTitle', { dept: currentDeptTitle })}
          options={{ reload: reloadUsers }}
        />
      </div>

      <UserEditModal
        open={modalOpen}
        editing={editing}
        deptTree={deptTree}
        prefillDept={selectedKey > 0 ? selectedKey : undefined}
        onOpenChange={setModalOpen}
        onSuccess={reloadUsers}
      />
      <HandoverModal target={handoverTarget} onClose={() => setHandoverTarget(null)} />
      <ResetPasswordModal target={resetPwdTarget} onClose={() => setResetPwdTarget(null)} />
    </div>
  )
}
