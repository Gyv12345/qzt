import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Popconfirm, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { deleteLoan, listLoans, markLoanRepaid, submitLoanApproval } from '../../../services/oa'
import { APPROVAL_STATUS_MAP, APPROVAL_STATUS_OPTIONS, type OaLoan, canResubmitApproval} from '../../../types/oa'
import LoanEditModal from './EditModal'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useMoney } from '../../../utils/format'
import { formatDateOnly } from '../../../utils/datetime'

const REPAY_TEXT: Record<number, string> = { 0: 'loan.repayStatus.unpaid', 1: 'loan.repayStatus.partial', 2: 'loan.repayStatus.paid' }
const REPAY_COLOR: Record<number, string> = { 0: 'default', 1: 'warning', 2: 'success' }

export default function LoanPage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const money = useMoney()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const handleSubmit = async (record: OaLoan) => {
    await submitLoanApproval(record.id)
    message.success(t('common.submitted'))
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deleteLoan(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  const handleRepaid = async (id: number) => {
    await markLoanRepaid(id)
    message.success(t('loan.repaidMarked'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaLoan>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.orderNo'), dataIndex: 'loan_no', width: 150 },
    { title: t('common.title'), dataIndex: 'title', width: 180, ellipsis: true },
    { title: t('common.type'), dataIndex: 'loan_type', width: 100 },
    { title: t('loan.colAmount'), dataIndex: 'amount', width: 100, search: false, render: (_, r) => money(r.amount) },
    { title: t('loan.colExpected'), dataIndex: 'expected_date', width: 110, search: false, render: (_, r) => formatDateOnly(r.expected_date) },
    {
      title: t('common.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      valueType: 'select',
      renderFormItem: () => <Select options={APPROVAL_STATUS_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))} placeholder={t('common.all')} allowClear />,
      render: (_, r) => {
        const s = APPROVAL_STATUS_MAP[r.approval_status] ?? APPROVAL_STATUS_MAP.NONE
        return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: t('loan.colRepay'),
      dataIndex: 'repaid_status',
      width: 80,
      search: false,
      render: (_, r) => <Tag color={REPAY_COLOR[r.repaid_status]}>{t(REPAY_TEXT[r.repaid_status])}</Tag>,
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 180,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {canResubmitApproval(record.approval_status) && (
            <Popconfirm title={t('common.submitConfirm')} okText={t('common.submit')} cancelText={t('common.cancel')} onConfirm={() => handleSubmit(record)}>
              <Button type="link" size="small">{t('common.submitApproval')}</Button>
            </Popconfirm>
          )}
          {canResubmitApproval(record.approval_status) && (
            <Auth perm="oa:loan:edit">
              <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('common.edit')}</Button>
            </Auth>
          )}
          {record.approval_status === 'APPROVED' && record.repaid_status !== 2 && (
            <Auth perm="oa:loan:repay">
              <Popconfirm title={t('loan.repaidConfirm')} okText={t('common.confirm')} cancelText={t('common.cancel')} onConfirm={() => handleRepaid(record.id)}>
                <Button type="link" size="small">{t('loan.repayAction')}</Button>
              </Popconfirm>
            </Auth>
          )}
          {record.approval_status === 'NONE' && (
            <Auth perm="oa:loan:delete">
              <Popconfirm title={t('common.deleteConfirm')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => handleDelete(record.id)}>
                <Button type="link" size="small" danger>{t('common.delete')}</Button>
              </Popconfirm>
            </Auth>
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<OaLoan>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listLoans({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="oa:loan:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('loan.add')}</Button>
          </Auth>,
        ]}
        headerTitle={
          <Space align="center">
            <span>{t('loan.listTitle')}</span>
            <ApprovalFlowSetup formType="LOAN" label={t('loan.approvalFlow')} />
          </Space>
        }
      />
      <LoanEditModal open={editOpen} editingId={editingId} onOpenChange={setEditOpen} onSuccess={() => actionRef.current?.reload()} />
    </>
  )
}
