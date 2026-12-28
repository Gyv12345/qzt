import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { App, Button, Checkbox, Form, Input, Spin } from 'antd'
import { DingtalkOutlined } from '@ant-design/icons'
import { QRCodeSVG } from 'qrcode.react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  enable2FA,
  fetchPublicConfigs,
  fetchUserInfo,
  getCaptcha,
  getWecomLoginQrcode,
  listEnabledOauth,
  login,
  login2FA,
  logout,
  pollWecomLoginStatus,
  setup2FA,
} from '../../services/auth'
import { useAuthStore } from '../../stores/auth'
import type { LoginResult } from '../../types'
import BlurText from '../../components/reactbits/BlurText'
import GradientText from '../../components/reactbits/GradientText'
import ShinyText from '../../components/reactbits/ShinyText'
// React Bits: Aurora(ogl) 用 lazy 拆独立 chunk, 文字组件(motion)体积小可直接引
const Aurora = lazy(() => import('../../components/reactbits/Aurora'))
import './login.css'

interface LoginForm {
  username: string
  password: string
  /** 验证码输入(开关开启时展示) */
  captcha_code?: string
  remember?: boolean
}

type ScanStatus = 'loading' | 'waiting' | 'expired'

/** 记住登录:仅记住用户名(密码不落盘) */
const REMEMBER_KEY = 'qzt-go-admin:remember-username'

/** 品牌区底部能力关键词:客户为中心,CRM 为主 */
const KEYWORDS: [string, string][] = [
  ['kw.customer', '客户为中心'],
  ['kw.ai', 'AI 原生'],
  ['kw.allinone', '一体化'],
  ['kw.private', '私有化部署'],
  ['kw.multiend', '多端协同'],
]

/** 「客户」中心辐射图的系统节点:AI 为根,CRM 与其余系统环绕 */
const SYSTEM_NODES: [string, string][] = [
  ['node.crm', 'CRM'],
  ['node.ai', 'AI'],
  ['node.oa', 'OA'],
  ['node.hrm', '人事'],
  ['node.finance', '财务'],
  ['node.psi', '进销存'],
]

/** 钉钉/{t('feishuScan')}入口:后端 302 到对应平台扫码页,扫码回调后回到 /#/oauth/callback */
const DINGTALK_QR_URL = '/prod-api/enterprise/oauth/dingtalk/qr'
const FEISHU_QR_URL = '/prod-api/enterprise/oauth/feishu/qr'

/** 飞书品牌图标(@ant-design/icons 无内置,取自字节 IconPark「Lark」轮廓标,currentColor 填充) */
function FeishuIcon({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 48 48" width="1em" height="1em" style={style} aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M41.072 5.994L3.31 16.52l9.075 9.294l8.414.146l9.683-9.44q-.384-.787-.384-1.318c0-.794.311-1.422.796-1.868q1.244-1.145 2.994-.342zm1.03.734L31.578 44.49l-9.294-9.075L22.137 27l9.375-9.518a2.54 2.54 0 0 0 1.664.495c.902-.05 1.485-.596 1.759-.917a2.35 2.35 0 0 0 .567-1.649a2.57 2.57 0 0 0-.52-1.464z"
      />
    </svg>
  )
}

/** 企业微信 logo:蓝色圆角方 + 白色公文包气泡 + 手提开孔(区别于微信绿色气泡) */
function WecomIcon({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 48 48" width="1em" height="1em" style={style} aria-hidden="true" focusable="false">
      <rect x="3" y="7" width="42" height="36" rx="9" fill="currentColor" />
      <path
        fill="#fff"
        d="M14.5 13.5h19a4.5 4.5 0 0 1 4.5 4.5v12a4.5 4.5 0 0 1-4.5 4.5h-8.2l-6.1 4.8a1 1 0 0 1-1.6-.8V34.5h-3.1a4.5 4.5 0 0 1-4.5-4.5V18a4.5 4.5 0 0 1 4.5-4.5z"
      />
      <rect x="19.6" y="9.2" width="8.8" height="7.2" rx="2" fill="currentColor" />
      <rect x="18.6" y="17" width="10.8" height="3" rx="1.5" fill="currentColor" />
    </svg>
  )
}

/**
 * chunk 级错误边界: Aurora 懒加载 chunk 失败(如重新部署后旧 index.html 引用旧 hash chunk)时
 * 渲染 null 静默降级, 避免纯装饰背景失败卸载整棵登录树导致白屏。
 */
class ChunkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export default function Login() {
  const { t } = useTranslation('login')
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [errText, setErrText] = useState('')
  const [siteName, setSiteName] = useState<string | null>(null)
  const [logoUrl, setLogoUrl] = useState('')
  const [icp, setIcp] = useState('')
  const [beian, setBeian] = useState('')
  const rememberedUsername = localStorage.getItem(REMEMBER_KEY) ?? ''

  // 登录安全:图形验证码(全局开关)+ 2FA 两段式(账密通过 → 输验证器动态码)
  const [captchaEnabled, setCaptchaEnabled] = useState(false)
  const [captcha, setCaptcha] = useState<{ captcha_id: string; image: string } | null>(null)
  const [twofa, setTwofa] = useState<{ ticket: string; username: string } | null>(null)
  const [twofaCode, setTwofaCode] = useState('')
  const [twofaLoading, setTwofaLoading] = useState(false)
  const [trustDevice, setTrustDevice] = useState(true)
  // 强制双重验证:全局开关开启且用户未绑定 → 登录后必须{t('bindDone')}才能使用系统
  const [requireSetup, setRequireSetup] = useState<{ username: string } | null>(null)
  const [setup, setSetup] = useState<{ secret: string; otpauth_url: string } | null>(null)
  const [setupCode, setSetupCode] = useState('')
  const [setupLoading, setSetupLoading] = useState(false)

  const refreshCaptcha = () => {
    getCaptcha()
      .then(setCaptcha)
      .catch(() => setCaptcha(null))
  }

  // 第三方扫码登录渠道(登录卡内切换展示;企微出码轮询,钉钉/飞书跳平台扫码页)
  const [providers, setProviders] = useState<string[]>([])
  const [scanOpen, setScanOpen] = useState(false)
  const [qrUrl, setQrUrl] = useState('')
  const [scanStatus, setScanStatus] = useState<ScanStatus>('loading')
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  // 拉取站点配置 + 检查已启用的第三方扫码渠道(企微/钉钉/飞书)
  useEffect(() => {
    fetchPublicConfigs().then((cfg) => {
      const name = cfg.site_name || cfg.app_title || cfg.title
      if (name) setSiteName(name)
      if (cfg.logo_url) setLogoUrl(cfg.logo_url)
      setIcp(cfg.icp_beian || '')
      setBeian(cfg.public_security_beian || '')
      // 登录验证码开关(is_public 配置;开启时展示并预取一张)
      if (cfg['system.login.captcha.enabled'] === '1') {
        setCaptchaEnabled(true)
        refreshCaptcha()
      }
    })
    listEnabledOauth().then(setProviders)
    return () => stopPolling()
  }, [])

  const wecomEnabled = providers.includes('wecom')
  const dingtalkEnabled = providers.includes('dingtalk')
  const feishuEnabled = providers.includes('feishu')

  const onFinish = async (values: LoginForm) => {
    setErrText('')
    if (values.remember) {
      localStorage.setItem(REMEMBER_KEY, values.username.trim())
    } else {
      localStorage.removeItem(REMEMBER_KEY)
    }
    setLoading(true)
    try {
      const res = await login({
        username: values.username.trim(),
        password: values.password,
        ...(captchaEnabled ? { captcha_id: captcha?.captcha_id ?? '', captcha_code: values.captcha_code ?? '' } : {}),
      })
      if (res.need_2fa) {
        // 两段式:账密通过,切换到验证器动态码输入
        setTwofa({ ticket: res.ticket ?? '', username: values.username.trim() })
        setErrText('')
        return
      }
      if (res.require_2fa_setup) {
        // 强制双重验证:已登录(受限会话),就地{t('bindDone')}
        setRequireSetup({ username: values.username.trim() })
        setErrText('')
        startSetup()
        return
      }
      await fetchUserInfo()
      navigate('/', { replace: true })
    } catch (e) {
      setErrText(e instanceof Error ? e.message : t('loginFailed'))
      // 验证码一次性消费:失败后换新图
      if (captchaEnabled) refreshCaptcha()
    } finally {
      setLoading(false)
    }
  }

  // 强制绑定:生成密钥(受限会话内)
  const startSetup = () => {
    setSetupLoading(true)
    setup2FA()
      .then(setSetup)
      .catch((e) => setErrText(e instanceof Error ? e.message : t('setupKeyFailed')))
      .finally(() => setSetupLoading(false))
  }

