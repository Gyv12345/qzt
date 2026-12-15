import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  message,
  Row,
  Space,
  Switch,
  Tabs,
  Typography,
} from 'antd'
import { CopyOutlined } from '@ant-design/icons'
import Auth from '../../../components/Auth'
import { getAibotConfig, saveAibotConfig } from '../../../services/aibot'

// aibot/setting/index.tsx AI助手设置页。
// 两个 Tab:话术与开关(系统提示词/红线/联系方式口径等)、官网挂件(一键复制接入脚本)。
// 渠道接入已下线(2026-12-15):公众号凭据统一在「信源管理→账号管理」维护;回调引擎保留,连接器经 SQL 配置。

/** 话术与开关表单值(config 是字符串键值对,布尔/数字在前端转换) */
interface ScriptFormValues {
  chat_enabled: boolean
  daily_budget?: number
  prompt?: string
  redlines?: string
  contact_info?: string
  site_key?: string
  /** AI 球自动弹开与留资(官网挂件+admin 演示球共用;aibot_config 即存即生效) */
  widget_autoopen_enabled: boolean
  widget_autoopen_seconds?: number
  widget_greet_site?: string
  widget_greet_admin?: string
  allowed_origins?: string
}

// ---------- Tab1 话术与开关 ----------

function ScriptTab({ config, onSaved }: { config: Record<string, string>; onSaved: () => void }) {
  const [form] = Form.useForm<ScriptFormValues>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    form.setFieldsValue({
      chat_enabled: config.chat_enabled === '1',
      daily_budget: config.daily_budget ? Number(config.daily_budget) : undefined,
      prompt: config.prompt ?? '',
      redlines: config.redlines ?? '',
      contact_info: config.contact_info ?? '',
      site_key: config.site_key ?? '',
      allowed_origins: config.allowed_origins ?? '',
      widget_autoopen_enabled: config.widget_autoopen_enabled !== '0',
      widget_autoopen_seconds: config.widget_autoopen_seconds ? Number(config.widget_autoopen_seconds) : 30,
      widget_greet_site: config.widget_greet_site ?? '',
      widget_greet_admin: config.widget_greet_admin ?? '',
    })
  }, [config, form])

  const onSave = async () => {
    const v = await form.validateFields()
    setSaving(true)
    try {
      await saveAibotConfig({
        chat_enabled: v.chat_enabled ? '1' : '0',
        daily_budget: v.daily_budget != null ? String(v.daily_budget) : '',
        prompt: v.prompt ?? '',
        redlines: v.redlines ?? '',
        contact_info: v.contact_info ?? '',
        site_key: v.site_key ?? '',
        allowed_origins: v.allowed_origins ?? '',
        widget_autoopen_enabled: v.widget_autoopen_enabled ? '1' : '0',
        widget_autoopen_seconds: v.widget_autoopen_seconds != null ? String(v.widget_autoopen_seconds) : '30',
        widget_greet_site: v.widget_greet_site ?? '',
        widget_greet_admin: v.widget_greet_admin ?? '',
      })
      message.success('已保存,立即生效')
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Form form={form} layout="vertical">
      <Row gutter={32}>
        {/* 左列:开关与弹球配置 */}
        <Col xs={24} md={10}>
          <Form.Item name="chat_enabled" valuePropName="checked" label="对话总开关" extra="关闭后所有渠道访客不再得到机器人自动回复">
            <Switch />
          </Form.Item>
          <Form.Item name="daily_budget" label="每日 token 预算">
            <InputNumber min={0} style={{ width: 200 }} placeholder="0 或留空=不限制" />
          </Form.Item>
          <Typography.Title level={5} style={{ marginBottom: 8 }}>
            AI 球自动弹开与留资
          </Typography.Title>
          <Form.Item
            name="widget_autoopen_enabled"
            valuePropName="checked"
            label="自动弹球"
            extra="官网挂件与 admin 演示环境:页面停留 N 秒后自动打开 AI 球,AI 主动开口留电话;留过电话/弹过一次 7 天内不重复"
          >
            <Switch />
          </Form.Item>
          <Form.Item name="widget_autoopen_seconds" label="停留秒数" extra="页面停留多少秒后弹开(3~600,默认 30)">
            <InputNumber min={3} max={600} style={{ width: 200 }} />
          </Form.Item>
          <Form.Item name="widget_greet_site" label="官网球弹开话术">
            <Input.TextArea rows={2} placeholder="默认:您已经浏览了一小会儿啦 😊 我是行简 AI 助手。方便留个电话吗?…" />
          </Form.Item>
          <Form.Item name="widget_greet_admin" label="admin 演示球弹开话术">
            <Input.TextArea rows={2} placeholder="默认:您已经看了有一会儿啦 😊 演示数据每天会重置。方便留个电话吗?…" />
          </Form.Item>
        </Col>
        {/* 右列:话术正文(占宽大头) */}
        <Col xs={24} md={14}>
          <Form.Item
            name="prompt"
            label="系统提示词"
            extra="机器人的人设与回答基调,基于知识库内容作答"
          >
            <Input.TextArea rows={14} placeholder="你是一家公司的售前顾问……" />
          </Form.Item>
          <Form.Item name="redlines" label="口径红线" extra="逐行一条,命中后机器人不答并引导人工">
            <Input.TextArea rows={6} placeholder={'不承诺价格优惠\n不评价竞争对手'} />
          </Form.Item>
          <Form.Item
            name="contact_info"
            label="官方联系方式"
            extra="访客索要联系方式时逐项给全,不要自行编造"
          >
            <Input.TextArea
              rows={4}
              placeholder={'每行一项:电话/微信:xxx、邮箱:xxx、官网:xxx、公司:xxx,访客索要联系方式时会逐项给全'}
            />
          </Form.Item>
          <Form.Item name="site_key" label="站点 key" extra="官网挂件防盗刷凭证,与「官网挂件」Tab 的 data-key 一致">
            <Input maxLength={64} placeholder="随机字符串,如 a1b2c3d4" />
          </Form.Item>
          <Form.Item name="allowed_origins" label="允许来源" extra="官网挂件仅在这些域名下生效,空=不限制">
            <Input placeholder="逗号分隔,如 https://a.com,https://b.com" />
          </Form.Item>
          <Auth perm="aibot:config:save">
            <Button type="primary" loading={saving} onClick={onSave}>
              保存
            </Button>
          </Auth>
        </Col>
      </Row>
    </Form>
  )
}

