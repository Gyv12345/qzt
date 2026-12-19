import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Select, Space, Tabs, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import {
  deleteSeal,
  deleteSealApplication,
  listSealApplications,
  listSeals,
  submitSealApplicationApproval,
} from '../../../services/oa'
import { listUserOptions } from '../../../services/system'
import { formatDateOnly } from '../../../utils/datetime'
import {
  APPROVAL_STATUS_MAP,
  APPROVAL_STATUS_OPTIONS,
  canResubmitApproval,
  SEAL_STATUS_MAP,
  SEAL_STATUS_OPTIONS,
  SEAL_TYPE_MAP,
  SEAL_TYPE_OPTIONS,
  type OaSeal,
  type OaSealApplication,
} from '../../../types/oa'
import SealEditModal from './SealEditModal'
import SealApplicationEditModal from './ApplicationEditModal'
import { pageIndexColumn } from '../../../components/IndexTag'

/** 循环分页拉全量印章,供印章名映射与下拉选择用 */
const loadAllSeals = async (): Promise<OaSeal[]> => {
  const pageSize = 100
  const all: OaSeal[] = []
  let page = 1
  for (;;) {
    const res = await listSeals({ page, page_size: pageSize })
    all.push(...res.list)
    if (all.length >= res.total || res.list.length === 0) break
    page++
  }
  return all
}

