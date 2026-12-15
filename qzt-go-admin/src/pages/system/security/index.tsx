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

/** 审计行为类型 → 展示文案/颜色 */
const ACTION_META: Record<string, { label: string; color: string }> = {
  upload: { label: '上传', color: 'blue' },
  download: { label: '下载', color: 'geekblue' },
  screenshot: { label: '截图', color: 'orange' },
}

const ACTION_OPTIONS = [
  { value: 'upload', label: '上传' },
  { value: 'download', label: '下载' },
  { value: 'screenshot', label: '截图' },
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
      message.success(checked ? '登录验证码已开启,登录页将要求输入验证码' : '登录验证码已关闭')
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
      message.success(
        checked
          ? 'AI 助手已开启:全员右下角悬浮球与 AI 场景可用(需先在 AI 模型页配置聊天模型)'
          : 'AI 助手已关闭:悬浮球与 AI 场景对全员隐藏',
      )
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
      message.success(
        checked
          ? 'AI 审批节点已开启,命中规则的审批将由 AI 自动办理'
          : 'AI 审批节点已关闭,流程中的 AI 节点一律降级转人工',
      )
    } finally {
      setAiApprovalSaving(false)
    }
  }

  const handleToggleTwofa = async (checked: boolean) => {
    // 开启前强制确认:强拦对管理员同样生效,若管理员均未绑定将把自己锁在系统外
    if (checked) {
      modal.confirm({
        title: '强制开启双重验证?',
        content:
          '开启后所有未绑定 2FA 的用户(包括管理员)登录后将被要求完成绑定,绑定前无法使用系统。' +
          '请确认管理员已完成绑定——若管理员均未绑定,开启后只能通过数据库将 system.2fa.required 置 0 并重启服务解锁。',
        okText: '我已确认,开启',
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
      message.success(
        checked
          ? '强制双重验证已开启:未绑定 2FA 的用户登录后将被要求完成绑定'
          : '强制双重验证已关闭:绑定与否由用户自愿',
      )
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
      message.success(checked ? '页面水印已开启,全用户生效' : '页面水印已关闭')
    } finally {
      setWmSaving(false)
    }
  }

  const handleSaveOpacity = async () => {
    setOpacitySaving(true)
    try {
      await batchUpdateConfigs([{ key: WATERMARK_OPACITY_KEY, value: String(wmOpacity) }])
      await refreshConfigCache().catch(() => {})
      message.success('水印透明度已保存,全用户生效')
    } finally {
      setOpacitySaving(false)
    }
  }

  const columns: ProColumns<SysAuditLog>[] = [
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 170,
    },
    {
      title: '类型',
      dataIndex: 'action',
      width: 90,
      render: (_, r) => {
        const meta = ACTION_META[r.action]
        return <Tag color={meta?.color ?? 'default'}>{meta?.label ?? r.action}</Tag>
      },
    },
    {
      title: '操作人',
      dataIndex: 'username',
      width: 130,
      render: (v) => v || <Tag>免登录</Tag>,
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
      title: '详情',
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
            label: '页面水印',
            children: (
              <Card title={cardTitle('页面水印')}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={wmEnabled} loading={wmSaving} onChange={handleToggleWatermark} />
                      <span style={{ fontSize: 14 }}>{wmEnabled ? '已开启' : '已关闭'}</span>
                    </Space>
                  </Col>
                </Row>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 460, marginTop: 16 }}>
                  <span style={{ fontSize: 13, color: 'var(--ant-color-text-secondary)', flexShrink: 0 }}>透明度</span>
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
                    保存
                  </Button>
                </div>
                {tip(
                  <>
                    开启后 admin 内容区平铺水印,内容为<b>当前登录用户</b>(昵称(用户名)),页面被截屏外传时可溯源。
                    <br />
                    「行为审计」Tab 会记录<b>截图 / 下载 / 上传</b>三类行为的操作人与 IP:
                    上传(通用上传 / 网盘登记 / 知识库)与下载(私有文件取链 / 网盘分享下载)由后端自动记录;
                    截图依赖浏览器按键监听(PrintScreen 键),系统级截图工具无法感知,属尽力而为。
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'captcha',
            label: '登录验证码',
            children: (
              <Card title={cardTitle('登录验证码')}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={captchaEnabled} loading={captchaSaving} onChange={handleToggleCaptcha} />
                      <span style={{ fontSize: 14 }}>{captchaEnabled ? '已开启' : '已关闭'}</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    开启后,后台与移动端登录页需输入图形验证码(4 位数字,一次性有效),防账号密码暴力破解;默认关闭。
                    <br />
                    <b>注意</b>:开启后自动化工具将无法登录;若误把自己锁在登录页之外,可由管理员将配置
                    `system.login.captcha.enabled` 置 0 并重启服务恢复。
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'ai-approval',
            label: 'AI 审批节点',
            children: (
              <Card title={cardTitle('AI 审批节点')}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={aiApprovalEnabled} loading={aiApprovalSaving} onChange={handleToggleAiApproval} />
                      <span style={{ fontSize: 14 }}>{aiApprovalEnabled ? '已开启' : '已关闭'}</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    开启后,审批流中配置的 <b>AI 审批节点</b>按节点规则自动办理(置信度不足自动按降级策略处理);关闭时 AI
                    节点一律降级转人工,改动即时生效。
                    <br />
                    节点配置入口:<b>审批中心 → 流程设计</b>,在连线 ⊕ 菜单插入「AI 审批节点」,配置审批规则、置信度阈值与降级策略。
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'ai-chat',
            label: 'AI 助手',
            children: (
              <Card title={cardTitle('AI 助手(悬浮球)')}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={aiChatEnabled} loading={aiChatSaving} onChange={handleToggleAiChat} />
                      <span style={{ fontSize: 14 }}>{aiChatEnabled ? '已开启' : '已关闭'}</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    开启后,所有登录用户右下角显示 <b>AI 悬浮球</b>(对话+查业务数据+写操作提案人审),
                    工作台洞察/日报、跟进 AI 解析/草稿/画像等 AI 场景同步可用;关闭则全员隐藏。默认关闭控成本。
                    <br />
                    模型配置集中在<b>系统管理 → AI 模型</b>(聊天/嵌入/决策三型分开,各消费方自动取用);
                    aibot 客服(营销→AI助手)独立配置,不受本开关影响。
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: '2fa',
            label: '双重验证',
            children: (
              <Card title={cardTitle('双重验证(2FA)')}>
                <Row gutter={16} align="middle">
                  <Col span={12}>
                    <Space size={12}>
                      <Switch checked={twofaRequired} loading={twofaSaving} onChange={handleToggleTwofa} />
                      <span style={{ fontSize: 14 }}>强制要求所有用户绑定</span>
                    </Space>
                  </Col>
                </Row>
                {tip(
                  <>
                    开关<b>关闭</b>(默认):绑定与否由用户自愿,每个用户可在<b>个人中心 → 双重验证</b>
                    绑定验证器 App(Google Authenticator / 企微令牌等),绑定后登录需输入 6 位动态码;
                    二次验证时可勾选「这台设备 30 天内不再验证」,同设备免重复输入。
                    <br />
                    开关<b>开启</b>:强制要求所有用户绑定——未绑定用户登录后立即被引导至绑定页(后端拦截非绑定相关接口),
                    完成绑定前无法使用系统;注意开启后请确保用户能收到绑定指引。
                    <br />
                    用户丢失验证器时,管理员在<b>用户管理</b>对其执行「重置双重验证」(仅已开启用户可见),清除绑定并使全部会话与信任设备失效。
                  </>,
                )}
              </Card>
            ),
          },
          {
            key: 'audit',
            label: '行为审计',
            children: (
              <Card
                title={cardTitle('行为审计')}
                extra={
                  <Button size="small" icon={<ReloadOutlined />} onClick={() => tableRef.current?.reload()}>
                    刷新
                  </Button>
                }
              >
                <Space wrap style={{ marginBottom: 12 }}>
                  <Select
                    allowClear
                    placeholder="全部类型"
                    style={{ width: 130 }}
                    options={ACTION_OPTIONS}
                    value={action}
                    onChange={(v) => setAction(v)}
                  />
                  <Input
                    allowClear
                    placeholder="操作人用户名"
                    style={{ width: 160 }}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                  <Input
                    allowClear
                    placeholder="详情关键词"
                    style={{ width: 200 }}
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                  <Button type="primary" onClick={() => tableRef.current?.reload()}>
                    查询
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
