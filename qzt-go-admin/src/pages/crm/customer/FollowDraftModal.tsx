import { useEffect, useState } from 'react'
import { App, Button, Modal, Radio, Select, Space, Tag, Typography } from 'antd'
import { RobotOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { listAiFollowupTemplates, runAiFollowupDraft } from '../../../services/ai'
import type { AiFollowupDraftResult, AiFollowupTemplate } from '../../../types/ai'
import { sceneErrMsg } from '../../../components/ai/sceneError'

const TONE_OPTIONS = [
  { label: '温和', value: 'gentle' },
  { label: '简洁', value: 'concise' },
  { label: '正式', value: 'formal' },
]

interface FollowDraftModalProps {
  open: boolean
  onClose: () => void
  /** 与 leadId 二选一(草稿场景后端不支持商机) */
  customerId?: number
  leadId?: number
  /** 草稿文本与建议跟进类型回填给 FollowPanel,人核对后自行提交 */
  onApply: (output: string, followType: string) => void
}

/**
 * AI 跟进草稿弹窗(接线 11-24 就绪的 followup-draft 场景):
 * 选模板+语气 → 生成一条发给客户的跟进消息草稿 → 人修改后提交。
 * 系统只产出文本,不发送、不落库。
 */
export default function FollowDraftModal({ open, onClose, customerId, leadId, onApply }: FollowDraftModalProps) {
  const { message } = App.useApp()
  const [templates, setTemplates] = useState<AiFollowupTemplate[]>([])
  const [tplKey, setTplKey] = useState<string>()
  const [tone, setTone] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [tplLoading, setTplLoading] = useState(false)
  const [result, setResult] = useState<AiFollowupDraftResult | null>(null)
  const [error, setError] = useState<string>()

  // 模板目录拉一次(后端是静态目录);每次打开重置结果
  useEffect(() => {
    if (!open) return
    setResult(null)
    setError(undefined)
    if (templates.length) return
    setTplLoading(true)
    listAiFollowupTemplates()
      .then((list) => {
        setTemplates(list)
        if (list.length) {
          setTplKey(list[0].key)
          setTone(list[0].default_tone)
        }
      })
      .catch((e) => setError(sceneErrMsg(e)))
      .finally(() => setTplLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const current = templates.find((t) => t.key === tplKey)

  const run = async () => {
    if (!tplKey) return
    setLoading(true)
    setError(undefined)
    try {
      const res = await runAiFollowupDraft({
        ...(customerId ? { customer_id: customerId } : { lead_id: leadId }),
        template: tplKey,
        tone: tone || undefined,
      })
      setResult(res)
    } catch (e) {
      setError(sceneErrMsg(e))
    } finally {
      setLoading(false)
    }
  }

  const apply = () => {
    if (!result || !current) return
    onApply(result.output, current.follow_type)
    message.success('草稿已填入跟进表单,请核对后提交')
    onClose()
    setResult(null)
  }

  return (
    <Modal
      title={
        <Space>
          <RobotOutlined style={{ color: '#722ed1' }} />
          AI 跟进草稿
        </Space>
      }
      open={open}
      onCancel={onClose}
      width={640}
      destroyOnHidden
      footer={
        result
          ? [
              <Button key="rerun" onClick={run} loading={loading}>重新生成</Button>,
              <Button key="apply" type="primary" onClick={apply}>填入跟进表单</Button>,
            ]
          : [
              <Button key="cancel" onClick={onClose}>取消</Button>,
              <Button key="run" type="primary" loading={loading} disabled={!tplKey} onClick={run}>
                <ThunderboltOutlined /> 生成草稿
              </Button>,
            ]
      }
    >
      <div style={{ fontSize: 12, color: 'var(--ant-color-text-secondary)', marginBottom: 12 }}>
        选一个跟进场景,AI 按客户资料与最近跟进历史起草一条发给对方的消息;资料里没有的价格/型号/交期一律写【待补充】,发送前请逐项核对。草稿只是文本,不会自动发送或写入。
      </div>

      {tplLoading && <div style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 13 }}>模板加载中……</div>}
      {!tplLoading && error && <Typography.Paragraph type="danger">{error}</Typography.Paragraph>}

      {!tplLoading && templates.length > 0 && (
        <>
          <Select
            style={{ width: '100%', marginBottom: 12 }}
            value={tplKey}
            onChange={(v) => {
              setTplKey(v)
              setResult(null)
              const t = templates.find((x) => x.key === v)
              if (t) setTone(t.default_tone)
            }}
            options={templates.map((t) => ({ label: `${t.label} — ${t.desc}`, value: t.key }))}
          />
          <Radio.Group
            options={TONE_OPTIONS}
            value={tone}
            onChange={(e) => setTone(e.target.value as string)}
            optionType="button"
            buttonStyle="solid"
            style={{ marginBottom: 12 }}
          />
          {current?.follow_type && (
            <div style={{ marginBottom: 12 }}>
              <Tag color="geekblue">建议跟进类型:{current.follow_type}(填入时自动带上)</Tag>
            </div>
          )}
        </>
      )}

      {loading && <div style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 13 }}>草稿生成中,约需十几秒……</div>}
      {result && !loading && (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            border: '1px solid var(--ant-color-border-secondary)',
            background: 'var(--ant-color-fill-quaternary)',
            fontSize: 13,
            lineHeight: 1.8,
            whiteSpace: 'pre-wrap',
          }}
        >
          {result.output}
        </div>
      )}
    </Modal>
  )
}
