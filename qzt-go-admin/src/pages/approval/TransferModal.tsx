import { useTranslation } from 'react-i18next'
import { App, Form, Input, Modal, Radio, Typography } from 'antd'
import UserSelect from '../../components/UserSelect'
import { transferTask } from '../../services/approval'
import type { ApprovalTask, TransferMode } from '../../types/approval'

// TransferModal.tsx 审批转办/委托弹窗。
// TRANSFER=任务让渡出队(责任转移);DELEGATE=受托代审(责任仍在委托人,审计记录标注代审)。

interface TransferModalProps {
  open: boolean
  task: ApprovalTask | null
  onClose: () => void
  onSuccess: () => void
}

export default function TransferModal({ open, task, onClose, onSuccess }: TransferModalProps) {
  const { t } = useTranslation('approval')
  const { message } = App.useApp()
  const [form] = Form.useForm<{ target_user_id: number; mode: TransferMode; comment?: string }>()

  const handleOk = async () => {
    if (!task) return
    const values = await form.validateFields()
    await transferTask({
      task_id: task.id,
      target_user_id: values.target_user_id,
      mode: values.mode,
      comment: values.comment?.trim() || undefined,
    })
    message.success(values.mode === 'DELEGATE' ? t('instance.transfer.delegated') : t('instance.transfer.transferred'))
    onSuccess()
  }

  return (
    <Modal
      title={t('instance.transfer.title')}
      open={open}
      onOk={handleOk}
      onCancel={onClose}
      destroyOnHidden
      width={480}
      okText={t('instance.transfer.okText')}
      cancelText={t('shared.actions.cancel')}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ mode: 'TRANSFER' }}
      >
        <Form.Item
          name="mode"
          label={t('instance.transfer.modeLabel')}
          rules={[{ required: true, message: t('instance.transfer.modeRequired') }]}
        >
          <Radio.Group>
            <Radio value="TRANSFER">{t('instance.transfer.modeTransfer')}</Radio>
            <Radio value="DELEGATE">{t('instance.transfer.modeDelegate')}</Radio>
          </Radio.Group>
        </Form.Item>
        <Form.Item
          name="target_user_id"
          label={t('instance.transfer.targetLabel')}
          rules={[{ required: true, message: t('instance.transfer.targetRequired') }]}
        >
          <UserSelect placeholder={t('instance.transfer.targetPlaceholder')} />
        </Form.Item>
        <Form.Item name="comment" label={t('instance.transfer.commentLabel')}>
          <Input.TextArea rows={3} placeholder={t('instance.transfer.commentPlaceholder')} />
        </Form.Item>
      </Form>
      <Typography.Text type="secondary">
        {t('instance.transfer.footer')}
      </Typography.Text>
    </Modal>
  )
}