// ---------- Tab3 官网挂件 ----------

function WidgetTab({ config }: { config: Record<string, string> }) {
  const siteKey = config.site_key ?? ''
  const code = `<script src="${window.location.origin}/prod-api/aibot/public/widget.js"${
    siteKey ? ` data-key="${siteKey}"` : ''
  } defer></script>`

  const onCopy = async () => {
    await navigator.clipboard.writeText(code)
    message.success('挂件代码已复制')
  }

  return (
    <Space direction="vertical" size={12} style={{ width: '100%', maxWidth: 760 }}>
      {!siteKey && (
        <Alert type="warning" showIcon message="建议先设置站点 key 防止接口被盗刷" />
      )}
      <Typography.Text type="secondary">
        把下面这行脚本粘到官网每个页面的 &lt;head&gt; 中(或官网后台「统计代码」),即可在右下角挂出 AI
        客服对话挂件:
      </Typography.Text>
      <Space size={4} style={{ width: '100%' }}>
        <Input readOnly value={code} style={{ fontFamily: 'monospace' }} />
        <Button type="primary" icon={<CopyOutlined />} onClick={onCopy}>
          复制
        </Button>
      </Space>
      <Typography.Text type="secondary">接入步骤:</Typography.Text>
      <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 2 }}>
        <li>在「话术与开关」保存话术配置,并打开对话总开关</li>
        <li>在官网后台「统计代码」粘贴此脚本</li>
        <li>发布静态站(admin「官网内容→官网设置」→「静态站发布」)</li>
      </ol>
    </Space>
  )
}

// ---------- 页面 ----------

// 对话模型在「系统管理 → AI 模型」统一配置(aibot 对话引擎取聊天档)。
export default function AibotSettingPage() {
  const [config, setConfig] = useState<Record<string, string>>({})

  const loadConfig = () => {
    getAibotConfig()
      .then((res) => setConfig(res || {}))
      .catch(() => {})
  }
  useEffect(() => {
    loadConfig()
  }, [])

  return (
    <Card>
      <Tabs
        items={[
          { key: 'script', label: '话术与开关', children: <ScriptTab config={config} onSaved={loadConfig} /> },
          { key: 'widget', label: '官网挂件', children: <WidgetTab config={config} /> },
        ]}
      />
    </Card>
  )
}
