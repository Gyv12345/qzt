import { Button, Result } from 'antd'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

/**
 * 企业微信绑定结果页。
 * 后端 GET /system/auth/wecom/bind-callback 完成绑定后 302 跳到这里:
 *   /auth/wecom/bind?result=success
 *   /auth/wecom/bind?result=failed&msg=xxx
 * 此页面仅展示结果,不发任何请求——绑定已在后端完成。
 */
export default function WecomBind() {
  const [searchParams] = useSearchParams()
  const { t } = useTranslation('wecomBind')
  const result = searchParams.get('result')
  const msg = searchParams.get('msg') || ''

  if (result === 'success') {
    return (
      <Result
        status="success"
        title={t('okTitle')}
        subTitle={t('okSubtitle')}
        extra={
          <Link to="/">
            <Button type="primary">{t('okAction')}</Button>
          </Link>
        }
      />
    )
  }

  return (
    <Result
      status="error"
      title={t('failTitle')}
      subTitle={msg || t('failSubtitle')}
      extra={
        <Link to="/">
          <Button type="primary">{t('failAction')}</Button>
        </Link>
      }
    />
  )
}
