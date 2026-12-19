import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Descriptions, Drawer, Empty, Spin, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useUserStore } from '../../../stores/users'
import { listAssetDepreciationLogs } from '../../../services/psi'
import { ASSET_STATUS, type PsiAsset, type PsiDepreciationLog } from '../../../types/psi'
import { useMoney } from '../../../utils/format'
import { formatDateTime } from '../../../utils/datetime'

interface DepreciationDrawerProps {
  open: boolean
  asset: PsiAsset | null
  onClose: () => void
}

/** 资产折旧记录抽屉(P33):期间/本期计提/期初累计/期末累计 */
export default function DepreciationDrawer({ open, asset, onClose }: DepreciationDrawerProps) {
  const { t } = useTranslation('psi')
  const nickname = useUserStore((s) => s.nickname)
  const money = useMoney()
  const [logs, setLogs] = useState<PsiDepreciationLog[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !asset) return
    setLoading(true)
    listAssetDepreciationLogs(asset.id)
      .then(setLogs)
      .finally(() => setLoading(false))
  }, [open, asset])

  const columns: ColumnsType<PsiDepreciationLog> = [
    { title: t('asset.depCol.period'), dataIndex: 'period', width: 100, render: (_, r) => <Tag color="blue">{r.period}</Tag> },
    { title: t('asset.depCol.current'), dataIndex: 'amount', width: 120, align: 'right', render: (_, r) => money(r.amount) },
    { title: t('asset.depCol.startAccum'), dataIndex: 'before_depreciation', width: 130, align: 'right', render: (_, r) => money(r.before_depreciation) },
    { title: t('asset.depCol.endAccum'), dataIndex: 'after_depreciation', width: 130, align: 'right', render: (_, r) => money(r.after_depreciation) },
    { title: t('asset.depCol.time'), dataIndex: 'created_at', width: 170, render: (_, r) => formatDateTime(r.created_at) },
  ]

  const statusInfo = asset ? ASSET_STATUS[asset.status] : undefined

  return (
    <Drawer
      width={760}
      open={open}
      onClose={onClose}
      title={asset ? t('asset.depRecordTitle', { no: asset.asset_no, name: asset.name }) : t('asset.depRecord')}
      destroyOnHidden
    >
      {asset && (
        <Descriptions column={2} size="small" bordered style={{ marginBottom: 16 }}>
          <Descriptions.Item label={t('asset.desc.assetNo')}>{asset.asset_no}</Descriptions.Item>
          <Descriptions.Item label={t('asset.desc.assetName')}>{asset.name}</Descriptions.Item>
          <Descriptions.Item label={t('common.status')}>
            {statusInfo ? <Tag color={statusInfo.color}>{t(statusInfo.textKey, { defaultValue: statusInfo.text })}</Tag> : asset.status}
          </Descriptions.Item>
          <Descriptions.Item label={t('asset.desc.owner')}>{nickname(asset.owner_id)}</Descriptions.Item>
          <Descriptions.Item label={t('asset.col.purchasePrice')}>{asset.purchase_price ? money(asset.purchase_price) : '-'}</Descriptions.Item>
          <Descriptions.Item label={t('asset.desc.totalDep')}>{asset.depreciation ? money(asset.depreciation) : '-'}</Descriptions.Item>
          <Descriptions.Item label={t('asset.col.netValue')}>{asset.net_value ? money(asset.net_value) : '-'}</Descriptions.Item>
          <Descriptions.Item label={t('asset.desc.usefulLife')}>{asset.useful_life ? t('asset.usefulLifeMonths', { months: asset.useful_life }) : '-'}</Descriptions.Item>
        </Descriptions>
      )}

      {loading ? (
        <Spin style={{ display: 'block', margin: '40px auto' }} />
      ) : logs.length === 0 ? (
        <Empty description={t('asset.depEmpty')} />
      ) : (
        <Table<PsiDepreciationLog>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={logs}
          pagination={false}
          scroll={{ x: 'max-content' }}
        />
      )}
    </Drawer>
  )
}
