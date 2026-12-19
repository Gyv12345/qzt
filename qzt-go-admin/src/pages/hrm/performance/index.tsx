import { useRef, useState } from 'react'
import { App, Button, Modal, Form, InputNumber, Input, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { deletePerformance, listPerformances, reviewPerformance, selfReviewPerformance } from '../../../services/hrm'
import { PERF_STATUS, type HrmPerformance } from '../../../types/hrm'
import PerfEditModal from './EditModal'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function PerformancePage() {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [selfReviewTarget, setSelfReviewTarget] = useState<HrmPerformance | null>(null)
  const [reviewTarget, setReviewTarget] = useState<HrmPerformance | null>(null)
  const [selfForm] = Form.useForm()
  const [reviewForm] = Form.useForm()

  const handleSelfReview = async () => {
    if (!selfReviewTarget) return
    const v = await selfForm.validateFields()
    await selfReviewPerformance(selfReviewTarget.id, v.self_score, v.self_comment || '')
    message.success(t('performance.selfSubmitted'))
    setSelfReviewTarget(null)
    actionRef.current?.reload()
  }

  const handleReview = async () => {
    if (!reviewTarget) return
    const v = await reviewForm.validateFields()
    await reviewPerformance(reviewTarget.id, v)
    message.success(t('performance.reviewDone'))
    setReviewTarget(null)
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deletePerformance(id)
    message.success(t('performance.deleted'))
    actionRef.current?.reload()
  }

  const PERF_STATUS_KEY: Record<number, string> = {
    1: 'pDraft', 2: 'pOngoing', 3: 'pSelfDone', 4: 'pReviewing', 5: 'pDone', 6: 'pCancelled',
  }
  const perfStatusText = (n: number, fallback: string) =>
    t(`performance.${PERF_STATUS_KEY[n] ?? 'pDraft'}`, { defaultValue: fallback })

  const columns: ProColumns<HrmPerformance>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('performance.perfNo'), dataIndex: 'perf_no', width: 140 },
    { title: t('performance.perfTitle'), dataIndex: 'title', width: 180, ellipsis: true },
    { title: t('performance.employee'), dataIndex: 'employee_name', width: 100 },
    { title: t('performance.period'), dataIndex: 'period', width: 90, search: false },
    { title: t('performance.selfScore'), dataIndex: 'self_score', width: 70, search: false },
    { title: t('performance.reviewScore'), dataIndex: 'review_score', width: 70, search: false },
    { title: t('performance.finalScore'), dataIndex: 'final_score', width: 70, search: false, render: (_, r) => r.final_score !== '0' ? <strong>{r.final_score}</strong> : '-' },
    { title: t('performance.grade'), dataIndex: 'grade', width: 60, search: false, render: (_, r) => r.grade ? <Tag color={r.grade==='A'?'success':r.grade==='D'?'error':'default'}>{r.grade}</Tag> : '-' },
    {
      title: t('performance.status'), dataIndex: 'status', width: 100,
      valueType: 'select',
      valueEnum: Object.fromEntries(Object.entries(PERF_STATUS).map(([k, v]) => [k, { text: perfStatusText(Number(k), v.text) }])),
      render: (_, r) => { const s = PERF_STATUS[r.status] || PERF_STATUS[1]; return <Tag color={s.color}>{perfStatusText(Number(r.status), s.text)}</Tag> },
    },
    {
      title: t('performance.actions'), valueType: 'option', width: 200, fixed: 'right',
      render: (_, record) => (
        <Space>
          {record.status === 2 && (
            <Button type="link" size="small" onClick={() => { setSelfReviewTarget(record); selfForm.setFieldsValue({ self_score: 0 }) }}>{t('performance.selfReview')}</Button>
          )}
          {(record.status === 3 || record.status === 4) && (
            <Auth perm="hrm:performance:review">
              <Button type="link" size="small" onClick={() => { setReviewTarget(record); reviewForm.setFieldsValue({ final_score: Number(record.self_score), review_score: 0 }) }}>{t('performance.review')}</Button>
            </Auth>
          )}
          <Auth perm="hrm:performance:add">
            <Popconfirm title={t('performance.deleteConfirm')} okText={t('performance.delete')} okButtonProps={{ danger: true }} cancelText={t('performance.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>{t('performance.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<HrmPerformance>
        rowKey="id" actionRef={actionRef} columns={columns} scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listPerformances({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="hrm:performance:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditOpen(true)}>{t('performance.add')}</Button>
          </Auth>,
        ]}
        headerTitle={t('performance.title')}
      />
      <PerfEditModal open={editOpen} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />

      <Modal title={t('performance.selfReviewTitle', { title: selfReviewTarget?.title || '' })} open={!!selfReviewTarget} onOk={handleSelfReview} onCancel={() => setSelfReviewTarget(null)} destroyOnHidden>
        <Form form={selfForm} layout="vertical">
          <Form.Item name="self_score" label={t('performance.selfScoreLabel')} rules={[{ required: true }]}>
            <InputNumber min={0} max={100} precision={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="self_comment" label={t('performance.selfCommentLabel')}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title={t('performance.reviewTitle', { title: reviewTarget?.title || '' })} open={!!reviewTarget} onOk={handleReview} onCancel={() => setReviewTarget(null)} destroyOnHidden>
        <Form form={reviewForm} layout="vertical">
          {reviewTarget && <div style={{ marginBottom: 16, color: 'var(--ant-color-text-secondary)' }}>{t('performance.selfScoreDisplay', { score: reviewTarget.self_score })}</div>}
          <Form.Item name="review_score" label={t('performance.reviewScoreLabel')} rules={[{ required: true }]}>
            <InputNumber min={0} max={100} precision={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="final_score" label={t('performance.finalScoreLabel')} rules={[{ required: true }]}>
            <InputNumber min={0} max={100} precision={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="grade" label={t('performance.grade')} rules={[{ required: true }]}>
            <Input placeholder="A/B/C/D" />
          </Form.Item>
          <Form.Item name="review_comment" label={t('performance.reviewCommentLabel')}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
