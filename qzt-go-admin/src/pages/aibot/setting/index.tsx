import { useEffect, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd'
import { CopyOutlined, PlusOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  createAibotConnector,
  deleteAibotConnector,
  getAibotConfig,
  listAibotConnectors,
  saveAibotConfig,
  updateAibotConnector,
} from '../../../services/aibot'
import type {
  AibotConnector,
  AibotConnectorPayload,
  AibotConnectorType,
} from '../../../types/aibot'

// aibot/setting/index.tsx AI助手设置页。
// 三个 Tab:话术与开关(系统提示词/红线/联系方式口径等)、渠道接入(连接器列表,同类型可多实例)、
// 官网挂件(一键复制接入脚本)。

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
    <Form form={form} layout="vertical" style={{ maxWidth: 720 }}>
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
      <Button type="primary" loading={saving} onClick={onSave}>
        保存
      </Button>
    </Form>
  )
}

// ---------- Tab2 渠道接入(连接器列表,同类型可多实例) ----------

/** 连接器类型元信息(Tag 文案与颜色) */
const CONNECTOR_TYPE_META: Record<AibotConnectorType, { label: string; color: string }> = {
  mp_sub: { label: '订阅号', color: 'blue' },
  mp_svc: { label: '服务号', color: 'purple' },
  wecom_kf: { label: '企微客服', color: 'orange' },
}

/** 状态派生语义(running=启用且24h内有成功收发/enabled=启用但尚无交互) */
const STATUS_META: Record<AibotConnector['status'], { color: string; text: string }> = {
  running: { color: 'green', text: '运行中' },
  enabled: { color: 'blue', text: '已启用' },
  disabled: { color: 'gray', text: '已停用' },
  not_configured: { color: 'gray', text: '未配置' },
}

/** 连接器表单值(secret/token/aes_key 回填脱敏值,留空=不修改,****开头=保持原值) */
interface ConnectorFormValues {
  type: AibotConnectorType
  name: string
  app_id?: string
  secret?: string
  token?: string
  aes_key?: string
  origin_id?: string
  open_kf_ids?: string[]
  enabled?: boolean
  remark?: string
}

