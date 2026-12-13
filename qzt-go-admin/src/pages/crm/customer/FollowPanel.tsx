import { useEffect, useState } from 'react'
import { App, Button, Input, Modal, Select, Space, Tag, Timeline } from 'antd'
import { EditOutlined, RobotOutlined, SendOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { DictTag } from '../../../components/DictSelect'
import { runAiFollowupExtract } from '../../../services/ai'
import { createFollowRecord, getFollowTimeline } from '../../../services/crm'
import { useUserStore } from '../../../stores/users'
import type { AiFollowupExtractResult } from '../../../types/ai'
import { useAiEnabled } from '../../../components/ai/useAiEnabled'
import FollowDraftModal from './FollowDraftModal'
import type { CrmFollowRecord } from '../../../types/crm'

const FOLLOW_TYPE_OPTIONS = [
  { label: '微信', value: 'WECHAT' },
  { label: '电话', value: 'PHONE' },
  { label: '拜访', value: 'VISIT' },
  { label: '邮件', value: 'EMAIL' },
  { label: '其他', value: 'OTHER' },
]

interface FollowPanelProps {
  /** 关联客户(与 leadId、opportunityId 三选一;商机场景可同时传入用于 AI 上下文) */
  customerId?: number
  /** 关联线索(与 customerId、opportunityId 三选一) */
  leadId?: number
  /** 关联商机(与 customerId、leadId 三选一) */
  opportunityId?: number
}

/** AI 解析弹窗内一个信号分组 */
function SignalGroup({ label, color, items }: { label: string; color: string; items: string[] }) {
  if (!items?.length) return null
  return (
    <div style={{ marginBottom: 8 }}>
      <Tag color={color} style={{ marginBottom: 4 }}>{label}</Tag>
      <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.8 }}>
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  )
}

/**
 * 跟进记录面板(顶部快速写跟进 + 下方时间线列表)。
 * 客户/线索/商机共用,分别传 customerId、leadId、opportunityId。
 * 「AI 解析」把粘贴的沟通原文提取成结构化信号+跟进草稿,人确认后回填表单(AI 不直接写入)。
 */
