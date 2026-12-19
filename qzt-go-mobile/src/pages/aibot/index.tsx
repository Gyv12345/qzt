import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ErrorBlock, List, NavBar, Popup, SpinLoading, Tag } from 'antd-mobile'
import {
  getVisitor,
  listVisitors,
  type AibotMessage,
  type AibotVisitor,
} from '../../services/aibot'
import { formatDateTime } from '../../utils/datetime'

/** AI 助手:访客列表 + 对话记录(只读);留给手机端随时看谁留资、聊了什么。 */

const INTENT: Record<string, { text: string; color: string }> = {
  A: { text: 'A 高意向', color: 'danger' },
  B: { text: 'B 培育', color: 'warning' },
  C: { text: 'C 低意向', color: 'primary' },
  D: { text: 'D 非目标', color: 'default' },
}

export default function AibotPage() {
  const navigate = useNavigate()
  const [list, setList] = useState<AibotVisitor[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [detail, setDetail] = useState<AibotVisitor | null>(null)
  const [messages, setMessages] = useState<AibotMessage[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    listVisitors({ page: 1, page_size: 50 })
      .then((d) => setList(d.list ?? []))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [])

  const openDetail = async (v: AibotVisitor) => {
    setDetail(v)
    setDetailLoading(true)
    setMessages([])
    try {
      const d = await getVisitor(v.id)
      setMessages(d.messages ?? [])
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100%' }}>
      <NavBar onBack={() => navigate(-1)}>AI 助手</NavBar>
      {loading ? (
        <div style={{ paddingTop: 80, textAlign: 'center' }}>
          <SpinLoading style={{ '--size': '36px' }} />
        </div>
      ) : failed ? (
        <div style={{ paddingTop: 60 }}>
          <ErrorBlock status="empty" description="加载失败,请检查网络或权限" />
        </div>
      ) : list.length === 0 ? (
        <div style={{ paddingTop: 60 }}>
          <ErrorBlock status="empty" title="暂无访客" />
        </div>
      ) : (
        <List style={{ marginTop: 1 }}>
          {list.map((v) => (
            <List.Item
              key={v.id}
              onClick={() => openDetail(v)}
              description={
                <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                  {v.company || '未填公司'} · {formatDateTime(v.created_at)}
                </span>
              }
              extra={
                v.contact ? (
                  <span style={{ fontSize: 12 }}>{v.contact}</span>
                ) : (
                  <Tag color="default">未留资</Tag>
                )
              }
            >
              <span style={{ marginRight: 6 }}>{v.name || `访客 #${v.id}`}</span>
              {v.intent && INTENT[v.intent] ? (
                <Tag color={INTENT[v.intent].color}>{INTENT[v.intent].text}</Tag>
              ) : null}
            </List.Item>
          ))}
        </List>
      )}

      <Popup
        visible={!!detail}
        onMaskClick={() => setDetail(null)}
        position="right"
        bodyStyle={{ width: '92vw', background: 'var(--bg)' }}
      >
        <NavBar onBack={() => setDetail(null)}>
          {detail?.name || `访客 #${detail?.id ?? ''}`}
        </NavBar>
        {detailLoading ? (
          <div style={{ paddingTop: 80, textAlign: 'center' }}>
            <SpinLoading style={{ '--size': '36px' }} />
          </div>
        ) : messages.length === 0 ? (
          <div style={{ paddingTop: 60 }}>
            <ErrorBlock status="empty" title="暂无对话记录" />
          </div>
        ) : (
          <div style={{ padding: 12, paddingBottom: 60 }}>
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start',
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    maxWidth: '80%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    fontSize: 14,
                    lineHeight: 1.6,
                    background: m.role === 'user' ? 'var(--brand)' : '#fff',
                    color: m.role === 'user' ? '#fff' : '#333',
                    border: m.role === 'user' ? 'none' : '1px solid #eee',
                  }}
                >
                  {m.content}
                  <div style={{ fontSize: 11, opacity: 0.6, marginTop: 4, textAlign: m.role === 'user' ? 'right' : 'left' }}>
                    {m.created_at}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Popup>
    </div>
  )
}
