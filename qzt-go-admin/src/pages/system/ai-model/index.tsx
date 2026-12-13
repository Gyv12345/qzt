import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Popconfirm, Segmented, Switch, Tag, Tooltip, Typography } from 'antd'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import { ModalForm, ProFormSelect, ProFormText, ProFormTextArea, ProTable } from '@ant-design/pro-components'
import { pageIndexColumn } from '../../../components/IndexTag'
import {
  activateAiModel,
  createAiModel,
  deleteAiModel,
  getCurrentAiModel,
  listAiModels,
  updateAiModel,
} from '../../../services/system'
import type { AiCurrentModel, AiModel, AiModelKind, AiModelPayload } from '../../../types/ai'

/** 顶部筛选档位:all=全部 / chat=聊天模型 / embedding=嵌入模型 */
type KindFilter = AiModelKind | 'all'

/** 编辑时密钥留空或保持 **** 开头 = 不修改:回传原脱敏值,后端识别 **** 前缀后保留旧密钥 */
const resolveApiKey = (input: string | undefined, editing: AiModel | null): string | undefined => {
  const t = (input ?? '').trim()
  if (t === '' || t.startsWith('****')) return editing?.api_key
  return t
}

interface AiModelFormValues {
  kind: AiModelKind
  name: string
  base_url: string
  model: string
  api_key?: string
  remark?: string
}

