import { DownloadOutlined, EditOutlined, KeyOutlined, QrcodeOutlined, ReloadOutlined, WechatOutlined } from '@ant-design/icons'
import {
  Alert,
  Avatar,
  Button,
  Collapse,
  Divider,
  Drawer,
  Empty,
  Form,
  Input,
  List,
  message,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tabs,
  Tag,
  theme,
  Tooltip,
  Typography,
  App,
} from 'antd'
import { ModalForm, ProFormCheckbox, ProFormText } from '@ant-design/pro-components'
import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth'
import ImageUpload from '../ImageUpload'
import {
  changePassword,
  checkWecomBindStatus,
  createApiKey,
  createConnectCode,
  deleteApiKey,
  disable2FA,
  disableApiKey,
  fetchUserInfo,
  getApiKeyToolsets,
  getWecomBindQrcode,
  enable2FA,
  listApiKeys,
  logout,
  setup2FA,
  unbindWecom,
  updateApiKey,
  updateProfile,
} from '../../services/auth'
import { getSiteConfig } from '../../services/system'
import { desktopListDevices, desktopRevokeDevice } from '../../services/desktop'
import type { DesktopDevice } from '../../types/desktop'
import type { CreateApiKeyResult, CreateConnectCodeResult, McpToolset, SysApiKey, UpdateProfileRequest } from '../../types'

interface ProfileCenterProps {
  open: boolean
  onClose: () => void
}

/** 基本信息 */
export function BasicInfoTab() {
  const { t } = useTranslation('layout')
  const profile = useAuthStore((s) => s.profile)
  const [form] = Form.useForm<UpdateProfileRequest>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    form.setFieldsValue({
      nickname: profile?.nickname,
      email: profile?.email,
      phone: profile?.phone,
      avatar: profile?.avatar,
    })
  }, [form, profile])

  const avatarUrl = Form.useWatch('avatar', form)

  const onFinish = async (values: UpdateProfileRequest) => {
    setSaving(true)
    try {
      await updateProfile(values)
      await fetchUserInfo()
      message.success(t('profileCenter.basicInfo.updated'))
    } catch {
      // 错误已由拦截器提示
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <Avatar size={72} src={avatarUrl || profile?.avatar || undefined}>
          {profile?.nickname?.[0] || profile?.username?.[0]}
        </Avatar>
      </div>
      <Form form={form} layout="vertical" onFinish={onFinish}>
        <Form.Item name="nickname" label={t('profileCenter.basicInfo.nickname')}>
          <Input placeholder={t('profileCenter.basicInfo.nicknamePlaceholder')} maxLength={32} />
        </Form.Item>
        <Form.Item name="email" label={t('profileCenter.basicInfo.email')} rules={[{ type: 'email', message: t('profileCenter.basicInfo.emailInvalid') }]}>
          <Input placeholder={t('profileCenter.basicInfo.emailPlaceholder')} />
        </Form.Item>
        <Form.Item name="phone" label={t('profileCenter.basicInfo.phone')}>
          <Input placeholder={t('profileCenter.basicInfo.phonePlaceholder')} maxLength={20} />
        </Form.Item>
        <Form.Item name="avatar" label={t('profileCenter.basicInfo.avatar')}>
          <ImageUpload folder="avatars" />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={saving} block>
          {t('profileCenter.basicInfo.save')}
        </Button>
      </Form>
    </div>
  )
}

