import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { deleteAsset, listAssets, runAssetDepreciation } from '../../../services/psi'
import { ASSET_STATUS, type PsiAsset } from '../../../types/psi'
import AssetEditModal from './EditModal'
import DepreciationDrawer from './DepreciationDrawer'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useMoney } from '../../../utils/format'

export default function AssetPage() {
  const { t } = useTranslation('psi')
  const { message } = App.useApp()
  const money = useMoney()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  // 折旧记录抽屉(P33)
  const [depOpen, setDepOpen] = useState(false)
  const [depAsset, setDepAsset] = useState<PsiAsset | null>(null)
  const [depreciating, setDepreciating] = useState(false)

  const handleDelete = async (id: number) => {
    await deleteAsset(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  /** 手动计提折旧(直线法,按当前月;重复执行幂等跳过) */
  const handleDepreciate = async () => {
    setDepreciating(true)
    try {
      const res = await runAssetDepreciation()
      message.success(t('asset.depreciateDone', { count: res.count, amount: money(res.total_amount) }))
      actionRef.current?.reload()
    } finally {
      setDepreciating(false)
    }
  }

  const columns: ProColumns<PsiAsset>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('asset.col.assetNo'), dataIndex: 'asset_no', width: 140 },
    { title: t('common.name'), dataIndex: 'name', width: 160, ellipsis: true },
    { title: t('asset.col.category'), dataIndex: 'category', width: 80 },
    { title: t('common.spec'), dataIndex: 'spec', width: 120, ellipsis: true, search: false },
    { title: t('asset.col.sn'), dataIndex: 'serial_no', width: 120, ellipsis: true, search: false },
    { title: t('asset.col.purchasePrice'), dataIndex: 'purchase_price', width: 90, search: false, render: (_, r) => r.purchase_price ? money(r.purchase_price) : '-' },
    { title: t('asset.col.netValue'), dataIndex: 'net_value', width: 90, search: false, render: (_, r) => r.net_value ? money(r.net_value) : '-' },
    {
      title: t('common.status'), dataIndex: 'status', width: 90,
      valueType: 'select',
      valueEnum: Object.fromEntries(Object.entries(ASSET_STATUS).map(([k, v]) => [k, { text: t(v.textKey, { defaultValue: v.text }) }])),
      render: (_, r) => { const s = ASSET_STATUS[r.status] || ASSET_STATUS[1]; return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> },
    },
    { title: t('asset.col.location'), dataIndex: 'location', width: 120, ellipsis: true, search: false },
    {
      title: t('common.actions'), valueType: 'option', width: 190, fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="psi:asset:edit">
            <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('common.edit')}</Button>
          </Auth>
          <Auth perm="psi:asset:list">
            <Button type="link" size="small" onClick={() => { setDepAsset(record); setDepOpen(true) }}>{t('asset.depRecord')}</Button>
          </Auth>
          <Auth perm="psi:asset:delete">
            <Popconfirm title={t('asset.deleteConfirm')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>{t('common.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<PsiAsset>
        rowKey="id" actionRef={actionRef} columns={columns} scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listAssets({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="psi:asset:depreciate" key="depreciate">
            <Popconfirm
              title={t('asset.depreciate')}
              description={t('asset.depreciateDesc')}
              okText={t('asset.depreciateOk')}
              cancelText={t('common.cancel')}
              onConfirm={() => handleDepreciate()}
            >
              <Button loading={depreciating}>{t('asset.depreciate')}</Button>
            </Popconfirm>
          </Auth>,
          <Auth perm="psi:asset:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('asset.add')}</Button>
          </Auth>,
        ]}
        headerTitle={t('asset.listTitle')}
      />
      <AssetEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
      <DepreciationDrawer open={depOpen} asset={depAsset} onClose={() => setDepOpen(false)} />
    </>
  )
}
