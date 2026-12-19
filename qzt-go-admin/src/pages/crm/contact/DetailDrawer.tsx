import { Button, Descriptions, Drawer, Tabs, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import AttachmentsPanel from '../../../components/AttachmentsPanel'
import type { CrmContactListItem } from '../../../services/crm'

interface DetailDrawerProps {
  contact: CrmContactListItem | null
  open: boolean
  onClose: () => void
}

/** 联系人详情抽屉:基本信息 / 附件 */
export default function DetailDrawer({ contact, open, onClose }: DetailDrawerProps) {
  const { t } = useTranslation('crmCustomer')
  return (
    <>
      <Drawer
        title={contact ? t('contact.detail.titleWithName', { name: contact.name }) : t('contact.detail.title')}
        width={640}
        open={open}
        onClose={onClose}
        destroyOnHidden
      >
      {contact && (
        <Tabs
          items={[
            {
              key: 'info',
              label: t('contact.detail.tabInfo'),
              children: (
                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label={t('contact.detail.name')}>{contact.name}</Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.no')}>
                    {contact.contact_no || '-'}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.customer')} span={2}>
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0 }}
                      onClick={() =>
                        window.open(`/crm/customer?customer_id=${contact.customer_id}`, '_blank')
                      }
                    >
                      {contact.customer_name || `#${contact.customer_id}`}
                    </Button>
                  </Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.position')}>{contact.position || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.department')}>{contact.department || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.phone')}>{contact.phone || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.email')}>{contact.email || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.keyDecisionMaker')}>
                    {contact.is_key_decision_maker === 1 ? <Tag color="gold">{t('common.yes')}</Tag> : t('common.no')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('common.status')}>
                    {contact.status === 1 ? (
                      <Tag color="success">{t('common.normal')}</Tag>
                    ) : (
                      <Tag>{t('common.disabled')}</Tag>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.remark')} span={2}>
                    {contact.remark || '-'}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('contact.detail.createdAt')} span={2}>
                    {contact.created_at}
                  </Descriptions.Item>
                </Descriptions>
              ),
            },
            {
              key: 'attachments',
              label: t('contact.detail.tabAttachments'),
              children: (
                <AttachmentsPanel
                  bizType="CONTACT"
                  resourceId={contact.id}
                  uploadPerm="crm:contact:edit"
                  deletePerm="crm:contact:edit"
                />
              ),
            },
          ]}
        />
      )}
      </Drawer>
    </>
  )
}
