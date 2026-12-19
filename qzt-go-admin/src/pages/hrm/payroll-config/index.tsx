import { useRef, useState } from 'react'
import { App, Button, Form, Space, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormDatePicker,
  ProFormDigit,
  ProFormRadio,
  ProFormSelect,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { Tabs } from 'antd'
import Auth from '../../../components/Auth'
import { pageIndexColumn } from '../../../components/IndexTag'
import {
  createInsurancePlan,
  createSalaryItem,
  deleteInsurancePlan,
  deleteSalaryItem,
  listInsurancePlans,
  listSalaryItems,
  updateInsurancePlan,
  updateSalaryItem,
  type SalaryItemPayload,
} from '../../../services/hrm'

// 薪酬设置(P16):社保方案 + 工资项(公式) 两 Tab。
// 工资项启用后,工资条生成自动切换公式引擎模式(停用全部即回退传统口径)。

interface PlanRow {
  id: number
  name: string
  pension_rate: string
  medical_rate: string
  unemployment_rate: string
  injury_rate: string
  maternity_rate: string
  fund_rate: string
  base_min: string | null
  base_max: string | null
  status: number
}

interface ItemRow {
  id: number
  code: string
  name: string
  kind: string
  formula: string
  fixed_amount: string
  sort: number
  status: number
}

const KIND_COLOR: Record<string, string> = {
  INCOME: 'green',
  DEDUCT: 'orange',
  TAX: 'red',
}

/** 社保方案面板 */
function PlanPanel() {
  const { t } = useTranslation('hrm')
  const { message, modal } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [formRef] = Form.useForm<Record<string, unknown>>()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PlanRow | null>(null)

  const openForm = (row?: PlanRow) => {
    setEditing(row ?? null)
    formRef.resetFields()
    if (row) {
      formRef.setFieldsValue({
        name: row.name,
        pension_rate: Number(row.pension_rate),
        medical_rate: Number(row.medical_rate),
        unemployment_rate: Number(row.unemployment_rate),
        injury_rate: Number(row.injury_rate),
        maternity_rate: Number(row.maternity_rate),
        fund_rate: Number(row.fund_rate),
        base_min: row.base_min ? Number(row.base_min) : undefined,
        base_max: row.base_max ? Number(row.base_max) : undefined,
      })
    }
    setOpen(true)
  }

  const columns: ProColumns<PlanRow>[] = [
    pageIndexColumn(actionRef),
    { title: t('payroll.planName'), dataIndex: 'name', search: false },
    { title: t('payroll.pension'), dataIndex: 'pension_rate', width: 80, search: false, render: (v) => `${(Number(v) * 100).toFixed(1)}%` },
    { title: t('payroll.medical'), dataIndex: 'medical_rate', width: 80, search: false, render: (v) => `${(Number(v) * 100).toFixed(1)}%` },
    { title: t('payroll.unemployment'), dataIndex: 'unemployment_rate', width: 80, search: false, render: (v) => `${(Number(v) * 100).toFixed(1)}%` },
    { title: t('payroll.injury'), dataIndex: 'injury_rate', width: 80, search: false, render: (v) => `${(Number(v) * 100).toFixed(1)}%` },
    { title: t('payroll.maternity'), dataIndex: 'maternity_rate', width: 80, search: false, render: (v) => `${(Number(v) * 100).toFixed(1)}%` },
    { title: t('payroll.fund'), dataIndex: 'fund_rate', width: 80, search: false, render: (v) => `${(Number(v) * 100).toFixed(1)}%` },
    {
      title: t('payroll.baseRange'),
      width: 130,
      search: false,
      render: (_, r) => `${r.base_min ? Number(r.base_min) : '∞'} ~ ${r.base_max ? Number(r.base_max) : '∞'}`,
    },
    {
      title: t('payroll.actions'),
      valueType: 'option',
      width: 110,
      render: (_, r) => (
        <Space>
          <Auth perm="hrm:payroll-config:edit">
            <Button type="link" size="small" onClick={() => openForm(r)}>
              {t('payroll.edit')}
            </Button>
          </Auth>
          <Auth perm="hrm:payroll-config:delete">
            <Button
              type="link"
              size="small"
              danger
              onClick={() =>
                modal.confirm({
                  title: t('payroll.deletePlanTitle'),
                  content: t('payroll.deletePlanConfirm'),
                  onOk: async () => {
                    await deleteInsurancePlan(r.id)
                    message.success(t('payroll.deleted'))
                    actionRef.current?.reload()
                  },
                })
              }
            >
              {t('payroll.delete')}
            </Button>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<PlanRow>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        search={false}
        request={async ({ current, pageSize }) => {
          const res = await listInsurancePlans({ page: current, page_size: pageSize })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10 }}
        toolBarRender={() => [
          <Auth perm="hrm:payroll-config:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm()}>
              {t('payroll.addPlan')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('payroll.planTitle')}
      />
      <ModalForm
        form={formRef}
        title={editing ? t('payroll.editPlan') : t('payroll.addPlan')}
        open={open}
        onOpenChange={setOpen}
        modalProps={{ destroyOnHidden: true }}
        width={640}
        onFinish={async (values: Record<string, unknown>) => {
          const payload = {
            name: String(values.name),
            pension_rate: Number(values.pension_rate ?? 0),
            medical_rate: Number(values.medical_rate ?? 0),
            unemployment_rate: Number(values.unemployment_rate ?? 0),
            injury_rate: Number(values.injury_rate ?? 0),
            maternity_rate: Number(values.maternity_rate ?? 0),
            fund_rate: Number(values.fund_rate ?? 0),
            base_min: values.base_min != null ? Number(values.base_min) : undefined,
            base_max: values.base_max != null ? Number(values.base_max) : undefined,
            status: 1,
          }
          if (editing) {
            await updateInsurancePlan(editing.id, payload)
            message.success(t('payroll.planUpdated'))
          } else {
            await createInsurancePlan(payload)
            message.success(t('payroll.planCreated'))
          }
          actionRef.current?.reload()
          return true
        }}
      >
        <ProFormText name="name" label={t('payroll.planName')} rules={[{ required: true }]} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <ProFormDigit name="pension_rate" label={t('payroll.pensionRate')} min={0} max={1} fieldProps={{ step: 0.001, precision: 4 }} initialValue={0.08} />
          <ProFormDigit name="medical_rate" label={t('payroll.medicalRate')} min={0} max={1} fieldProps={{ step: 0.001, precision: 4 }} initialValue={0.02} />
          <ProFormDigit name="unemployment_rate" label={t('payroll.unemploymentRate')} min={0} max={1} fieldProps={{ step: 0.001, precision: 4 }} initialValue={0.005} />
          <ProFormDigit name="injury_rate" label={t('payroll.injuryRate')} min={0} max={1} fieldProps={{ step: 0.001, precision: 4 }} />
          <ProFormDigit name="maternity_rate" label={t('payroll.maternityRate')} min={0} max={1} fieldProps={{ step: 0.001, precision: 4 }} />
          <ProFormDigit name="fund_rate" label={t('payroll.fundRate')} min={0} max={1} fieldProps={{ step: 0.001, precision: 4 }} initialValue={0.07} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <ProFormDigit name="base_min" label={t('payroll.baseMin')} min={0} fieldProps={{ precision: 2 }} />
          <ProFormDigit name="base_max" label={t('payroll.baseMax')} min={0} fieldProps={{ precision: 2 }} />
        </div>
      </ModalForm>
    </>
  )
}

/** 工资项面板 */
function ItemPanel() {
  const { t } = useTranslation('hrm')
  const { message, modal } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [formRef] = Form.useForm<Record<string, unknown>>()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ItemRow | null>(null)

  const openForm = (row?: ItemRow) => {
    setEditing(row ?? null)
    formRef.resetFields()
    if (row) {
      formRef.setFieldsValue({
        code: row.code,
        name: row.name,
        kind: row.kind,
        formula: row.formula,
        fixed_amount: row.fixed_amount ? Number(row.fixed_amount) : undefined,
        sort: row.sort,
      })
    }
    setOpen(true)
  }

  const columns: ProColumns<ItemRow>[] = [
    pageIndexColumn(actionRef),
    { title: t('payroll.code'), dataIndex: 'code', width: 180, search: false },
    { title: t('payroll.name'), dataIndex: 'name', width: 140, search: false },
    {
      title: t('payroll.kind'),
      dataIndex: 'kind',
      width: 90,
      search: false,
      render: (_, r) => <Tag color={KIND_COLOR[r.kind]}>{t(`payroll.kind${r.kind === 'INCOME' ? 'Income' : r.kind === 'DEDUCT' ? 'Deduct' : 'Tax'}`, { defaultValue: r.kind })}</Tag>,
    },
    {
      title: t('payroll.formulaOrFixed'),
      dataIndex: 'formula',
      search: false,
      ellipsis: true,
      render: (_, r) => (r.formula ? <code style={{ fontSize: 12 }}>{r.formula}</code> : Number(r.fixed_amount || 0)),
    },
    { title: t('payroll.sort'), dataIndex: 'sort', width: 70, search: false },
    {
      title: t('payroll.actions'),
      valueType: 'option',
      width: 110,
      render: (_, r) => (
        <Space>
          <Auth perm="hrm:payroll-config:edit">
            <Button type="link" size="small" onClick={() => openForm(r)}>
              {t('payroll.edit')}
            </Button>
          </Auth>
          <Auth perm="hrm:payroll-config:delete">
            <Button
              type="link"
              size="small"
              danger
              onClick={() =>
                modal.confirm({
                  title: t('payroll.deleteItemTitle'),
                  content: t('payroll.deleteItemConfirm'),
                  onOk: async () => {
                    await deleteSalaryItem(r.id)
                    message.success(t('payroll.deleted'))
                    actionRef.current?.reload()
                  },
                })
              }
            >
              {t('payroll.delete')}
            </Button>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<ItemRow>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        search={false}
        request={async ({ current, pageSize }) => {
          const res = await listSalaryItems({ page: current, page_size: pageSize })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10 }}
        toolBarRender={() => [
          <Auth perm="hrm:payroll-config:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm()}>
              {t('payroll.addItem')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('payroll.itemTitle')}
      />
      <ModalForm
        form={formRef}
        title={editing ? t('payroll.editItem') : t('payroll.addItem')}
        open={open}
        onOpenChange={setOpen}
        modalProps={{ destroyOnHidden: true }}
        width={560}
        onFinish={async (values: Record<string, unknown>) => {
          const payload: SalaryItemPayload = {
            code: String(values.code),
            name: String(values.name),
            kind: (values.kind as SalaryItemPayload['kind']) ?? 'INCOME',
            formula: values.formula ? String(values.formula) : undefined,
            fixed_amount: values.fixed_amount != null ? Number(values.fixed_amount) : undefined,
            sort: values.sort != null ? Number(values.sort) : 1,
            status: 1,
          }
          if (editing) {
            await updateSalaryItem(editing.id, payload)
            message.success(t('payroll.itemUpdated'))
          } else {
            await createSalaryItem(payload)
            message.success(t('payroll.itemCreated'))
          }
          actionRef.current?.reload()
          return true
        }}
      >
        <ProFormText
          name="code"
          label={t('payroll.codeLabel')}
          rules={[
            { required: true },
            { pattern: /^[A-Z][A-Z0-9_]*$/, message: t('payroll.codePattern') },
          ]}
        />
        <ProFormText name="name" label={t('payroll.name')} rules={[{ required: true }]} />
        <ProFormRadio.Group
          name="kind"
          label={t('payroll.kind')}
          initialValue="INCOME"
          options={[
            { label: t('payroll.kindIncome'), value: 'INCOME' },
            { label: t('payroll.kindDeduct'), value: 'DEDUCT' },
            { label: t('payroll.kindTax'), value: 'TAX' },
          ]}
        />
        <ProFormText
          name="formula"
          label={t('payroll.formulaLabel')}
          placeholder={t('payroll.formulaPlaceholder')}
        />
        <ProFormDigit name="fixed_amount" label={t('payroll.fixedAmount')} min={0} fieldProps={{ precision: 2 }} />
        <ProFormDigit name="sort" label={t('payroll.sortLabel')} min={0} fieldProps={{ precision: 0 }} initialValue={1} />
      </ModalForm>
    </>
  )
}

/** 薪酬设置页(P16) */
export default function PayrollConfigPage() {
  const { t } = useTranslation('hrm')
  return (
    <Tabs
      items={[
        { key: 'plan', label: t('payroll.tabPlan'), children: <PlanPanel /> },
        { key: 'item', label: t('payroll.tabItem'), children: <ItemPanel /> },
      ]}
    />
  )
}

// 防未使用(ProFormDatePicker/ProFormSelect 于后续版本扩展选用)
void ProFormDatePicker
void ProFormSelect
