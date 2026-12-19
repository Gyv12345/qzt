import { dateTimeRender } from '../../../utils/datetime'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Progress, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormDependency,
  ProFormRadio,
  ProFormSelect,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { listDepartments } from '../../../services/hrm'
import { createAssetStocktake, listAssetStocktakes } from '../../../services/psi'
import {
  ASSET_CATEGORY,
  ASSET_STOCKTAKE_SCOPES,
  ASSET_STOCKTAKE_STATUS,
  type PsiAssetStocktake,
} from '../../../types/psi'
import { pageIndexColumn } from '../../../components/IndexTag'
import AssetStocktakeDetailDrawer from './StocktakeDetailDrawer'

/** 资产盘点(P33):盘点单列表 + 新建(全部/按分类/按部门) + 详情(填报结果/完成盘点) */
export default function AssetStocktakePage() {
  const { t } = useTranslation('psi')
  /** 资产分类(值为存量中文数据,仅显示名翻译) */
  const categoryKey: Record<string, string> = { 电脑: 'computer', 设备: 'equipment', 家具: 'furniture', 车辆: 'vehicle', 其他: 'other' }
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [drawerId, setDrawerId] = useState<number | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  /** 部门下拉(id->名称),范围展示与选择共用 */
  const [depts, setDepts] = useState<{ label: string; value: number }[]>([])

  useEffect(() => {
    listDepartments().then((list) => {
      // /hrm/departments 实际返回 {list:[...]}(信封 data.list),兼容裸数组旧形状
      const rows = Array.isArray(list) ? list : (list as unknown as { list?: typeof list }).list || []
      setDepts(rows.map((d) => ({ label: d.name, value: d.id })))
    })
  }, [])

  const deptName = (v?: string | null) => depts.find((d) => d.value === Number(v))?.label

  const scopeText = (r: PsiAssetStocktake) => {
    const base = t(`assetStocktake.scope.${r.scope_type}`, { defaultValue: ASSET_STOCKTAKE_SCOPES[r.scope_type] || r.scope_type })
    if (r.scope_type === 'all') return base
    if (r.scope_type === 'category') return `${base}·${r.scope_value}`
    return `${base}·${deptName(r.scope_value) ?? r.scope_value}`
  }

  const handleCreate = async (values: {
    scope_type: 'all' | 'category' | 'dept'
    scope_value?: string | number
    remark?: string
  }) => {
    await createAssetStocktake({
      scope_type: values.scope_type,
      scope_value: values.scope_type === 'all' ? undefined : values.scope_value,
      remark: values.remark || undefined,
    })
    message.success(t('assetStocktake.created'))
    actionRef.current?.reload()
    return true
  }

  const openDetail = (record: PsiAssetStocktake) => {
    setDrawerId(record.id)
    setDrawerOpen(true)
  }

  const columns: ProColumns<PsiAssetStocktake>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('assetStocktake.col.stocktakeNo'), dataIndex: 'stocktake_no', width: 180, search: false },
    {
      title: t('assetStocktake.col.scope'),
      dataIndex: 'scope_type',
      width: 160,
      search: false,
      render: (_, r) => scopeText(r),
    },
    {
      title: t('assetStocktake.col.progress'),
      dataIndex: 'checked_count',
      width: 180,
      search: false,
      render: (_, r) => {
        const total = Number(r.total_count) || 0
        const checked = Number(r.checked_count) || 0
        const percent = total > 0 ? Math.round((checked / total) * 100) : 0
        return <Progress percent={percent} size="small" format={() => `${checked}/${total}`} />
      },
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 90,
      valueType: 'select',
      fieldProps: {
        allowClear: true,
        placeholder: t('common.statusPlaceholder'),
        options: Object.entries(ASSET_STOCKTAKE_STATUS).map(([v, s]) => ({ label: t(s.textKey, { defaultValue: s.text }), value: Number(v) })),
      },
      render: (_, r) => {
        const s = ASSET_STOCKTAKE_STATUS[r.status]
        return s ? <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> : r.status
      },
    },
    { title: t('assetStocktake.col.stocktakeAt'), dataIndex: 'stocktake_at', valueType: 'dateTime', render: dateTimeRender, width: 160, search: false },
    { title: t('assetStocktake.col.finishedAt'), dataIndex: 'finished_at', valueType: 'dateTime', render: dateTimeRender, width: 160, search: false },
    { title: t('common.remark'), dataIndex: 'remark', width: 160, search: false, ellipsis: true },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 90,
      fixed: 'right',
      render: (_, r) => (
        <Button type="link" size="small" onClick={() => openDetail(r)}>
          {t('common.detail')}
        </Button>
      ),
    },
  ]

  return (
    <>
      <ProTable<PsiAssetStocktake>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listAssetStocktakes({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="psi:asset-stocktake:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
              {t('assetStocktake.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('assetStocktake.listTitle')}
      />

      <ModalForm<{
        scope_type: 'all' | 'category' | 'dept'
        scope_value?: string | number
        remark?: string
      }>
        title={t('assetStocktake.addModalTitle')}
        open={createOpen}
        onOpenChange={setCreateOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleCreate}
        width={520}
        grid
        initialValues={{ scope_type: 'all' }}
      >
        <ProFormRadio.Group
          name="scope_type"
          label={t('assetStocktake.scopeLabel')}
          rules={[{ required: true, message: t('assetStocktake.selectScope') }]}
          options={Object.entries(ASSET_STOCKTAKE_SCOPES).map(([v, text]) => ({ label: t(`assetStocktake.scope.${v}`, { defaultValue: text }), value: v }))}
          colProps={{ span: 24 }}
        />
        <ProFormDependency name={['scope_type']}>
          {({ scope_type }) =>
            scope_type === 'category' ? (
              <ProFormSelect
                name="scope_value"
                label={t('assetStocktake.categoryLabel')}
                rules={[{ required: true, message: t('assetStocktake.selectCategory') }]}
                options={Object.keys(ASSET_CATEGORY).map((c) => ({ label: t(`asset.category.${categoryKey[c] ?? 'other'}`, { defaultValue: c }), value: c }))}
                colProps={{ span: 24 }}
              />
            ) : scope_type === 'dept' ? (
              <ProFormSelect
                name="scope_value"
                label={t('assetStocktake.deptLabel')}
                rules={[{ required: true, message: t('assetStocktake.selectDept') }]}
                options={depts}
                fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
                colProps={{ span: 24 }}
              />
            ) : (
              <ProForm.Item noStyle />
            )
          }
        </ProFormDependency>
        <ProFormTextArea name="remark" label={t('common.remark')} fieldProps={{ rows: 3 }} colProps={{ span: 24 }} />
      </ModalForm>

      <AssetStocktakeDetailDrawer
        open={drawerOpen}
        stocktakeId={drawerId}
        deptName={deptName}
        onClose={() => setDrawerOpen(false)}
        onChanged={() => actionRef.current?.reload()}
      />
    </>
  )
}