export default function SealPage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const sealActionRef = useRef<ActionType>(null)
  const appActionRef = useRef<ActionType>(null)
  const [sealMap, setSealMap] = useState<Map<number, OaSeal>>(new Map())
  const [userMap, setUserMap] = useState<Map<number, string>>(new Map())
  const [sealOpen, setSealOpen] = useState(false)
  const [editingSealId, setEditingSealId] = useState<number | null>(null)
  const [appOpen, setAppOpen] = useState(false)
  const [editingAppId, setEditingAppId] = useState<number | null>(null)

  /** 加载印章台账与用户简表,构建 id→印章名 / id→昵称 映射 */
  const loadMaps = async () => {
    const [seals, users] = await Promise.all([loadAllSeals(), listUserOptions()])
    const sMap = new Map<number, OaSeal>()
    seals.forEach((s) => sMap.set(s.id, s))
    setSealMap(sMap)
    const uMap = new Map<number, string>()
    users.list.forEach((u) => uMap.set(u.id, u.nickname || u.username))
    setUserMap(uMap)
  }

  useEffect(() => {
    loadMaps().catch(() => {
      // 拦截器已提示
    })
  }, [])

  const handleDeleteSeal = async (id: number) => {
    await deleteSeal(id)
    message.success(t('common.deleted'))
    await loadMaps()
    sealActionRef.current?.reload()
  }

  const handleSubmitApp = async (record: OaSealApplication) => {
    await submitSealApplicationApproval(record.id)
    message.success(t('seal.submitted'))
    appActionRef.current?.reload()
  }

  const handleDeleteApp = async (id: number) => {
    await deleteSealApplication(id)
    message.success(t('common.deleted'))
    appActionRef.current?.reload()
  }

  // ---------- Tab1 印章台账 ----------
  const sealColumns: ProColumns<OaSeal>[] = [
    pageIndexColumn(sealActionRef, { width: 60 }),
    { title: t('seal.colName'), dataIndex: 'name', width: 160 },
    {
      title: t('common.type'),
      dataIndex: 'type',
      width: 100,
      valueType: 'select',
      renderFormItem: () => <Select options={SEAL_TYPE_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} placeholder={t('common.all')} allowClear />,
      render: (_, r) => {
        const s = SEAL_TYPE_MAP[r.type]
        return <Tag color={s?.color ?? 'default'}>{s ? t(s.textKey, { defaultValue: s.text }) : r.type}</Tag>
      },
    },
    {
      title: t('seal.colKeeper'),
      dataIndex: 'keeper_id',
      width: 100,
      search: false,
      render: (_, r) => (r.keeper_id ? userMap.get(r.keeper_id) ?? `#${r.keeper_id}` : '-'),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 90,
      valueType: 'select',
      renderFormItem: () => <Select options={SEAL_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} placeholder={t('common.all')} allowClear />,
      render: (_, r) => {
        const s = SEAL_STATUS_MAP[r.status]
        return s ? <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> : '-'
      },
    },
    { title: t('common.remark'), dataIndex: 'remark', width: 180, search: false, ellipsis: true },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="oa:seal:edit">
            <Button type="link" size="small" onClick={() => { setEditingSealId(record.id); setSealOpen(true) }}>{t('common.edit')}</Button>
          </Auth>
          <Auth perm="oa:seal:delete">
            <Popconfirm title={t('common.deleteConfirm')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => handleDeleteSeal(record.id)}>
              <Button type="link" size="small" danger>{t('common.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  // ---------- Tab2 用印申请 ----------
  const appColumns: ProColumns<OaSealApplication>[] = [
    pageIndexColumn(appActionRef, { width: 60 }),
    { title: t('seal.colAppNo'), dataIndex: 'application_no', width: 150 },
    { title: t('common.title'), dataIndex: 'title', width: 160, ellipsis: true },
    {
      title: t('seal.colSeal'),
      dataIndex: 'seal_id',
      width: 130,
      search: false,
      render: (_, r) => sealMap.get(r.seal_id)?.name ?? `#${r.seal_id}`,
    },
    { title: t('seal.colDocName'), dataIndex: 'document_name', width: 160, search: false, ellipsis: true },
    { title: t('seal.colCopies'), dataIndex: 'copies', width: 70, search: false },
    { title: t('seal.colSealDate'), dataIndex: 'seal_date', width: 110, search: false, render: (_, r) => formatDateOnly(r.seal_date) },
    { title: t('seal.colReason'), dataIndex: 'reason', width: 160, search: false, ellipsis: true },
    {
      title: t('seal.colApproval'),
      dataIndex: 'approval_status',
      width: 100,
      valueType: 'select',
      renderFormItem: () => <Select options={APPROVAL_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} placeholder={t('common.all')} allowClear />,
      render: (_, r) => {
        const s = APPROVAL_STATUS_MAP[r.approval_status] ?? APPROVAL_STATUS_MAP.NONE
        return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {canResubmitApproval(record.approval_status) && (
            <Popconfirm title={t('seal.submitConfirm')} okText={t('common.submit')} cancelText={t('common.cancel')} onConfirm={() => handleSubmitApp(record)}>
              <Button type="link" size="small">{t('seal.submitApproval')}</Button>
            </Popconfirm>
          )}
          {canResubmitApproval(record.approval_status) && (
            <Auth perm="oa:seal:edit">
              <Button type="link" size="small" onClick={() => { setEditingAppId(record.id); setAppOpen(true) }}>{t('common.edit')}</Button>
            </Auth>
          )}
          {record.approval_status === 'NONE' && (
            <Auth perm="oa:seal:delete">
              <Popconfirm title={t('common.deleteConfirm')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => handleDeleteApp(record.id)}>
                <Button type="link" size="small" danger>{t('common.delete')}</Button>
              </Popconfirm>
            </Auth>
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <Tabs
        defaultActiveKey="seals"
        items={[
          {
            key: 'seals',
            label: t('seal.tabSeals'),
            children: (
              <ProTable<OaSeal>
                rowKey="id"
                actionRef={sealActionRef}
                columns={sealColumns}
                scroll={{ x: 'max-content' }}
                request={async (params) => {
                  const { current, pageSize, ...rest } = params
                  const data = await listSeals({ page: current || 1, page_size: pageSize || 10, ...rest })
                  return { data: data.list, total: data.total, success: true }
                }}
                toolBarRender={() => [
                  <Auth perm="oa:seal:add" key="add">
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingSealId(null); setSealOpen(true) }}>{t('seal.addSeal')}</Button>
                  </Auth>,
                ]}
                headerTitle={t('seal.listTitleSeals')}
              />
            ),
          },
          {
            key: 'applications',
            label: t('seal.tabApps'),
            children: (
              <ProTable<OaSealApplication>
                rowKey="id"
                actionRef={appActionRef}
                columns={appColumns}
                scroll={{ x: 'max-content' }}
                request={async (params) => {
                  const { current, pageSize, ...rest } = params
                  const data = await listSealApplications({ page: current || 1, page_size: pageSize || 10, ...rest })
                  return { data: data.list, total: data.total, success: true }
                }}
                toolBarRender={() => [
                  <Auth perm="oa:seal:add" key="add">
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingAppId(null); setAppOpen(true) }}>{t('seal.addApp')}</Button>
                  </Auth>,
                ]}
                headerTitle={
                  <Space align="center">
                    <span>{t('seal.listTitleApps')}</span>
                    <ApprovalFlowSetup formType="SEAL" label={t('seal.approvalFlow')} />
                  </Space>
                }
              />
            ),
          },
        ]}
      />
      <SealEditModal open={sealOpen} editingId={editingSealId} onOpenChange={setSealOpen} onSuccess={async () => { await loadMaps(); sealActionRef.current?.reload() }} />
      <SealApplicationEditModal open={appOpen} editingId={editingAppId} onOpenChange={setAppOpen} onSuccess={() => appActionRef.current?.reload()} />
    </>
  )
}