  // 强制绑定:确认开启(开启即踢下线,回到登录页重新走 2FA 登录)
  const onEnable = async () => {
    if (!setup) return
    if (!/^\d{6}$/.test(setupCode.trim())) {
      setErrText(t('totpRequired'))
      return
    }
    setSetupLoading(true)
    try {
      await enable2FA(setup.secret, setupCode.trim())
      message.success(t('totpSuccess'))
      await logout()
      setRequireSetup(null)
      setSetup(null)
      setSetupCode('')
    } catch (e) {
      setErrText(e instanceof Error ? e.message : t('bindFailed'))
      setSetup(null)
    } finally {
      setSetupLoading(false)
    }
  }

  // 2FA 动态码提交(两段式第二段)
  const onTwofaSubmit = async () => {
    if (!twofa) return
    if (!/^\d{6}$/.test(twofaCode.trim())) {
      setErrText(t('totpRequired'))
      return
    }
    setErrText('')
    setTwofaLoading(true)
    try {
      await login2FA(twofa.ticket, twofaCode.trim(), trustDevice)
      await fetchUserInfo()
      navigate('/', { replace: true })
    } catch (e) {
      setErrText(e instanceof Error ? e.message : t('totpFailed'))
      setTwofa(null) // 票据一次性消费,验码失败需重新走账密
      setTwofaCode('')
    } finally {
      setTwofaLoading(false)
    }
  }

  const startPolling = (state: string) => {
    let count = 0
    pollRef.current = setInterval(async () => {
      count += 1
      if (count > 150) {
        // 5 分钟(150 次 × 2s)超时
        stopPolling()
        setScanStatus('expired')
        return
      }
      try {
        const res = await pollWecomLoginStatus(state)
        if (res.status === 'success' && res.access_token && res.refresh_token) {
          stopPolling()
          useAuthStore.getState().setTokens({
            access_token: res.access_token,
            refresh_token: res.refresh_token,
            access_expire: res.access_expire ?? 0,
          } as LoginResult)
          await fetchUserInfo()
          setScanOpen(false)
          message.success(t('loginSuccess'))
          navigate('/', { replace: true })
        } else if (res.status === 'expired') {
          stopPolling()
          setScanStatus('expired')
        } else if (res.status === 'error') {
          stopPolling()
          setScanOpen(false)
          message.error(res.message || t('loginFailed'))
        }
      } catch {
        // 单次轮询失败忽略,继续等待
      }
    }, 2000)
  }

  const openWecomScan = async () => {
    setScanOpen(true)
    setScanStatus('loading')
    setQrUrl('')
    stopPolling()
    try {
      const { url, state } = await getWecomLoginQrcode('scan')
      setQrUrl(url)
      setScanStatus('waiting')
      startPolling(state)
    } catch (e) {
      message.error(e instanceof Error ? e.message : t('qrFailed'))
      setScanOpen(false)
    }
  }

  const closeScan = () => {
    stopPolling()
    setScanOpen(false)
  }