/** AI 模型控制台(P30):统一 LLM 网关的模型档案管理,分聊天/嵌入两型,启用即热切换、无需重启。 */
export default function AiModelPage() {
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [list, setList] = useState<AiModel[]>([])
  const [loading, setLoading] = useState(false)
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [currentChat, setCurrentChat] = useState<AiCurrentModel | null>(null)
  const [currentEmbedding, setCurrentEmbedding] = useState<AiCurrentModel | null>(null)
  const [currentDecision, setCurrentDecision] = useState<AiCurrentModel | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AiModel | null>(null)
  /** 表单当前类型(新建 api_key 必填校验按类型豁免:decision 可空回落聊天档案) */
  const [formKind, setFormKind] = useState<AiModelKind>('chat')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [models, curChat, curEmbedding, curDecision] = await Promise.all([
        listAiModels(kindFilter === 'all' ? undefined : kindFilter),
        getCurrentAiModel('chat'),
        getCurrentAiModel('embedding'),
        getCurrentAiModel('decision'),
      ])
      setList(models)
      setCurrentChat(curChat)
      setCurrentEmbedding(curEmbedding)
      setCurrentDecision(curDecision)
    } finally {
      setLoading(false)
    }
  }, [kindFilter])

  useEffect(() => {
    load()
  }, [load])

  const handleActivate = async (record: AiModel) => {
    try {
      await activateAiModel(record.id)
      message.success(
        record.kind === 'embedding'
          ? `已启用「${record.name}」,知识库向量检索将使用该模型;建议在知识库页对文档执行「重建索引」`
          : record.kind === 'decision'
            ? `已启用「${record.name}」,AI 审批节点将使用该决策模型`
            : `已启用「${record.name}」,后续 AI 对话与场景将使用该模型`,
      )
      await load()
    } catch {
      /* 失败提示已由请求层统一弹出 */
    }
  }

  const handleDelete = async (record: AiModel) => {
    try {
      await deleteAiModel(record.id)
      message.success('模型档案已删除')
      await load()
    } catch {
      /* 默认档案后端会拒绝,提示已由请求层统一弹出 */
    }
  }

  /** 编辑时密钥字段的 extra 提示(展示已保存脱敏值的尾 4 位) */
  const apiKeyExtra = () => {
    if (!editing?.api_key) return undefined
    return `已保存(尾4位 ${editing.api_key.slice(-4)}),留空或保持 **** 开头则不修改`
  }

  const columns: ProColumns<AiModel>[] = [
    pageIndexColumn<AiModel>(actionRef, { width: 70 }),
    { title: '名称', dataIndex: 'name', width: 160, ellipsis: true },
    {
      title: '端点',
      dataIndex: 'base_url',
      width: 260,
      ellipsis: true,
      render: (_, r) => (
        <Typography.Text type="secondary" style={{ fontSize: 13 }} ellipsis>
          {r.base_url}
        </Typography.Text>
      ),
    },
    {
      title: '类型',
      dataIndex: 'kind',
      width: 80,
      render: (_, r) =>
        r.kind === 'embedding' ? (
          <Tag color="purple">嵌入</Tag>
        ) : r.kind === 'decision' ? (
          <Tag color="magenta">决策</Tag>
        ) : (
          <Tag color="blue">聊天</Tag>
        ),
    },
    {
      title: '模型标识',
      dataIndex: 'model',
      width: 180,
      ellipsis: true,
      render: (_, r) => <Typography.Text code copyable={false}>{r.model}</Typography.Text>,
    },
    {
      title: '密钥',
      dataIndex: 'api_key',
      width: 110,
      render: (_, r) => <Typography.Text code copyable={false}>{r.api_key || '-'}</Typography.Text>,
    },
    {
      title: '默认',
      dataIndex: 'is_default',
      width: 80,
      render: (_, r) => (!!r.is_default ? <Tag color="green">默认</Tag> : '-'),
    },
    {
      title: '启用',
      dataIndex: 'enabled',
      width: 80,
      render: (_, r) => <Switch size="small" checked={!!r.enabled} disabled />,
    },
    {
      title: '操作',
      valueType: 'option',
      width: 170,
      fixed: 'right',
      render: (_, record) => {
        const isDefault = !!record.is_default
        // 后端规则:enabled=0 的档案不可激活(「已停用的档案不可启用」)
        const stopped = record.enabled !== 1
        // 启用语义按类型区分:同类型内唯一生效,聊天与嵌入互不干扰
        const isEmbedding = record.kind === 'embedding'
        return [
          <Button
            key="edit"
            type="link"
            size="small"
            onClick={() => {
              setEditing(record)
              setModalOpen(true)
            }}
          >
            编辑
          </Button>,
          <Tooltip key="activate" title={stopped ? '该档案已停用,不可启用' : undefined}>
            <Popconfirm
              title={isEmbedding ? '确认启用该嵌入模型?' : '确认启用该聊天模型?'}
              description={
                isEmbedding
                  ? '激活后知识库向量检索将使用该模型,建议激活后在知识库页对文档执行「重建索引」'
                  : '切换后立即生效,后续 AI 对话与场景将使用该模型'
              }
              onConfirm={() => handleActivate(record)}
              disabled={isDefault || stopped}
            >
              <Button type="link" size="small" disabled={isDefault || stopped}>
                启用
              </Button>
            </Popconfirm>
          </Tooltip>,
          <Tooltip key="delete" title={isDefault ? '默认档案不可删除' : undefined}>
            <Popconfirm
              title="确认删除该模型档案?"
              description="删除后不可恢复,不影响当前生效模型"
              onConfirm={() => handleDelete(record)}
              disabled={isDefault}
            >
              <Button type="link" size="small" danger disabled={isDefault}>
                删除
              </Button>
            </Popconfirm>
          </Tooltip>,
        ]
      },
    },
  ]

  /** 顶部 Alert:按类型各展示一条当前生效(source=env 时提示先录入档案再启用) */
  const renderCurrentAlert = (cur: AiCurrentModel | null, kind: AiModelKind) => {
    if (!cur) return null
    const kindLabel = kind === 'embedding' ? '嵌入模型' : kind === 'decision' ? '决策模型' : '聊天模型'
    if (cur.source === 'db' && cur.name) {
      return (
        <Alert
          type="success"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            <span>
              当前生效{kindLabel}:<b>{cur.name}</b>
              {cur.model ? <Tag color="green" style={{ marginLeft: 8 }}>{cur.model}</Tag> : null}
            </span>
          }
          description={cur.base_url ? `端点:${cur.base_url}` : undefined}
        />
      )
    }
    return (
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={
          kind === 'decision'
            ? '决策模型未配置,AI 审批节点将一律按降级策略转人工'
            : `当前${kindLabel}使用环境变量配置`
        }
        description={
          <div style={{ fontSize: 13, lineHeight: 1.8 }}>
            <div>
              {kind === 'embedding'
                ? '知识库向量检索当前由服务器环境变量(KB_EMBEDDING_API_KEY 等)提供。录入嵌入模型档案并启用后即可切换到库内档案,热切换立即生效、无需重启。'
                : kind === 'decision'
                  ? '录入 kind=决策 的档案(base_url 填百炼 workspace apiHost)并启用后,AI 审批节点可用;api_key 可空,运行时回落聊天生效档案。'
                  : 'AI 能力当前由服务器环境变量(LLM_API_KEY 等)提供。录入模型档案并启用后即可切换到库内档案,热切换立即生效、无需重启。'}
            </div>
            {(cur.model || cur.base_url) && (
              <div style={{ color: 'rgba(0,0,0,0.65)' }}>
                {cur.model ? <>生效模型:{cur.model}</> : null}
                {cur.model && cur.base_url ? <span style={{ margin: '0 8px' }}>·</span> : null}
                {cur.base_url ? <>端点:{cur.base_url}</> : null}
              </div>
            )}
            {cur.api_key === '' && kind !== 'decision' && (
              <div style={{ color: '#d46b08' }}>
                环境变量未配置 API Key,{kind === 'embedding' ? '知识库向量化暂不可用' : 'AI 功能暂不可用'}。
              </div>
            )}
          </div>
        }
      />
    )
  }

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="聊天模型供 AI 对话/悬浮球/AI 助手使用;嵌入模型供知识库向量化;决策模型供审批流 AI 节点使用(systemone 协议,api_key 可空回落聊天档案)。同一类型内仅一条档案生效。"
      />
      {renderCurrentAlert(currentChat, 'chat')}
      {renderCurrentAlert(currentEmbedding, 'embedding')}
      {renderCurrentAlert(currentDecision, 'decision')}

      <div style={{ marginBottom: 16 }}>
        <Segmented
          value={kindFilter}
          onChange={(v) => setKindFilter(v as KindFilter)}
          options={[
            { label: '全部', value: 'all' },
            { label: '聊天模型', value: 'chat' },
            { label: '嵌入模型', value: 'embedding' },
            { label: '决策模型', value: 'decision' },
          ]}
        />
      </div>

      <ProTable<AiModel>
        headerTitle="AI 模型档案"
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        dataSource={list}
        loading={loading}
        search={false}
        pagination={false}
        options={false}
        scroll={{ x: 'max-content' }}
        toolBarRender={() => [
          <Button
            key="create"
            type="primary"
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
          >
            新建模型
          </Button>,
        ]}
      />

      <ModalForm<AiModelFormValues>
        key={editing?.id ?? 'create'}
        title={editing ? `编辑模型:${editing.name}` : '新建 AI 模型'}
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open)
          setFormKind(editing?.kind ?? 'chat')
          if (!open) setEditing(null)
        }}
        modalProps={{ destroyOnHidden: true, width: 640, maskClosable: false }}
        grid
        initialValues={{
          // 类型创建后不可改:编辑锁定为原类型,新建默认聊天模型
          kind: editing?.kind ?? 'chat',
          name: editing?.name,
          base_url: editing?.base_url,
          model: editing?.model,
          // 密钥不回填,编辑时留空表示不修改
          api_key: '',
          remark: editing?.remark,
        }}
        onFinish={async (values) => {
          const payload: AiModelPayload = {
            name: values.name.trim(),
            base_url: values.base_url.trim(),
            model: values.model.trim(),
            // 编辑时留空/保持 **** 开头 = 不修改(回传原脱敏值)
            api_key: resolveApiKey(values.api_key, editing),
            remark: values.remark,
          }
          if (editing) {
            // 类型创建后不可改(后端 Update 忽略 kind),不传该字段
            await updateAiModel(editing.id, payload)
            message.success('模型档案已更新')
          } else {
            await createAiModel({ ...payload, kind: values.kind })
            message.success('模型档案已创建')
          }
          setModalOpen(false)
          await load()
          return true
        }}
      >
        <ProFormSelect
          name="kind"
          label="模型类型"
          disabled={!!editing}
          onChange={(v) => setFormKind((v ?? 'chat') as AiModelKind)}
          tooltip={editing ? '类型创建后不可修改' : undefined}
          rules={[{ required: true, message: '请选择模型类型' }]}
          options={[
            { label: '聊天模型(AI 对话、悬浮球、AI 助手机器人用)', value: 'chat' },
            {
              label:
                '嵌入模型(知识库向量化用,任意 OpenAI 兼容 /embeddings 端点,如通义 text-embedding-v3、硅基流动 BAAI/bge-m3)',
              value: 'embedding',
            },
            {
              label:
                '决策模型(审批流 AI 节点用,百炼 systemone 端点;api_key 可空,运行时回落聊天档案)',
              value: 'decision',
            },
          ]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="name"
          label="模型名称"
          placeholder="如 DeepSeek / 通义千问 / GPT-4o"
          rules={[{ required: true, message: '请输入模型名称' }]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="model"
          label="模型标识"
          placeholder="如 deepseek-chat / qwen-plus / gpt-4o-mini"
          tooltip="调用 API 时使用的 model 参数,以服务商文档为准"
          rules={[{ required: true, message: '请输入模型标识' }]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="base_url"
          label="API 端点"
          placeholder="https://api.deepseek.com/v1"
          extra="OpenAI 兼容端点,如 https://api.deepseek.com/v1"
          tooltip="后端会在该地址后拼接 /chat/completions,一般填到 /v1 为止;仅支持公网 http/https 地址(拒绝内网/环回)"
          rules={[
            { required: true, message: '请输入 API 端点' },
            { pattern: /^https?:\/\/.+/, message: '须以 http:// 或 https:// 开头' },
          ]}
          colProps={{ span: 24 }}
        />
        <ProFormText.Password
          name="api_key"
          label="API 密钥"
          placeholder={editing ? '留空表示不修改' : '服务商提供的 API Key'}
          extra={apiKeyExtra()}
          rules={[
            ...(editing || formKind === 'decision'
              ? []
              : [
                  { required: true, message: '请输入 API 密钥' },
                  {
                    // 新建时粘贴脱敏值会被后端原样入库,前端直接拦下
                    validator: (_rule: unknown, value?: string) =>
                      (value ?? '').trim().startsWith('****')
                        ? Promise.reject(new Error('请输入完整密钥,不能使用脱敏值(**** 开头)'))
                        : Promise.resolve(),
                  },
                ]),
          ]}
          colProps={{ span: 24 }}
        />
        <ProFormTextArea
          name="remark"
          label="备注"
          placeholder="备注信息(选填)"
          fieldProps={{ rows: 2 }}
          colProps={{ span: 24 }}
        />
      </ModalForm>
    </div>
  )
}
