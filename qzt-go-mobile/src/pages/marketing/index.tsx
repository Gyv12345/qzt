import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Dialog, ErrorBlock, List, NavBar, Space, SpinLoading, Tabs, Tag, Toast } from 'antd-mobile'
import {
  listPlatforms,
  listPrompts,
  listSources,
  listTopics,
  pushSource,
  reviewTopic,
  type GeoPlatform,
  type GeoPrompt,
  type GeoSource,
  type GeoTopic,
} from '../../services/marketing'
import { formatDateTime } from '../../utils/datetime'

/** AI 营销(GEO):监测配置概览 + 选题审批 + 稿件推送(与 admin 同一后端口径,移动端精简版)。 */

export default function MarketingPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [platforms, setPlatforms] = useState<GeoPlatform[]>([])
  const [prompts, setPrompts] = useState<GeoPrompt[]>([])
  const [tab, setTab] = useState('topics')
  const [topics, setTopics] = useState<GeoTopic[]>([])
  const [sources, setSources] = useState<GeoSource[]>([])
  const [acting, setActing] = useState(false)

  const loadOverview = useCallback(async () => {
    const [p, q] = await Promise.all([listPlatforms(), listPrompts()])
    setPlatforms(p.list ?? [])
    setPrompts(q.list ?? [])
  }, [])

  const loadTopics = useCallback(async () => {
    const d = await listTopics({ page: 1, page_size: 50, status: 'pending' })
    setTopics(d.list ?? [])
  }, [])

  const loadSources = useCallback(async () => {
    const d = await listSources({ page: 1, page_size: 50, status: 'generated' })
    setSources(d.list ?? [])
  }, [])

  useEffect(() => {
    setLoading(true)
    Promise.all([loadOverview(), loadTopics(), loadSources()])
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [loadOverview, loadTopics, loadSources])

  useEffect(() => {
    // Tab 切换时刷新对应列表(失败静默,页面已有错误态兜底)
    if (tab === 'topics') loadTopics().catch(() => {})
    else loadSources().catch(() => {})
  }, [tab, loadTopics, loadSources])

  const handleReview = async (t: GeoTopic, approve: boolean) => {
    if (!approve) {
      const ok = await Dialog.confirm({ content: `驳回选题「${t.question}」?驳回后不再进入产稿队列。` })
      if (!ok) return
    }
    setActing(true)
    try {
      await reviewTopic(t.id, approve)
      Toast.show({ icon: 'success', content: approve ? '已批准,稿件生成中' : '已驳回' })
      await loadTopics()
    } finally {
      setActing(false)
    }
  }

  const handlePush = async (s: GeoSource) => {
    const ok = await Dialog.confirm({
      content: `把「${s.digest || `稿件 #${s.id}`}」推入微信草稿箱?群发仍需在微信公众平台人工确认。`,
    })
    if (!ok) return
    setActing(true)
    try {
      await pushSource(s.id)
      Toast.show({ icon: 'success', content: '已推入微信草稿箱' })
      await loadSources()
    } finally {
      setActing(false)
    }
  }

  const enabledPlatforms = platforms.filter((p) => p.enabled)
  const missingKey = enabledPlatforms.filter((p) => !p.api_key_set)
  const enabledPrompts = prompts.filter((p) => p.enabled)

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100%' }}>
      <NavBar onBack={() => navigate(-1)}>AI 营销</NavBar>

      {loading ? (
        <div style={{ paddingTop: 80, textAlign: 'center' }}>
          <SpinLoading style={{ '--size': '36px' }} />
        </div>
      ) : failed ? (
        <div style={{ paddingTop: 60 }}>
          <ErrorBlock status="empty" description="加载失败,请检查网络或权限" />
        </div>
      ) : (
        <>
          <Card title="内容获客 · GEO 就绪检查" style={{ margin: 8 }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <div>
                监测平台:{' '}
                {enabledPlatforms.length === 0 ? (
                  <Tag color="warning">未启用</Tag>
                ) : missingKey.length ? (
                  <Tag color="warning">{enabledPlatforms.length} 个启用,{missingKey.length} 个缺 Key</Tag>
                ) : (
                  <Tag color="success">{enabledPlatforms.length} 个已就绪</Tag>
                )}
              </div>
              <div>
                监测问题:{' '}
                {enabledPrompts.length ? (
                  <Tag color="success">{enabledPrompts.length} 条启用</Tag>
                ) : (
                  <Tag color="warning">未启用</Tag>
                )}
              </div>
              <div>
                待审批选题:<Tag color={topics.length ? 'warning' : 'default'}>{topics.length}</Tag>
                {'  '}待推送稿件:<Tag color={sources.length ? 'warning' : 'default'}>{sources.length}</Tag>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                平台/提示词配置在电脑端「内容获客（GEO）」管理;这里可直接审批选题、推送稿件。
              </div>
            </Space>
          </Card>

          <Tabs activeKey={tab} onChange={setTab}>
            <Tabs.Tab title={`选题池${topics.length ? `(${topics.length})` : ''}`} key="topics" />
            <Tabs.Tab title={`稿件库${sources.length ? `(${sources.length})` : ''}`} key="sources" />
          </Tabs>

          {tab === 'topics' ? (
            topics.length === 0 ? (
              <div style={{ paddingTop: 40 }}>
                <ErrorBlock status="empty" title="没有待审批选题" />
              </div>
            ) : (
              <List style={{ marginTop: 1 }}>
                {topics.map((t) => (
                  <List.Item
                    key={t.id}
                    description={
                      <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                        {t.reason || '无选题依据'} · {formatDateTime(t.created_at)}
                      </span>
                    }
                  >
                    <div style={{ marginBottom: 6 }}>{t.question}</div>
                    <Space>
                      <Button
                        size="mini"
                        color="primary"
                        disabled={acting}
                        onClick={() => handleReview(t, true)}
                      >
                        通过
                      </Button>
                      <Button size="mini" disabled={acting} onClick={() => handleReview(t, false)}>
                        驳回
                      </Button>
                    </Space>
                  </List.Item>
                ))}
              </List>
            )
          ) : sources.length === 0 ? (
            <div style={{ paddingTop: 40 }}>
              <ErrorBlock status="empty" title="没有待推送稿件" />
            </div>
          ) : (
            <List style={{ marginTop: 1 }}>
              {sources.map((s) => (
                <List.Item
                  key={s.id}
                  description={
                    <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                      质检:{s.qc_result || '未质检'} · {formatDateTime(s.created_at)}
                    </span>
                  }
                  extra={
                    <Button
                      size="mini"
                      color="primary"
                      disabled={acting}
                      onClick={() => handlePush(s)}
                    >
                      推草稿箱
                    </Button>
                  }
                >
                  {s.digest || `稿件 #${s.id}`}
                </List.Item>
              ))}
            </List>
          )}
        </>
      )}
    </div>
  )
}
