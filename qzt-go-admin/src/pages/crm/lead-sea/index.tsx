import { useEffect, useRef, useState } from 'react'
import { App, Button, Select } from 'antd'
import { useTranslation } from 'react-i18next'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import { listLeadPools, listLeads, pickLead, type LeadQuery } from '../../../services/lead'
import type { CrmLead, CrmLeadPool } from '../../../types/lead'
import { useUserStore } from '../../../stores/users'

/**
 * 线索公海:列出公海中的线索(in_pool=public),支持按线索池/名称/级别/来源/行业筛选,可领取到自己名下。
 * 线索池配置(建池/规则/容量)在「CRM 配置 → 线索池」。
 */
export default function LeadSeaPage() {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const nickname = useUserStore((s) => s.nickname)
  const [pools, setPools] = useState<CrmLeadPool[]>([])

  useEffect(() => {
    listLeadPools()
      .then(setPools)
      .catch(() => {})
  }, [])

  const handlePick = async (id: number) => {
    await pickLead(id)
    message.success(t('leadSea.picked'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<CrmLead>[] = [
    // ---- 搜索列(表格内不展示) ----
    {
      title: t('leadSea.poolFilter'),
      dataIndex: 'pool_id',
      hideInTable: true,
      renderFormItem: () => (
        <Select
          showSearch
          optionFilterProp="label"
          allowClear
          placeholder={t('leadSea.allPools')}
          options={pools.map((p) => ({ label: p.name, value: p.id }))}
        />
      ),
    },
    { title: t('shared.leadName'), dataIndex: 'keyword', hideInTable: true },
    {
      title: t('shared.level'),
      dataIndex: 'level',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="LEAD_LEVEL" />,
    },
    {
      title: t('shared.source'),
      dataIndex: 'source',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="LEAD_SOURCE" />,
    },
    {
      title: t('shared.industry'),
      dataIndex: 'industry',
      hideInTable: true,
      renderFormItem: () => <DictSelect code="INDUSTRY" />,
    },
    // ---- 展示列(不参与搜索) ----
    { title: t('shared.leadName'), dataIndex: 'name', width: 200, search: false },
    { title: t('shared.contact'), dataIndex: 'contact_name', width: 110, search: false },
    { title: t('shared.phone'), dataIndex: 'phone', width: 130, search: false },
    {
      title: t('shared.level'),
      dataIndex: 'level',
      width: 90,
      search: false,
      render: (_, r) => <DictTag code="LEAD_LEVEL" value={r.level} />,
    },
    {
      title: t('shared.source'),
      dataIndex: 'source',
      width: 100,
      search: false,
      render: (_, r) => <DictTag code="LEAD_SOURCE" value={r.source} />,
    },
    {
      title: t('shared.industry'),
      dataIndex: 'industry',
      width: 110,
      search: false,
      render: (_, r) => <DictTag code="INDUSTRY" value={r.industry} />,
    },
    {
      title: t('shared.prevOwner'),
      dataIndex: 'owner_id',
      width: 110,
      search: false,
      render: (_, r) => (r.owner_id ? nickname(r.owner_id) : '-'),
    },
    {
      title: t('shared.actions'),
      valueType: 'option',
      width: 100,
      render: (_, r) => (
        <Auth perm="crm:lead:pick">
          <Button type="link" size="small" onClick={() => handlePick(r.id)}>
            {t('shared.pick')}
          </Button>
        </Auth>
      ),
    },
  ]

  return (
    <ProTable<CrmLead>
      rowKey="id"
      actionRef={actionRef}
      columns={columns}
      scroll={{ x: 'max-content' }}
      request={async (params) => {
        const { current, pageSize, ...rest } = params
        const res = await listLeads({
          page: current,
          page_size: pageSize,
          pool_filter: 'PUBLIC',
          ...(rest as LeadQuery),
        })
        return { data: res.list, total: res.total, success: true }
      }}
      pagination={{ defaultPageSize: 10, showSizeChanger: true }}
      headerTitle={t('leadSea.title')}
      options={false}
    />
  )
}
