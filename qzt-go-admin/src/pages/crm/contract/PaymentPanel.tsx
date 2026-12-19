import { useState } from 'react'
import { App, Button, Drawer, Form, Popconfirm, Select, Space, Statistic, Table, Tag, type TableProps } from 'antd'
import { PaperClipOutlined, PlusOutlined } from '@ant-design/icons'
import { ModalForm, ProForm, ProFormDatePicker, ProFormDigit, ProFormTextArea } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import dayjs, { type Dayjs } from 'dayjs'
import AttachmentsPanel from '../../../components/AttachmentsPanel'
import Auth from '../../../components/Auth'
import DictSelect, { DictTag } from '../../../components/DictSelect'
import {
  createPaymentPlan,
  createPaymentRecord,
  deletePaymentPlan,
  deletePaymentRecord,
  updatePaymentPlan,
  updatePaymentRecord,
} from '../../../services/crm'
import type {
  CrmContract,
  CrmPaymentPlan,
  CrmPaymentRecord,
  CrmPaymentSummary,
} from '../../../types/crm'
import { useMoney } from '../../../utils/format'
import { PLAN_STATUS } from './constants'

interface PlanFormValues {
  plan_date: Dayjs
  plan_amount: number
  remark?: string
}

interface RecordFormValues {
  received_date: Dayjs
  amount: number
  method?: string
  plan_id?: number
  remark?: string
}

interface PaymentPanelProps {
  contract: CrmContract
  summary: CrmPaymentSummary | null
  records: CrmPaymentRecord[]
  loading: boolean
  /** 回款增删改后重新拉取回款数据并刷新合同列表(已回款金额会变化) */
  onRefresh: () => Promise<void>
}

/** ProForm 在 Drawer+Tabs 场景下日期可能以字符串抵达 onFinish,统一归一化 */
const toDateStr = (v: Dayjs | string | undefined): string =>
  typeof v === 'string' ? v : v?.format('YYYY-MM-DD') ?? ''