/** 新增/编辑共用弹窗 */
function ConnectorModal({
  open,
  editing,
  onClose,
  onSuccess,
}: {
  open: boolean
  editing: AibotConnector | null
  onClose: () => void
  onSuccess: () => void
}) {
  const [form] = Form.useForm<ConnectorFormValues>()
  const [submitting, setSubmitting] = useState(false)
  const connType = Form.useWatch('type', form)

  useEffect(() => {
    if (!open) return
    if (editing) {
      form.setFieldsValue({
        type: editing.type,
        name: editing.name,
        app_id: editing.app_id,
        secret: editing.secret,
        token: editing.token,
        aes_key: editing.aes_key,
        origin_id: editing.origin_id,
        open_kf_ids: editing.open_kf_ids,
        enabled: editing.enabled,
        remark: editing.remark,
      })
    } else {
      form.resetFields()
    }
  }, [open, editing, form])

  const submit = async () => {
    const v = await form.validateFields()
    setSubmitting(true)
    try {
      const payload: AibotConnectorPayload = {
        type: v.type,
        name: v.name.trim(),
        app_id: (v.app_id ?? '').trim(),
        // 密钥类留空不上送=保持原值;****开头原样上送=后端保留原值
        secret: v.secret || undefined,
        token: v.token || undefined,
        aes_key: v.aes_key || undefined,
        origin_id: v.origin_id ?? '',
        open_kf_ids: v.open_kf_ids ?? [],
        enabled: !!v.enabled,
        remark: v.remark ?? '',
      }
      if (editing) {
        await updateAibotConnector(editing.id, payload)
        message.success('连接器已更新')
      } else {
        await createAibotConnector(payload)
        message.success('连接器已创建')
      }
      onSuccess()
    } finally {
      setSubmitting(false)
    }
  }

  const isWecom = connType === 'wecom_kf'
  const isMp = connType === 'mp_sub' || connType === 'mp_svc'

  return (
    <Modal
      open={open}
      title={editing ? '编辑连接器' : '新增连接器'}
      width={560}
      onCancel={onClose}
      onOk={submit}
      confirmLoading={submitting}
      okText="保存"
      cancelText="取消"
      forceRender
      maskClosable={false}
    >
      <Form form={form} layout="vertical" initialValues={{ enabled: false }}>
        <Form.Item
          name="type"
          label="类型"
          tooltip={editing ? '类型创建后不可修改' : undefined}
          rules={[{ required: true, message: '请选择连接器类型' }]}
        >
          <Select
            disabled={!!editing}
            placeholder="请选择连接器类型"
            options={Object.entries(CONNECTOR_TYPE_META).map(([value, meta]) => ({
              value,
              label: meta.label,
            }))}
          />
        </Form.Item>
        <Form.Item name="name" label="名称" rules={[{ required: true, message: '请填写连接器名称' }]}>
          <Input maxLength={50} placeholder="如:官网服务号、华东企微客服" />
        </Form.Item>
        <Form.Item
          name="app_id"
          label="AppID / CorpID"
          dependencies={['enabled']}
          rules={[
            {
              validator: (_, value) =>
                form.getFieldValue('enabled') && !value?.trim()
                  ? Promise.reject(new Error('启用连接器前必须填写 AppID/CorpID'))
                  : Promise.resolve(),
            },
          ]}
        >
          <Input placeholder={isWecom ? '企业 CorpID' : '公众号 AppID(wx开头)'} />
        </Form.Item>
        <Form.Item
          name="secret"
          label="Secret"
          rules={editing ? [] : [{ required: true, message: '新建必须填写 Secret 明文' }]}
          extra="新建必填明文;编辑留空=不修改,****开头=保持原值"
        >
          <Input.Password
            placeholder="新建必填明文;编辑留空=不修改,****开头=保持原值"
            autoComplete="new-password"
          />
        </Form.Item>
        <Form.Item
          name="token"
          label="Token"
          extra="微信/企微回调配置里的 Token;留空=不修改,****开头=保持原值"
        >
          <Input.Password placeholder="留空=不修改;****开头=保持原值" autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="aes_key"
          label="EncodingAESKey"
          extra="微信/企微回调配置里的 EncodingAESKey;留空=不修改,****开头=保持原值"
        >
          <Input.Password placeholder="留空=不修改;****开头=保持原值" autoComplete="new-password" />
        </Form.Item>
        {isMp && (
          <Form.Item
            name="origin_id"
            label="公众号原始 ID"
            extra="多公众号明文模式时,每个公众号必须配置原始 ID 或 EncodingAESKey 其一"
          >
            <Input placeholder="公众号原始ID(gh_开头),多公众号明文模式时必填其一" />
          </Form.Item>
        )}
        {isWecom && (
          <Form.Item name="open_kf_ids" label="客服账号 ID" extra="留空=接管全部客服账号">
            <Select mode="tags" placeholder="客服账号ID,回车添加,留空=接管全部" open={false} />
          </Form.Item>
        )}
        <Form.Item
          name="enabled"
          valuePropName="checked"
          label="启用"
          extra="启用时后端会校验凭证,失败将提示原因"
        >
          <Switch />
        </Form.Item>
        <Form.Item name="remark" label="备注">
          <Input.TextArea rows={2} maxLength={200} placeholder="可选" />
        </Form.Item>
      </Form>
    </Modal>
  )
}

