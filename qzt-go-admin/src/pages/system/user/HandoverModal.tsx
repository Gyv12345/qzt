import { App, Alert, Space, Tag } from 'antd'
import { ModalForm, ProForm } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import UserSelect from '../../../components/UserSelect'
import request from '../../../utils/request'
import type { SysUser } from '../../../types'

interface HandoverModalProps {
  /** 交接来源用户;null 时关闭 */
  target: SysUser | null
  onClose: () => void
}

/** 离职交接:把用户名下的客户/线索/商机/合同/跟进/协作/工单、项目/任务、待办审批、云盘文件、资产、仓库全部转移给接收人 */
export default function HandoverModal({ target, onClose }: HandoverModalProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('sysCore')

  return (
    <ModalForm<{ to_user_id: number }>
      title={target ? t('user.handoverModal.title', { name: target.nickname || target.username }) : t('user.handoverModal.titlePlain')}
      open={!!target}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={async (values) => {
        if (!target) return false
        const res = await request.post<unknown, any>('/crm/handover', {
          from_user_id: target.id,
          to_user_id: values.to_user_id,
        })
        const r = res || {}
        message.success(
          t('user.handoverModal.success', {
            customer: r.customer || 0,
            lead: r.lead || 0,
            opportunity: r.opportunity || 0,
            contract: r.contract || 0,
            follow: r.follow_record || 0,
            collaboration: r.collaboration || 0,
            ticket: r.ticket || 0,
            project: r.project || 0,
            task: r.task || 0,
            approval: r.approval_task || 0,
            cloudFile: r.cloud_file || 0,
            asset: r.asset || 0,
            warehouse: r.warehouse || 0,
          }),
        )
        onClose()
        return true
      }}
      width={520}
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('user.handoverModal.alertTitle')}
        description={
          <Space direction="vertical" size={2}>
            <div>
              <Tag color="blue">CRM</Tag>{t('user.handoverModal.crmScope')}
            </div>
            <div>
              <Tag color="green">{t('user.handoverModal.tagProject')}</Tag>{t('user.handoverModal.projectScope')}
            </div>
            <div>
              <Tag color="orange">{t('user.handoverModal.tagApproval')}</Tag>{t('user.handoverModal.approvalScope')}
            </div>
            <div>
              <Tag color="purple">{t('user.handoverModal.tagCloudAsset')}</Tag>{t('user.handoverModal.cloudScope')}
            </div>
            <div style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>
              {t('user.handoverModal.notMoved')}
            </div>
          </Space>
        }
      />
      <ProForm.Item
        name="to_user_id"
        label={t('user.handoverModal.receiver')}
        rules={[{ required: true, message: t('user.handoverModal.receiverRequired') }]}
      >
        <UserSelect placeholder={t('user.handoverModal.receiverPlaceholder')} />
      </ProForm.Item>
    </ModalForm>
  )
}
