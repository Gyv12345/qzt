import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Avatar, Button, Card, Col, Form, Input, Progress, Select, Space, Tag } from 'antd'
import { BellOutlined } from '@ant-design/icons'
import {
  ProForm,
  ProFormDigit,
  ProFormSwitch,
  ProFormText,
  ProFormTextArea,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { getContactSyncStatus, triggerContactSync } from '../../../services/enterprise'
import {
  batchUpdateConfigs,
  createOauthConfig,
  getTianyanchaConfig,
  listConfigs,
  listOauthConfigs,
  refreshConfigCache,
  setOauthConfigEnable,
  updateOauthConfig,
  updateTianyanchaConfig,
} from '../../../services/system'
import type {
  ContactSyncStatus,
  OauthConfigPayload,
  SysOauthConfig,
  TianyanchaConfig,
} from '../../../types'

/**
 * 第三方应用配置页(企业微信 / 钉钉 / 飞书 / 微信服务号 / 天眼查)。
 *
 * 企业微信一套凭证(CorpID + Secret + AgentID)统一服务于:
 *  1) 扫码登录 —— OAuth 回调到 redirect_uri
 *  2) SCRM —— 通讯录/客户等 API
 *  3) 消息通知 —— 应用消息推送(notify.pushWecom 亦从此处读凭证 + enabled)
 *
 * 钉钉/飞书(provider='dingtalk'/'feishu')服务扫码登录与通讯录同步:
 * 凭证同存 sys_oauth_config(钉钉 AgentId 序列化进 extra.agent_id),
 * 通讯录同步为异步 job(POST /enterprise/contact-sync/{platform}),结果以状态接口为准。
 */

interface WecomFormValues {
  enabled: boolean
  name: string
  app_id: string
  /** 留空表示不修改(后端不回填,脱敏) */
  app_secret: string
  agent_id: string
  redirect_uri: string
  extra: string
  remark: string
}

interface WechatFormValues {
  enabled: boolean
  app_id: string
  app_secret: string
  redirect_uri: string
  template_id: string
  remark: string
}

interface TianyanchaFormValues {
  /** MCP 端点 URL(已配置时为脱敏尾段,修改需输入完整 URL) */
  endpoint: string
  /** 留空表示不修改(脱敏回显 ****尾4) */
  api_key: string
  daily_limit?: number
}

interface DingtalkFormValues {
  enabled: boolean
  /** 钉钉开放平台 AppKey(存 sys_oauth_config.app_id) */
  app_id: string
  /** 留空表示不修改(后端不回填,脱敏) */
  app_secret: string
  /** 应用 AgentId(序列化进 extra.agent_id) */
  agent_id: string
  remark: string
}

interface FeishuFormValues {
  enabled: boolean
  /** 飞书开放平台 App ID(存 sys_oauth_config.app_id) */
  app_id: string
  /** 留空表示不修改(后端不回填,脱敏) */
  app_secret: string
  remark: string
}

const DEFAULT_REDIRECT = 'https://m.devlovecode.com/auth/wecom/bind'
const DEFAULT_WECHAT_REDIRECT = 'https://m.devlovecode.com/auth/wechat/callback'

/** 站外推送通道 sys_config 键(企业微信默认,可选钉钉/飞书/不推送) */
const NOTIFY_CHANNEL_KEY = 'notify.external_channel'

/** 站外推送通道选项(通知卡片 Select 与 extra 标签共用;label 为 i18n key,渲染时经 t() 翻译) */
const CHANNEL_OPTIONS = [
  { value: 'wecom', labelKey: 'oauth.channel.wecom' },
  { value: 'dingtalk', labelKey: 'oauth.channel.dingtalk' },
  { value: 'feishu', labelKey: 'oauth.channel.feishu' },
  { value: 'none', labelKey: 'oauth.channel.none' },
]

/** 平台元信息(平台 Tab 磁贴 + 各配置卡头像/标题共用;文案均为 i18n key,渲染时经 t() 翻译) */
interface PlatformMeta {
  key: string
  /** 头像字母 i18n key(notify 卡用图标,不渲染) */
  letterKey: string
  color: string
  /** 平台名 i18n key */
  nameKey: string
  /** 磁贴描述 i18n key */
  descKey: string
  /** 配置卡片标题 i18n key */
  titleKey: string
}

const PLATFORMS: PlatformMeta[] = [
  {
    key: 'wecom',
    letterKey: 'oauth.platform.wecom.letter',
    color: '#2f54eb',
    nameKey: 'oauth.platform.wecom.name',
    descKey: 'oauth.platform.wecom.desc',
    titleKey: 'oauth.platform.wecom.title',
  },
  {
    key: 'dingtalk',
    letterKey: 'oauth.platform.dingtalk.letter',
    color: '#1677ff',
    nameKey: 'oauth.platform.dingtalk.name',
    descKey: 'oauth.platform.dingtalk.desc',
    titleKey: 'oauth.platform.dingtalk.title',
  },
  {
    key: 'feishu',
    letterKey: 'oauth.platform.feishu.letter',
    color: '#13c2c2',
    nameKey: 'oauth.platform.feishu.name',
    descKey: 'oauth.platform.feishu.desc',
    titleKey: 'oauth.platform.feishu.title',
  },
  {
    key: 'wechat_mp',
    letterKey: 'oauth.platform.wechat.letter',
    color: '#07c160',
    nameKey: 'oauth.platform.wechat.name',
    descKey: 'oauth.platform.wechat.desc',
    titleKey: 'oauth.platform.wechat.title',
  },
  {
    key: 'tianyancha',
    letterKey: 'oauth.platform.tianyancha.letter',
    color: '#fa8c16',
    nameKey: 'oauth.platform.tianyancha.name',
    descKey: 'oauth.platform.tianyancha.desc',
    titleKey: 'oauth.platform.tianyancha.title',
  },
]

/** 功能与消息通知 Tab(非平台配置:站外推送通道选择 + 通知事件说明) */
const NOTIFY_TAB: PlatformMeta = {
  key: 'notify',
  letterKey: 'oauth.platform.notify.letter',
  color: '#faad14',
  nameKey: 'oauth.notify.name',
  descKey: 'oauth.notify.desc',
  titleKey: 'oauth.notify.title',
}

/** 平台 Tab 全集(5 个平台 + 消息通知);顶部磁贴即切换器 */
const TABS: PlatformMeta[] = [...PLATFORMS, NOTIFY_TAB]

type PlatformStatus = 'on' | 'off' | 'unset'

/** 平台状态 → Tag 颜色/文案(天眼查 on 态文案覆写为「已配置」) */
const STATUS_META: Record<PlatformStatus, { tag: 'success' | 'warning' | 'default'; key: string }> = {
  on: { tag: 'success', key: 'oauth.status.on' },
  off: { tag: 'warning', key: 'oauth.status.off' },
  unset: { tag: 'default', key: 'oauth.status.unset' },
}

/** 卡片脚注文档盒(统一底色/字号,深浅色均走 token 变量) */
const DOC_BOX: CSSProperties = {
  background: 'var(--ant-color-fill-quaternary)',
  borderRadius: 8,
  padding: '10px 14px',
  fontSize: 13,
  lineHeight: 1.9,
  color: 'var(--ant-color-text-secondary)',
}

/** 卡片脚注说明块(DOC_BOX 容器) */
function Tips({ children }: { children: ReactNode }) {
  return <div style={{ ...DOC_BOX, marginTop: 12 }}>{children}</div>
}

/** 平台启用状态推导(未建记录 = 未配置) */
const statusOf = (rec: SysOauthConfig | null): PlatformStatus =>
  !rec?.id ? 'unset' : rec.enabled === 1 ? 'on' : 'off'

export default function OauthConfigPage() {
  const { message } = App.useApp()
  const { t } = useTranslation('sysPlatform')
  /** 当前激活的配置 Tab(平台 key;notify = 功能与消息通知说明) */
  const [activeTab, setActiveTab] = useState('wecom')
  const [form] = Form.useForm<WecomFormValues>()
  const [loading, setLoading] = useState(false)
  /** 当前企业微信配置记录(单例:provider=wecom 的第一条) */
  const [record, setRecord] = useState<SysOauthConfig | null>(null)

  const [wxForm] = Form.useForm<WechatFormValues>()
  const [wxLoading, setWxLoading] = useState(false)
  /** 当前微信服务号配置记录(单例:provider=wechat_mp 的第一条) */
  const [wxRecord, setWxRecord] = useState<SysOauthConfig | null>(null)

  const [tycForm] = Form.useForm<TianyanchaFormValues>()
  const [tycLoading, setTycLoading] = useState(false)
  /** 天眼查 MCP 配置(endpoint 脱敏、api_key 不回显) */
  const [tycConfig, setTycConfig] = useState<TianyanchaConfig | null>(null)

  const [ddForm] = Form.useForm<DingtalkFormValues>()
  const [ddLoading, setDdLoading] = useState(false)
  /** 当前钉钉配置记录(单例:provider=dingtalk 的第一条) */
  const [ddRecord, setDdRecord] = useState<SysOauthConfig | null>(null)

  const [fsForm] = Form.useForm<FeishuFormValues>()
  const [fsLoading, setFsLoading] = useState(false)
  /** 当前飞书配置记录(单例:provider=feishu 的第一条) */
  const [fsRecord, setFsRecord] = useState<SysOauthConfig | null>(null)

  /** 各平台通讯录同步状态(platform → status) */
  const [syncStatus, setSyncStatus] = useState<Record<string, ContactSyncStatus>>({})
  /** 触发同步后的进行中标记(按钮 loading) */
  const [syncing, setSyncing] = useState<Record<string, boolean>>({})
  const syncPollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  /** 站外推送通道(notify.external_channel:wecom/dingtalk/feishu/none) */
  const [channel, setChannel] = useState('wecom')
  const [channelSaving, setChannelSaving] = useState(false)

  const loadTianyancha = async () => {
    const cfg = await getTianyanchaConfig()
    setTycConfig(cfg)
    tycForm.setFieldsValue({
      endpoint: cfg?.endpoint ?? '',
      api_key: '', // 不回填,留空表示不修改
      daily_limit: cfg?.daily_limit || undefined,
    })
  }

  const load = async () => {
    const list = await listOauthConfigs()
    const rec = list.find((c) => c.provider === 'wecom') ?? null
    setRecord(rec)
    form.setFieldsValue({
      enabled: rec?.enabled === 1,
      name: rec?.name ?? '企业微信',
      app_id: rec?.app_id ?? '',
      app_secret: '', // 不回填,留空表示不修改
      agent_id: rec?.agent_id ?? '',
      redirect_uri: rec?.redirect_uri || DEFAULT_REDIRECT,
      extra: rec?.extra ?? '',
      remark: rec?.remark ?? '',
    })

    const wxRec = list.find((c) => c.provider === 'wechat_mp') ?? null
    setWxRecord(wxRec)
    let templateID = ''
    try {
      templateID = JSON.parse(wxRec?.extra || '{}')?.template_id ?? ''
    } catch {
      templateID = ''
    }
    wxForm.setFieldsValue({
      enabled: wxRec?.enabled === 1,
      app_id: wxRec?.app_id ?? '',
      app_secret: '',
      redirect_uri: wxRec?.redirect_uri || DEFAULT_WECHAT_REDIRECT,
      template_id: templateID,
      remark: wxRec?.remark ?? '',
    })

    const ddRec = list.find((c) => c.provider === 'dingtalk') ?? null
    setDdRecord(ddRec)
    let ddAgentId = ''
    try {
      ddAgentId = JSON.parse(ddRec?.extra || '{}')?.agent_id ?? ''
    } catch {
      ddAgentId = ''
    }
    ddForm.setFieldsValue({
      enabled: ddRec?.enabled === 1,
      app_id: ddRec?.app_id ?? '',
      app_secret: '', // 不回填,留空表示不修改
      agent_id: ddAgentId,
      remark: ddRec?.remark ?? '',
    })

    const fsRec = list.find((c) => c.provider === 'feishu') ?? null
    setFsRecord(fsRec)
    fsForm.setFieldsValue({
      enabled: fsRec?.enabled === 1,
      app_id: fsRec?.app_id ?? '',
      app_secret: '', // 不回填,留空表示不修改
      remark: fsRec?.remark ?? '',
    })
  }

  /** 拉取各平台通讯录同步状态(失败静默,卡片内保持「尚未同步」展示) */
  const loadSyncStatus = async (): Promise<Record<string, ContactSyncStatus>> => {
    try {
      const list = await getContactSyncStatus()
      const map: Record<string, ContactSyncStatus> = {}
      for (const s of list ?? []) map[s.platform] = s
      setSyncStatus(map)
      return map
    } catch {
      return {}
    }
  }

  const stopSyncPolling = () => {
    if (syncPollRef.current) {
      clearInterval(syncPollRef.current)
      syncPollRef.current = null
    }
  }

  /** 同步为异步 job:触发后轮询状态接口,直到该平台不再是 running(最多 60s) */
  const startSyncPolling = (platform: string) => {
    stopSyncPolling()
    let ticks = 0
    syncPollRef.current = setInterval(async () => {
      ticks += 1
      const map = await loadSyncStatus()
      const st = map[platform]?.status
      if ((st && st !== 'running') || ticks >= 20) {
        stopSyncPolling()
        setSyncing((prev) => ({ ...prev, [platform]: false }))
      }
    }, 3000)
  }

  // 挂载即归零内容区滚动:本页五张卡各带一个密码框,Chrome 系密码管理器
  // 自动填充会把页面滚到含密码字段的卡片(天眼查卡在最底部,表现为「打开就定位到天眼查」);
  // 浏览器 scrollRestoration 恢复旧位置同理被归零。
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('.qzt-content')
    if (main) main.scrollTop = 0
  }, [])

  useEffect(() => {
    load()
    loadTianyancha().catch(() => {
      // 天眼查配置读取失败不阻塞页面,卡片内状态保持未配置展示
    })
    loadSyncStatus()
    // 站外推送通道当前值(键不存在时保持默认企业微信)
    listConfigs()
      .then((cfgs) => {
        const rec = (cfgs ?? []).find((c) => c.key === NOTIFY_CHANNEL_KEY)
        if (rec?.value) setChannel(rec.value)
      })
      .catch(() => {})
    return () => stopSyncPolling()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSaveTianyancha = async (values: TianyanchaFormValues) => {
    setTycLoading(true)
    try {
      await updateTianyanchaConfig({
        endpoint: values.endpoint,
        api_key: values.api_key || '', // 已配置时留空表示不修改
        daily_limit: values.daily_limit || undefined,
      })
      message.success(t('oauth.saved.tianyancha'))
      await loadTianyancha()
    } finally {
      setTycLoading(false)
    }
  }

  const handleSave = async (values: WecomFormValues) => {
    setLoading(true)
    try {
      const payload: OauthConfigPayload = {
        provider: 'wecom',
        name: values.name || undefined,
        app_id: values.app_id || undefined,
        app_secret: values.app_secret || undefined, // 留空表示不修改
        agent_id: values.agent_id || undefined,
        redirect_uri: values.redirect_uri || undefined,
        extra: values.extra || undefined,
        remark: values.remark || undefined,
      }
      let id = record?.id
      if (id) {
        await updateOauthConfig(id, payload)
      } else {
        await createOauthConfig(payload)
        const list = await listOauthConfigs()
        id = list.find((c) => c.provider === 'wecom')?.id
      }
      // 启用状态单独同步(setOauthConfigEnable 幂等)
      if (id) {
        await setOauthConfigEnable(id, values.enabled ? 1 : 0)
      }
      message.success(t('oauth.saved.wecom'))
      await load()
    } finally {
      setLoading(false)
    }
  }

  const handleSaveWechat = async (values: WechatFormValues) => {
    setWxLoading(true)
    try {
      // template_id 序列化进 extra(保留 extra 里已有的其他键)
      let extra: Record<string, unknown> = {}
      try {
        extra = JSON.parse(wxRecord?.extra || '{}') ?? {}
      } catch {
        extra = {}
      }
      extra.template_id = values.template_id || ''
      const payload: OauthConfigPayload = {
        provider: 'wechat_mp',
        name: '微信服务号(通知+免登录)',
        app_id: values.app_id || undefined,
        app_secret: values.app_secret || undefined, // 留空表示不修改
        redirect_uri: values.redirect_uri || undefined,
        extra: JSON.stringify(extra),
        remark: values.remark || undefined,
      }
      let id = wxRecord?.id
      if (id) {
        await updateOauthConfig(id, payload)
      } else {
        await createOauthConfig(payload)
        const list = await listOauthConfigs()
        id = list.find((c) => c.provider === 'wechat_mp')?.id
      }
      if (id) {
        await setOauthConfigEnable(id, values.enabled ? 1 : 0)
      }
      message.success(t('oauth.saved.wechat'))
      await load()
    } finally {
      setWxLoading(false)
    }
  }

  const handleSaveDingtalk = async (values: DingtalkFormValues) => {
    setDdLoading(true)
    try {
      // AgentId 序列化进 extra(保留 extra 里已有的其他键)
      let extra: Record<string, unknown> = {}
      try {
        extra = JSON.parse(ddRecord?.extra || '{}') ?? {}
      } catch {
        extra = {}
      }
      extra.agent_id = values.agent_id || ''
      const payload: OauthConfigPayload = {
        provider: 'dingtalk',
        name: '钉钉',
        app_id: values.app_id || undefined,
        app_secret: values.app_secret || undefined, // 留空表示不修改
        extra: JSON.stringify(extra),
        remark: values.remark || undefined,
      }
      let id = ddRecord?.id
      if (id) {
        await updateOauthConfig(id, payload)
      } else {
        await createOauthConfig(payload)
        const list = await listOauthConfigs()
        id = list.find((c) => c.provider === 'dingtalk')?.id
      }
      if (id) {
        await setOauthConfigEnable(id, values.enabled ? 1 : 0)
      }
      message.success(t('oauth.saved.dingtalk'))
      await load()
    } finally {
      setDdLoading(false)
    }
  }

  const handleSaveFeishu = async (values: FeishuFormValues) => {
    setFsLoading(true)
    try {
      const payload: OauthConfigPayload = {
        provider: 'feishu',
        name: '飞书',
        app_id: values.app_id || undefined,
        app_secret: values.app_secret || undefined, // 留空表示不修改
        remark: values.remark || undefined,
      }
      let id = fsRecord?.id
      if (id) {
        await updateOauthConfig(id, payload)
      } else {
        await createOauthConfig(payload)
        const list = await listOauthConfigs()
        id = list.find((c) => c.provider === 'feishu')?.id
      }
      if (id) {
        await setOauthConfigEnable(id, values.enabled ? 1 : 0)
      }
      message.success(t('oauth.saved.feishu'))
      await load()
    } finally {
      setFsLoading(false)
    }
  }

  /** 手动触发通讯录同步(异步 job,结果以状态接口为准) */
  const handleSync = async (platform: 'dingtalk' | 'feishu') => {
    setSyncing((prev) => ({ ...prev, [platform]: true }))
    try {
      await triggerContactSync(platform)
      message.success(t('oauth.sync.started'))
      await loadSyncStatus()
      startSyncPolling(platform)
    } catch {
      setSyncing((prev) => ({ ...prev, [platform]: false }))
    }
  }

  /** 卡片底部:同步按钮 + 最近一次同步状态小字(DOC_BOX 样式行) */
  const renderSyncFooter = (platform: 'dingtalk' | 'feishu') => {
    const st = syncStatus[platform]
    return (
      <div
        style={{
          ...DOC_BOX,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginTop: 12,
        }}
      >
        <Button
          size="small"
          loading={!!syncing[platform]}
          onClick={() => handleSync(platform)}
        >
          {t('oauth.sync.button')}
        </Button>
        {st ? (
          <>
            <Tag
              color={
                st.status === 'success' ? 'success' : st.status === 'running' ? 'processing' : 'error'
              }
              style={{ marginInlineEnd: 0 }}
            >
              {st.status === 'success'
                ? t('oauth.sync.lastSuccess')
                : st.status === 'running'
                  ? t('oauth.sync.running')
                  : t('oauth.sync.lastFailed')}
            </Tag>
            <span>{t('oauth.sync.lastSyncAt', { time: st.last_run_time || '-' })}</span>
            {st.summary ? <span>{st.summary}</span> : null}
          </>
        ) : (
          <span>{t('oauth.sync.never')}</span>
        )}
      </div>
    )
  }

  const handleSaveChannel = async () => {
    setChannelSaving(true)
    try {
      await batchUpdateConfigs([{ key: NOTIFY_CHANNEL_KEY, value: channel }])
      await refreshConfigCache().catch(() => {})
      message.success(t('oauth.saved.channel'))
    } finally {
      setChannelSaving(false)
    }
  }

  /** 概览磁贴/卡片头部的状态展示辅助(仅展示层,不改动任何状态) */
  const platformRecords: Record<string, SysOauthConfig | null> = {
    wecom: record,
    dingtalk: ddRecord,
    feishu: fsRecord,
    wechat_mp: wxRecord,
  }
  const statusText = (key: string, status: PlatformStatus): string =>
    key === 'tianyancha' && status === 'on' ? t('oauth.status.configured') : t(STATUS_META[status].key)
  const statusTag = (key: string, status: PlatformStatus) => (
    <Tag color={STATUS_META[status].tag}>{statusText(key, status)}</Tag>
  )
  const cardTitle = (key: string) => {
    const p = PLATFORMS.find((m) => m.key === key)!
    return (
      <Space size={10}>
        <Avatar
          shape="square"
          size={26}
          style={{ background: p.color, borderRadius: 6, fontSize: 13, fontWeight: 600 }}
        >
          {t(p.letterKey)}
        </Avatar>
        {t(p.titleKey)}
      </Space>
    )
  }

  return (
    <div>
      {/* 平台 Tab:顶部磁贴即切换器,点击切换下方配置内容(仅渲染当前 Tab 的卡片) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
          marginBottom: 16,
        }}
      >
        {TABS.map((p) => {
          const active = activeTab === p.key
          const st: PlatformStatus | null =
            p.key === 'notify'
              ? null
              : p.key === 'tianyancha'
                ? tycConfig?.configured
                  ? 'on'
                  : 'unset'
                : statusOf(platformRecords[p.key])
          return (
            <Card
              key={p.key}
              size="small"
              hoverable
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab(p.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setActiveTab(p.key)
                }
              }}
              style={{
                cursor: 'pointer',
                borderColor: active ? 'var(--ant-color-primary)' : undefined,
                background: active ? 'var(--ant-color-primary-bg)' : undefined,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar shape="square" size={40} style={{ background: p.color, borderRadius: 10, flexShrink: 0 }}>
                  {p.key === 'notify' ? <BellOutlined /> : t(p.letterKey)}
                </Avatar>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{t(p.nameKey)}</span>
                    {p.key === 'notify' ? (
                      <Tag color="processing" style={{ marginInlineEnd: 0 }}>
                        {CHANNEL_OPTIONS.find((o) => o.value === channel)?.labelKey
                          ? t(CHANNEL_OPTIONS.find((o) => o.value === channel)!.labelKey)
                          : channel}
                      </Tag>
                    ) : (
                      <Tag color={STATUS_META[st as PlatformStatus].tag} style={{ marginInlineEnd: 0 }}>
                        {statusText(p.key, st as PlatformStatus)}
                      </Tag>
                    )}
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      fontSize: 12,
                      color: 'var(--ant-color-text-tertiary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {t(p.descKey)}
                  </div>
                </div>
              </div>
            </Card>
          )
        })}
      </div>

            {activeTab === 'wecom' && (
      <Card
        id="oauth-card-wecom"
        title={cardTitle('wecom')}
        extra={statusTag('wecom', statusOf(record))}
        style={{ marginBottom: 16, scrollMarginTop: 8 }}
      >
        <ProForm<WecomFormValues>
          form={form}
          grid
          onFinish={handleSave}
          submitter={{
            render: () => (
              <Auth perm="system:oauth:edit">
                <Button type="primary" loading={loading} onClick={() => form.submit()}>
                  {t('oauth.saveConfig')}
                </Button>
              </Auth>
            ),
          }}
        >
          <ProFormSwitch
            name="enabled"
            label={t('oauth.field.enabled')}
            tooltip={t('oauth.wecom.enabledTooltip')}
            fieldProps={{ checkedChildren: t('oauth.field.enabled'), unCheckedChildren: t('oauth.field.disabled') }}
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="name"
            label={t('oauth.field.name')}
            placeholder={t('oauth.field.namePlaceholder')}
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="app_id"
            label={t('oauth.wecom.corpId')}
            placeholder={t('oauth.wecom.corpIdPlaceholder')}
            rules={[{ required: true, message: t('oauth.wecom.corpIdRequired') }]}
            colProps={{ span: 12 }}
          />
          <Col span={12}>
            <ProForm.Item name="app_secret" label={t('oauth.wecom.secret')}>
              <Input.Password
                placeholder={record?.id ? t('oauth.field.leaveBlank') : t('oauth.wecom.secretPlaceholder')}
                autoComplete="new-password"
              />
            </ProForm.Item>
          </Col>
          <ProFormText
            name="agent_id"
            label={t('oauth.wecom.agentId')}
            placeholder={t('oauth.wecom.agentIdPlaceholder')}
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="redirect_uri"
            label={t('oauth.wecom.redirect')}
            placeholder={DEFAULT_REDIRECT}
            extra={t('oauth.wecom.redirectExtra')}
            colProps={{ span: 12 }}
          />
          <ProFormTextArea
            name="extra"
            label={t('oauth.wecom.extra')}
            tooltip={t('oauth.wecom.extraTooltip')}
            placeholder='{"key":"value"}'
            colProps={{ span: 24 }}
          />
          <ProFormTextArea name="remark" label={t('oauth.field.remark')} placeholder={t('oauth.field.remarkPlaceholder')} colProps={{ span: 24 }} />
        </ProForm>
        <Tips>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.wecom.tip1Title')}</b>
            {t('oauth.wecom.tip1Pre')}
            <code>m.devlovecode.com</code>
            {t('oauth.wecom.tip1Post')}
          </p>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.wecom.tip2Title')}</b>
            {t('oauth.wecom.tip2Pre')}
            <code>external_secret</code>
            {t('oauth.wecom.tip2Post')}
          </p>
        </Tips>
      </Card>
      )}


      {activeTab === 'dingtalk' && (
      <Card
        id="oauth-card-dingtalk"
        title={cardTitle('dingtalk')}
        extra={statusTag('dingtalk', statusOf(ddRecord))}
        style={{ marginBottom: 16, scrollMarginTop: 8 }}
      >
        <ProForm<DingtalkFormValues>
          form={ddForm}
          grid
          onFinish={handleSaveDingtalk}
          submitter={{
            render: () => (
              <Auth perm="system:oauth:edit">
                <Button type="primary" loading={ddLoading} onClick={() => ddForm.submit()}>
                  {t('oauth.saveConfig')}
                </Button>
              </Auth>
            ),
          }}
        >
          <ProFormSwitch
            name="enabled"
            label={t('oauth.field.enabled')}
            tooltip={t('oauth.dingtalk.enabledTooltip')}
            fieldProps={{ checkedChildren: t('oauth.field.enabled'), unCheckedChildren: t('oauth.field.disabled') }}
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="app_id"
            label={t('oauth.dingtalk.appKey')}
            placeholder={t('oauth.dingtalk.appKeyPlaceholder')}
            rules={[{ required: true, message: t('oauth.dingtalk.appKeyRequired') }]}
            colProps={{ span: 12 }}
          />
          <Col span={12}>
            <ProForm.Item name="app_secret" label={t('oauth.dingtalk.appSecret')}>
              <Input.Password
                placeholder={ddRecord?.id ? t('oauth.field.leaveBlank') : t('oauth.dingtalk.appSecretPlaceholder')}
                autoComplete="new-password"
              />
            </ProForm.Item>
          </Col>
          <ProFormText
            name="agent_id"
            label={t('oauth.dingtalk.agentId')}
            placeholder={t('oauth.dingtalk.agentIdPlaceholder')}
            tooltip={t('oauth.dingtalk.agentIdTooltip')}
            colProps={{ span: 12 }}
          />
          <ProFormTextArea name="remark" label={t('oauth.field.remark')} placeholder={t('oauth.field.remarkPlaceholder')} colProps={{ span: 24 }} />
        </ProForm>
        {renderSyncFooter('dingtalk')}
        <Tips>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.tip.scanLogin')}</b>
            {t('oauth.dingtalk.tip1Body')}
          </p>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.tip.contactSync')}</b>
            {t('oauth.dingtalk.tip2Body')}
          </p>
        </Tips>
      </Card>
      )}


      {activeTab === 'feishu' && (
      <Card
        id="oauth-card-feishu"
        title={cardTitle('feishu')}
        extra={statusTag('feishu', statusOf(fsRecord))}
        style={{ marginBottom: 16, scrollMarginTop: 8 }}
      >
        <ProForm<FeishuFormValues>
          form={fsForm}
          grid
          onFinish={handleSaveFeishu}
          submitter={{
            render: () => (
              <Auth perm="system:oauth:edit">
                <Button type="primary" loading={fsLoading} onClick={() => fsForm.submit()}>
                  {t('oauth.saveConfig')}
                </Button>
              </Auth>
            ),
          }}
        >
          <ProFormSwitch
            name="enabled"
            label={t('oauth.field.enabled')}
            tooltip={t('oauth.feishu.enabledTooltip')}
            fieldProps={{ checkedChildren: t('oauth.field.enabled'), unCheckedChildren: t('oauth.field.disabled') }}
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="app_id"
            label={t('oauth.feishu.appId')}
            placeholder={t('oauth.feishu.appIdPlaceholder')}
            rules={[{ required: true, message: t('oauth.feishu.appIdRequired') }]}
            colProps={{ span: 12 }}
          />
          <Col span={12}>
            <ProForm.Item name="app_secret" label={t('oauth.feishu.appSecret')}>
              <Input.Password
                placeholder={fsRecord?.id ? t('oauth.field.leaveBlank') : t('oauth.feishu.appSecretPlaceholder')}
                autoComplete="new-password"
              />
            </ProForm.Item>
          </Col>
          <ProFormTextArea name="remark" label={t('oauth.field.remark')} placeholder={t('oauth.field.remarkPlaceholder')} colProps={{ span: 24 }} />
        </ProForm>
        {renderSyncFooter('feishu')}
        <Tips>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.tip.scanLogin')}</b>
            {t('oauth.feishu.tip1Body')}
          </p>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.tip.contactSync')}</b>
            {t('oauth.feishu.tip2Body')}
          </p>
        </Tips>
      </Card>
      )}


      {activeTab === 'wechat_mp' && (
      <Card
        id="oauth-card-wechat"
        title={cardTitle('wechat_mp')}
        extra={statusTag('wechat_mp', statusOf(wxRecord))}
        style={{ marginBottom: 16, scrollMarginTop: 8 }}
      >
        <ProForm<WechatFormValues>
          form={wxForm}
          grid
          onFinish={handleSaveWechat}
          submitter={{
            render: () => (
              <Auth perm="system:oauth:edit">
                <Button type="primary" loading={wxLoading} onClick={() => wxForm.submit()}>
                  {t('oauth.saveConfig')}
                </Button>
              </Auth>
            ),
          }}
        >
          <ProFormSwitch
            name="enabled"
            label={t('oauth.field.enabled')}
            tooltip={t('oauth.wechat.enabledTooltip')}
            fieldProps={{ checkedChildren: t('oauth.field.enabled'), unCheckedChildren: t('oauth.field.disabled') }}
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="app_id"
            label={t('oauth.wechat.appId')}
            placeholder={t('oauth.wechat.appIdPlaceholder')}
            rules={[{ required: true, message: t('oauth.wechat.appIdRequired') }]}
            colProps={{ span: 12 }}
          />
          <Col span={12}>
            <ProForm.Item name="app_secret" label={t('oauth.wechat.appSecret')}>
              <Input.Password
                placeholder={wxRecord?.id ? t('oauth.field.leaveBlank') : t('oauth.wechat.appSecretPlaceholder')}
                autoComplete="new-password"
              />
            </ProForm.Item>
          </Col>
          <ProFormText
            name="redirect_uri"
            label={t('oauth.wechat.redirect')}
            placeholder={DEFAULT_WECHAT_REDIRECT}
            extra={t('oauth.wechat.redirectExtra')}
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="template_id"
            label={t('oauth.wechat.templateId')}
            tooltip={t('oauth.wechat.templateIdTooltip')}
            placeholder={t('oauth.wechat.templateIdPlaceholder')}
            colProps={{ span: 12 }}
          />
          <ProFormTextArea name="remark" label={t('oauth.field.remark')} placeholder={t('oauth.field.remarkPlaceholder')} colProps={{ span: 24 }} />
        </ProForm>
        <Tips>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.wechat.tip1Title')}</b>
            {t('oauth.wechat.tip1Body')}
          </p>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.wechat.tip2Title')}</b>
            {t('oauth.wechat.tip2Pre')}
            <b>{t('oauth.wechat.tip2Bold')}</b>
            {t('oauth.wechat.tip2Post')}
          </p>
        </Tips>
      </Card>
      )}


      {activeTab === 'tianyancha' && (
      <Card
        id="oauth-card-tianyancha"
        title={cardTitle('tianyancha')}
        extra={statusTag('tianyancha', tycConfig?.configured ? 'on' : 'unset')}
        style={{ marginBottom: 16, scrollMarginTop: 8 }}
      >
        {tycConfig && (
          <div
            style={{
              ...DOC_BOX,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 12,
            }}
          >
            <Tag color={tycConfig.configured ? 'success' : 'default'}>
              {tycConfig.configured ? t('oauth.status.configured') : t('oauth.status.unset')}
            </Tag>
            {tycConfig.configured ? <span>{t('oauth.tianyancha.currentEndpoint', { endpoint: tycConfig.endpoint || '-' })}</span> : null}
            <span>{t('oauth.tianyancha.todayUsage', { used: tycConfig.today_used ?? 0, limit: tycConfig.daily_limit || 0 })}</span>
            {tycConfig.configured && (
              <Progress
                size="small"
                percent={
                  tycConfig.daily_limit > 0
                    ? Math.min(100, Math.round(((tycConfig.today_used ?? 0) / tycConfig.daily_limit) * 100))
                    : 0
                }
                style={{ flex: 1, minWidth: 140, marginBottom: 0 }}
              />
            )}
          </div>
        )}
        <ProForm<TianyanchaFormValues>
          form={tycForm}
          grid
          onFinish={handleSaveTianyancha}
          submitter={{
            render: () => (
              <Auth perm="system:oauth:edit">
                <Button type="primary" loading={tycLoading} onClick={() => tycForm.submit()}>
                  {t('oauth.saveConfig')}
                </Button>
              </Auth>
            ),
          }}
        >
          <ProFormText
            name="endpoint"
            label={t('oauth.tianyancha.endpoint')}
            rules={[{ required: true, message: t('oauth.tianyancha.endpointRequired') }]}
            placeholder="https://mcp.tianyancha.com/sse/..."
            extra={t('oauth.tianyancha.endpointExtra')}
            colProps={{ span: 12 }}
          />
          <Col span={12}>
            <ProForm.Item name="api_key" label={t('oauth.tianyancha.apiKey')}>
              <Input.Password
                placeholder={
                  tycConfig?.configured
                    ? t('oauth.tianyancha.apiKeyConfiguredPlaceholder')
                    : t('oauth.tianyancha.apiKeyPlaceholder')
                }
                autoComplete="new-password"
              />
            </ProForm.Item>
          </Col>
          <ProFormDigit
            name="daily_limit"
            label={t('oauth.tianyancha.dailyLimit')}
            min={1}
            precision={0}
            placeholder={t('oauth.tianyancha.dailyLimitPlaceholder')}
            fieldProps={{ style: { width: '100%' } }}
            colProps={{ span: 12 }}
          />
        </ProForm>
        <Tips>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.tianyancha.tipTitle')}</b>
            {t('oauth.tianyancha.tipBody')}
          </p>
          <p style={{ margin: '4px 0', color: 'var(--ant-color-text-tertiary)' }}>
            {t('oauth.tianyancha.tipNote')}
          </p>
        </Tips>
      </Card>
      )}


      {activeTab === 'notify' && (
      <Card
        id="oauth-card-notify"
        title={
          <Space size={10}>
            <Avatar
              shape="square"
              size={26}
              style={{
                background: 'var(--ant-color-primary-bg)',
                color: 'var(--ant-color-primary)',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 600,
              }}
              icon={<BellOutlined />}
            />
            {t('oauth.notify.title')}
          </Space>
        }
        extra={
          <Tag color="processing">
            {t(CHANNEL_OPTIONS.find((o) => o.value === channel)?.labelKey ?? channel)}
          </Tag>
        }
        style={{ marginBottom: 16, scrollMarginTop: 8 }}
      >
        <div
          style={{
            ...DOC_BOX,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 500 }}>{t('oauth.notifyTab.channelLabel')}</span>
          <Select
            value={channel}
            style={{ width: 220 }}
            onChange={setChannel}
            options={CHANNEL_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
          />
          <Auth perm="system:oauth:edit">
            <Button type="primary" loading={channelSaving} onClick={handleSaveChannel}>
              {t('oauth.saveChannel')}
            </Button>
          </Auth>
          <span style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>
            {t('oauth.notifyTab.channelNote')}
          </span>
        </div>
        <Tips>
          <p style={{ margin: '4px 0' }}>
            <b>{t('oauth.notifyTab.tipTitle')}</b>
            {t('oauth.notifyTab.tipBody')}
          </p>
          <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
            <li>{t('oauth.notifyTab.itemApprovalTodo')}</li>
            <li>{t('oauth.notifyTab.itemApprovalResult')}</li>
            <li>{t('oauth.notifyTab.itemFollowUp')}</li>
            <li>{t('oauth.notifyTab.itemCustomerMsg')}</li>
          </ul>
          <p style={{ margin: '4px 0', color: 'var(--ant-color-text-tertiary)' }}>
            {t('oauth.notifyTab.tipNote')}
          </p>
        </Tips>
      </Card>
      )}

    </div>
  )
}
