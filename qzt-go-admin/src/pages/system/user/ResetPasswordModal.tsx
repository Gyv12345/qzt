import { App, Alert } from 'antd'
import { ModalForm, ProFormText } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { resetUserPassword } from '../../../services/system'
import type { SysUser } from '../../../types'

interface ResetPasswordModalProps {
  target: SysUser | null
  onClose: () => void
}

/** 管理员重置用户密码(无需旧密码;重置后该用户所有登录会话失效,登录失败锁定一并解除) */
export default function ResetPasswordModal({ target, onClose }: ResetPasswordModalProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('sysCore')

  const handleSubmit = async (values: { password: string }) => {
    if (!target) return false
    await resetUserPassword(target.id, values)
    message.success(t('user.resetPwdModal.success', { name: target.nickname || target.username }))
    onClose()
    return true
  }

  return (
    <ModalForm<{ password: string }>
      title={t('user.resetPwdModal.title', { name: target?.nickname || target?.username || '' })}
      open={!!target}
      onFinish={handleSubmit}
      modalProps={{ destroyOnHidden: true, maskClosable: false, onCancel: onClose }}
      width={440}
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('user.resetPwdModal.alert')}
      />
      <ProFormText.Password
        name="password"
        label={t('user.resetPwdModal.newPassword')}
        rules={[
          { required: true, message: t('user.resetPwdModal.required') },
          { min: 6, message: t('user.resetPwdModal.min') },
          { max: 72, message: t('user.resetPwdModal.max') },
        ]}
        placeholder={t('user.resetPwdModal.placeholder')}
      />
    </ModalForm>
  )
}