/** 修改密码(成功后全部会话失效,强制重新登录) */
export function PasswordTab({ onClose }: { onClose?: () => void }) {
  const { t } = useTranslation('layout')
  const navigate = useNavigate()
  const [form] = Form.useForm<{ old_password: string; new_password: string; confirm: string }>()
  const [saving, setSaving] = useState(false)

  const onFinish = async (values: { old_password: string; new_password: string }) => {
    setSaving(true)
    try {
      await changePassword({ old_password: values.old_password, new_password: values.new_password })
      message.success(t('profileCenter.password.resetSuccess'))
      onClose?.()
      await logout()
      navigate('/login', { replace: true })
    } catch {
      // 错误已由拦截器提示
    } finally {
      setSaving(false)
    }
  }

  return (
    <Form form={form} layout="vertical" onFinish={onFinish}>
      <Form.Item
        name="old_password"
        label={t('profileCenter.password.oldPassword')}
        rules={[{ required: true, message: t('profileCenter.password.oldPasswordRequired') }]}
      >
        <Input.Password placeholder={t('profileCenter.password.oldPasswordPlaceholder')} />
      </Form.Item>
      <Form.Item
        name="new_password"
        label={t('profileCenter.password.newPassword')}
        rules={[
          { required: true, message: t('profileCenter.password.newPasswordRequired') },
          { min: 6, message: t('profileCenter.password.newPasswordMin') },
        ]}
      >
        <Input.Password placeholder={t('profileCenter.password.newPasswordPlaceholder')} />
      </Form.Item>
      <Form.Item
        name="confirm"
        label={t('profileCenter.password.confirmPassword')}
        dependencies={['new_password']}
        rules={[
          { required: true, message: t('profileCenter.password.confirmRequired') },
          ({ getFieldValue }) => ({
            validator: (_, value) =>
              !value || value === getFieldValue('new_password')
                ? Promise.resolve()
                : Promise.reject(new Error(t('profileCenter.password.confirmMismatch'))),
          }),
        ]}
      >
        <Input.Password placeholder={t('profileCenter.password.confirmPlaceholder')} />
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={saving} block>
        {t('profileCenter.password.submit')}
      </Button>
    </Form>
  )
}

/** 双重验证(2FA/TOTP)自助管理:绑定验证器 → 扫码 → 输码开启;解绑需密码确认 */
export function TwoFactorTab() {
  const { message } = App.useApp()
  const { t } = useTranslation('layout')
  const navigate = useNavigate()
  const profile = useAuthStore((s) => s.profile)
  const enabled = profile?.totp_enabled === 1
  const [setup, setSetup] = useState<{ secret: string; otpauth_url: string } | null>(null)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const startSetup = () => {
    setLoading(true)
    setup2FA()
      .then(setSetup)
      .catch((e) => message.error(e instanceof Error ? e.message : t('profileCenter.twoFactor.genSecretFailed')))
      .finally(() => setLoading(false))
  }

  const onEnable = async () => {
    if (!setup) return
    if (!/^\d{6}$/.test(code.trim())) {
      message.warning(t('profileCenter.twoFactor.enterCode'))
      return
    }
    setLoading(true)
    try {
      await enable2FA(setup.secret, code.trim())
      message.success(t('profileCenter.twoFactor.enabledMsg'))
      await logout()
      navigate('/login', { replace: true })
    } catch {
      // 错误已由拦截器提示
    } finally {
      setLoading(false)
    }
  }

  const onDisable = async () => {
    if (!password) {
      message.warning(t('profileCenter.twoFactor.enterPasswordConfirm'))
      return
    }
    setLoading(true)
    try {
      await disable2FA(password)
      message.success(t('profileCenter.twoFactor.disabledMsg'))
      await logout()
      navigate('/login', { replace: true })
    } catch {
      // 错误已由拦截器提示
    } finally {
      setLoading(false)
    }
  }

  if (enabled) {
    return (
      <div>
        <Alert type="success" showIcon style={{ marginBottom: 16 }} message={t('profileCenter.twoFactor.enabledTitle')} description={t('profileCenter.twoFactor.enabledDesc')} />
        <Input.Password
          placeholder={t('profileCenter.twoFactor.disablePasswordPlaceholder')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ marginBottom: 12 }}
        />
        <Button danger block loading={loading} onClick={onDisable}>
          {t('profileCenter.twoFactor.disableBtn')}
        </Button>
      </div>
    )
  }
  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('profileCenter.twoFactor.notEnabledTitle')}
        description={t('profileCenter.twoFactor.notEnabledDesc')}
      />
      {setup ? (
        <>
          <div style={{ textAlign: 'center', margin: '8px 0' }}>
            <QRCodeSVG value={setup.otpauth_url} size={180} />
            <div style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)', margin: '8px 0' }}>
              {t('profileCenter.twoFactor.manualSecretTip')}
            </div>
            <Typography.Text code copyable style={{ wordBreak: 'break-all' }}>
              {setup.secret}
            </Typography.Text>
          </div>
          <Input
            placeholder={t('profileCenter.twoFactor.codePlaceholder')}
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            style={{ marginBottom: 12, textAlign: 'center', letterSpacing: 6 }}
          />
          <Button type="primary" block loading={loading} onClick={onEnable}>
            {t('profileCenter.twoFactor.confirmEnable')}
          </Button>
        </>
      ) : (
        <Button type="primary" block loading={loading} onClick={startSetup}>
          {t('profileCenter.twoFactor.startBind')}
        </Button>
      )}
    </div>
  )
}

