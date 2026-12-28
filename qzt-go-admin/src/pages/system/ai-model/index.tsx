import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Form, Popconfirm, Segmented, Select, Switch, Tag, Tooltip, Typography } from 'antd'
import type { ActionType, ProColumns } from '@ant-design/pro-components'
import { ModalForm, ProFormSelect, ProFormText, ProFormTextArea, ProTable } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { pageIndexColumn } from '../../../components/IndexTag'
import {
  activateAiModel,
  createAiModel,
  deleteAiModel,
  getCurrentAiModel,
  listAiModels,
  listRemoteAiModels,
  updateAiModel,
} from '../../../services/system'
import type { AiCurrentModel, AiModel, AiModelKind, AiModelPayload } from '../../../types/ai'

/** 顶部筛选档位:all=全部 / chat=聊天模型 / embedding=嵌入模型 */
type KindFilter = AiModelKind | 'all'

/** 编辑时密钥留空或保持 **** 开头 = 不修改:回传原脱敏值,后端识别 **** 前缀后保留旧密钥 */
const resolveApiKey = (input: string | undefined, editing: AiModel | null): string | undefined => {
  const trimmed = (input ?? '').trim()
  if (trimmed === '' || trimmed.startsWith('****')) return editing?.api_key
  return trimmed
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
  const { t } = useTranslation('sysCore')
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
  const [form] = Form.useForm()
  const [modelOptions, setModelOptions] = useState<{ value: string; label: string }[]>([])
  const [fetchingModels, setFetchingModels] = useState(false)

  /** 拉取供应商端点的可用模型:填好 API 端点(编辑态可复用已存密钥)后一键拉取,点选回填模型标识 */
  const handleFetchModels = async () => {
    const base_url = (form.getFieldValue('base_url') as string | undefined)?.trim()
    const api_key = (form.getFieldValue('api_key') as string | undefined)?.trim()
    if (!base_url) {
      message.warning(t('aiModel.fetchNeedEndpoint'))
      return
    }
    setFetchingModels(true)
    try {
      const r = await listRemoteAiModels({
        id: editing?.id,
        base_url,
        api_key: api_key || undefined,
      })
      setModelOptions(r.models.map((m) => ({ value: m, label: m })))
      message.success(t('aiModel.fetchSuccess', { count: r.models.length }))
    } catch {
      // 错误提示由请求拦截器统一弹出
    } finally {
      setFetchingModels(false)
    }
  }

  // 受控 form 实例不随弹窗销毁,initialValues 只在首次挂载生效——
  // 每次打开弹窗先 reset 再按「新增空表 / 编辑回填」显式赋值,否则「新增→编辑」会残留上一张表单的值
  useEffect(() => {
    if (!modalOpen) return
    form.resetFields()
    form.setFieldsValue({
      kind: editing?.kind ?? 'chat',
      name: editing?.name,
      base_url: editing?.base_url,
      model: editing?.model,
      api_key: '',
      remark: editing?.remark,
    })
    setFormKind(editing?.kind ?? 'chat')
    setModelOptions([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, editing])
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
          ? t('aiModel.activatedEmbedding', { name: record.name })
          : record.kind === 'decision'
            ? t('aiModel.activatedDecision', { name: record.name })
            : t('aiModel.activatedChat', { name: record.name }),
      )
      await load()
    } catch {
      /* 失败提示已由请求层统一弹出 */
    }
  }

  const handleDelete = async (record: AiModel) => {
    try {
      await deleteAiModel(record.id)
      message.success(t('aiModel.deleted'))
      await load()
    } catch {
      /* 默认档案后端会拒绝,提示已由请求层统一弹出 */
    }
  }

  /** 编辑时密钥字段的 extra 提示(展示已保存脱敏值的尾 4 位) */
  const apiKeyExtra = () => {
    if (!editing?.api_key) return undefined
    return t('aiModel.apiKeyExtra', { tail: editing.api_key.slice(-4) })
  }

  const columns: ProColumns<AiModel>[] = [
    pageIndexColumn<AiModel>(actionRef, { width: 70 }),
    { title: t('common.name'), dataIndex: 'name', width: 160, ellipsis: true },
    {
      title: t('aiModel.endpoint'),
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
      title: t('common.type'),
      dataIndex: 'kind',
      width: 80,
      render: (_, r) =>
        r.kind === 'embedding' ? (
          <Tag color="purple">{t('aiModel.kindEmbedding')}</Tag>
        ) : r.kind === 'decision' ? (
          <Tag color="magenta">{t('aiModel.kindDecision')}</Tag>
        ) : (
          <Tag color="blue">{t('aiModel.kindChat')}</Tag>
        ),
    },
    {
      title: t('aiModel.modelId'),
      dataIndex: 'model',
      width: 180,
      ellipsis: true,
      render: (_, r) => <Typography.Text code copyable={false}>{r.model}</Typography.Text>,
    },
    {
      title: t('aiModel.apiKey'),
      dataIndex: 'api_key',
      width: 110,
      render: (_, r) => <Typography.Text code copyable={false}>{r.api_key || '-'}</Typography.Text>,
    },
    {
      title: t('aiModel.isDefault'),
      dataIndex: 'is_default',
      width: 80,
      render: (_, r) => (r.is_default ? <Tag color="green">{t('aiModel.defaultTag')}</Tag> : '-'),
    },
    {
      title: t('aiModel.activate'),
      dataIndex: 'enabled',
      width: 80,
      render: (_, r) => <Switch size="small" checked={!!r.enabled} disabled />,
    },
    {
      title: t('common.actions'),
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
            {t('common.edit')}
          </Button>,
          <Tooltip key="activate" title={stopped ? t('aiModel.stoppedTooltip') : undefined}>
            <Popconfirm
              title={isEmbedding ? t('aiModel.activateEmbeddingConfirm') : t('aiModel.activateChatConfirm')}
              description={
                isEmbedding
                  ? t('aiModel.activateEmbeddingDesc')
                  : t('aiModel.activateChatDesc')
              }
              onConfirm={() => handleActivate(record)}
              disabled={isDefault || stopped}
            >
              <Button type="link" size="small" disabled={isDefault || stopped}>
                {t('aiModel.activate')}
              </Button>
            </Popconfirm>
          </Tooltip>,
          <Tooltip key="delete" title={isDefault ? t('aiModel.defaultNoDelete') : undefined}>
            <Popconfirm
              title={t('aiModel.deleteConfirm')}
              description={t('aiModel.deleteDesc')}
              onConfirm={() => handleDelete(record)}
              disabled={isDefault}
            >
              <Button type="link" size="small" danger disabled={isDefault}>
                {t('common.delete')}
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
    const kindLabel = kind === 'embedding' ? t('aiModel.labelEmbedding') : kind === 'decision' ? t('aiModel.labelDecision') : t('aiModel.labelChat')
    if (cur.source === 'db' && cur.name) {
      return (
        <Alert
          type="success"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            <span>
              {t('aiModel.currentActive', { kind: kindLabel })}<b>{cur.name}</b>
              {cur.model ? <Tag color="green" style={{ marginLeft: 8 }}>{cur.model}</Tag> : null}
            </span>
          }
          description={cur.base_url ? t('aiModel.currentEndpoint', { url: cur.base_url }) : undefined}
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
            ? t('aiModel.decisionNotConfigured')
            : t('aiModel.envConfigured', { kind: kindLabel })
        }
        description={
          <div style={{ fontSize: 13, lineHeight: 1.8 }}>
            <div>
              {kind === 'embedding'
                ? t('aiModel.envDescEmbedding')
                : kind === 'decision'
                  ? t('aiModel.envDescDecision')
                  : t('aiModel.envDescChat')}
            </div>
            {(cur.model || cur.base_url) && (
              <Typography.Text type="secondary">
                {cur.model ? <>{t('aiModel.activeModel', { model: cur.model })}</> : null}
                {cur.model && cur.base_url ? <span style={{ margin: '0 8px' }}>·</span> : null}
                {cur.base_url ? <>{t('aiModel.currentEndpoint', { url: cur.base_url })}</> : null}
              </Typography.Text>
            )}
            {cur.api_key === '' && kind !== 'decision' && (
              <div style={{ color: '#d46b08' }}>
                {kind === 'embedding' ? t('aiModel.envKeyMissingEmbedding') : t('aiModel.envKeyMissingChat')}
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
        message={t('aiModel.topAlert')}
      />
      {renderCurrentAlert(currentChat, 'chat')}
      {renderCurrentAlert(currentEmbedding, 'embedding')}
      {renderCurrentAlert(currentDecision, 'decision')}

      <div style={{ marginBottom: 16 }}>
        <Segmented
          value={kindFilter}
          onChange={(v) => setKindFilter(v as KindFilter)}
          options={[
            { label: t('aiModel.filterAll'), value: 'all' },
            { label: t('aiModel.labelChat'), value: 'chat' },
            { label: t('aiModel.labelEmbedding'), value: 'embedding' },
            { label: t('aiModel.labelDecision'), value: 'decision' },
          ]}
        />
      </div>

      <ProTable<AiModel>
        headerTitle={t('aiModel.listTitle')}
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
            {t('aiModel.add')}
          </Button>,
        ]}
      />

      <ModalForm<AiModelFormValues>
        form={form}
        key={editing?.id ?? 'create'}
        title={editing ? t('aiModel.editTitle', { name: editing.name }) : t('aiModel.addTitle')}
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open)
          setFormKind(editing?.kind ?? 'chat')
          setModelOptions([])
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
            message.success(t('aiModel.updated'))
          } else {
            await createAiModel({ ...payload, kind: values.kind })
            message.success(t('aiModel.created'))
          }
          setModalOpen(false)
          await load()
          return true
        }}
      >
        <ProFormSelect
          name="kind"
          label={t('aiModel.formKind')}
          disabled={!!editing}
          onChange={(v) => setFormKind((v ?? 'chat') as AiModelKind)}
          tooltip={editing ? t('aiModel.kindLockedTooltip') : undefined}
          rules={[{ required: true, message: t('aiModel.kindRequired') }]}
          options={[
            { label: t('aiModel.kindOptionChat'), value: 'chat' },
            {
              label: t('aiModel.kindOptionEmbedding'),
              value: 'embedding',
            },
            {
              label: t('aiModel.kindOptionDecision'),
              value: 'decision',
            },
          ]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="name"
          label={t('aiModel.nameLabel')}
          placeholder={t('aiModel.namePlaceholder')}
          rules={[{ required: true, message: t('aiModel.nameRequired') }]}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="model"
          label={t('aiModel.modelId')}
          placeholder={t('aiModel.modelPlaceholder')}
          tooltip={t('aiModel.modelTooltip')}
          rules={[{ required: true, message: t('aiModel.modelIdRequired') }]}
          colProps={{ span: 24 }}
          fieldProps={{
            addonAfter: (
              <Button
                size="small"
                type="text"
                loading={fetchingModels}
                onClick={handleFetchModels}
              >
                {t('aiModel.fetchButton')}
              </Button>
            ),
          }}
        />
        {modelOptions.length > 0 && (
          <Select
            showSearch
            style={{ width: '100%', margin: '-6px 0 8px' }}
            placeholder={t('aiModel.fetchPickPlaceholder')}
            options={modelOptions}
            onChange={(v) => form.setFieldsValue({ model: v as string })}
          />
        )}
        <ProFormText
          name="base_url"
          label={t('aiModel.apiEndpoint')}
          placeholder={t('aiModel.endpointPlaceholder')}
          extra={t('aiModel.endpointExtra')}
          tooltip={t('aiModel.endpointTooltip')}
          rules={[
            { required: true, message: t('aiModel.endpointRequired') },
            { pattern: /^https?:\/\/.+/, message: t('aiModel.endpointPattern') },
          ]}
          colProps={{ span: 24 }}
        />
        <ProFormText.Password
          name="api_key"
          label={t('aiModel.apiKeyLabel')}
          placeholder={editing ? t('aiModel.apiKeyEditPlaceholder') : t('aiModel.apiKeyCreatePlaceholder')}
          extra={apiKeyExtra()}
          rules={[
            ...(editing || formKind === 'decision'
              ? []
              : [
                  { required: true, message: t('aiModel.apiKeyRequired') },
                  {
                    // 新建时粘贴脱敏值会被后端原样入库,前端直接拦下
                    validator: (_rule: unknown, value?: string) =>
                      (value ?? '').trim().startsWith('****')
                        ? Promise.reject(new Error(t('aiModel.apiKeyMasked')))
                        : Promise.resolve(),
                  },
                ]),
          ]}
          colProps={{ span: 24 }}
        />
        <ProFormTextArea
          name="remark"
          label={t('common.remark')}
          placeholder={t('aiModel.remarkPlaceholder')}
          fieldProps={{ rows: 2 }}
          colProps={{ span: 24 }}
        />
      </ModalForm>
    </div>
  )
}