function ChannelTab() {
  const [connectors, setConnectors] = useState<AibotConnector[]>([])
  const [loading, setLoading] = useState(false)
  /** 类型筛选(''=全部,其余值走后端 ?type= 过滤) */
  const [filter, setFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AibotConnector | null>(null)
  /** 正在启停中的连接器 id(防连点) */
  const [togglingId, setTogglingId] = useState<number | null>(null)

  const load = (type = filter) => {
    setLoading(true)
    listAibotConnectors(type || undefined)
      .then((list) => setConnectors(Array.isArray(list) ? list : []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (row: AibotConnector) => {
    setEditing(row)
    setModalOpen(true)
  }

  /** 启停:回传该行现有凭证(脱敏值 ****开头=后端保留原值),仅翻转 enabled */
  const onToggle = async (row: AibotConnector, next: boolean) => {
    setTogglingId(row.id)
    try {
      await updateAibotConnector(row.id, {
        type: row.type,
        name: row.name,
        app_id: row.app_id,
        secret: row.secret || undefined,
        token: row.token || undefined,
        aes_key: row.aes_key || undefined,
        origin_id: row.origin_id,
        open_kf_ids: row.open_kf_ids,
        enabled: next,
        remark: row.remark,
      })
      message.success(next ? '已启用' : '已停用')
      load()
    } finally {
      setTogglingId(null)
    }
  }

  const onDelete = async (row: AibotConnector) => {
    await deleteAibotConnector(row.id)
    message.success('连接器已删除')
    load()
  }

  const columns: TableColumnsType<AibotConnector> = [
    {
      title: '类型',
      dataIndex: 'type',
      width: 96,
      render: (t: AibotConnectorType) => {
        const meta = CONNECTOR_TYPE_META[t]
        return meta ? <Tag color={meta.color}>{meta.label}</Tag> : t
      },
    },
    { title: '名称', dataIndex: 'name', width: 150, ellipsis: true },
    {
      title: 'AppID / CorpID',
      dataIndex: 'app_id',
      width: 170,
      render: (v: string) =>
        v ? <Typography.Text code style={{ fontSize: 12 }}>{v}</Typography.Text> : '—',
    },
    {
      title: '凭证',
      width: 230,
      render: (_, row) => {
        const line = (label: string, v: string) => (
          <div key={label} style={{ lineHeight: '20px' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{label}: </Typography.Text>
            <Typography.Text code={!!v} style={{ fontSize: 12 }}>{v || '未配置'}</Typography.Text>
          </div>
        )
        return (
          <div>
            {line('Secret', row.secret)}
            {line('Token', row.token)}
            {line('AESKey', row.aes_key)}
          </div>
        )
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 96,
      render: (s: AibotConnector['status']) => {
        const meta = STATUS_META[s] ?? { color: 'gray', text: s }
        return <Badge color={meta.color} text={meta.text} />
      },
    },
    {
      title: '最近收发',
      dataIndex: 'last_ok_at',
      width: 140,
      render: (ts: number) => (ts ? dayjs(ts * 1000).format('YYYY-MM-DD HH:mm') : '—'),
    },
    {
      title: '操作',
      width: 190,
      render: (_, row) => (
        <Space size={4}>
          <Button type="link" size="small" onClick={() => openEdit(row)}>
            编辑
          </Button>
          <Switch
            size="small"
            checked={row.enabled}
            loading={togglingId === row.id}
            onChange={(next) => onToggle(row, next)}
          />
          <Popconfirm
            title="确定删除该连接器?"
            description="启用中的连接器无法删除,需先停用"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDelete(row)}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="连接器=一个具体的接入实例(如某个服务号、某个企微账号)。同一类型可添加多个实例;回调按 AppID 自动路由到对应连接器。多实例时必须配置 EncodingAESKey(安全模式)或公众号原始 ID。"
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Segmented
          value={filter}
          onChange={(v) => {
            const type = String(v)
            setFilter(type)
            load(type)
          }}
          options={[
            { label: '全部', value: '' },
            { label: '订阅号', value: 'mp_sub' },
            { label: '服务号', value: 'mp_svc' },
            { label: '企微客服', value: 'wecom_kf' },
          ]}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新增连接器
        </Button>
      </div>
      <Table<AibotConnector>
        rowKey="id"
        columns={columns}
        dataSource={connectors}
        loading={loading}
        pagination={false}
        size="middle"
        scroll={{ x: 1000 }}
        locale={{ emptyText: '暂无连接器,点击右上角「新增连接器」添加' }}
      />
      <ConnectorModal
        open={modalOpen}
        editing={editing}
        onClose={() => setModalOpen(false)}
        onSuccess={() => {
          setModalOpen(false)
          load()
        }}
      />
    </Space>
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
          { key: 'channel', label: '渠道接入', children: <ChannelTab /> },
          { key: 'widget', label: '官网挂件', children: <WidgetTab config={config} /> },
        ]}
      />
    </Card>
  )
}