/** 设备管理(个人中心):本人已配对的桌面设备;撤销后该设备登录立即失效(原系统菜单 2441 迁入) */
export function DeviceTab() {
  const { message } = App.useApp()
  const { t } = useTranslation('desktopDevice')
  const [devices, setDevices] = useState<DesktopDevice[]>([])
  const [loading, setLoading] = useState(true)

  const load = () => {
    setLoading(true)
    // mine=true:强制只看本人设备(超管在个人中心也只看自己的;全量设备管理页已下线)
    desktopListDevices(true)
      .then(setDevices)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleRevoke = async (id: number) => {
    try {
      await desktopRevokeDevice(id)
      message.success(t('device.revoked'))
      load()
    } catch (e) {
      message.error((e as Error)?.message || t('device.revokeFailed'))
    }
  }

  const fmt = (v?: string | null) => (v ? String(v).replace('T', ' ').slice(0, 19) : '-')

  return (
    <div>
      <Alert type="info" showIcon style={{ marginBottom: 12 }} message={t('device.subTitle')} />
      <List
        loading={loading}
        dataSource={devices}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('device.empty')} /> }}
        renderItem={(d) => (
          <List.Item
            actions={
              d.status === 'active'
                ? [
                    <Popconfirm
                      key="revoke"
                      title={t('device.revokeConfirm')}
                      description={t('device.revokeConfirmSub')}
                      onConfirm={() => handleRevoke(d.id)}
                    >
                      <Button type="link" danger size="small" style={{ padding: 0 }}>
                        {t('device.revoke')}
                      </Button>
                    </Popconfirm>,
                  ]
                : []
            }
          >
            <List.Item.Meta
              title={
                <Space size={8}>
                  <span>{d.name}</span>
                  <Tag color={d.status === 'active' ? 'success' : 'default'}>
                    {d.status === 'active' ? t('device.active') : t('device.revoked')}
                  </Tag>
                </Space>
              }
              description={
                <span style={{ fontSize: 12 }}>
                  {d.platform}
                  {d.client_version ? ` · v${d.client_version}` : ''} · {t('device.lastSeen')}: {fmt(d.last_seen_at)} ·{' '}
                  {t('device.pairedAt')}: {fmt(d.created_at)}
                </span>
              }
            />
          </List.Item>
        )}
      />
    </div>
  )
}

