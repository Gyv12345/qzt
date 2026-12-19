import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Form, Input, Modal, Radio, Typography } from 'antd'
import UserSelect from '../../components/UserSelect'
import { useAuthStore } from '../../stores/auth'
import { addSignTask } from '../../services/approval'
import type { AddSignMode, ApprovalTask } from '../../types/approval'

// AddSignModal.tsx 审批加签弹窗。
// before=前加签:被加签人先审,通过后回到我;after=后加签:我审完后顺延给被加签人。

interface FormValues {
  user_ids: number[]
  mode: AddSignMode
  comment?: string
}

interface AddSignModalProps {
  open: boolean
  task: ApprovalTask | null
  onClose: () => void
  onSuccess: () => void
}

export default function AddSignModal({ open, task, onClose, onSuccess }: AddSignModalProps) {
  const { t } = useTranslation('approval')
  const { message } = App.useApp()
  const [form] = Form.useForm<FormValues>()

  // 每次打开清空上次填写的值(外部 form 实例在 destroyOnHidden 后仍保留旧值)
  useEffect(() => {
    if (open) form.resetFields()
  }, [open, form])

  const handleOk = async () => {
    if (!task) return
    const values = await form.validateFields()
    await addSignTask({
      task_id: task.id,
      user_ids: values.user_ids,
      mode: values.mode,
    })
    message.success(t('instance.addSign.success'))
    onSuccess()
  }

  return (
    <Modal
      title={t('instance.addSign.title')}
      open={open}
      onOk={handleOk}
      onCancel={onClose}
      destroyOnHidden
      width={480}
      okText={t('instance.addSign.okText')}
      cancelText={t('shared.actions.cancel')}
    >
      <Form<FormValues> form={form} layout="vertical" initialValues={{ mode: 'before' }}>
        <Form.Item name="mode" label={t('instance.addSign.modeLabel')} rules={[{ required: true }]}>
          <Radio.Group>
            <Radio value="before">{t('instance.addSign.modeBefore')}</Radio>
            <Radio value="after">{t('instance.addSign.modeAfter')}</Radio>
          </Radio.Group>
        </Form.Item>
        <Form.Item
          name="user_ids"
          label={t('instance.addSign.userLabel')}
          rules={[
            { required: true, message: t('instance.addSign.userRequired') },
            {
              validator: (_, value?: number[]) => {
                const myId = useAuthStore.getState().profile?.id
                if (value && myId !== undefined && value.includes(myId)) {
                  return Promise.reject(new Error(t('instance.addSign.selfForbidden')))
                }
                return Promise.resolve()
              },
            },
          ]}
        >
          <UserSelect mode="multiple" placeholder={t('instance.addSign.userPlaceholder')} />
        </Form.Item>
        <Form.Item name="comment" label={t('instance.addSign.commentLabel')}>
          <Input.TextArea rows={3} placeholder={t('instance.addSign.commentPlaceholder')} />
        </Form.Item>
      </Form>
      <Typography.Text type="secondary">
        {t('instance.addSign.footer')}
      </Typography.Text>
    </Modal>
  )
}
