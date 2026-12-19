import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Descriptions, Popconfirm, Tag, Tooltip } from 'antd'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import {
  ModalForm,
  ProFormDependency,
  ProFormDigit,
  ProFormRadio,
  ProFormSelect,
  ProFormSwitch,
  ProFormText,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { pageIndexColumn } from '../../../components/IndexTag'
import {
  activateStorageConfig,
  createStorageConfig,
  deleteStorageConfig,
  getBucketInfo,
  listStorageConfigs,
  testStorageConfig,
  updateStorageConfig,
} from '../../../services/system'
import type { BucketInfo, StorageConfig, StorageConfigPayload, StorageDriver } from '../../../types/storage'

/** 驱动展示颜色(文案走 storage.driver.* 词条) */
const DRIVER_META: Record<StorageDriver, { color: string }> = {
  local: { color: 'blue' },
  oss: { color: 'orange' },
  s3: { color: 'purple' },
}

const DRIVER_OPTIONS: { labelKey: string; value: StorageDriver }[] = [
  { labelKey: 'storage.driverOption.local', value: 'local' },
  { labelKey: 'storage.driverOption.oss', value: 'oss' },
  { labelKey: 'storage.driverOption.s3', value: 's3' },
]

/** 列表「关键参数」列:按驱动取最能识别该配置的参数 */
const summaryText = (r: StorageConfig) => {
  if (r.driver === 'local') return r.resource_domain || r.local_path || '-'
  if (r.driver === 's3') return [r.s3_bucket_public, r.s3_endpoint].filter(Boolean).join(' @ ') || '-'
  return [r.oss_bucket_name, r.oss_endpoint].filter(Boolean).join(' @ ') || '-'
}

/** 密钥留空或保持 **** 开头 = 不修改(传 undefined 让后端保留原值) */
const normalizeSecret = (v?: string) => {
  const t = (v ?? '').trim()
  return t === '' || t.startsWith('****') ? undefined : t
}

interface StorageFormValues {
  name: string
  driver: StorageDriver
  max_upload_mb: number
  remark?: string
  local_path?: string
  private_path?: string
  resource_domain?: string
  download_prefix?: string
  oss_endpoint?: string
  oss_access_key_id?: string
  oss_access_key_secret?: string
  oss_bucket_name?: string
  oss_custom_domain?: string
  oss_private_bucket_name?: string
  oss_private_custom_domain?: string
  oss_region?: string
  oss_signature_version?: string
  s3_endpoint?: string
  s3_region?: string
  s3_bucket_public?: string
  s3_domain_public?: string
  s3_bucket_private?: string
  s3_domain_private?: string
  s3_access_key?: string
  s3_secret_key?: string
  s3_path_style?: boolean
}

/** Tab1 存储配置:多套存储统一管理,同一时刻仅一条生效 */
export default function ConfigTab() {
  const { t } = useTranslation('sysPlatform')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [list, setList] = useState<StorageConfig[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<StorageConfig | null>(null)
  // Bucket 概览(当前生效存储):加载失败不阻断页面,卡内显示原因(如 S3 驱动不支持)
  const [bucket, setBucket] = useState<BucketInfo | null>(null)
  const [bucketErr, setBucketErr] = useState('')
  const [bucketLoading, setBucketLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      setList(await listStorageConfigs())
    } finally {
      setLoading(false)
    }
  }

  const loadBucket = useCallback(async () => {
    setBucketLoading(true)
    setBucketErr('')
    try {
      setBucket(await getBucketInfo())
    } catch (e) {
      setBucket(null)
      setBucketErr(e instanceof Error ? e.message : t('storage.bucketLoadFailed'))
    } finally {
      setBucketLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    loadBucket()
  }, [loadBucket])

  const handleActivate = async (record: StorageConfig) => {
    try {
      await activateStorageConfig(record.id)
      message.success(t('storage.activateSuccess', { name: record.name }))
      await load()
    } catch {
      /* 失败提示已由请求层统一弹出 */
    }
  }

  const handleTest = async (record: StorageConfig) => {
    try {
      await testStorageConfig(record.id)
      message.success(t('storage.testSuccess', { name: record.name }))
    } catch {
      /* 失败提示已由请求层统一弹出 */
    }
  }

  const handleDelete = async (record: StorageConfig) => {
    try {
      await deleteStorageConfig(record.id)
      message.success(t('storage.deleted'))
      await load()
    } catch {
      /* 生效中配置后端会拒绝,提示已由请求层统一弹出 */
    }
  }

  /** 编辑时密钥字段的 extra 提示(展示已保存脱敏值的尾 4 位) */
  const secretExtra = (masked?: string) => {
    if (!editing || !masked || !masked.startsWith('****')) return undefined
    return t('storage.secretExtra', { tail: masked.slice(-4) })
  }

  const openEdit = (record: StorageConfig) => {
    setEditing(record)
    setModalOpen(true)
  }

  const columns: ProColumns<StorageConfig>[] = [
    pageIndexColumn<StorageConfig>(actionRef, { width: 70 }),
    { title: t('storage.columns.name'), dataIndex: 'name', width: 160, ellipsis: true },
    {
      title: t('storage.columns.driver'),
      dataIndex: 'driver',
      width: 120,
      render: (_, r) => {
        const meta = DRIVER_META[r.driver]
        return <Tag color={meta?.color ?? 'default'}>{DRIVER_META[r.driver] ? t(`storage.driver.${r.driver}`) : r.driver}</Tag>
      },
    },
    {
      title: t('storage.columns.summary'),
      dataIndex: 'summary',
      width: 280,
      ellipsis: true,
      render: (_, r) => summaryText(r),
    },
    {
      title: t('storage.columns.maxUpload'),
      dataIndex: 'max_upload_mb',
      width: 110,
      render: (_, r) => `${r.max_upload_mb ?? '-'} MB`,
    },
    {
      title: t('storage.columns.isActive'),
      dataIndex: 'is_active',
      width: 100,
      render: (_, r) => (r.is_active ? <Tag color="green">{t('storage.columns.active')}</Tag> : <Tag>{t('storage.columns.inactive')}</Tag>),
    },
    {
      title: t('storage.columns.actions'),
      valueType: 'option',
      width: 230,
      fixed: 'right',
      render: (_, record) => {
        const active = !!record.is_active
        return [
          <Button key="edit" type="link" size="small" onClick={() => openEdit(record)}>
            {t('storage.columns.edit')}
          </Button>,
          <Button key="test" type="link" size="small" onClick={() => handleTest(record)}>
            {t('storage.columns.test')}
          </Button>,
          <Popconfirm
            key="activate"
            title={t('storage.columns.activateConfirm')}
            description={t('storage.columns.activateDesc')}
            onConfirm={() => handleActivate(record)}
            disabled={active}
          >
            <Button type="link" size="small" disabled={active}>
              {t('storage.columns.activate')}
            </Button>
          </Popconfirm>,
          <Tooltip key="delete" title={active ? t('storage.columns.deleteDisabled') : undefined}>
            <Popconfirm
              title={t('storage.columns.deleteConfirm')}
              description={t('storage.columns.deleteDesc')}
              onConfirm={() => handleDelete(record)}
              disabled={active}
            >
              <Button type="link" size="small" danger disabled={active}>
                {t('storage.columns.delete')}
              </Button>
            </Popconfirm>
          </Tooltip>,
        ]
      },
    },
  ]

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('storage.alert.title')}
        description={
          <div style={{ fontSize: 13, lineHeight: 1.8 }}>
            {t('storage.alert.description')}
          </div>
        }
      />

      <ProTable<StorageConfig>
        headerTitle={t('storage.table.title')}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        dataSource={list}
        loading={loading}
        search={false}
        pagination={false}
        options={false}
        scroll={{ x: 'max-content' }}
        toolBarRender={() => [
          <Button
            key="create"
            type="primary"
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
          >
            {t('storage.table.create')}
          </Button>,
        ]}
      />

      <ProTable<BucketInfo>
        headerTitle={
          <span>
            {t('storage.bucket.title')}
            <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 400, color: '#999' }}>
              {t('storage.bucket.subtitle')}
            </span>
          </span>
        }
        search={false}
        pagination={false}
        options={false}
        loading={bucketLoading}
        dataSource={bucket ? [bucket] : []}
        style={{ marginTop: 16 }}
        columns={[
          {
            title: t('storage.bucket.detailTitle'),
            dataIndex: 'bucket_name',
            render: (_, b) => {
              if (bucketErr && !b) {
                return <Alert type="warning" showIcon message={t('storage.bucket.unavailable', { reason: bucketErr })} />
              }
              const gb = b.storage_bytes / 1024 ** 3
              const sizeText = gb >= 1 ? `${gb.toFixed(2)} GB` : `${(b.storage_bytes / 1024 ** 2).toFixed(2)} MB`
              return (
                <Descriptions size="small" column={3} style={{ paddingBlock: 4 }}>
                  <Descriptions.Item label={t('storage.bucket.storageType')}>
                    {DRIVER_META[b.driver as StorageDriver] ? t(`storage.driver.${b.driver}`) : b.driver}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.publicBucket')}>{b.bucket_name}</Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.privateBucket')}>
                    {b.private_enabled ? <Tag color="green">{t('storage.bucket.enabled')}</Tag> : <Tag>{t('storage.bucket.notEnabled')}</Tag>}
                  </Descriptions.Item>
                  <Descriptions.Item label="Endpoint">{b.endpoint || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.extranetEndpoint')}>{b.extranet_endpoint || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.intranetEndpoint')}>{b.intranet_endpoint || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.region')}>{b.location || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.createdAt')}>
                    {b.creation_date ? new Date(b.creation_date).toLocaleString() : '-'}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.objectCount')}>{b.object_count.toLocaleString()}</Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.storageUsage')}>
                    {sizeText}
                    {b.stat_date ? <span style={{ color: '#999' }}>{t('storage.bucket.statNote', { date: b.stat_date })}</span> : null}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('storage.bucket.noteLabel')} span={2}>
                    {b.note || '-'}
                  </Descriptions.Item>
                </Descriptions>
              )
            },
          },
        ]}
        toolBarRender={() => [
          <Button key="refresh" onClick={loadBucket} loading={bucketLoading}>
            {t('storage.table.refresh')}
          </Button>,
        ]}
      />

      <ModalForm<StorageFormValues>
        key={editing?.id ?? 'create'}
        title={editing ? t('storage.form.editTitle', { name: editing.name }) : t('storage.form.createTitle')}
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open)
          if (!open) setEditing(null)
        }}
        modalProps={{ destroyOnHidden: true, width: 720, maskClosable: false }}
        grid
        initialValues={{
          name: editing?.name,
          driver: editing?.driver ?? 'local',
          max_upload_mb: editing?.max_upload_mb ?? 20,
          remark: editing?.remark,
          local_path: editing?.local_path,
          private_path: editing?.private_path,
          resource_domain: editing?.resource_domain,
          download_prefix: editing?.download_prefix,
          oss_endpoint: editing?.oss_endpoint,
          oss_access_key_id: editing?.oss_access_key_id ?? '', // 回填脱敏值(****xx),原样回传=保留
          oss_access_key_secret: editing?.oss_access_key_secret ?? '',
          oss_bucket_name: editing?.oss_bucket_name,
          oss_custom_domain: editing?.oss_custom_domain,
          oss_private_bucket_name: editing?.oss_private_bucket_name,
          oss_private_custom_domain: editing?.oss_private_custom_domain,
          oss_region: editing?.oss_region,
          oss_signature_version: editing?.oss_signature_version || 'v1',
          s3_endpoint: editing?.s3_endpoint,
          s3_region: editing?.s3_region,
          s3_bucket_public: editing?.s3_bucket_public,
          s3_domain_public: editing?.s3_domain_public,
          s3_bucket_private: editing?.s3_bucket_private,
          s3_domain_private: editing?.s3_domain_private,
          s3_access_key: '',
          s3_secret_key: '',
          s3_path_style: !!editing?.s3_path_style,
        }}
        onFinish={async (values) => {
          const payload: StorageConfigPayload = {
            name: values.name,
            driver: values.driver,
            max_upload_mb: values.max_upload_mb,
            remark: values.remark,
            local_path: values.local_path,
            private_path: values.private_path,
            resource_domain: values.resource_domain,
            download_prefix: values.download_prefix,
            oss_endpoint: values.oss_endpoint,
            // 密钥留空或保持 **** 开头 = 不修改
            oss_access_key_id: normalizeSecret(values.oss_access_key_id),
            oss_access_key_secret: normalizeSecret(values.oss_access_key_secret),
            oss_bucket_name: values.oss_bucket_name,
            oss_custom_domain: values.oss_custom_domain,
            oss_private_bucket_name: values.oss_private_bucket_name,
            oss_private_custom_domain: values.oss_private_custom_domain,
            oss_region: values.oss_region,
            oss_signature_version: values.oss_signature_version,
            s3_endpoint: values.s3_endpoint,
            s3_region: values.s3_region,
            s3_bucket_public: values.s3_bucket_public,
            s3_domain_public: values.s3_domain_public,
            s3_bucket_private: values.s3_bucket_private,
            s3_domain_private: values.s3_domain_private,
            s3_access_key: normalizeSecret(values.s3_access_key),
            s3_secret_key: normalizeSecret(values.s3_secret_key),
            s3_path_style: values.s3_path_style ? 1 : 0, // 后端 int8, 布尔会 unmarshal 失败
          }
          if (editing) {
            await updateStorageConfig(editing.id, payload)
            message.success(t('storage.form.updated'))
          } else {
            await createStorageConfig(payload)
            message.success(t('storage.form.created'))
          }
          setModalOpen(false)
          await load()
          return true
        }}
      >
        <ProFormText
          name="name"
          label={t('storage.form.name')}
          placeholder={t('storage.form.namePlaceholder')}
          rules={[{ required: true, message: t('storage.form.nameRequired') }]}
          colProps={{ span: 12 }}
        />
        <ProFormDigit
          name="max_upload_mb"
          label={t('storage.form.maxUpload')}
          min={1}
          fieldProps={{ precision: 0 }}
          rules={[{ required: true, message: t('storage.form.maxUploadRequired') }]}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group name="driver" label={t('storage.form.driver')} options={DRIVER_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} colProps={{ span: 24 }} />

        <ProFormDependency name={['driver']}>
          {({ driver }: { driver?: StorageDriver }) => (
            <>
              {driver === 'local' && (
                <>
                  <ProFormText
                    name="local_path"
                    label={t('storage.form.localPath')}
                    placeholder="./storage/public"
                    tooltip={t('storage.form.localPathTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="private_path"
                    label={t('storage.form.privatePath')}
                    placeholder="./storage/private"
                    tooltip={t('storage.form.privatePathTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="resource_domain"
                    label={t('storage.form.resourceDomain')}
                    placeholder="https://cdn.example.com"
                    tooltip={t('storage.form.resourceDomainTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="download_prefix"
                    label={t('storage.form.downloadPrefix')}
                    placeholder="/prod-api/api/file/dl"
                    tooltip={t('storage.form.downloadPrefixTooltip')}
                    colProps={{ span: 12 }}
                  />
                </>
              )}

              {driver === 'oss' && (
                <>
                  <ProFormText
                    name="oss_endpoint"
                    label={t('storage.form.endpointLabel')}
                    placeholder="oss-cn-hangzhou.aliyuncs.com"
                    rules={[{ required: true, message: t('storage.form.endpointRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="oss_bucket_name"
                    label={t('storage.form.publicBucket')}
                    placeholder={t('storage.form.publicBucketPlaceholder')}
                    rules={[{ required: true, message: t('storage.form.publicBucketRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="oss_access_key_id"
                    label={t('storage.form.accessKeyId')}
                    placeholder={editing ? t('storage.form.leaveBlank') : t('storage.form.accessKeyIdPlaceholder')}
                    extra={secretExtra(editing?.oss_access_key_id)}
                    rules={editing ? [] : [{ required: true, message: t('storage.form.accessKeyIdRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText.Password
                    name="oss_access_key_secret"
                    label={t('storage.form.accessKeySecret')}
                    placeholder={editing ? t('storage.form.leaveBlank') : t('storage.form.accessKeySecretPlaceholder')}
                    extra={secretExtra(editing?.oss_access_key_secret)}
                    rules={editing ? [] : [{ required: true, message: t('storage.form.accessKeySecretRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="oss_custom_domain"
                    label={t('storage.form.publicCdn')}
                    placeholder="https://cdn.example.com"
                    tooltip={t('storage.form.publicCdnTooltip')}
                    extra={t('storage.form.publicCdnExtra')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="oss_private_bucket_name"
                    label={t('storage.form.privateBucket')}
                    placeholder={t('storage.form.privateBucketPlaceholder')}
                    tooltip={t('storage.form.privateBucketTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="oss_private_custom_domain"
                    label={t('storage.form.privateDomain')}
                    placeholder={t('storage.form.privateDomainPlaceholder')}
                    tooltip={t('storage.form.privateDomainTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="oss_region"
                    label={t('storage.form.region')}
                    placeholder={t('storage.form.regionPlaceholder')}
                    tooltip={t('storage.form.regionTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormSelect
                    name="oss_signature_version"
                    label={t('storage.form.signatureVersion')}
                    options={[
                      { label: t('storage.form.sigV1'), value: 'v1' },
                      { label: t('storage.form.sigV4'), value: 'v4' },
                    ]}
                    tooltip={t('storage.form.sigTooltip')}
                    colProps={{ span: 12 }}
                  />
                </>
              )}

              {driver === 's3' && (
                <>
                  <ProFormText
                    name="s3_endpoint"
                    label={t('storage.form.endpointLabel')}
                    placeholder="https://s3.example.com 或 https://cos.ap-guangzhou.myqcloud.com"
                    rules={[{ required: true, message: t('storage.form.endpointRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="s3_region"
                    label={t('storage.form.region')}
                    placeholder={t('storage.s3.regionPlaceholder')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="s3_bucket_public"
                    label={t('storage.form.publicBucket')}
                    placeholder={t('storage.form.publicBucketPlaceholder')}
                    rules={[{ required: true, message: t('storage.form.publicBucketRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="s3_domain_public"
                    label={t('storage.form.publicCdn')}
                    placeholder="https://cdn.example.com"
                    tooltip={t('storage.s3.domainPublicTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="s3_access_key"
                    label={t('storage.form.accessKey')}
                    placeholder={editing ? t('storage.form.leaveBlank') : t('storage.s3.accessKeyPlaceholder')}
                    extra={secretExtra(editing?.s3_access_key)}
                    rules={editing ? [] : [{ required: true, message: t('storage.s3.accessKeyRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText.Password
                    name="s3_secret_key"
                    label={t('storage.form.secretKey')}
                    placeholder={editing ? t('storage.form.leaveBlank') : t('storage.s3.secretKeyPlaceholder')}
                    extra={secretExtra(editing?.s3_secret_key)}
                    rules={editing ? [] : [{ required: true, message: t('storage.s3.secretKeyRequired') }]}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="s3_bucket_private"
                    label={t('storage.form.privateBucket')}
                    placeholder={t('storage.form.privateBucketPlaceholder')}
                    tooltip={t('storage.form.privateBucketTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormText
                    name="s3_domain_private"
                    label={t('storage.form.privateDomain')}
                    placeholder={t('storage.form.privateDomainPlaceholder')}
                    tooltip={t('storage.s3.privateDomainTooltip')}
                    colProps={{ span: 12 }}
                  />
                  <ProFormSwitch
                    name="s3_path_style"
                    label={t('storage.s3.pathStyle')}
                    tooltip={t('storage.s3.pathStyleTooltip')}
                    colProps={{ span: 12 }}
                  />
                </>
              )}
            </>
          )}
        </ProFormDependency>

        <ProFormTextArea name="remark" label={t('storage.form.remark')} placeholder={t('storage.form.remarkPlaceholder')} colProps={{ span: 24 }} />
      </ModalForm>
    </div>
  )
}
