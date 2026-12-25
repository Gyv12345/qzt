import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Alert, Button, Card, Descriptions, Result, Space, Spin, Tag, Typography } from 'antd'
import { CheckCircleOutlined, CloseCircleOutlined, LaptopOutlined } from '@ant-design/icons'
import { desktopAuthorizeTxn, desktopDenyTxn, desktopTxnDetail } from '../../services/desktop'
import type { DesktopTxnView } from '../../types/desktop'

const { Title, Text } = Typography

/**
 * 桌面设备授权确认页(/desktop/authorize?code=XXXX-XXXX,AI Workspace P1)。
 * 免 BasicLayout 特殊路由(与 /bigscreen 同级注册,RequireAuth 包裹):
 * 员工在已登录浏览器核对设备信息后确认/拒绝,桌面端轮询拿到令牌完成配对。
 */
export default function DesktopAuthorize() {
  const { t } = useTranslation('desktopDevice')
  const [params] = useSearchParams()
  const code = params.get('code') || ''

  const [loading, setLoading] = useState(true)
  const [txn, setTxn] = useState<DesktopTxnView | null>(null)
  const [loadError, setLoadError] = useState('')
  const [acting, setActing] = useState(false)
  const [done, setDone] = useState<'authorized' | 'denied' | null>(null)

  useEffect(() => {
    if (!code) {
      setLoadError(t('authorize.missingCode'))
      setLoading(false)
      return
    }
    desktopTxnDetail(code)
      .then(setTxn)
      .catch((e) => setLoadError((e as Error)?.message || t('authorize.loadFailed')))
      .finally(() => setLoading(false))
  }, [code, t])

  const act = async (action: 'authorize' | 'deny') => {
    if (!code) return
    setActing(true)
    try {
      if (action === 'authorize') {
        await desktopAuthorizeTxn(code)
        setDone('authorized')
      } else {
        await desktopDenyTxn(code)
        setDone('denied')
      }
    } catch (e) {
      setLoadError((e as Error)?.message || t('authorize.actFailed'))
    } finally {
      setActing(false)
    }
  }

  const statusTag = (s: string) => {
    const color = s === 'pending' ? 'processing' : s === 'authorized' || s === 'consumed' ? 'success' : s === 'denied' ? 'error' : 'default'
    return <Tag color={color}>{t(`txnStatus.${s}`)}</Tag>
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(128,128,128,0.05)', padding: 24 }}>
      <Card style={{ width: 520, maxWidth: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <LaptopOutlined style={{ fontSize: 36, opacity: 0.65 }} />
          <Title level={4} style={{ marginTop: 8 }}>
            {t('authorize.title')}
          </Title>
          <Text type="secondary">{t('authorize.subtitle')}</Text>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin />
          </div>
        ) : done === 'authorized' ? (
          <Result status="success" title={t('authorize.successTitle')} subTitle={t('authorize.successSub')} />
        ) : done === 'denied' ? (
          <Result status="warning" title={t('authorize.deniedTitle')} subTitle={t('authorize.deniedSub')} />
        ) : loadError ? (
          <Alert type="error" showIcon message={loadError} />
        ) : txn ? (
          <>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={t('authorize.deviceName')}>{txn.device_name || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('authorize.platform')}>{txn.platform || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('authorize.clientVersion')}>{txn.client_version || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('authorize.userCode')}>
                <Text code copyable>
                  {txn.user_code}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label={t('authorize.status')}>{statusTag(txn.status)}</Descriptions.Item>
              <Descriptions.Item label={t('authorize.expiresAt')}>{txn.expires_at}</Descriptions.Item>
            </Descriptions>
            {txn.status !== 'pending' ? (
              <Alert style={{ marginTop: 16 }} type="warning" showIcon message={t('authorize.notPending')} />
            ) : (
              <>
                <Alert
                  style={{ marginTop: 16 }}
                  type="info"
                  showIcon
                  message={t('authorize.confirmHint')}
                  description={t('authorize.confirmHintSub')}
                />
                <Space style={{ marginTop: 16, width: '100%', justifyContent: 'center' }} size={12}>
                  <Button
                    type="primary"
                    size="large"
                    icon={<CheckCircleOutlined />}
                    loading={acting}
                    onClick={() => act('authorize')}
                  >
                    {t('authorize.confirm')}
                  </Button>
                  <Button size="large" danger icon={<CloseCircleOutlined />} disabled={acting} onClick={() => act('deny')}>
                    {t('authorize.deny')}
                  </Button>
                </Space>
              </>
            )}
          </>
        ) : null}
      </Card>
    </div>
  )
}