/** 企业微信绑定 */
export function WecomTab() {
  const { t } = useTranslation('layout')
  const profile = useAuthStore((s) => s.profile)
  const [qrUrl, setQrUrl] = useState('')
  const [qrError, setQrError] = useState('')
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const bound = !!profile?.wecom_user_id

  // 生成二维码后自动轮询绑定状态(每 2s, 最多 5 分钟)
  useEffect(() => {
    if (!qrUrl || bound) return
    let active = true
    const maxAttempts = 150 // 2s * 150 = 5min
    let attempts = 0
    const timer = setInterval(async () => {
      attempts++
      if (attempts > maxAttempts) {
        clearInterval(timer)
        return
      }
      try {
        const res = await checkWecomBindStatus()
        if (active && res.bound) {
          clearInterval(timer)
          await fetchUserInfo()
          message.success(t('profileCenter.wecom.bindSuccess'))
        }
      } catch {
        // 忽略轮询错误
      }
    }, 2000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [qrUrl, bound])

  const loadQrcode = async () => {
    setLoading(true)
    setQrError('')
    try {
      const res = await getWecomBindQrcode()
      setQrUrl(res.url)
    } catch (e) {
      // 拦截器已 message.error,这里展示空态说明
      setQrUrl('')
      setQrError(e instanceof Error ? e.message : t('profileCenter.wecom.getQrcodeFailed'))
    } finally {
      setLoading(false)
    }
  }

  const refreshBindStatus = async () => {
    setRefreshing(true)
    try {
      await fetchUserInfo()
      message.success(t('profileCenter.wecom.statusRefreshed'))
    } catch {
      // 忽略
    } finally {
      setRefreshing(false)
    }
  }

  const onUnbind = async () => {
    await unbindWecom()
    await fetchUserInfo()
    message.success(t('profileCenter.wecom.unbound'))
  }

  if (bound) {
    return (
      <div>
        <Alert type="success" showIcon message={t('profileCenter.wecom.boundTitle')} style={{ marginBottom: 16 }} />
        <Typography.Paragraph>
          {t('profileCenter.wecom.userIdLabel')}<Typography.Text copyable>{profile?.wecom_user_id}</Typography.Text>
        </Typography.Paragraph>
        <Popconfirm title={t('profileCenter.wecom.unbindConfirm')} onConfirm={onUnbind}>
          <Button danger>{t('profileCenter.wecom.unbindBtn')}</Button>
        </Popconfirm>
      </div>
    )
  }

  return (
    <div style={{ textAlign: 'center' }}>
      {qrUrl ? (
        <>
          <QRCodeSVG value={qrUrl} size={180} />
          <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
            {t('profileCenter.wecom.scanTip')}
          </Typography.Paragraph>
        </>
      ) : qrError ? (
        <Alert
          type="warning"
          showIcon
          message={t('profileCenter.wecom.qrcodeFailedTitle')}
          description={qrError}
          style={{ marginBottom: 16, textAlign: 'left' }}
        />
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('profileCenter.wecom.emptyTip')}
          style={{ marginBottom: 16 }}
        />
      )}
      <Space>
        <Button
          type="primary"
          icon={<QrcodeOutlined />}
          loading={loading}
          onClick={loadQrcode}
        >
          {qrUrl ? t('profileCenter.wecom.regenerateQrcode') : t('profileCenter.wecom.generateQrcode')}
        </Button>
        <Button icon={<ReloadOutlined />} loading={refreshing} onClick={refreshBindStatus}>
          {t('profileCenter.wecom.refreshStatus')}
        </Button>
      </Space>
    </div>
  )
}

/**
 * 生成各 MCP 客户端的配置文本。
 * @param apiKey 明文 API Key(qzt_ 前缀);已有 Key 的用户传占位符
 * @param mcpUrl MCP 服务端点(站点配置下发,留空兜底 origin+/mcp)
 */
function buildMcpConfigs(apiKey: string, mcpUrl: string, t: (key: string) => string) {
  return [
    {
      key: 'claude',
      label: 'Claude Code / Claude Desktop',
      filename: t('profileCenter.apiKey.mcpFileClaude'),
      language: 'json',
      content: JSON.stringify(
        {
          mcpServers: {
            'qzt-erp': {
              type: 'http',
              url: mcpUrl,
              headers: { Authorization: `Bearer ${apiKey}` },
            },
          },
        },
        null,
        2,
      ),
    },
    {
      key: 'codex',
      label: 'Codex CLI (OpenAI)',
      filename: '~/.codex/config.toml',
      language: 'toml',
      content: `[mcp_servers.qzt-erp]\ntransport = "http"\nurl = "${mcpUrl}"\nauth_token = "${apiKey}"`,
    },
    {
      key: 'cursor',
      label: 'Cursor',
      filename: t('profileCenter.apiKey.mcpFileCursor'),
      language: 'json',
      content: JSON.stringify(
        {
          mcpServers: {
            'qzt-erp': {
              url: mcpUrl,
              headers: { Authorization: `Bearer ${apiKey}` },
            },
          },
        },
        null,
        2,
      ),
    },
    {
      key: 'vscode',
      label: 'VS Code (GitHub Copilot)',
      filename: 'settings.json → github.copilot.chat.mcp.servers',
      language: 'json',
      content: JSON.stringify(
        {
          'qzt-erp': {
            type: 'http',
            url: mcpUrl,
            headers: { Authorization: `Bearer ${apiKey}` },
          },
        },
        null,
        2,
      ),
    },
    {
      key: 'workbuddy',
      label: 'WorkBuddy',
      filename: t('profileCenter.apiKey.mcpFileWorkbuddy'),
      language: 'json',
      content: JSON.stringify(
        {
          mcpServers: {
            xingjian: {
              type: 'http',
              url: mcpUrl,
              headers: { Authorization: `Bearer ${apiKey}` },
            },
          },
        },
        null,
        2,
      ),
    },
    {
      key: 'wecom',
      label: t('profileCenter.apiKey.mcpLabelWecom'),
      filename: t('profileCenter.apiKey.mcpFileWecom'),
      language: 'json',
      // 企微连接器「通过 JSON 导入」口径:每次仅支持 1 个连接器,type 固定 streamableHttp
      content: JSON.stringify(
        {
          mcpServers: {
            xingjian: {
              type: 'streamableHttp',
              url: mcpUrl,
              headers: { Authorization: `Bearer ${apiKey}` },
            },
          },
        },
        null,
        2,
      ),
    },
  ]
}

/** MCP 配置展示区:Collapse 折叠,每个客户端一个面板,代码块可一键复制 */
function McpConfigSection({ apiKey, mcpUrl }: { apiKey: string; mcpUrl: string }) {
  const { t } = useTranslation('layout')
  const { token } = theme.useToken()
  const configs = buildMcpConfigs(apiKey, mcpUrl, t)
  return (
    <Collapse
      ghost
      items={configs.map((c) => ({
        key: c.key,
        label: (
          <span>
            <Typography.Text strong>{c.label}</Typography.Text>{' '}
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {c.filename}
            </Typography.Text>
          </span>
        ),
        children: (
          <pre
            style={{
              background: token.colorFillQuaternary,
              color: token.colorText,
              padding: 12,
              borderRadius: 6,
              fontSize: 12,
              margin: 0,
              overflowX: 'auto',
              position: 'relative',
            }}
          >
            <Typography.Text
              copyable={{ text: c.content }}
              style={{ position: 'absolute', top: 4, right: 8 }}
            />
            {c.content}
          </pre>
        ),
      }))}
    />
  )
}

/** 可用模块勾选组:label 带「全选/清空」快捷切换 */
function ToolsetCheckboxGroup({
  options,
  extra,
}: {
  options: { label: React.ReactNode; value: string }[]
  extra?: string
}) {
  const form = Form.useFormInstance<{ name: string; toolsets?: string[] }>()
  const selected = Form.useWatch('toolsets', form) ?? []
  const { t } = useTranslation('layout')
  const allSelected = options.length > 0 && selected.length >= options.length
  return (
    <ProFormCheckbox.Group
      name="toolsets"
      label={
        <span>
          {t('profileCenter.apiKey.toolsetGroupLabel')}
          <Typography.Link
            style={{ marginLeft: 8 }}
            onClick={(e) => {
              e.preventDefault()
              form.setFieldsValue({ toolsets: allSelected ? [] : options.map((o) => o.value) })
            }}
          >
            {allSelected ? t('profileCenter.apiKey.clearAll') : t('profileCenter.apiKey.selectAll')}
          </Typography.Link>
        </span>
      }
      options={options}
      extra={extra}
      fieldProps={{
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          rowGap: 4,
        },
      }}
    />
  )
}

