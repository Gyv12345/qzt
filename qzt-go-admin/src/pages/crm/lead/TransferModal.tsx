import { App } from 'antd'
import { useTranslation } from 'react-i18next'
import { ModalForm, ProForm } from '@ant-design/pro-components'
import UserSelect from '../../../components/UserSelect'
import { transferLead } from '../../../services/lead'
import type { CrmLead } from '../../../types/lead'

interface TransferModalProps {
  /** 目标线索(非空即打开),关闭时置 null */
  target: CrmLead | null
  onClose: () => void
  onSuccess: () => void
}

/** 转移线索弹窗:选择新负责人 */
export default function TransferModal({ target, onClose, onSuccess }: TransferModalProps) {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()

  return (
    <ModalForm<{ to_user_id: number }>
      title={target ? t('lead.transfer.titleWithName', { name: target.name }) : t('lead.transfer.title')}
      open={!!target}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={async (values) => {
        if (!target) return false
        await transferLead(target.id, values.to_user_id)
        message.success(t('lead.transfer.success'))
        onSuccess()
        return true
      }}
      width={420}
    >
      <ProForm.Item
        name="to_user_id"
        label={t('lead.transfer.newOwner')}
        rules={[{ required: true, message: t('lead.transfer.newOwnerRequired') }]}
      >
        <UserSelect placeholder={t('lead.transfer.newOwnerPlaceholder')} />
      </ProForm.Item>
    </ModalForm>
  )
}
