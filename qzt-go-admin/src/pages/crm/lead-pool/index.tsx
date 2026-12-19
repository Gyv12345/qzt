import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import PoolPickRuleModal from '../components/PoolPickRuleModal'
import PoolRecycleRuleModal from '../components/PoolRecycleRuleModal'
import { parseIdArray } from '../components/poolForm'
import { usePoolNameMaps } from '../components/usePoolNameMaps'
import { deleteLeadPool, listLeadPools, recycleLeadPool, setLeadPoolPickRule, setLeadPoolRecycleRule } from '../../../services/lead'
import type { CrmLeadPool } from '../../../types/lead'
import LeadPoolEditModal from './LeadPoolEditModal'
import { pageIndexColumn } from '../../../components/IndexTag'

/** 线索公海池管理:池配置 + 领取/回收规则 + 手动回收 */
export default function LeadPoolPage() {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const { deptName, roleName, userName } = usePoolNameMaps()
  const [editOpen, setEditOpen] = useState(false)
  const [editing, setEditing] = useState<CrmLeadPool | null>(null)
  const [currentPool, setCurrentPool] = useState<CrmLeadPool | null>(null)
  const [pickRuleOpen, setPickRuleOpen] = useState(false)
  const [recycleRuleOpen, setRecycleRuleOpen] = useState(false)

  const reload = () => actionRef.current?.reload()

  const openCreate = () => {
    setEditing(null)
    setEditOpen(true)
  }

  const openEdit = (record: CrmLeadPool) => {
    setEditing(record)
    setEditOpen(true)
  }

  const handleDelete = async (record: CrmLeadPool) => {
    await deleteLeadPool(record.id)
    message.success(t('leadPool.deleted'))
    reload()
  }

  const handleRecycle = async (record: CrmLeadPool) => {
    await recycleLeadPool(record.id)
    message.success(t('shared.recycled'))
    reload()
  }

  const columns: ProColumns<CrmLeadPool>[] = [
    pageIndexColumn(actionRef),
    {
      title: t('shared.name'),
      dataIndex: 'name',
      width: 160,
      render: (_, r) => (
        <Space size={4}>
          {r.name}
          {r.is_default === 1 ? <Tag color="blue">{t('shared.default')}</Tag> : null}
        </Space>
      ),
    },
    {
      title: t('shared.scope'),
      key: 'scope',
      width: 220,
      render: (_, r) => {
        const parts: string[] = []
        const deptIds = parseIdArray(r.scope_dept_ids)
        const roleIds = parseIdArray(r.scope_role_ids)
        if (deptIds.length) parts.push(t('shared.deptPart', { names: deptIds.map(deptName).join('、') }))
        if (roleIds.length) parts.push(t('shared.rolePart', { names: roleIds.map(roleName).join('、') }))
        return parts.length ? parts.join(';') : t('shared.all')
      },
    },
    {
      title: t('shared.admin'),
      dataIndex: 'admin_user_ids',
      width: 180,
      render: (_, r) => {
        const names = parseIdArray(r.admin_user_ids).map(userName)
        return names.length ? names.join('、') : '-'
      },
    },
    {
      title: t('shared.enable'),
      dataIndex: 'enabled',
      width: 80,
      render: (_, r) => (r.enabled === 1 ? <Tag color="green">{t('shared.enable')}</Tag> : <Tag>{t('shared.disable')}</Tag>),
    },
    {
      title: t('shared.autoRecycle'),
      dataIndex: 'auto_recycle',
      width: 90,
      render: (_, r) => (r.auto_recycle === 1 ? <Tag color="green">{t('shared.on')}</Tag> : <Tag>{t('shared.off')}</Tag>),
    },
    { title: t('shared.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170 },
    {
      title: t('shared.actions'),
      valueType: 'option',
      width: 260,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4} wrap>
          <Auth perm="crm:lead-pool:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('shared.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:lead-pool:edit">
            <Button
              type="link"
              size="small"
              onClick={() => {
                setCurrentPool(record)
                setPickRuleOpen(true)
              }}
            >
              {t('shared.pickRule')}
            </Button>
          </Auth>
          <Auth perm="crm:lead-pool:edit">
            <Button
              type="link"
              size="small"
              onClick={() => {
                setCurrentPool(record)
                setRecycleRuleOpen(true)
              }}
            >
              {t('shared.recycleRule')}
            </Button>
          </Auth>
          <Auth perm="crm:lead-pool:recycle">
            <Popconfirm
              title={t('shared.recycleNow')}
              okText={t('shared.execute')}
              cancelText={t('shared.cancel')}
              onConfirm={() => handleRecycle(record)}
            >
              <Button type="link" size="small">
                {t('shared.manualRecycle')}
              </Button>
            </Popconfirm>
          </Auth>
          {record.is_default !== 1 && (
            <Auth perm="crm:lead-pool:delete">
              <Popconfirm
                title={t('leadPool.deleteConfirm')}
                okText={t('shared.delete')}
                okButtonProps={{ danger: true }}
                cancelText={t('shared.cancel')}
                onConfirm={() => handleDelete(record)}
              >
                <Button type="link" size="small" danger>
                  {t('shared.delete')}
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
      <ProTable<CrmLeadPool>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        search={false}
        pagination={false}
        request={async () => ({ data: await listLeadPools(), success: true })}
        toolBarRender={() => [
          <Auth perm="crm:lead-pool:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('leadPool.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('leadPool.title')}
      />
      <LeadPoolEditModal open={editOpen} editing={editing} onOpenChange={setEditOpen} onSuccess={reload} />
      {currentPool && (
        <>
          <PoolPickRuleModal
            open={pickRuleOpen}
            poolId={currentPool.id}
            poolName={currentPool.name}
            onOpenChange={setPickRuleOpen}
            onSuccess={reload}
            onSave={setLeadPoolPickRule}
          />
          <PoolRecycleRuleModal
            open={recycleRuleOpen}
            poolId={currentPool.id}
            poolName={currentPool.name}
            onOpenChange={setRecycleRuleOpen}
            onSuccess={reload}
            onSave={setLeadPoolRecycleRule}
          />
        </>
      )}
    </>
  )
}
