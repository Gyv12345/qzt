import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  App,
  Button,
  Collapse,
  Descriptions,
  Drawer,
  Empty,
  Popconfirm,
  Space,
  Spin,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from 'antd'
import {
  getApprovalInstance,
  getInstanceGraph,
  getInstanceResource,
  removeSignTask,
} from '../../services/approval'
import { formatDateTime } from '../../utils/datetime'
import { useAuthStore } from '../../stores/auth'
import { useDictStore } from '../../stores/dict'
import { useUserStore } from '../../stores/users'
import type {
  ApprovalInstanceDetail,
  ApprovalInstanceGraph,
  ApprovalTask,
  ResourceSummary,
  ReturnableNode,
} from '../../types/approval'
import InstanceGraph from './InstanceGraph'
import AddSignModal from './AddSignModal'
import ReturnBackModal from './ReturnBackModal'

interface InstanceDrawerProps {
  instanceId: number | null
  open: boolean
  onClose: () => void
  /** 详情内操作(加签/退回/减签)成功后回调,供列表页刷新表格 */
  onChanged?: () => void
}

interface InstanceDrawerProps {
  instanceId: number | null
  open: boolean
  onClose: () => void
}

const STATUS_TAG: Record<string, { color: string; textKey: string }> = {
  PENDING: { color: 'processing', textKey: 'shared.status.inApproval' },
  APPROVING: { color: 'processing', textKey: 'shared.status.inApproval' },
  APPROVED: { color: 'success', textKey: 'shared.status.approved' },
  REJECTED: { color: 'error', textKey: 'shared.status.rejected' },
  UNAPPROVED: { color: 'error', textKey: 'shared.status.rejected' },
  REVOKED: { color: 'default', textKey: 'shared.status.revoked' },
}

const RESULT_TAG: Record<string, { color: string; textKey: string }> = {
  APPROVE: { color: 'success', textKey: 'shared.result.approve' },
  REJECT: { color: 'error', textKey: 'shared.result.reject' },
  AUTO_PASS: { color: 'default', textKey: 'shared.result.autoPass' },
  AI_PASS: { color: 'geekblue', textKey: 'shared.result.aiPass' },
  AI_REJECT: { color: 'volcano', textKey: 'shared.result.aiReject' },
  AI_FALLBACK: { color: 'orange', textKey: 'shared.result.aiFallback' },
  TRANSFER: { color: 'gold', textKey: 'shared.result.transfer' },
  DELEGATE: { color: 'purple', textKey: 'shared.result.delegate' },
}

const TASK_STATUS_TAG: Record<string, { color: string; textKey: string }> = {
  PENDING: { color: 'processing', textKey: 'shared.taskStatus.pending' },
  APPROVING: { color: 'processing', textKey: 'shared.taskStatus.inApproval' },
  APPROVED: { color: 'success', textKey: 'shared.taskStatus.approved' },
  UNAPPROVED: { color: 'error', textKey: 'shared.taskStatus.rejected' },
  REVOKED: { color: 'default', textKey: 'shared.taskStatus.revoked' },
}

const ADD_SIGN_TAG: Record<string, { color: string; textKey: string }> = {
  before: { color: 'purple', textKey: 'shared.addSignTag.before' },
  after: { color: 'gold', textKey: 'shared.addSignTag.after' },
}

/** 字典值 → 中文(dict store 已在应用启动时预载) */
function dictLabel(code?: string, value?: string) {
  if (!code || value === undefined || value === '') return value
  return useDictStore.getState().label(code, value)
}

/** 原单摘要:字段键值 + 可选明细表 */
function ResourceSummarySection({ summary }: { summary: ResourceSummary | null }) {
  const { t } = useTranslation('approval')
  if (!summary) return null
  if (!summary.found) {
    return (
      <>
        <Typography.Title level={5} style={{ marginTop: 24 }}>
          {t('instance.resourceTitle')}
        </Typography.Title>
        <Typography.Text type="secondary">{t('instance.resourceMissing')}</Typography.Text>
      </>
    )
  }
  return (
    <>
      <Typography.Title level={5} style={{ marginTop: 24 }}>
        {t('instance.resourceTitle')}
      </Typography.Title>
      <Descriptions column={1} bordered size="small">
        {summary.fields.map((f) => (
          <Descriptions.Item key={f.label} label={f.label}>
            {dictLabel(f.dict, f.value) || '-'}
          </Descriptions.Item>
        ))}
      </Descriptions>
      {summary.items && summary.items.rows.length > 0 && (
        <Table
          style={{ marginTop: 12 }}
          size="small"
          pagination={false}
          dataSource={summary.items.rows.map((row, i) => ({ key: i, ...row }))}
          columns={summary.items.columns.map((c) => ({
            title: c.label,
            dataIndex: c.key,
            render: (v: string) => dictLabel(c.dict, v) || '-',
          }))}
        />
      )}
    </>
  )
}

