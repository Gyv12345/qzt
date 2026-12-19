import { useRef, useState } from 'react'
import { App, Button, Popconfirm, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import { deleteExpense, listExpenses, markExpensePaid, submitExpenseApproval } from '../../../services/oa'
import { APPROVAL_STATUS_MAP, APPROVAL_STATUS_OPTIONS, type OaExpense, canResubmitApproval} from '../../../types/oa'
import ExpenseEditModal from './EditModal'
import ExpenseDetailDrawer from './DetailDrawer'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useMoney } from '../../../utils/format'

export default function ExpensePage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const money = useMoney()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)

  const openCreate = () => {
    setEditingId(null)
    setEditOpen(true)
  }

  const openEdit = (id: number) => {
    setEditingId(id)
    setEditOpen(true)
  }

  const openDetail = (id: number) => {
    setDetailId(id)
    setDetailOpen(true)
  }

  const handleSubmitApproval = async (record: OaExpense) => {
    await submitExpenseApproval(record.id)
    message.success(t('expense.submitted'))
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deleteExpense(id)
    message.success(t('expense.deleted'))
    actionRef.current?.reload()
  }

  const handleMarkPaid = async (id: number) => {
    await markExpensePaid(id)
    message.success(t('expense.markedPaid'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaExpense>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    {
      title: t('expense.expenseNo'),
      dataIndex: 'expense_no',
      width: 150,
      render: (_, r) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => openDetail(r.id)}>
          {r.expense_no}
        </Button>
      ),
    },
    { title: t('expense.titleLabel'), dataIndex: 'title', width: 200, ellipsis: true },
    {
      title: t('expense.expenseType'),
      dataIndex: 'expense_type',
      width: 100,
      renderFormItem: () => <Select options={APPROVAL_STATUS_OPTIONS.map((o) => ({ value: o.value, label: t(`expense.approvalStatus.${o.value}`) }))} placeholder={t('expense.all')} allowClear />,
      render: (_, r) => <DictTag code="EXPENSE_TYPE" value={r.expense_type} />,
    },
    {
      title: t('expense.amount'),
      dataIndex: 'amount',
      width: 120,
      search: false,
      render: (_, r) => money(r.amount),
    },
    {
      title: t('expense.approvalStatusTitle'),
      dataIndex: 'approval_status',
      width: 100,
      renderFormItem: () => <DictSelect code="EXPENSE_TYPE" placeholder={t('expense.all')} />,
      render: (_, r) => {
        const s = APPROVAL_STATUS_MAP[r.approval_status] ?? APPROVAL_STATUS_MAP.NONE
        return <Tag color={s.color}>{t(`expense.approvalStatus.${r.approval_status}`, { defaultValue: s.text })}</Tag>
      },
    },
    {
      title: t('expense.payment'),
      dataIndex: 'payment_status',
      width: 80,
      search: false,
      render: (_, r) =>
        r.payment_status === 1 ? <Tag color="success">{t('expense.paid')}</Tag> : <Tag>{t('expense.unpaid')}</Tag>,
    },
    { title: t('expense.createdAt'), dataIndex: 'created_at', width: 160, search: false },
    {
      title: t('expense.actions'),
      valueType: 'option',
      width: 220,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {canResubmitApproval(record.approval_status) && (
            <Popconfirm
              title={t('expense.submitConfirm')}
              okText={t('expense.submit')}
              cancelText={t('expense.cancel')}
              onConfirm={() => handleSubmitApproval(record)}
            >
              <Button type="link" size="small">
                {t('expense.submitApproval')}
              </Button>
            </Popconfirm>
          )}
          {canResubmitApproval(record.approval_status) && (
            <Auth perm="oa:expense:edit">
              <Button type="link" size="small" onClick={() => openEdit(record.id)}>
                {t('expense.edit')}
              </Button>
            </Auth>
          )}
          {record.approval_status === 'APPROVED' && record.payment_status === 0 && (
            <Auth perm="oa:expense:pay">
              <Popconfirm
                title={t('expense.markPaidConfirm')}
                okText={t('expense.confirm')}
                cancelText={t('expense.cancel')}
                onConfirm={() => handleMarkPaid(record.id)}
              >
                <Button type="link" size="small">
                  {t('expense.pay')}
                </Button>
              </Popconfirm>
            </Auth>
          )}
          {record.approval_status === 'NONE' && (
            <Auth perm="oa:expense:delete">
              <Popconfirm
                title={t('expense.deleteConfirm')}
                okText={t('expense.delete')}
                okButtonProps={{ danger: true }}
                cancelText={t('expense.cancel')}
                onConfirm={() => handleDelete(record.id)}
              >
                <Button type="link" size="small" danger>
                  {t('expense.delete')}
                </Button>
              </Popconfirm>
            </Auth>
          )}
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<OaExpense>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listExpenses({
            page: current || 1,
            page_size: pageSize || 10,
            ...rest,
          })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="oa:expense:add" key="add">
            <Button key="add" type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('expense.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={
          <Space align="center">
            <span>{t('expense.title')}</span>
            <ApprovalFlowSetup formType="EXPENSE" label={t('expense.approvalLabel')} />
          </Space>
        }
      />
      <ExpenseEditModal
        open={editOpen}
        editingId={editingId}
        onOpenChange={setEditOpen}
        onSuccess={() => actionRef.current?.reload()}
      />
      <ExpenseDetailDrawer
        open={detailOpen}
        expenseId={detailId}
        onOpenChange={setDetailOpen}
      />
    </>
  )
}