/** 合同详情抽屉的「回款管理」Tab:统计 + 回款计划/回款记录表格与增删改弹窗、回款附件 */
export default function PaymentPanel({ contract, summary, records, loading, onRefresh }: PaymentPanelProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()

  // 回款计划新增/编辑
  const [planForm] = Form.useForm<PlanFormValues>()
  const [planModalOpen, setPlanModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<CrmPaymentPlan | null>(null)

  // 回款记录新增/编辑
  const [recordForm] = Form.useForm<RecordFormValues>()
  const [recordModalOpen, setRecordModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<CrmPaymentRecord | null>(null)

  // 回款记录附件
  const [paymentAttachTarget, setPaymentAttachTarget] = useState<CrmPaymentRecord | null>(null)

  const plans = summary?.plans ?? []

  // ---------- 回款计划 CRUD ----------

  const openPlanCreate = () => {
    setEditingPlan(null)
    planForm.resetFields()
    setPlanModalOpen(true)
  }

  const openPlanEdit = (record: CrmPaymentPlan) => {
    setEditingPlan(record)
    planForm.resetFields()
    planForm.setFieldsValue({
      plan_date: record.plan_date ? dayjs(record.plan_date) : undefined,
      plan_amount: Number(record.plan_amount),
      remark: record.remark,
    })
    setPlanModalOpen(true)
  }

  const handlePlanSubmit = async (values: PlanFormValues) => {
    const payload = {
      plan_date: toDateStr(values.plan_date),
      plan_amount: values.plan_amount,
      remark: values.remark,
    }
    if (editingPlan) {
      await updatePaymentPlan(editingPlan.id, payload)
      message.success(t('contract.payment.planUpdated'))
    } else {
      await createPaymentPlan(contract.id, payload)
      message.success(t('contract.payment.planCreated'))
    }
    await onRefresh()
    return true
  }

  const handlePlanDelete = async (record: CrmPaymentPlan) => {
    await deletePaymentPlan(record.id)
    message.success(t('contract.payment.planDeleted'))
    await onRefresh()
  }

  // ---------- 回款记录 CRUD ----------

  const openRecordCreate = () => {
    setEditingRecord(null)
    recordForm.resetFields()
    setRecordModalOpen(true)
  }

  const openRecordEdit = (record: CrmPaymentRecord) => {
    setEditingRecord(record)
    recordForm.resetFields()
    recordForm.setFieldsValue({
      received_date: record.received_date ? dayjs(record.received_date) : undefined,
      amount: Number(record.amount),
      method: record.method || undefined,
      plan_id: record.plan_id ?? undefined,
      remark: record.remark,
    })
    setRecordModalOpen(true)
  }

  const handleRecordSubmit = async (values: RecordFormValues) => {
    const payload = {
      received_date: toDateStr(values.received_date),
      amount: values.amount,
      method: values.method,
      plan_id: values.plan_id,
      remark: values.remark,
    }
    if (editingRecord) {
      await updatePaymentRecord(editingRecord.id, payload)
      message.success(t('contract.payment.recordUpdated'))
    } else {
      await createPaymentRecord(contract.id, payload)
      message.success(t('contract.payment.recordCreated'))
    }
    await onRefresh()
    return true
  }

  const handleRecordDelete = async (record: CrmPaymentRecord) => {
    await deletePaymentRecord(record.id)
    message.success(t('contract.payment.recordDeleted'))
    await onRefresh()
  }

  // ---------- 回款计划/记录表格 ----------

  const planColumns: TableProps<CrmPaymentPlan>['columns'] = [
    { title: t('contract.payment.planDate'), dataIndex: 'plan_date', render: (v: string | null) => v ?? '-' },
    { title: t('contract.payment.planAmount'), dataIndex: 'plan_amount', align: 'right', render: (v: string) => money(v) },
    {
      title: t('common.receivedAmount'),
      dataIndex: 'received_amount',
      align: 'right',
      render: (v: string) => money(v),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      render: (v: number) => {
        const s = PLAN_STATUS[v] ?? { text: String(v), color: 'default' }
        return <Tag color={s.color}>{t(s.text)}</Tag>
      },
    },
    { title: t('common.remark'), dataIndex: 'remark', render: (v: string) => v || '-' },
    {
      title: t('common.actions'),
      key: 'action',
      width: 130,
      render: (_, r) => (
        <Space>
          <Auth perm="crm:payment:edit">
            <Button type="link" size="small" onClick={() => openPlanEdit(r)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:payment:delete">
            <Popconfirm
              title={t('contract.payment.planDeleteConfirm')}
              okText={t('common.delete')}
              okButtonProps={{ danger: true }}
              cancelText={t('common.cancel')}
              onConfirm={() => handlePlanDelete(r)}
            >
              <Button type="link" size="small" danger>
                {t('common.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  const recordColumns: TableProps<CrmPaymentRecord>['columns'] = [
    { title: t('contract.payment.recordDate'), dataIndex: 'received_date', render: (v: string | null) => v ?? '-' },
    { title: t('contract.payment.recordAmount'), dataIndex: 'amount', align: 'right', render: (v: string) => money(v) },
    {
      title: t('contract.payment.method'),
      dataIndex: 'method',
      render: (v: string) => <DictTag code="PAYMENT_METHOD" value={v} />,
    },
    { title: t('common.remark'), dataIndex: 'remark', render: (v: string) => v || '-' },
    {
      title: t('common.actions'),
      key: 'action',
      width: 180,
      render: (_, r) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<PaperClipOutlined />}
            onClick={() => setPaymentAttachTarget(r)}
          >
            {t('common.attachments')}
          </Button>
          <Auth perm="crm:payment:edit">
            <Button type="link" size="small" onClick={() => openRecordEdit(r)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:payment:delete">
            <Popconfirm
              title={t('contract.payment.recordDeleteConfirm')}
              okText={t('common.delete')}
              okButtonProps={{ danger: true }}
              cancelText={t('common.cancel')}
              onConfirm={() => handleRecordDelete(r)}
            >
              <Button type="link" size="small" danger>
                {t('common.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  const unreceived = summary
    ? Number((Number(summary.total_amount) - Number(summary.received_amount)).toFixed(2))
    : 0

  return (
    <>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Space size={48}>
          <Statistic title={t('common.contractAmount')} value={money(summary?.total_amount)} />
          <Statistic
            title={t('common.receivedAmount')}
            value={money(summary?.received_amount)}
            valueStyle={{ color: '#52c41a' }}
          />
          <Statistic title={t('contract.payment.unreceived')} value={money(unreceived)} />
        </Space>
        <Table<CrmPaymentPlan>
          rowKey="id"
          size="small"
          loading={loading}
          columns={planColumns}
          dataSource={plans}
          pagination={false}
          title={() => (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{t('contract.payment.planTitle')}</span>
              <Auth perm="crm:payment:add">
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={openPlanCreate}
                >
                  {t('contract.payment.addPlan')}
                </Button>
              </Auth>
            </div>
          )}
        />
        <Table<CrmPaymentRecord>
          rowKey="id"
          size="small"
          loading={loading}
          columns={recordColumns}
          dataSource={records}
          pagination={false}
          title={() => (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{t('contract.payment.recordTitle')}</span>
              <Auth perm="crm:payment:add">
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={openRecordCreate}
                >
                  {t('contract.payment.addRecord')}
                </Button>
              </Auth>
            </div>
          )}
        />
      </Space>

      {/* 回款记录附件 */}
      <Drawer
        title={
          paymentAttachTarget
            ? t('contract.payment.attachTitle', {
                amount: money(paymentAttachTarget.amount),
                date: paymentAttachTarget.received_date ?? '-',
              })
            : t('contract.payment.attachTitlePlain')
        }
        width={560}
        open={!!paymentAttachTarget}
        onClose={() => setPaymentAttachTarget(null)}
        destroyOnHidden
      >
        {paymentAttachTarget && (
          <AttachmentsPanel
            bizType="CONTRACT_PAYMENT"
            resourceId={paymentAttachTarget.id}
            uploadPerm="crm:payment:edit"
            deletePerm="crm:payment:edit"
          />
        )}
      </Drawer>

      {/* 新增/编辑回款计划 */}
      <ModalForm<PlanFormValues>
        title={editingPlan ? t('contract.payment.editPlan') : t('contract.payment.addPlan')}
        form={planForm}
        open={planModalOpen}
        onOpenChange={setPlanModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handlePlanSubmit}
        width={640}
        grid
      >
        <ProFormDatePicker
          name="plan_date"
          label={t('contract.payment.planDate')}
          rules={[{ required: true, message: t('contract.payment.planDateRequired') }]}
          fieldProps={{ style: { width: '100%' }, placeholder: t('contract.payment.selectDate') }}
          colProps={{ span: 12 }}
        />
        <ProFormDigit
          name="plan_amount"
          label={t('contract.payment.planAmount')}
          rules={[{ required: true, message: t('contract.payment.planAmountRequired') }]}
          min={0}
          fieldProps={{ precision: 2 }}
          placeholder={t('contract.payment.planAmount')}
          colProps={{ span: 12 }}
        />
        <ProFormTextArea name="remark" label={t('common.remark')} placeholder={t('common.remark')} colProps={{ span: 24 }} />
      </ModalForm>

      {/* 新增/编辑回款记录 */}
      <ModalForm<RecordFormValues>
        title={editingRecord ? t('contract.payment.editRecord') : t('contract.payment.addRecord')}
        form={recordForm}
        open={recordModalOpen}
        onOpenChange={setRecordModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleRecordSubmit}
        width={640}
        grid
      >
        <ProFormDatePicker
          name="received_date"
          label={t('contract.payment.recordDate')}
          rules={[{ required: true, message: t('contract.payment.recordDateRequired') }]}
          fieldProps={{ style: { width: '100%' }, placeholder: t('contract.payment.selectDate') }}
          colProps={{ span: 12 }}
        />
        <ProFormDigit
          name="amount"
          label={t('contract.payment.recordAmount')}
          rules={[{ required: true, message: t('contract.payment.recordAmountRequired') }]}
          min={0}
          fieldProps={{ precision: 2 }}
          placeholder={t('contract.payment.recordAmount')}
          colProps={{ span: 12 }}
        />
        <ProForm.Item name="method" label={t('contract.payment.method')} colProps={{ span: 12 }}>
          <DictSelect code="PAYMENT_METHOD" placeholder={t('contract.payment.selectMethod')} />
        </ProForm.Item>
        <ProForm.Item name="plan_id" label={t('contract.payment.relatedPlan')} colProps={{ span: 12 }}>
          <Select
            allowClear
            placeholder={t('contract.payment.selectPlan')}
            options={plans.map((p) => ({
              label: `${p.plan_date ?? '-'} ${money(p.plan_amount)}`,
              value: p.id,
            }))}
          />
        </ProForm.Item>
        <ProFormTextArea name="remark" label={t('common.remark')} placeholder={t('common.remark')} colProps={{ span: 24 }} />
      </ModalForm>
    </>
  )
}