/** 审批实例详情抽屉:基本信息 + 原单摘要 + 审批任务 + 操作(加签/退回/减签) + 审批记录时间线 */
export default function InstanceDrawer({
  instanceId,
  open,
  onClose,
  onChanged,
}: InstanceDrawerProps) {
  const { t } = useTranslation('approval')
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)
  const [detail, setDetail] = useState<ApprovalInstanceDetail | null>(null)
  const [summary, setSummary] = useState<ResourceSummary | null>(null)
  const [graph, setGraph] = useState<ApprovalInstanceGraph | null>(null)
  const [addSignOpen, setAddSignOpen] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const [activeTask, setActiveTask] = useState<ApprovalTask | null>(null)

  // 订阅 users 数组:用户缓存异步加载完成后触发重渲染,昵称能及时显示
  useUserStore((s) => s.users)
  const myId = useAuthStore((s) => s.profile?.id)
  const nickname = (id?: number | null) => useUserStore.getState().nickname(id)

  useEffect(() => {
    if (!open || !instanceId) return
    setLoading(true)
    setDetail(null)
    setSummary(null)
    setGraph(null)
    Promise.all([
      getApprovalInstance(instanceId).catch(() => null),
      getInstanceResource(instanceId).catch(() => null),
      getInstanceGraph(instanceId).catch(() => null),
    ]).then(([d, s, g]) => {
      setDetail(d)
      setSummary(s)
      setGraph(g)
      setLoading(false)
    })
  }, [open, instanceId])

  /** 操作成功后仅刷新详情(不重置原单摘要/流程图,减少闪烁),并通知列表页 */
  const refreshDetail = () => {
    if (!instanceId) return
    getApprovalInstance(instanceId)
      .then((d) => setDetail(d))
      .catch(() => null)
    onChanged?.()
  }

  const handleActionSuccess = () => {
    setAddSignOpen(false)
    setReturnOpen(false)
    refreshDetail()
  }

  const handleRemoveSign = async (task: ApprovalTask) => {
    await removeSignTask(task.id)
    message.success(t('instance.removed'))
    refreshDetail()
  }

  const status = detail?.approval_status
  const statusTag = status ? STATUS_TAG[status] : undefined

  // ── 操作区:当前登录人是某待办任务的审批人且实例在审批中时,显示加签/退回 ──
  const tasks = detail?.tasks || []
  const myPendingTask =
    detail && (status === 'PENDING' || status === 'APPROVING')
      ? tasks.find(
          (t) =>
            myId !== undefined &&
            t.approver_id === myId &&
            (t.status === 'PENDING' || t.status === 'APPROVING'),
        ) || null
      : null
  const returnableNodes: ReturnableNode[] = detail?.returnable_nodes || []

  /** 减签入口:加签任务且仍在待审;有发起人 ID 时仅发起人可见,无 ID 时按状态展示、由后端校验兜底 */
  const canRemoveSign = (t: ApprovalTask): boolean => {
    if (!t.add_sign_mode) return false
    if (t.status && t.status !== 'PENDING' && t.status !== 'APPROVING') return false
    if (t.add_sign_by !== undefined && t.add_sign_by !== null) {
      return myId !== undefined && t.add_sign_by === myId
    }
    return true
  }

  // 审批记录时间线:以「提交审批」为起点,追加每条审批操作(通过/驳回)。
  // 避免审批中的实例因暂无操作记录而显示「暂无审批记录」,看起来像异常。
  const recordItems: { color: string; children: ReactNode }[] = []
  if (detail?.submit_time) {
    recordItems.push({
      color: 'blue',
      children: (
        <>
          <div>{t('instance.submitApproval')}</div>
          <Typography.Text type="secondary">{formatDateTime(detail.submit_time)}</Typography.Text>
        </>
      ),
    })
  }
  ;(detail?.records || []).forEach((r) => {
    const tag = RESULT_TAG[r.result]
    recordItems.push({
      color: r.result === 'REJECT' ? 'red' : r.result === 'TRANSFER' || r.result === 'DELEGATE' ? 'gray' : 'green',
      children: (
        <>
          <div>
            {t('instance.roundApproval', { num: r.node_round })}{' '}
            {tag ? <Tag color={tag.color}>{t(tag.textKey)}</Tag> : <Tag>{r.result}</Tag>}
          </div>
          {r.comment ? <div>{t('instance.commentPrefix', { comment: r.comment })}</div> : null}
          <Typography.Text type="secondary">{formatDateTime(r.created_at)}</Typography.Text>
        </>
      ),
    })
  })

  return (
    <Drawer title={t('instance.detailTitle')} width={520} open={open} onClose={onClose} destroyOnHidden>
      <Spin spinning={loading}>
        {detail ? (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label={t('shared.columns.type')}>{detail.form_type_label || detail.type || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('shared.columns.title')}>{detail.resource_title || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('shared.columns.status')}>
                {statusTag ? <Tag color={statusTag.color}>{t(statusTag.textKey)}</Tag> : status || '-'}
              </Descriptions.Item>
              <Descriptions.Item label={t('shared.columns.submitTime')}>{formatDateTime(detail.submit_time)}</Descriptions.Item>
              <Descriptions.Item label={t('instance.fields.finishTime')}>{formatDateTime(detail.approval_time)}</Descriptions.Item>
              <Descriptions.Item label={t('instance.fields.remark')}>{detail.comment || '-'}</Descriptions.Item>
            </Descriptions>
            {myPendingTask && (
              <Space style={{ marginTop: 12 }} wrap>
                <Button
                  size="small"
                  onClick={() => {
                    setActiveTask(myPendingTask)
                    setAddSignOpen(true)
                  }}
                >
                  {t('shared.actions.addSign')}
                </Button>
                <Tooltip title={returnableNodes.length === 0 ? t('instance.noReturnable') : undefined}>
                  <Button
                    size="small"
                    danger
                    disabled={returnableNodes.length === 0}
                    onClick={() => {
                      setActiveTask(myPendingTask)
                      setReturnOpen(true)
                    }}
                  >
                    {t('shared.actions.return')}
                  </Button>
                </Tooltip>
              </Space>
            )}
            <ResourceSummarySection summary={summary} />
            {graph && (
              <Collapse
                ghost
                style={{ marginTop: 16 }}
                items={[
                  {
                    key: 'graph',
                    label: t('instance.graphTitle'),
                    children: <InstanceGraph graph={graph} />,
                  },
                ]}
                defaultActiveKey={['graph']}
              />
            )}
            {tasks.length > 0 && (
              <>
                <Typography.Title level={5} style={{ marginTop: 24 }}>
                  {t('instance.tasksTitle')}
                </Typography.Title>
                {tasks.map((task) => {
                  const taskStatus = task.status ? TASK_STATUS_TAG[task.status] : undefined
                  const addSign = task.add_sign_mode ? ADD_SIGN_TAG[task.add_sign_mode] : undefined
                  return (
                    <div
                      key={task.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        padding: '4px 0',
                      }}
                    >
                      <Typography.Text>{nickname(task.approver_id)}</Typography.Text>
                      {taskStatus ? (
                        <Tag color={taskStatus.color}>{t(taskStatus.textKey)}</Tag>
                      ) : (
                        <Tag>{task.status || '-'}</Tag>
                      )}
                      <Typography.Text type="secondary">
                        {t('shared.round', { num: task.node_round })}
                      </Typography.Text>
                      {addSign && (
                        <Tag color={addSign.color}>
                          {t(addSign.textKey)}
                          {task.add_sign_by_name ? t('instance.from', { name: task.add_sign_by_name }) : ''}
                        </Tag>
                      )}
                      {canRemoveSign(task) && (
                        <Popconfirm
                          title={t('instance.removeSignConfirm')}
                          okText={t('shared.actions.removeSign')}
                          cancelText={t('shared.actions.cancel')}
                          onConfirm={() => handleRemoveSign(task)}
                        >
                          <Tooltip
                            title={
                              task.add_sign_by === undefined || task.add_sign_by === null
                                ? t('instance.removeSignTooltip')
                                : undefined
                            }
                          >
                            <Button type="link" size="small" danger>
                              {t('shared.actions.removeSign')}
                            </Button>
                          </Tooltip>
                        </Popconfirm>
                      )}
                    </div>
                  )
                })}
              </>
            )}
            <Typography.Title level={5} style={{ marginTop: 24 }}>
              {t('instance.recordsTitle')}
            </Typography.Title>
            {recordItems.length > 0 ? (
              <Timeline items={recordItems} />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('instance.noRecords')} />
            )}
          </>
        ) : null}
      </Spin>
      <AddSignModal
        open={addSignOpen}
        task={addSignOpen ? activeTask : null}
        onClose={() => setAddSignOpen(false)}
        onSuccess={handleActionSuccess}
      />
      <ReturnBackModal
        open={returnOpen}
        task={returnOpen ? activeTask : null}
        nodes={returnableNodes}
        onClose={() => setReturnOpen(false)}
        onSuccess={handleActionSuccess}
      />
    </Drawer>
  )
}