export default function FollowPanel({ customerId, leadId, opportunityId }: FollowPanelProps) {
  const { message } = App.useApp()
  const nickname = useUserStore((s) => s.nickname)
  const aiEnabled = useAiEnabled()
  const [records, setRecords] = useState<CrmFollowRecord[]>([])
  const [content, setContent] = useState('')
  const [followType, setFollowType] = useState('WECHAT')
  const [submitting, setSubmitting] = useState(false)
  // AI 解析弹窗状态
  const [aiOpen, setAiOpen] = useState(false)
  const [rawText, setRawText] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiResult, setAiResult] = useState<AiFollowupExtractResult | null>(null)
  // AI 草稿弹窗(仅客户/线索;草稿场景后端不支持商机)
  const [draftOpen, setDraftOpen] = useState(false)

  // 关联字段与 ID:客户用 customer_id,线索用 lead_id,商机用 opportunity_id
  const linkField = opportunityId ? 'opportunity_id' : leadId ? 'lead_id' : 'customer_id'
  const linkId = opportunityId ?? leadId ?? customerId ?? 0

  const load = async () => {
    if (!linkId) return
    const res = (await getFollowTimeline(linkField, linkId)) || []
    setRecords([...res].sort((a, b) => b.follow_time.localeCompare(a.follow_time)))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkField, linkId])

  const handleSubmit = async () => {
    if (!content.trim()) {
      message.warning('请输入跟进内容')
      return
    }
    setSubmitting(true)
    try {
      await createFollowRecord({
        type: followType,
        content: content.trim(),
        follow_time: dayjs().format('YYYY-MM-DD HH:mm:ss'),
        ...(opportunityId
          ? { opportunity_id: opportunityId }
          : leadId
            ? { lead_id: leadId }
            : { customer_id: customerId }),
      })
      message.success('跟进记录已添加')
      setContent('')
      load()
    } finally {
      setSubmitting(false)
    }
  }

  // AI 解析:原文 → 结构化信号 + 跟进草稿(只生成不写入)
  const runExtract = async () => {
    if (!rawText.trim()) {
      message.warning('请先粘贴沟通原文')
      return
    }
    setAiLoading(true)
    setAiResult(null)
    try {
      const payload = opportunityId
        ? { opportunity_id: opportunityId, raw_text: rawText.trim() }
        : leadId
          ? { lead_id: leadId, raw_text: rawText.trim() }
          : { customer_id: customerId, raw_text: rawText.trim() }
      const res = await runAiFollowupExtract(payload)
      setAiResult(res)
    } catch (e) {
      const msg = (e as { msg?: string })?.msg || 'AI 解析失败,请稍后重试'
      message.error(msg)
    } finally {
      setAiLoading(false)
    }
  }

  // 填入跟进:草稿回填内容框、信号以「承诺:/风险:/下一步:」行附加,用户照常编辑后提交
  const applyResult = () => {
    if (!aiResult) return
    const lines: string[] = [aiResult.summary]
    if (aiResult.signals.commitments.length)
      lines.push('【承诺】\n' + aiResult.signals.commitments.map((s) => `- ${s}`).join('\n'))
    if (aiResult.signals.risks.length)
      lines.push('【风险】\n' + aiResult.signals.risks.map((s) => `- ${s}`).join('\n'))
    if (aiResult.signals.next_opportunities.length)
      lines.push('【下一步】\n' + aiResult.signals.next_opportunities.map((s) => `- ${s}`).join('\n'))
    setContent(lines.join('\n'))
    setFollowType(aiResult.suggested_type)
    setAiOpen(false)
    setAiResult(null)
    setRawText('')
    message.success('已填入跟进表单,请核对后提交')
  }

  return (
    <div>
      {/* 快速写跟进 */}
      <div
        style={{
          marginBottom: 24,
          padding: 16,
          borderRadius: 10,
          border: '1px solid var(--ant-color-border-secondary)',
          background: 'var(--ant-color-fill-quaternary)',
        }}
      >
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Select
            value={followType}
            onChange={setFollowType}
            options={FOLLOW_TYPE_OPTIONS}
            style={{ width: 110, flexShrink: 0 }}
            size="large"
          />
          <div style={{ flex: 1 }}>
            <Input.TextArea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="记录本次跟进要点..."
              autoSize={{ minRows: 3, maxRows: 6 }}
              onPressEnter={(e) => {
                if (e.ctrlKey || e.metaKey) handleSubmit()
              }}
              style={{ border: 'none', background: 'transparent', resize: 'none' }}
              size="large"
            />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingLeft: 122 }}>
          <Space size={8}>
            {aiEnabled && (
              <>
                <Button
                  size="small"
                  icon={<RobotOutlined />}
                  onClick={() => {
                    setAiResult(null)
                    setAiOpen(true)
                  }}
                >
                  AI 解析
                </Button>
                {(customerId || leadId) && (
                  <Button size="small" icon={<EditOutlined />} onClick={() => setDraftOpen(true)}>
                    AI 草稿
                  </Button>
                )}
              </>
            )}
            <span style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>Ctrl+Enter 快捷提交</span>
          </Space>
          <Button
            type="primary"
            icon={<SendOutlined />}
            loading={submitting}
            onClick={handleSubmit}
            disabled={!content.trim()}
            size="middle"
          >
            提交跟进
          </Button>
        </div>
      </div>

      {/* 跟进记录时间线 */}
      {records.length ? (
        <Timeline
          items={records.map((r) => ({
            color: 'blue',
            children: (
              <div>
                <Space size={8} style={{ marginBottom: 4 }}>
                  <DictTag code="FOLLOW_UP_TYPE" value={r.type} />
                  <span style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>
                    {nickname(r.owner_id)} · {r.follow_time}
                  </span>
                </Space>
                <div style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--ant-color-text)', whiteSpace: 'pre-wrap' }}>
                  {r.content}
                </div>
              </div>
            ),
          }))}
        />
      ) : (
        <div style={{ color: 'var(--ant-color-text-tertiary)', textAlign: 'center', padding: 32 }}>暂无跟进记录</div>
      )}

      {/* AI 草稿弹窗:选模板+语气 → 生成一条发给对方的跟进消息 → 填入表单 */}
      <FollowDraftModal
        open={draftOpen}
        onClose={() => setDraftOpen(false)}
        customerId={customerId}
        leadId={leadId}
        onApply={(output, followType) => {
          setContent(output)
          if (FOLLOW_TYPE_OPTIONS.some((o) => o.value === followType)) {
            setFollowType(followType)
          }
        }}
      />

      {/* AI 解析弹窗:粘贴原文 → 结构化信号 + 草稿 → 填入表单 */}
      <Modal
        title={
          <Space>
            <RobotOutlined style={{ color: '#722ed1' }} />
            AI 解析沟通原文
          </Space>
        }
        open={aiOpen}
        onCancel={() => setAiOpen(false)}
        width={640}
        footer={
          aiResult
            ? [
                <Button key="rerun" onClick={runExtract} loading={aiLoading}>重新解析</Button>,
                <Button key="apply" type="primary" onClick={applyResult}>填入跟进表单</Button>,
              ]
            : [
                <Button key="cancel" onClick={() => setAiOpen(false)}>取消</Button>,
                <Button key="run" type="primary" loading={aiLoading} onClick={runExtract}>开始解析</Button>,
              ]
        }
        destroyOnHidden
      >
        <div style={{ fontSize: 12, color: 'var(--ant-color-text-secondary)', marginBottom: 8 }}>
          粘贴通话转写、微信聊天记录或会议纪要,AI 提取承诺/风险/下一步并起草跟进文本;结果由你核对修改后才填入表单,AI 不会直接写入跟进记录。
        </div>
        <Input.TextArea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          disabled={aiLoading}
          placeholder="粘贴沟通原文……"
          autoSize={{ minRows: 6, maxRows: 12 }}
        />
        {aiLoading && <div style={{ marginTop: 12, color: 'var(--ant-color-text-tertiary)', fontSize: 13 }}>AI 解析中,约需十几秒……</div>}
        {aiResult && !aiLoading && (
          <div
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 8,
              border: '1px solid var(--ant-color-border-secondary)',
              background: 'var(--ant-color-fill-quaternary)',
            }}
          >
            <div style={{ marginBottom: 8 }}>
              <Tag color="geekblue">建议类型:{FOLLOW_TYPE_OPTIONS.find((o) => o.value === aiResult.suggested_type)?.label ?? aiResult.suggested_type}</Tag>
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: 8 }}>{aiResult.summary}</div>
            <SignalGroup label="承诺" color="green" items={aiResult.signals.commitments} />
            <SignalGroup label="风险" color="red" items={aiResult.signals.risks} />
            <SignalGroup label="下一步" color="gold" items={aiResult.signals.next_opportunities} />
          </div>
        )}
      </Modal>
    </div>
  )
}
