import { useEffect, useRef, useState } from 'react'
import { App, Button, Card, Col, Input, Row, Select, Slider, Space, Switch, Tabs, Tag } from 'antd'
import { SafetyCertificateOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  ProTable,
  type ActionType as TableActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import {
  batchUpdateConfigs,
  getPublicSettings,
  listAuditLogs,
  refreshConfigCache,
} from '../../../services/system'
import { useTranslation } from 'react-i18next'
import type { SysAuditLog } from '../../../types'

/**
 * 安全与水印页(系统配置组),多 Tab:
 *
 * ① 页面水印:全局开关,写 sys_config `system.watermark.enabled`
 *    (BasicLayout 经免鉴权 /system/public-settings 读取,全用户生效)。
 * ② 登录验证码:全局开关 `system.login.captcha.enabled`(默认关)。
 * ③ AI 审批节点:全局开关 `approval.ai_enabled`(默认关,关闭时 AI 节点降级转人工)。
 * ④ 双重验证:用户级自助能力说明(个人中心绑定;管理员在用户管理重置)。
 * ⑤ 行为审计:截图/下载/上传记录操作人 + IP,本页查询。
 */

const CAPTCHA_KEY = 'system.login.captcha.enabled'
const AI_APPROVAL_KEY = 'approval.ai_enabled'
const AI_CHAT_KEY = 'ai.chat_enabled'
const TWOFa_REQUIRED_KEY = 'system.2fa.required'
const WATERMARK_KEY = 'system.watermark.enabled'
const WATERMARK_OPACITY_KEY = 'system.watermark.opacity'

/** 审计行为类型 → 颜色(文案走 security.action.* 词条) */
const ACTION_META: Record<string, { color: string }> = {
  upload: { color: 'blue' },
  download: { color: 'geekblue' },
  screenshot: { color: 'orange' },
}

const ACTION_OPTIONS = [
  { value: 'upload', labelKey: 'security.action.upload' },
  { value: 'download', labelKey: 'security.action.download' },
  { value: 'screenshot', labelKey: 'security.action.screenshot' },
]

/** Card 统一头(图标+标题) */
function cardTitle(text: string) {
  return (
    <Space size={10}>
      <SafetyCertificateOutlined style={{ color: 'var(--ant-color-primary)' }} />
      {text}
    </Space>
  )
}

export default function SecurityPage() {
  const { t } = useTranslation('sysPlatform')
  const { message, modal } = App.useApp()
  const [wmEnabled, setWmEnabled] = useState(false)
  const [wmSaving, setWmSaving] = useState(false)
  /** 水印透明度(0.01~0.30,Slider 调节) */
  const [wmOpacity, setWmOpacity] = useState(0.08)
  const [opacitySaving, setOpacitySaving] = useState(false)
  // 登录验证码全局开关(system.login.captcha.enabled,默认关)
  const [captchaEnabled, setCaptchaEnabled] = useState(false)
  const [captchaSaving, setCaptchaSaving] = useState(false)
  // AI 审批节点全局开关(approval.ai_enabled,默认关;关闭时 AI 节点一律降级转人工)
  const [aiApprovalEnabled, setAiApprovalEnabled] = useState(false)
  const [aiApprovalSaving, setAiApprovalSaving] = useState(false)
  // 强制双重验证全局开关(system.2fa.required,默认关;开启后未绑定用户登录即被要求绑定)
  const [twofaRequired, setTwofaRequired] = useState(false)
  const [twofaSaving, setTwofaSaving] = useState(false)
  // AI 助手全局开关(ai.chat_enabled,默认关;控制悬浮球与 AI 场景是否可用)
  const [aiChatEnabled, setAiChatEnabled] = useState(false)
  const [aiChatSaving, setAiChatSaving] = useState(false)
  const tableRef = useRef<TableActionType | null>(null)
  const [action, setAction] = useState<string | undefined>()
  const [username, setUsername] = useState('')
  const [keyword, setKeyword] = useState('')

  useEffect(() => {
    getPublicSettings()
      .then((cfg) => {
        setWmEnabled(!!cfg?.watermark_enabled)
        if (cfg?.watermark_opacity) setWmOpacity(cfg.watermark_opacity)
        setAiApprovalEnabled(!!cfg?.ai_approval_enabled)
        setTwofaRequired(!!cfg?.twofa_required)
        // AI 助手开关与悬浮球同源读取(public-settings);ai.chat_enabled 非公开键,
        // /api/configs/public 不下发,读它会导致开关恒显示「关」
        setAiChatEnabled(!!cfg?.ai_chat_enabled)
      })
      .catch(() => {})
    // 验证码开关是 sys_config(is_public=1),经通用公共配置端点读取
    import('../../../services/auth').then(({ fetchPublicConfigs }) =>
      fetchPublicConfigs().then((cfg) => {
        setCaptchaEnabled(cfg['system.login.captcha.enabled'] === '1')
      }),
    )
  }, [])

  const handleToggleCaptcha = async (checked: boolean) => {
    setCaptchaSaving(true)
    try {
      await batchUpdateConfigs([{ key: CAPTCHA_KEY, value: checked ? '1' : '0' }])
      await refreshConfigCache().catch(() => {})
      setCaptchaEnabled(checked)
      message.success(checked ? t('security.captcha.on') : t('security.captcha.off'))
    } finally {
      setCaptchaSaving(false)
    }
  }

  const handleToggleAiChat = async (checked: boolean) => {
    setAiChatSaving(true)
    try {
      await batchUpdateConfigs([{ key: AI_CHAT_KEY, value: checked ? '1' : '0' }])
      await refreshConfigCache().catch(() => {})
      setAiChatEnabled(checked)
      message.success(checked ? t('security.aiChat.on') : t('security.aiChat.off'))
    } finally {
      setAiChatSaving(false)
    }
  }

  const handleToggleAiApproval = async (checked: boolean) => {
    setAiApprovalSaving(true)
    try {
      await batchUpdateConfigs([{ key: AI_APPROVAL_KEY, value: checked ? '1' : '0' }])
      await refreshConfigCache().catch(() => {})
      setAiApprovalEnabled(checked)
      message.success(checked ? t('security.aiApproval.on') : t('security.aiApproval.off'))
    } finally {
      setAiApprovalSaving(false)
    }
  }

  const handleToggleTwofa = async (checked: boolean) => {
    // 开启前强制确认:强拦对管理员同样生效,若管理员均未绑定将把自己锁在系统外
    if (checked) {
      modal.confirm({
        title: t('security.twofa.confirmTitle'),
        content: t('security.twofa.confirmContent'),
        okText: t('security.twofa.confirmOk'),
        okButtonProps: { danger: true },
        onOk: () => doToggleTwofa(true),
      })
      return
    }
    await doToggleTwofa(false)
  }

  const doToggleTwofa = async (checked: boolean) => {
    setTwofaSaving(true)
    try {
      await batchUpdateConfigs([{ key: TWOFa_REQUIRED_KEY, value: checked ? '1' : '0' }])
      await refreshConfigCache().catch(() => {})
      setTwofaRequired(checked)
      message.success(checked ? t('security.twofa.on') : t('security.twofa.off'))
    } finally {
      setTwofaSaving(false)
    }
  }

  const handleToggleWatermark = async (checked: boolean) => {
    setWmSaving(true)
    try {
      await batchUpdateConfigs([{ key: WATERMARK_KEY, value: checked ? '1' : '0' }])
      await refreshConfigCache().catch(() => {})
      setWmEnabled(checked)
      message.success(checked ? t('security.watermark.on') : t('security.watermark.off'))
    } finally {
      setWmSaving(false)
    }
  }

  const handleSaveOpacity = async () => {
    setOpacitySaving(true)
    try {
      await batchUpdateConfigs([{ key: WATERMARK_OPACITY_KEY, value: String(wmOpacity) }])
      await refreshConfigCache().catch(() => {})
      message.success(t('security.watermark.opacitySaved'))
    } finally {
      setOpacitySaving(false)
    }
  }

  const columns: ProColumns<SysAuditLog>[] = [
    {
      title: t('security.columns.time'),
      dataIndex: 'created_at',
      width: 170,
    },
    {
      title: t('security.columns.type'),
      dataIndex: 'action',
      width: 90,
      render: (_, r) => {
        const meta = ACTION_META[r.action]
        return <Tag color={meta?.color ?? 'default'}>{meta ? t(`security.action.${r.action}`) : r.action}</Tag>
      },
    },
    {
      title: t('security.columns.operator'),
      dataIndex: 'username',
      width: 130,
      render: (v) => v || <Tag>{t('security.columns.anonymous')}</Tag>,
    },
    {
      title: 'IP',
      dataIndex: 'ip',
      width: 170,
      render: (_, r) => (
        // IP 与归属地竖排:归属地 Tag 横排会挤压详情列
        <div style={{ lineHeight: 1.5 }}>
          <div>{r.ip || '-'}</div>
          {r.region ? <div style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>{r.region}</div> : null}
        </div>
      ),
    },
    {
      title: t('security.columns.detail'),
      dataIndex: 'detail',
      ellipsis: { showTitle: true },
      render: (v) => <span>{(v as string) || '-'}</span>,
    },
  ]

  /** 说明框(各 Tab 复用样式) */
  const tip = (children: React.ReactNode) => (
    <div
      style={{
        marginTop: 14,
        padding: '10px 14px',
        borderRadius: 8,
        background: 'var(--ant-color-fill-quaternary)',
        fontSize: 13,
        lineHeight: 1.9,
        color: 'var(--ant-color-text-secondary)',
      }}
    >
      {children}
    </div>
  )

  return (
    <div>
      <Tabs
        defaultActiveKey="watermark"
        items={[
          {
            key: 'watermark',
            label: t('security.tabs.watermark'),
            children: (
              <Card title={cardTitle(t('security.cards.watermark'))}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={wmEnabled} loading={wmSaving} onChange={handleToggleWatermark} />
                      <span style={{ fontSize: 14 }}>{wmEnabled ? t('security.state.on') : t('security.state.off')}</span>
                    </Space>
                  </Col>
                </Row>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 460, marginTop: 16 }}>
                  <span style={{ fontSize: 13, color: 'var(--ant-color-text-secondary)', flexShrink: 0 }}>{t('security.watermark.opacity')}</span>
                  <Slider
                    min={0.01}
                    max={0.3}
                    step={0.01}
                    value={wmOpacity}
                    onChange={(v) => setWmOpacity(v)}
                    style={{ flex: 1, minWidth: 200, marginInline: 0 }}
                    tooltip={{ formatter: (v) => `${((v ?? 0) * 100).toFixed(0)}%` }}
                  />
                  <span style={{ fontSize: 13, width: 44, flexShrink: 0 }}>{(wmOpacity * 100).toFixed(0)}%</span>
                  <Button size="small" loading={opacitySaving} onClick={handleSaveOpacity}>
                    {t('security.watermark.save')}
                  </Button>
                </div>
                {tip(
                  <>
                    {t('security.watermark.tip1Pre')}<b>{t('security.watermark.tip1Bold')}</b>{t('security.watermark.tip1Post')}
                    <br />
                    {t('security.watermark.tip2Pre')}<b>{t('security.watermark.tip2Bold')}</b>{t('security.watermark.tip2Post')}
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'captcha',
            label: t('security.tabs.captcha'),
            children: (
              <Card title={cardTitle(t('security.cards.captcha'))}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={captchaEnabled} loading={captchaSaving} onChange={handleToggleCaptcha} />
                      <span style={{ fontSize: 14 }}>{captchaEnabled ? t('security.state.on') : t('security.state.off')}</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    {t('security.captcha.tipPre')}
                    <br />
                    <b>{t('security.captcha.tipBold')}</b>{t('security.captcha.tipPost')}
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'ai-approval',
            label: t('security.tabs.aiApproval'),
            children: (
              <Card title={cardTitle(t('security.cards.aiApproval'))}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={aiApprovalEnabled} loading={aiApprovalSaving} onChange={handleToggleAiApproval} />
                      <span style={{ fontSize: 14 }}>{aiApprovalEnabled ? t('security.state.on') : t('security.state.off')}</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    {t('security.aiApproval.tipPre')}<b>{t('security.aiApproval.tipBold')}</b>{t('security.aiApproval.tipPost')}
                    <br />
                    {t('security.aiApproval.tip2Pre')}<b>{t('security.aiApproval.tip2Bold')}</b>{t('security.aiApproval.tip2Post')}
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'ai-chat',
            label: t('security.tabs.aiChat'),
            children: (
              <Card title={cardTitle(t('security.cards.aiChat'))}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={aiChatEnabled} loading={aiChatSaving} onChange={handleToggleAiChat} />
                      <span style={{ fontSize: 14 }}>{aiChatEnabled ? t('security.state.on') : t('security.state.off')}</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    {t('security.aiChat.tipPre')}<b>{t('security.aiChat.tipBold')}</b>{t('security.aiChat.tipPost')}
                    <br />
                    {t('security.aiChat.tip2Pre')}<b>{t('security.aiChat.tip2Bold')}</b>{t('security.aiChat.tip2Post')}
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: '2fa',
            label: t('security.tabs.twofa'),
            children: (
              <Card title={cardTitle(t('security.cards.twofa'))}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={twofaRequired} loading={twofaSaving} onChange={handleToggleTwofa} />
                      <span style={{ fontSize: 14 }}>{t('security.twofa.forceAll')}</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    {t('security.twofa.tip1Pre')}<b>{t('security.twofa.tip1Bold1')}</b>{t('security.twofa.tip1Mid')}<b>{t('security.twofa.tip1Bold2')}</b>{t('security.twofa.tip1Post')}
                    <br />
                    {t('security.twofa.tip2Pre')}<b>{t('security.twofa.tip2Bold')}</b>{t('security.twofa.tip2Post')}
                    <br />
                    {t('security.twofa.tip3Pre')}<b>{t('security.twofa.tip3Bold')}</b>{t('security.twofa.tip3Post')}
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'audit',
            label: t('security.tabs.audit'),
            children: (
              <Card
                title={cardTitle(t('security.cards.audit'))}
                extra={
                  <Button size="small" icon={<ReloadOutlined />} onClick={() => tableRef.current?.reload()}>
                    {t('security.audit.refresh')}
                  </Button>
                }
              >
                <Space wrap style={{ marginBottom: 12 }}>
                  <Select
                    allowClear
                    placeholder={t('security.audit.allTypes')}
                    style={{ width: 130 }}
                    options={ACTION_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
                    value={action}
                    onChange={(v) => setAction(v)}
                  />
                  <Input
                    allowClear
                    placeholder={t('security.audit.operatorPlaceholder')}
                    style={{ width: 160 }}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                  <Input
                    allowClear
                    placeholder={t('security.audit.keywordPlaceholder')}
                    style={{ width: 200 }}
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                  <Button type="primary" onClick={() => tableRef.current?.reload()}>
                    {t('security.audit.query')}
                  </Button>
                </Space>
                <ProTable<SysAuditLog>
                  rowKey="id"
                  columns={columns}
                  actionRef={tableRef}
                  search={false}
                  options={false}
                  pagination={{ pageSize: 20, showSizeChanger: false }}
                  request={async (params) => {
                    const res = await listAuditLogs({
                      page: params.current ?? 1,
                      page_size: params.pageSize ?? 20,
                      action,
                      username: username.trim() || undefined,
                      keyword: keyword.trim() || undefined,
                    })
                    return { data: res.list ?? [], total: res.total ?? 0, success: true }
                  }}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  )
}