/** API Key 管理 */
export function ApiKeyTab() {
  const { t } = useTranslation('layout')
  const { token } = theme.useToken()
  const [keys, setKeys] = useState<SysApiKey[]>([])
  const [catalog, setCatalog] = useState<McpToolset[]>([])
  const [loading, setLoading] = useState(false)
  const [created, setCreated] = useState<CreateApiKeyResult | null>(null)
  // WorkBuddy 接入:技能包下载 + 连接授权码(IDP 一键签 Key)
  const [wbOpen, setWbOpen] = useState(false)
  const [wbCode, setWbCode] = useState<CreateConnectCodeResult | null>(null)
  const [wbGenerating, setWbGenerating] = useState(false)
  // 创建 Key 弹窗受控:企微接入入口复用同一弹窗,但预填名称便于识别用途
  const [createOpen, setCreateOpen] = useState(false)
  const [createInitialName, setCreateInitialName] = useState<string | undefined>(undefined)
  // MCP 服务地址:优先取站点配置,留空兜底当前站点 origin + /mcp(私有化部署同域场景开箱即用)
  const [mcpUrl, setMcpUrl] = useState(`${window.location.origin}/mcp`)

  const load = async () => {
    setLoading(true)
    try {
      const [list, sets, sc] = await Promise.all([listApiKeys(), getApiKeyToolsets(), getSiteConfig()])
      setKeys(list ?? [])
      setCatalog(sets ?? [])
      if (sc?.mcp_url) setMcpUrl(sc.mcp_url)
    } catch {
      // 错误已由拦截器提示
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const onDisable = async (id: number) => {
    await disableApiKey(id)
    message.success(t('profileCenter.apiKey.disabled'))
    load()
  }

  const onDelete = async (id: number) => {
    await deleteApiKey(id)
    message.success(t('profileCenter.apiKey.deleted'))
    load()
  }

  // 工具集勾选项:短标签「主名(工具数)」三列对齐,悬浮看功能明细
  const toolsetOptions = catalog.map((t) => {
    const main = t.name.split(/[(（]/)[0].trim()
    return {
      label: (
        <Tooltip title={t.name}>
          <span>{main}({t.tool_count})</span>
        </Tooltip>
      ),
      value: t.key,
    }
  })

  // 工具集展示:空 = 不限制(全部);否则显示数量,hover 看明细
  const renderToolsets = (toolsets?: string[]) => {
    if (!toolsets || toolsets.length === 0) return <Tag color="geekblue">{t('profileCenter.apiKey.allTools')}</Tag>
    const names = toolsets.map((k) => catalog.find((item) => item.key === k)?.name || k)
    return (
      <Tooltip title={names.join(t('profileCenter.apiKey.toolsetJoiner'))}>
        <Tag color="cyan">{t('profileCenter.apiKey.moduleCount', { n: toolsets.length })}</Tag>
      </Tooltip>
    )
  }

  // WorkBuddy:生成一次性连接授权码;激活命令的 base_url 从站点 MCP 地址剥离 /mcp 动态拼装
  const onGenerateConnectCode = async () => {
    setWbGenerating(true)
    try {
      const res = await createConnectCode()
      setWbCode(res)
    } catch {
      // 错误已由拦截器提示(演示模式/演示账号护栏文案)
    } finally {
      setWbGenerating(false)
    }
  }
  const connectBaseUrl = mcpUrl.replace(/\/mcp\/?$/, '')
  const activateCmd = wbCode
    ? `python3 scripts/xingjian_client.py activate --base-url ${connectBaseUrl} --code ${wbCode.code}`
    : ''
  const closeWbModal = () => {
    setWbOpen(false)
    setWbCode(null)
  }

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Space>
          <ModalForm<{ name: string; toolsets?: string[] }>
            title={createInitialName ? t('profileCenter.apiKey.createTitleWecom') : t('profileCenter.apiKey.createTitle')}
            open={createOpen}
            onOpenChange={setCreateOpen}
            modalProps={{ destroyOnHidden: true }}
            initialValues={createInitialName ? { name: createInitialName } : undefined}
            onFinish={async (values) => {
              const res = await createApiKey(values.name, values.toolsets ?? [])
              setCreated(res)
              load()
              return true
            }}
          >
            <ProFormText
              name="name"
              label={t('profileCenter.apiKey.nameLabel')}
              placeholder={t('profileCenter.apiKey.namePlaceholder')}
              rules={[{ required: true, message: t('profileCenter.apiKey.nameRequired') }]}
            />
            <ToolsetCheckboxGroup
              options={toolsetOptions}
              extra={t('profileCenter.apiKey.toolsetExtraCreate')}
            />
          </ModalForm>
          <Button
            icon={<KeyOutlined />}
            onClick={() => {
              setCreateInitialName(undefined)
              setCreateOpen(true)
            }}
          >
            {t('profileCenter.apiKey.createBtn')}
          </Button>
          <Button
            type="primary"
            icon={<WechatOutlined />}
            onClick={() => {
              // 企微连接器一次导入一个 Key,预填名称便于事后在列表里识别来源
              setCreateInitialName('企微连接器')
              setCreateOpen(true)
            }}
          >
            {t('profileCenter.apiKey.wecomEntry')}
          </Button>
          <Button icon={<DownloadOutlined />} onClick={() => setWbOpen(true)}>
            {t('profileCenter.apiKey.workbuddyEntry')}
          </Button>
        </Space>
      </div>
      <Table<SysApiKey>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={keys}
        pagination={false}
        columns={[
          { title: t('profileCenter.apiKey.colName'), dataIndex: 'name' },
          { title: t('profileCenter.apiKey.colPrefix'), dataIndex: 'key_prefix', width: 100 },
          {
            title: t('profileCenter.apiKey.colToolsets'),
            dataIndex: 'toolsets',
            width: 110,
            render: (v: string[]) => renderToolsets(v),
          },
          {
            title: t('profileCenter.apiKey.colLastUsed'),
            dataIndex: 'last_used_at',
            width: 150,
            render: (v: string | null) => v || t('profileCenter.apiKey.neverUsed'),
          },
          {
            title: t('profileCenter.apiKey.colExpiresAt'),
            dataIndex: 'expires_at',
            width: 150,
            render: (v: string | null) => v || t('profileCenter.apiKey.neverExpires'),
          },
          {
            title: t('profileCenter.apiKey.colStatus'),
            dataIndex: 'status',
            width: 70,
            render: (v: number) =>
              v === 1 ? <Tag color="green">{t('profileCenter.apiKey.statusEnabled')}</Tag> : <Tag>{t('profileCenter.apiKey.statusDisabled')}</Tag>,
          },
          {
            title: t('profileCenter.apiKey.colAction'),
            key: 'action',
            width: 140,
            render: (_, record) => (
              <Space size={4}>
                <ModalForm<{ name: string; toolsets?: string[] }>
                  title={t('profileCenter.apiKey.editTitle')}
                  trigger={
                    <Button type="link" size="small" icon={<EditOutlined />}>
                      {t('profileCenter.apiKey.editBtn')}
                    </Button>
                  }
                  modalProps={{ destroyOnHidden: true }}
                  initialValues={{ name: record.name, toolsets: record.toolsets ?? [] }}
                  onFinish={async (values) => {
                    await updateApiKey(record.id, {
                      name: values.name,
                      toolsets: values.toolsets ?? [],
                    })
                    message.success(t('profileCenter.apiKey.updated'))
                    load()
                    return true
                  }}
                >
                  <ProFormText
                    name="name"
                    label={t('profileCenter.apiKey.nameLabel')}
                    rules={[{ required: true, message: t('profileCenter.apiKey.nameRequired') }]}
                  />
                  <ToolsetCheckboxGroup
                    options={toolsetOptions}
                    extra={t('profileCenter.apiKey.toolsetExtraEdit')}
                  />
                </ModalForm>
                {record.status === 1 && (
                  <Popconfirm title={t('profileCenter.apiKey.disableConfirm')} onConfirm={() => onDisable(record.id)}>
                    <Button type="link" size="small">
                      {t('profileCenter.apiKey.disableBtn')}
                    </Button>
                  </Popconfirm>
                )}
                <Popconfirm title={t('profileCenter.apiKey.deleteConfirm')} onConfirm={() => onDelete(record.id)}>
                  <Button type="link" size="small" danger>
                    {t('profileCenter.apiKey.deleteBtn')}
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      <Collapse
        size="small"
        style={{ marginTop: 16 }}
        items={[
          {
            key: 'mcp',
            label: (
              <span>
                {t('profileCenter.apiKey.mcpSectionTitle')}
                <Typography.Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                  {t('profileCenter.apiKey.mcpClients')}
                </Typography.Text>
              </span>
            ),
            children: (
              <>
                <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
                  {t('profileCenter.apiKey.mcpIntroBefore')}
                  <Typography.Text code copyable>
                    {mcpUrl}
                  </Typography.Text>
                  {t('profileCenter.apiKey.mcpIntroMid')}
                  <Typography.Text code>YOUR_API_KEY</Typography.Text>
                  {t('profileCenter.apiKey.mcpIntroAfter')}
                </Typography.Paragraph>
                <McpConfigSection apiKey="YOUR_API_KEY" mcpUrl={mcpUrl} />
              </>
            ),
          },
        ]}
      />
      <Modal
        title={t('profileCenter.apiKey.createdTitle')}
        open={!!created}
        width={560}
        footer={
          <Button type="primary" onClick={() => setCreated(null)}>
            {t('profileCenter.apiKey.savedConfirmBtn')}
          </Button>
        }
        onCancel={() => setCreated(null)}
      >
        <Alert
          type="warning"
          showIcon
          message={t('profileCenter.apiKey.plaintextWarning')}
          style={{ marginBottom: 16 }}
        />
        <Typography.Paragraph style={{ wordBreak: 'break-all' }}>
          <Typography.Text copyable strong>
            {created?.api_key}
          </Typography.Text>
        </Typography.Paragraph>
        <Divider style={{ margin: '16px 0' }} />
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          {t('profileCenter.apiKey.mcpClientConfigTitle')}
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 4 }}>
          {t('profileCenter.apiKey.mcpClientConfigDesc')}
        </Typography.Paragraph>
        {created?.api_key && <McpConfigSection apiKey={created.api_key} mcpUrl={mcpUrl} />}
      </Modal>
      <Modal
        title={t('profileCenter.apiKey.workbuddyEntry')}
        open={wbOpen}
        width={560}
        footer={
          <Button type="primary" onClick={closeWbModal}>
            {t('profileCenter.apiKey.finishBtn')}
          </Button>
        }
        onCancel={closeWbModal}
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          {t('profileCenter.apiKey.wbIntro')}
        </Typography.Paragraph>
        <ol style={{ paddingLeft: 20, fontSize: 13, lineHeight: 2, margin: '8px 0 12px' }}>
          <li>{t('profileCenter.apiKey.wbStep1')}</li>
          <li>{t('profileCenter.apiKey.wbStep2')}</li>
          <li>
            {t('profileCenter.apiKey.wbStep3Before')}
            <b>{t('profileCenter.apiKey.wbStep3FullKey')}</b>
            {t('profileCenter.apiKey.wbStep3After')}
          </li>
        </ol>
        <Space style={{ marginBottom: 12 }}>
          <Button icon={<DownloadOutlined />} href="/xingjian-connect.zip" download>
            {t('profileCenter.apiKey.wbDownloadBtn')}
          </Button>
          <Button type="primary" icon={<KeyOutlined />} loading={wbGenerating} onClick={onGenerateConnectCode}>
            {t('profileCenter.apiKey.wbGenCodeBtn')}
          </Button>
        </Space>
        {wbCode && (
          <>
            <Divider style={{ margin: '8px 0' }} />
            <Alert
              type="info"
              showIcon
              message={t('profileCenter.apiKey.wbCodeValid')}
              style={{ marginBottom: 12 }}
            />
            <Typography.Paragraph style={{ marginBottom: 4 }}>
              {t('profileCenter.apiKey.wbCodeLabel')}<Typography.Text copyable code>{wbCode.code}</Typography.Text>
            </Typography.Paragraph>
            <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 4 }}>
              {t('profileCenter.apiKey.wbActivateCmdLabel')}
            </Typography.Paragraph>
            <pre
              style={{
                background: token.colorFillQuaternary,
                color: token.colorText,
                padding: 12,
                borderRadius: 6,
                fontSize: 12,
                margin: 0,
                overflowX: 'auto',
                position: 'relative',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
              }}
            >
              <Typography.Text copyable style={{ position: 'absolute', top: 4, right: 8 }} />
              {activateCmd}
            </pre>
          </>
        )}
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}>
          {t('profileCenter.apiKey.wbFooterNote')}
        </Typography.Paragraph>
      </Modal>
    </div>
  )
}

/** 个人中心抽屉,受控组件,可在布局与页面中复用 */
export default function ProfileCenter({ open, onClose }: ProfileCenterProps) {
  const { t } = useTranslation('layout')
  return (
    <Drawer title={t('profileCenter.title')} width={520} open={open} onClose={onClose} destroyOnHidden>
      <Tabs
        items={[
          { key: 'basic', label: t('profileCenter.tabBasic'), children: <BasicInfoTab /> },
          { key: 'password', label: t('profileCenter.tabPassword'), children: <PasswordTab onClose={onClose} /> },
          { key: 'twofa', label: t('profileCenter.tabTwoFactor'), children: <TwoFactorTab /> },
          { key: 'devices', label: t('profileCenter.tabDevice'), children: <DeviceTab /> },
          { key: 'wecom', label: t('profileCenter.tabWecom'), children: <WecomTab /> },
          { key: 'apikey', label: 'API Key', children: <ApiKeyTab /> },
        ]}
      />
    </Drawer>
  )
}
