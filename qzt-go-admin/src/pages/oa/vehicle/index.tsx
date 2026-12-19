import { useEffect, useRef, useState } from 'react'
import { App, Button, Popconfirm, Select, Space, Tabs, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import {
  deleteVehicle,
  deleteVehicleApplication,
  listVehicleApplications,
  listVehicles,
  returnVehicleApplication,
  submitVehicleApplicationApproval,
} from '../../../services/oa'
import { listUserOptions } from '../../../services/system'
import { formatDateTime } from '../../../utils/datetime'
import {
  APPROVAL_STATUS_MAP,
  APPROVAL_STATUS_OPTIONS,
  canResubmitApproval,
  VEHICLE_APPLICATION_STATUS_MAP,
  VEHICLE_STATUS_MAP,
  VEHICLE_STATUS_OPTIONS,
  type OaVehicle,
  type OaVehicleApplication,
} from '../../../types/oa'
import VehicleEditModal from './VehicleEditModal'
import VehicleApplicationEditModal from './ApplicationEditModal'
import { pageIndexColumn } from '../../../components/IndexTag'

/** 循环分页拉全量车辆(后端 page_size 上限 100),供车牌映射与下拉选择用 */
const loadAllVehicles = async (): Promise<OaVehicle[]> => {
  const pageSize = 100
  const all: OaVehicle[] = []
  let page = 1
  for (;;) {
    const res = await listVehicles({ page, page_size: pageSize })
    all.push(...res.list)
    if (all.length >= res.total || res.list.length === 0) break
    page++
  }
  return all
}

export default function VehiclePage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const vehicleActionRef = useRef<ActionType>(null)
  const appActionRef = useRef<ActionType>(null)
  const [vehicleMap, setVehicleMap] = useState<Map<number, OaVehicle>>(new Map())
  const [userMap, setUserMap] = useState<Map<number, string>>(new Map())
  const [vehicleOpen, setVehicleOpen] = useState(false)
  const [editingVehicleId, setEditingVehicleId] = useState<number | null>(null)
  const [appOpen, setAppOpen] = useState(false)
  const [editingAppId, setEditingAppId] = useState<number | null>(null)

  /** 加载车辆台账与用户简表,构建 id→车牌 / id→昵称 映射 */
  const loadMaps = async () => {
    const [vehicles, users] = await Promise.all([loadAllVehicles(), listUserOptions()])
    const vMap = new Map<number, OaVehicle>()
    vehicles.forEach((v) => vMap.set(v.id, v))
    setVehicleMap(vMap)
    const uMap = new Map<number, string>()
    users.list.forEach((u) => uMap.set(u.id, u.nickname || u.username))
    setUserMap(uMap)
  }

  useEffect(() => {
    loadMaps().catch(() => {
      // 拦截器已提示
    })
  }, [])

  const handleDeleteVehicle = async (id: number) => {
    await deleteVehicle(id)
    message.success(t('vehicle.deleted'))
    await loadMaps()
    vehicleActionRef.current?.reload()
  }

  const handleSubmitApp = async (record: OaVehicleApplication) => {
    await submitVehicleApplicationApproval(record.id)
    message.success(t('vehicle.submitted'))
    appActionRef.current?.reload()
  }

  const handleReturn = async (record: OaVehicleApplication) => {
    await returnVehicleApplication(record.id)
    message.success(t('vehicle.returned'))
    appActionRef.current?.reload()
  }

  const handleDeleteApp = async (id: number) => {
    await deleteVehicleApplication(id)
    message.success(t('vehicle.deleted'))
    appActionRef.current?.reload()
  }

  // ---------- Tab1 车辆台账 ----------
  const vehicleColumns: ProColumns<OaVehicle>[] = [
    pageIndexColumn(vehicleActionRef, { width: 60 }),
    { title: t('vehicle.col.plateNo'), dataIndex: 'plate_no', width: 130 },
    { title: t('vehicle.col.vehicleModel'), dataIndex: 'vehicle_model', width: 140, search: false, ellipsis: true },
    { title: t('vehicle.col.seats'), dataIndex: 'seats', width: 80, search: false },
    {
      title: t('vehicle.col.status'),
      dataIndex: 'status',
      width: 100,
      valueType: 'select',
      renderFormItem: () => <Select options={VEHICLE_STATUS_OPTIONS.map((o) => ({ value: o.value, label: t(`vehicle.status.${o.value}`, { defaultValue: o.label }) }))} placeholder={t('vehicle.all')} allowClear />,
      render: (_, r) => {
        const s = VEHICLE_STATUS_MAP[r.status] ?? { text: r.status, color: 'default' }
        return <Tag color={s.color}>{t(`vehicle.status.${r.status}`, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: t('vehicle.col.owner'),
      dataIndex: 'owner_id',
      width: 100,
      search: false,
      render: (_, r) => (r.owner_id ? userMap.get(r.owner_id) ?? `#${r.owner_id}` : '-'),
    },
    { title: t('vehicle.col.remark'), dataIndex: 'remark', width: 180, search: false, ellipsis: true },
    {
      title: t('vehicle.col.actions'),
      valueType: 'option',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="oa:vehicle:edit">
            <Button type="link" size="small" onClick={() => { setEditingVehicleId(record.id); setVehicleOpen(true) }}>{t('vehicle.edit')}</Button>
          </Auth>
          <Auth perm="oa:vehicle:delete">
            <Popconfirm title={t('vehicle.deleteConfirm')} okText={t('vehicle.delete')} okButtonProps={{ danger: true }} cancelText={t('vehicle.cancel')} onConfirm={() => handleDeleteVehicle(record.id)}>
              <Button type="link" size="small" danger>{t('vehicle.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  // ---------- Tab2 用车申请 ----------
  const appColumns: ProColumns<OaVehicleApplication>[] = [
    pageIndexColumn(appActionRef, { width: 60 }),
    { title: t('vehicle.col.applicationNo'), dataIndex: 'application_no', width: 150 },
    { title: t('vehicle.col.title'), dataIndex: 'title', width: 160, ellipsis: true },
    {
      title: t('vehicle.col.vehicle'),
      dataIndex: 'vehicle_id',
      width: 130,
      search: false,
      render: (_, r) => vehicleMap.get(r.vehicle_id)?.plate_no ?? `#${r.vehicle_id}`,
    },
    { title: t('vehicle.col.reason'), dataIndex: 'reason', width: 160, search: false, ellipsis: true },
    { title: t('vehicle.col.startTime'), dataIndex: 'start_time', width: 150, search: false, render: (_, r) => formatDateTime(r.start_time) },
    { title: t('vehicle.col.endTime'), dataIndex: 'end_time', width: 150, search: false, render: (_, r) => formatDateTime(r.end_time) },
    { title: t('vehicle.col.passengers'), dataIndex: 'passengers', width: 90, search: false },
    { title: t('vehicle.col.destination'), dataIndex: 'destination', width: 110, search: false, ellipsis: true },
    {
      title: t('vehicle.col.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      valueType: 'select',
      renderFormItem: () => <Select options={APPROVAL_STATUS_OPTIONS.map((o) => ({ value: o.value, label: t(`vehicle.approvalStatus.${o.value}`, { defaultValue: o.label }) }))} placeholder={t('vehicle.all')} allowClear />,
      render: (_, r) => {
        const s = APPROVAL_STATUS_MAP[r.approval_status] ?? APPROVAL_STATUS_MAP.NONE
        return <Tag color={s.color}>{t(`vehicle.approvalStatus.${r.approval_status}`, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: t('vehicle.col.bizStatus'),
      dataIndex: 'status',
      width: 100,
      search: false,
      render: (_, r) => {
        const s = VEHICLE_APPLICATION_STATUS_MAP[r.status]
        return s ? <Tag color={s.color}>{t(`vehicle.appStatus.${r.status}`, { defaultValue: s.text })}</Tag> : '-'
      },
    },
    {
      title: t('vehicle.col.actions'),
      valueType: 'option',
      width: 220,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {canResubmitApproval(record.approval_status) && (
            <Popconfirm title={t('vehicle.submitConfirm')} okText={t('vehicle.submit')} cancelText={t('vehicle.cancel')} onConfirm={() => handleSubmitApp(record)}>
              <Button type="link" size="small">{t('vehicle.submitApproval')}</Button>
            </Popconfirm>
          )}
          {canResubmitApproval(record.approval_status) && (
            <Auth perm="oa:vehicle:edit">
              <Button type="link" size="small" onClick={() => { setEditingAppId(record.id); setAppOpen(true) }}>{t('vehicle.edit')}</Button>
            </Auth>
          )}
          {record.approval_status === 'APPROVED' && record.status === 1 && (
            <Auth perm="oa:vehicle:return">
              <Popconfirm title={t('vehicle.returnConfirm')} okText={t('vehicle.return')} cancelText={t('vehicle.cancel')} onConfirm={() => handleReturn(record)}>
                <Button type="link" size="small">{t('vehicle.return')}</Button>
              </Popconfirm>
            </Auth>
          )}
          {record.approval_status === 'NONE' && (
            <Auth perm="oa:vehicle:delete">
              <Popconfirm title={t('vehicle.deleteConfirm')} okText={t('vehicle.delete')} okButtonProps={{ danger: true }} cancelText={t('vehicle.cancel')} onConfirm={() => handleDeleteApp(record.id)}>
                <Button type="link" size="small" danger>{t('vehicle.delete')}</Button>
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
        defaultActiveKey="vehicles"
        items={[
          {
            key: 'vehicles',
            label: t('vehicle.tabs.vehicles'),
            children: (
              <ProTable<OaVehicle>
                rowKey="id"
                actionRef={vehicleActionRef}
                columns={vehicleColumns}
                scroll={{ x: 'max-content' }}
                request={async (params) => {
                  const { current, pageSize, ...rest } = params
                  const data = await listVehicles({ page: current || 1, page_size: pageSize || 10, ...rest })
                  return { data: data.list, total: data.total, success: true }
                }}
                toolBarRender={() => [
                  <Auth perm="oa:vehicle:add" key="add">
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingVehicleId(null); setVehicleOpen(true) }}>{t('vehicle.addVehicle')}</Button>
                  </Auth>,
                ]}
                headerTitle={t('vehicle.tabs.vehicles')}
              />
            ),
          },
          {
            key: 'applications',
            label: t('vehicle.tabs.applications'),
            children: (
              <ProTable<OaVehicleApplication>
                rowKey="id"
                actionRef={appActionRef}
                columns={appColumns}
                scroll={{ x: 'max-content' }}
                request={async (params) => {
                  const { current, pageSize, ...rest } = params
                  const data = await listVehicleApplications({ page: current || 1, page_size: pageSize || 10, ...rest })
                  return { data: data.list, total: data.total, success: true }
                }}
                toolBarRender={() => [
                  <Auth perm="oa:vehicle:add" key="add">
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingAppId(null); setAppOpen(true) }}>{t('vehicle.newApplication')}</Button>
                  </Auth>,
                ]}
                headerTitle={
                  <Space align="center">
                    <span>{t('vehicle.tabs.applications')}</span>
                    <ApprovalFlowSetup formType="VEHICLE" label={t('vehicle.approvalLabel')} />
                  </Space>
                }
              />
            ),
          },
        ]}
      />
      <VehicleEditModal open={vehicleOpen} editingId={editingVehicleId} onOpenChange={setVehicleOpen} onSuccess={async () => { await loadMaps(); vehicleActionRef.current?.reload() }} />
      <VehicleApplicationEditModal open={appOpen} editingId={editingAppId} onOpenChange={setAppOpen} onSuccess={() => appActionRef.current?.reload()} />
    </>
  )
}
