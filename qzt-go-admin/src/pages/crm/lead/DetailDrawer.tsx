import { useEffect, useState } from 'react'
import { Button, Descriptions, Drawer, Space, Tabs, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import AttachmentsPanel from '../../../components/AttachmentsPanel'
import Auth from '../../../components/Auth'
import { DictTag } from '../../../components/DictSelect'
import FollowPanel from '../customer/FollowPanel'
import { fieldName } from '../../../components/CustomFields'
import { getLead } from '../../../services/lead'
import { listCustomFields } from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import type { CrmCustomField } from '../../../types/crm'
import type { CrmLead } from '../../../types/lead'

interface DetailDrawerProps {
  /** 当前线索(非空即展示),null 表示关闭 */
  lead: CrmLead | null
  onClose: () => void
  /** 点击「编辑」按钮:打开编辑弹窗并关闭抽屉 */
  onEdit: (lead: CrmLead) => void
}

/** 线索详情抽屉:基本信息(含自定义字段)/ 跟进记录 / 附件 */
export default function LeadDetailDrawer({ lead, onClose, onEdit }: DetailDrawerProps) {
  const { t } = useTranslation('crmLead')
  const nickname = useUserStore((s) => s.nickname)
  // 自定义字段定义与值(field_id -> value)
  const [customFields, setCustomFields] = useState<CrmCustomField[]>([])
  const [detailFields, setDetailFields] = useState<Record<string, string>>({})

  const ensureCustomFields = async () => {
    if (customFields.length) return customFields
    const defs = await listCustomFields('LEAD')
    setCustomFields(defs)
    return defs
  }

  // 详情抽屉打开时加载自定义字段值
  useEffect(() => {
    if (!lead) {
      setDetailFields({})
      return
    }
    ensureCustomFields()
    getLead(lead.id)
      .then((d) => setDetailFields(d.fields ?? {}))
      .catch(() => setDetailFields({}))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead])

  const detailTarget = lead

  return (
    <Drawer
      title={t('lead.detail.title')}
      open={!!detailTarget}
      onClose={onClose}
      width={560}
      extra={
        detailTarget && (
          <Space>
            <Auth perm="crm:lead:edit">
              <Button type="primary" size="small" onClick={() => onEdit(detailTarget)}>
                {t('shared.edit')}
              </Button>
            </Auth>
          </Space>
        )
      }
    >
      {detailTarget && (
        <Tabs
          items={[
            {
              key: 'info',
              label: t('lead.detail.basicInfo'),
              children: (
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label={t('shared.leadNo')}>{detailTarget.lead_no || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('shared.status')}>
                    {(() => {
                      const m: Record<number, { text: string; color: string }> = {
                        1: { text: t('lead.status.new'), color: 'blue' },
                        2: { text: t('lead.status.following'), color: 'orange' },
                        3: { text: t('lead.status.converted'), color: 'green' },
                        4: { text: t('lead.status.invalid'), color: 'default' },
                      }
                      const s = m[detailTarget.status]
                      return s ? <Tag color={s.color}>{s.text}</Tag> : '-'
                    })()}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('shared.leadName')} span={2}>
                    <Space size={4}>
                      {detailTarget.name}
                      {detailTarget.in_pool === 1 && <Tag color="orange">{t('shared.pool')}</Tag>}
                    </Space>
                  </Descriptions.Item>
                  <Descriptions.Item label={t('shared.contact')}>{detailTarget.contact_name || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('shared.phone')}>{detailTarget.phone || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('shared.email')} span={2}>{detailTarget.email || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('shared.company')} span={2}>{detailTarget.company || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('shared.level')}>
                    <DictTag code="LEAD_LEVEL" value={detailTarget.level} />
                  </Descriptions.Item>
                  <Descriptions.Item label={t('shared.source')}>
                    <DictTag code="LEAD_SOURCE" value={detailTarget.source} />
                  </Descriptions.Item>
                  <Descriptions.Item label={t('shared.industry')}>
                    <DictTag code="INDUSTRY" value={detailTarget.industry} />
                  </Descriptions.Item>
                  <Descriptions.Item label={t('shared.owner')}>
                    {detailTarget.in_pool === 1 ? t('shared.pool') : nickname(detailTarget.owner_id)}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('lead.detail.belongTo')}>
                    {detailTarget.in_pool === 1 ? t('lead.detail.publicPool') : t('lead.detail.privatePool')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('lead.detail.convertedCustomer')}>
                    {detailTarget.converted_customer_id ? `#${detailTarget.converted_customer_id}` : '-'}
                  </Descriptions.Item>
                  {detailTarget.follow_time && (
                    <Descriptions.Item label={t('lead.detail.lastFollow')} span={2}>
                      {detailTarget.follow_time}
                    </Descriptions.Item>
                  )}
                  {detailTarget.converted_at && (
                    <Descriptions.Item label={t('lead.detail.convertedAt')} span={2}>
                      {detailTarget.converted_at}
                    </Descriptions.Item>
                  )}
                  <Descriptions.Item label={t('shared.createdAt')} span={2}>
                    {detailTarget.created_at}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('shared.updatedAt')} span={2}>
                    {detailTarget.updated_at}
                  </Descriptions.Item>
                  {customFields.map((f) => (
                    <Descriptions.Item label={fieldName(f)} key={f.id}>
                      {detailFields[f.id] || '-'}
                    </Descriptions.Item>
                  ))}
                </Descriptions>
              ),
            },
            {
              key: 'follow',
              label: t('lead.detail.followUps'),
              children: <FollowPanel leadId={detailTarget.id} />,
            },
            {
              key: 'attachments',
              label: t('lead.detail.attachments'),
              children: (
                <AttachmentsPanel
                  bizType="LEAD"
                  resourceId={detailTarget.id}
                  uploadPerm="crm:lead:edit"
                  deletePerm="crm:lead:edit"
                />
              ),
            },
          ]}
        />
      )}
    </Drawer>
  )
}
