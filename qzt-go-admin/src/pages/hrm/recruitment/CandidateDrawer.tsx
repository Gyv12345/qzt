import { useEffect, useState, useCallback } from 'react'
import { App, Button, Drawer, Popconfirm, Select, Space, Spin, Table, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ModalForm, ProForm, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { createCandidate, deleteCandidate, listCandidates, updateCandidate } from '../../../services/hrm'
import { CANDIDATE_STATUS, type HrmCandidate } from '../../../types/hrm'

interface CandidateDrawerProps {
  open: boolean
  jobId: number | null
  onOpenChange: (open: boolean) => void
}

export default function CandidateDrawer({ open, jobId, onOpenChange }: CandidateDrawerProps) {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const [list, setList] = useState<HrmCandidate[]>([])
  const [loading, setLoading] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [form] = ProForm.useForm()

  const load = useCallback(() => {
    if (!jobId) return
    setLoading(true)
    listCandidates({ job_id: jobId, page: 1, page_size: 100 }).then((res) => setList(res.list)).finally(() => setLoading(false))
  }, [jobId])

  useEffect(() => { if (open && jobId) load() }, [open, jobId, load])

  const handleStatusChange = async (id: number, status: number) => {
    await updateCandidate(id, { status })
    message.success(t('recruitment.statusUpdated'))
    load()
  }

  const handleDelete = async (id: number) => {
    await deleteCandidate(id)
    message.success(t('recruitment.deleted'))
    load()
  }

  const handleAdd = async (values: any) => {
    if (!jobId) return
    await createCandidate({ ...values, job_id: jobId })
    message.success(t('recruitment.candidateAdded'))
    setAddOpen(false)
    form.resetFields()
    load()
    return true
  }

  const CANDIDATE_STATUS_KEY: Record<number, string> = { 1: 'cNew', 2: 'cScreening', 3: 'cInterview', 4: 'cOffer', 5: 'cHired', 6: 'cRejected' }
  const candStatusText = (n: number, fallback: string) => t(`recruitment.${CANDIDATE_STATUS_KEY[n] ?? 'cNew'}`, { defaultValue: fallback })

  const columns = [
    { title: t('recruitment.candName'), dataIndex: 'name', width: 80 },
    { title: t('recruitment.candPhone'), dataIndex: 'phone', width: 120 },
    { title: t('recruitment.candEducation'), dataIndex: 'education', width: 70 },
    { title: t('recruitment.candExperience'), dataIndex: 'experience', width: 80 },
    { title: t('recruitment.candCompany'), dataIndex: 'company', width: 120, ellipsis: true },
    { title: t('recruitment.candSource'), dataIndex: 'source', width: 80 },
    {
      title: t('recruitment.status'), dataIndex: 'status', width: 100,
      render: (_: unknown, r: HrmCandidate) => {
        const s = CANDIDATE_STATUS[r.status] || CANDIDATE_STATUS[1]
        return <Tag color={s.color}>{candStatusText(r.status, s.text)}</Tag>
      },
    },
    {
      title: t('recruitment.actions'), width: 160,
      render: (_: unknown, r: HrmCandidate) => (
        <Space>
          <Select
            size="small"
            variant="borderless"
            value={r.status}
            onChange={(v) => handleStatusChange(r.id, v)}
            style={{ width: 100 }}
            options={Object.entries(CANDIDATE_STATUS).map(([k, v]) => ({ label: candStatusText(Number(k), v.text), value: Number(k) }))}
          />
          <Popconfirm title={t('recruitment.deleteAsk')} onConfirm={() => handleDelete(r.id)}>
            <Button type="link" size="small" danger>{t('recruitment.deleteShort')}</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <Drawer title={t('recruitment.candidateTitle')} open={open} onClose={() => onOpenChange(false)} width={960} destroyOnHidden
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setAddOpen(true)}>{t('recruitment.addCandidate')}</Button>}
    >
      {loading ? (
        <div style={{ textAlign: 'center', paddingTop: 60 }}><Spin size="large" /></div>
      ) : (
        <Table size="small" rowKey="id" dataSource={list} columns={columns} pagination={{ pageSize: 20 }} scroll={{ x: 'max-content' }} />
      )}
      <ModalForm title={t('recruitment.addCandidate')} form={form} open={addOpen} onOpenChange={setAddOpen} onFinish={handleAdd} width={560} grid modalProps={{ destroyOnHidden: true }}>
        <ProFormText name="name" label={t('recruitment.candName')} rules={[{ required: true, message: t('recruitment.inputRequired') }]} colProps={{ span: 12 }} />
        <ProFormText name="phone" label={t('recruitment.candPhone')} colProps={{ span: 12 }} />
        <ProFormText name="email" label={t('recruitment.candEmail')} colProps={{ span: 12 }} />
        <ProFormText name="education" label={t('recruitment.candEducation')} colProps={{ span: 12 }} />
        <ProFormText name="experience" label={t('recruitment.workYears')} colProps={{ span: 12 }} />
        <ProFormText name="company" label={t('recruitment.currentCompany')} colProps={{ span: 12 }} />
        <ProFormText name="source" label={t('recruitment.candSource')} placeholder={t('recruitment.sourcePlaceholder')} colProps={{ span: 24 }} />
        <ProFormTextArea name="remark" label={t('recruitment.remark')} colProps={{ span: 24 }} />
      </ModalForm>
    </Drawer>
  )
}