  return (
    <div className="login-wrap">
      {/* 左侧:品牌区(浅色主色系 + 网格底纹,与内页保持一致) */}
      <aside className="login-hero">
        {/* React Bits Aurora: 弱化极光叠在品牌底色上(无 WebGL 时为空) */}
        <div className="login-hero-aurora" aria-hidden="true">
          <ChunkErrorBoundary>
            <Suspense fallback={null}>
              <Aurora colorStops={['#91caff', '#b7eb8f', '#d3adf7']} amplitude={0.9} blend={0.5} speed={0.5} />
            </Suspense>
          </ChunkErrorBoundary>
        </div>
        <div className="login-hero-grid" aria-hidden="true" />

        <div className="login-hero-logo">
          {logoUrl ? (
            <img src={logoUrl} alt={siteName ?? ''} className="login-hero-mark" />
          ) : (
            <span className="login-hero-mark">{t('brandMark')}</span>
          )}
          <span className="login-hero-name">{siteName ?? t('brandName')}</span>
        </div>

        <div className="login-hero-content">
          <h1>
            {/* React Bits BlurText: 中文按字符 stagger 入场(两行错落) */}
            <BlurText
              text={t('hero.line1')}
              animateBy="characters"
              delay={30}
              className="login-hero-line"
            />
            <BlurText text={t('hero.line2')} animateBy="characters" delay={45} className="login-hero-line" />
          </h1>
          <p className="login-hero-slogan">
            <ShinyText
              text={t('hero.slogan')}
              speed={3}
              delay={2}
              color="var(--ant-color-text-secondary)"
              shineColor="var(--ant-color-primary)"
            />
          </p>

          {/* 客户为中心的系统辐射图:中间是「客户」,AI 为根,CRM 与其余系统环绕 */}
          <div className="login-hero-map" aria-hidden="true">
            <svg className="login-map-lines" viewBox="0 0 360 190" preserveAspectRatio="none">
              <line x1="180" y1="95" x2="40" y2="30" />
              <line x1="180" y1="95" x2="180" y2="15" />
              <line x1="180" y1="95" x2="320" y2="30" />
              <line x1="180" y1="95" x2="30" y2="160" />
              <line x1="180" y1="95" x2="180" y2="175" />
              <line x1="180" y1="95" x2="330" y2="160" />
            </svg>
            <div className="login-map-hub">{t('hero.hub')}</div>
            {SYSTEM_NODES.map(([key, fallback], i) => (
              <span key={key} className={`login-map-node n${i + 1}`}>
                {t(key, { defaultValue: fallback })}
              </span>
            ))}
          </div>
        </div>

        <div className="login-hero-kw">
          {KEYWORDS.map(([key, fallback]) => (
            <span key={key}>{t(key, { defaultValue: fallback })}</span>
          ))}
        </div>
      </aside>

      {/* 右侧:登录卡 */}
      <main className="login-panel">
        <div className="login-form-box">
          <div className="login-form-title">
            {/* React Bits GradientText: 标题流动渐变(品牌蓝, as="span" 适配行内标题) */}
            <GradientText as="span" colors={['#2f54eb', '#1677ff', '#8ec0e6']} animationSpeed={6}>
              {t('welcome')}
            </GradientText>
          </div>
          <div className="login-form-sub">{t('subtitle')}</div>

          {requireSetup ? (
            // 强制双重验证:系统开启后未绑定用户就地{t('bindDone')}(受限会话,绑定前无法使用系统)
            <>
              <div className={errText ? 'login-err show' : 'login-err'} role="alert">
                {errText}
              </div>
              <div style={{ textAlign: 'center', padding: '8px 0 12px' }}>
                <div style={{ fontSize: 14, marginBottom: 4 }}>
                  系统已强制开启<b>双重验证</b>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>
                  账号 <b>{requireSetup.username}</b> 尚未绑定验证器,请扫码(或手输密钥)绑定并输入动态码完成设置
                </div>
              </div>
              {setupLoading && <div style={{ textAlign: 'center', padding: 16 }}><Spin /></div>}
              {setup && !setupLoading && (
                <div style={{ textAlign: 'center' }}>
                  <QRCodeSVG value={setup.otpauth_url} size={170} style={{ margin: '8px auto' }} />
                  <div style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)', margin: '8px 0' }}>
                    无法扫码时手动输入密钥
                  </div>
                  <Input
                    value={setup.secret}
                    readOnly
                    size="small"
                    style={{ maxWidth: 260, marginBottom: 12, fontFamily: 'monospace' }}
                  />
                  <Input
                    placeholder={t('totpPlaceholder')}
                    maxLength={6}
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, ''))}
                    onPressEnter={onEnable}
                    style={{ marginBottom: 12, textAlign: 'center', letterSpacing: 6 }}
                  />
                  <Button type="primary" block size="large" style={{ height: 42 }} loading={setupLoading} onClick={onEnable}>
                    {t('bindDone')}
                  </Button>
                </div>
              )}
            </>
          ) : twofa ? (
            // 2FA 两段式:账密已通过,输入验证器动态码
            <>
              <div className={errText ? 'login-err show' : 'login-err'} role="alert">
                {errText}
              </div>
              <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
                <div style={{ fontSize: 14, marginBottom: 4 }}>
                  账号 <b>{twofa.username}</b> 已开启双重验证
                </div>
                <div style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>
                  请输入验证器 App 中的 6 位动态码
                </div>
              </div>
              <Input
                size="large"
                placeholder={t('totpCode')}
                maxLength={6}
                value={twofaCode}
                onChange={(e) => setTwofaCode(e.target.value.replace(/\D/g, ''))}
                onPressEnter={onTwofaSubmit}
                style={{ textAlign: 'center', letterSpacing: 6, marginBottom: 16 }}
                autoFocus
              />
              <Checkbox
                checked={trustDevice}
                onChange={(e) => setTrustDevice(e.target.checked)}
                style={{ marginBottom: 12 }}
              >
                {t('trustDevice')}
              </Checkbox>
              <Button type="primary" block size="large" style={{ height: 42 }} loading={twofaLoading} onClick={onTwofaSubmit}>
                {t('verifyLogin')}
              </Button>
              <Button
                type="text"
                block
                style={{ marginTop: 8 }}
                onClick={() => {
                  setTwofa(null)
                  setTwofaCode('')
                  setErrText('')
                }}
              >
                {t('backToLogin')}
              </Button>
            </>
          ) : !scanOpen ? (
            <>
              <div className={errText ? 'login-err show' : 'login-err'} role="alert">
                {errText}
              </div>
              <Form<LoginForm>
                size="large"
                initialValues={{ username: rememberedUsername, password: '', remember: true }}
                onFinish={onFinish}
              >
                <Form.Item name="username" rules={[{ required: true, message: t('requiredAccount') }]} style={{ marginBottom: 16 }}>
                  <Input placeholder={t('account')} autoComplete="username" />
                </Form.Item>
                <Form.Item name="password" rules={[{ required: true, message: t('requiredPassword') }]} style={{ marginBottom: captchaEnabled ? 12 : 4 }}>
                  <Input.Password placeholder={t('password')} autoComplete="current-password" />
                </Form.Item>
                {captchaEnabled && (
                  <Form.Item name="captcha_code" rules={[{ required: true, message: t('requiredCaptcha') }]} style={{ marginBottom: 4 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Input placeholder={t('captcha')} maxLength={4} autoComplete="off" style={{ flex: 1 }} />
                      {captcha ? (
                        <img
                          src={captcha.image}
                          alt="验证码"
                          title={t('captchaRefresh')}
                          style={{ height: 38, borderRadius: 6, cursor: 'pointer', border: '1px solid var(--ant-color-border)' }}
                          onClick={refreshCaptcha}
                        />
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>{t('loading')}</span>
                      )}
                    </div>
                  </Form.Item>
                )}
                <div className="login-aux">
                  <Form.Item name="remember" valuePropName="checked" noStyle>
                    <Checkbox>{t('remember')}</Checkbox>
                  </Form.Item>
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, height: 'auto' }}
                    onClick={() => message.info(t('forgotTip'))}
                  >
                    {t('forgot')}
                  </Button>
                </div>
                <Button type="primary" htmlType="submit" block size="large" style={{ height: 42 }} loading={loading}>
                  {t('login')}
                </Button>
              </Form>

              {(wecomEnabled || dingtalkEnabled || feishuEnabled) && <div className="login-div">{t('or')}</div>}
              {wecomEnabled && (
                <Button
                  block
                  size="large"
                  style={{ height: 42, fontSize: 14, marginBottom: dingtalkEnabled || feishuEnabled ? 8 : 0 }}
                  onClick={openWecomScan}
                >
                  <WecomIcon style={{ color: '#0082ef', fontSize: 18 }} />
                  {t('wecomScan')}
                </Button>
              )}
              {dingtalkEnabled && (
                <Button
                  block
                  size="large"
                  title={t('dingtalkTip')}
                  style={{ height: 42, fontSize: 14, marginBottom: feishuEnabled ? 8 : 0 }}
                  onClick={() => {
                    window.location.href = DINGTALK_QR_URL
                  }}
                >
                  <DingtalkOutlined style={{ color: '#0089ff', fontSize: 18 }} />
                  {t('dingtalkScan')}
                </Button>
              )}
              {feishuEnabled && (
                <Button
                  block
                  size="large"
                  title={t('feishuTip')}
                  style={{ height: 42, fontSize: 14 }}
                  onClick={() => {
                    window.location.href = FEISHU_QR_URL
                  }}
                >
                  <FeishuIcon style={{ color: '#3370ff', fontSize: 18 }} />
                  {t('feishuScan')}
                </Button>
              )}
            </>
          ) : (
            <div className="login-qr">
              {scanStatus === 'loading' && (
                <div style={{ padding: '32px 0' }}>
                  <Spin />
                  <p className="login-qr-tip">{t('qrGenerating')}</p>
                </div>
              )}
              {scanStatus === 'waiting' && qrUrl && (
                <>
                  <QRCodeSVG value={qrUrl} size={200} style={{ marginTop: 8 }} />
                  <p className="login-qr-tip">{t('qrWecom')}</p>
                </>
              )}
              {scanStatus === 'expired' && (
                <>
                  <p style={{ color: 'var(--ant-color-text-tertiary)', margin: '24px 0' }}>{t('qrExpired')}</p>
                  <Button type="primary" onClick={openWecomScan}>
                    刷新二维码
                  </Button>
                </>
              )}
              <Button type="text" style={{ marginTop: 8 }} onClick={closeScan}>
                {t('backToLogin')}
              </Button>
            </div>
          )}

          <p className="login-foot">
            © {new Date().getFullYear()} {siteName}
            <br />
            {icp || beian ? [icp, beian].filter(Boolean).join(' · ') : '私有化部署 · 数据安全可控'}
          </p>
        </div>
      </main>
    </div>
  )
}
