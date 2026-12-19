import { useEffect, useMemo, useRef, useState } from 'react'
import { App, Alert, Button, Card, Checkbox, Input, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import request from '../../../utils/request'
import { useAuthStore } from '../../../stores/auth'

// 数据重置高危操作的三重确认:
// ① 逐项勾选知悉后果 → ② 输入 RESET 激活按钮 → ③ 二次弹窗 5 秒倒计时防手滑。
// 后端仍会独立校验超管身份与 confirm 值,前端拦截只是第一道提示。

export default function ResetPage() {
  const { t } = useTranslation('sysPlatform')
  const { message, modal } = App.useApp()
  const profile = useAuthStore((s) => s.profile)
  const [value, setValue] = useState('')
  const [checkedList, setCheckedList] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const confirmModalRef = useRef<ReturnType<(typeof modal)['confirm']> | null>(null)

  const isSuperAdmin = useMemo(
    () => !!profile?.roles?.some((r) => r.code === 'super_admin'),
    [profile],
  )

  const confirmItems = useMemo(() => ['irreversible', 'oss', 'scope'], [])

  const allChecked = checkedList.length === confirmItems.length
  const confirmed = allChecked && value.trim() === 'RESET'

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => setCountdown((c) => c - 1), 1000)
    return () => clearInterval(timer)
  }, [countdown > 0])

  // 命令式弹窗的按钮文案/禁用态不会跟随 state,需在倒计时变化时手动同步
  useEffect(() => {
    confirmModalRef.current?.update({
      okText: countdown > 0 ? t('reset.confirmModal.okCountdown', { s: countdown }) : t('reset.confirmModal.okFinal'),
      okButtonProps: { danger: true, disabled: countdown > 0 },
    })
  }, [countdown])

  const handleReset = async () => {
    setLoading(true)
    try {
      await request.post('/system/reset', { confirm: 'RESET' })
      message.success(t('reset.success.message'))
      setValue('')
      setCheckedList([])
      modal.success({
        title: t('reset.success.title'),
        content: t('reset.success.content'),
      })
    } finally {
      setLoading(false)
    }
  }

  const openConfirmModal = () => {
    setCountdown(5)
    confirmModalRef.current = modal.confirm({
      title: t('reset.confirmModal.title'),
      content: (
        <Space direction="vertical" size={4} style={{ marginTop: 8 }}>
          <Typography.Text strong style={{ color: '#cf1322' }}>
            {t('reset.confirmModal.listTitle')}
          </Typography.Text>
          <Typography.Text>{t('reset.confirmModal.itemCrm')}</Typography.Text>
          <Typography.Text>{t('reset.confirmModal.itemHrm')}</Typography.Text>
          <Typography.Text>{t('reset.confirmModal.itemFinance')}</Typography.Text>
          <Typography.Text>{t('reset.confirmModal.itemCms')}</Typography.Text>
          <Typography.Text>{t('reset.confirmModal.itemFiles')}</Typography.Text>
          <Typography.Text strong style={{ color: '#cf1322' }}>
            {t('reset.confirmModal.irreversible')}
          </Typography.Text>
        </Space>
      ),
      okText: t('reset.confirmModal.okText'),
      okButtonProps: { danger: true, disabled: true },
      cancelText: t('reset.confirmModal.cancel'),
      onOk: handleReset,
      onCancel: () => {
        setCountdown(0)
        confirmModalRef.current = null
      },
    })
  }

  return (
    <Card title={t('reset.card.title')} style={{ maxWidth: 760 }}>
      <Alert
        type="error"
        showIcon
        message={t('reset.dangerAlert.title')}
        description={
          <Space direction="vertical" size={4}>
            <Typography.Text>
              {t('reset.dangerAlert.desc1')}
            </Typography.Text>
            <Typography.Text>
              {t('reset.dangerAlert.desc2')}
            </Typography.Text>
            <Typography.Text strong style={{ color: '#cf1322' }}>
              {t('reset.dangerAlert.desc3')}
            </Typography.Text>
          </Space>
        }
        style={{ marginBottom: 24 }}
      />

      {!isSuperAdmin ? (
        <Alert
          type="warning"
          showIcon
          message={t('reset.noPerm.title')}
          description={t('reset.noPerm.desc')}
        />
      ) : (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div>
            <Typography.Text strong>{t('reset.step1')}</Typography.Text>
            <Checkbox.Group
              style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}
              options={confirmItems.map((k) => ({ value: k, label: t(`reset.items.${k}`) }))}
              value={checkedList}
              onChange={(vals) => setCheckedList(vals as string[])}
            />
          </div>
          <div>
            <Typography.Text strong>
              {t('reset.step2Pre')}<Typography.Text code>RESET</Typography.Text>{t('reset.step2Post')}
            </Typography.Text>
            <Input
              placeholder={t('reset.inputPlaceholder')}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              style={{ maxWidth: 320, marginTop: 12 }}
              allowClear
              disabled={!allChecked}
            />
          </div>
          <div>
            <Typography.Text strong>{t('reset.step3')}</Typography.Text>
            <div style={{ marginTop: 12 }}>
              <Button
                type="primary"
                danger
                size="large"
                disabled={!confirmed}
                loading={loading}
                onClick={openConfirmModal}
              >
                {t('reset.button')}
              </Button>
            </div>
          </div>
        </Space>
      )}
    </Card>
  )
}
