import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Dialog, Toast } from 'antd-mobile'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth'
import { fetchPublicConfigs, fetchUserInfo, getCaptcha, getWechatLoginURL, getWecomLoginQrcode, listEnabledOauth, login, login2FA } from '../../services/auth'
import GradientText from '../../components/reactbits/GradientText'
import ShinyText from '../../components/reactbits/ShinyText'
import BlurText from '../../components/reactbits/BlurText'
// React Bits: Aurora(ogl) 用 lazy 拆独立 chunk, 文字组件(motion)体积小可直接引
const Aurora = lazy(() => import('../../components/reactbits/Aurora'))
import './login.css'

/** 是否在微信内置浏览器内(非企业微信) */
function isInWeChatBrowser(): boolean {
  const ua = navigator.userAgent
  return /MicroMessenger/i.test(ua) && !/wxwork/i.test(ua)
}

export default function Login() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [wecomEnabled, setWecomEnabled] = useState(false)
  const [wecomLoading, setWecomLoading] = useState(false)
  const [wechatEnabled, setWechatEnabled] = useState(false)
  const [wechatLoading, setWechatLoading] = useState(false)
  // 登录安全:图形验证码(全局开关)+ 2FA 两段式
  const [captchaEnabled, setCaptchaEnabled] = useState(false)
  const [captcha, setCaptcha] = useState<{ captcha_id: string; image: string } | null>(null)
  const [captchaCode, setCaptchaCode] = useState('')
  const [twofa, setTwofa] = useState<{ ticket: string; username: string } | null>(null)
  const [twofaCode, setTwofaCode] = useState('')

  useEffect(() => {
    // 登录验证码开关(免鉴权公共配置)
    fetchPublicConfigs().then((cfg) => {
      if (cfg['system.login.captcha.enabled'] === '1') {
        setCaptchaEnabled(true)
        getCaptcha().then(setCaptcha).catch(() => setCaptcha(null))
      }
    })
    // 企微网页授权链接(open.weixin.qq.com/connect/oauth2/authorize)仅在企微内置
    // 浏览器内能静默授权,普通浏览器/个人微信打开是报错页,故只在企微内才显示按钮
    if (/wxwork/i.test(navigator.userAgent)) {
      listEnabledOauth().then((providers) => setWecomEnabled(providers.includes('wecom')))
      return
    }
    // 微信内置浏览器:显示服务号一键登录(已绑定用户静默授权直达)
    if (isInWeChatBrowser()) {
      listEnabledOauth().then((providers) => setWechatEnabled(providers.includes('wechat_mp')))
    }
  }, [])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim()) {
      Toast.show({ content: '请输入用户名' })
      return
    }
    if (!password) {
      Toast.show({ content: '请输入密码' })
      return
    }
    if (captchaEnabled && !captchaCode.trim()) {
      Toast.show({ content: '请输入验证码' })
      return
    }
    setLoading(true)
    try {
      const res = await login({
        username: username.trim(),
        password,
        ...(captchaEnabled ? { captcha_id: captcha?.captcha_id ?? '', captcha_code: captchaCode.trim() } : {}),
      })
      if (res.need_2fa) {
        // 两段式:账密通过,进入验证器动态码输入
        setTwofa({ ticket: res.ticket ?? '', username: username.trim() })
        return
      }
      if (res.require_2fa_setup) {
        // 强制双重验证:移动端无绑定页,引导去电脑端完成
        useAuthStore.getState().clearAuth()
        Dialog.alert({
          confirmText: '知道了',
          content: '系统已强制开启双重验证,请先在电脑端(admin.devlovecode.com)登录完成验证器绑定后,再来移动端登录。',
        })
        return
      }
      await fetchUserInfo()
      navigate('/', { replace: true })
    } catch (err) {
      Dialog.alert({
        confirmText: '知道了',
        content: err instanceof Error ? err.message : '登录失败',
      })
      if (captchaEnabled) {
        // 验证码一次性消费:失败后换新图
        getCaptcha().then(setCaptcha).catch(() => setCaptcha(null))
        setCaptchaCode('')
      }
    } finally {
      setLoading(false)
    }
  }

  // 2FA 二段提交
  const onTwofaSubmit = async () => {
    if (!twofa) return
    if (!/^\d{6}$/.test(twofaCode.trim())) {
      Toast.show({ content: '请输入 6 位动态码' })
      return
    }
    setLoading(true)
    try {
      await login2FA(twofa.ticket, twofaCode.trim(), true) // 移动端默认信任当前设备 30 天
      await fetchUserInfo()
      navigate('/', { replace: true })
    } catch (err) {
      Dialog.alert({
        confirmText: '知道了',
        content: err instanceof Error ? err.message : '二次验证失败',
      })
      setTwofa(null) // 票据一次性消费,失败重新走账密
      setTwofaCode('')
    } finally {
      setLoading(false)
    }
  }

  // 企业微信登录(需在企微 App 内打开才静默授权)
  const onWecomLogin = async () => {
    setWecomLoading(true)
    try {
      const { url } = await getWecomLoginQrcode('app')
      window.location.href = url
    } catch (err) {
      Dialog.alert({
        confirmText: '知道了',
        content: err instanceof Error ? err.message : '获取登录链接失败',
      })
      setWecomLoading(false)
    }
  }

  // 微信服务号一键登录(微信内置浏览器内静默授权)
  const onWechatLogin = async () => {
    setWechatLoading(true)
    try {
      const url = await getWechatLoginURL()
      window.location.href = url
    } catch (err) {
      Dialog.alert({
        confirmText: '知道了',
        content: err instanceof Error ? err.message : '获取登录链接失败',
      })
      setWechatLoading(false)
    }
  }

  return (
    <div className="qz-login">
      <div className="qz-login-grid" aria-hidden />
      {/* React Bits Aurora: 品牌色阶极光, 叠在网格底纹之上、内容之下; 无 WebGL 时静默降级 */}
      <div className="qz-login-aurora" aria-hidden>
        <Suspense fallback={null}>
          <Aurora colorStops={['#8ec0e6', '#357cbf', '#d9ebf7']} amplitude={1.1} blend={0.5} speed={0.6} />
        </Suspense>
      </div>
      <div className="qz-login-body">
        {/* 品牌区 */}
        <div className="qz-brand fade-in-up">
          <span className="qz-brand-mark">行</span>
          <span className="qz-brand-name">企业级业务管理平台</span>
        </div>

        <span className="qz-badge fade-in-up delay-100">
          <ShinyText text="行简 · 移动端" speed={3} delay={2} color="var(--brand-600)" shineColor="var(--brand-300)" />
        </span>
        <h1 className="qz-title fade-in-up delay-200">
          <GradientText as="span" colors={['#0f4c81', '#357cbf', '#8ec0e6']} animationSpeed={8}>
            业务管理平台
          </GradientText>
        </h1>
        <BlurText
          text="客户 · 商机 · 合同,尽在掌握"
          animateBy="characters"
          delay={25}
          className="qz-subtitle"
          style={{ justifyContent: 'center' }}
        />

        {/* 登录卡片 */}
        <form className="qz-card fade-in-up delay-400" onSubmit={onSubmit}>
          <label className="qz-field">
            <span className="qz-field-label">用户名</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              autoComplete="username"
              autoCapitalize="off"
            />
          </label>
          <label className="qz-field">
            <span className="qz-field-label">密码</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              autoComplete="current-password"
            />
          </label>
          {captchaEnabled && (
            <label className="qz-field">
              <span className="qz-field-label">验证码</span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  value={captchaCode}
                  onChange={(e) => setCaptchaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="请输入验证码"
                  maxLength={4}
                  inputMode="numeric"
                  style={{ flex: 1 }}
                />
                {captcha ? (
                  <img
                    src={captcha.image}
                    alt="验证码"
                    style={{ height: 36, borderRadius: 6, flexShrink: 0 }}
                    onClick={() => getCaptcha().then(setCaptcha).catch(() => {})}
                  />
                ) : null}
              </div>
            </label>
          )}
          {twofa ? (
            <>
              <div style={{ textAlign: 'center', fontSize: 13, padding: '4px 0 10px', color: '#666' }}>
                账号 <b>{twofa.username}</b> 已开启双重验证,请输入验证器 App 中的 6 位动态码
              </div>
              <label className="qz-field">
                <span className="qz-field-label">动态码</span>
                <input
                  value={twofaCode}
                  onChange={(e) => setTwofaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6 位动态码"
                  maxLength={6}
                  inputMode="numeric"
                  style={{ textAlign: 'center', letterSpacing: 6 }}
                />
              </label>
              <button type="button" className="qz-submit" disabled={loading} onClick={onTwofaSubmit}>
                {loading ? '验证中…' : '验证并登录'}
              </button>
              <button
                type="button"
                className="qz-wecom-btn"
                onClick={() => {
                  setTwofa(null)
                  setTwofaCode('')
                }}
              >
                返回账号登录
              </button>
            </>
          ) : (
          <button type="submit" className="qz-submit" disabled={loading}>
            {loading ? '登录中…' : '登 录'}
          </button>
          )}

          {wecomEnabled && (
            <>
              <div className="qz-divider">
                <span>其他登录方式</span>
              </div>
              <button
                type="button"
                className="qz-wecom-btn"
                onClick={onWecomLogin}
                disabled={wecomLoading}
              >
                {wecomLoading ? '跳转中…' : '企业微信登录'}
              </button>
            </>
          )}

          {wechatEnabled && (
            <>
              <div className="qz-divider">
                <span>其他登录方式</span>
              </div>
              <button
                type="button"
                className="qz-wecom-btn"
                onClick={onWechatLogin}
                disabled={wechatLoading}
              >
                {wechatLoading ? '跳转中…' : '微信一键登录'}
              </button>
            </>
          )}
        </form>

        <p className="qz-foot fade-in-up delay-500">行简 · 企业级业务管理平台</p>
      </div>
    </div>
  )
}
