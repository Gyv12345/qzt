import { DatePicker, Form, Input, Popup, Selector, Button, Toast } from 'antd-mobile'
import { useEffect, useMemo, useState } from 'react'
import { createExpense, toExpenseItemInputs, updateExpense, type ExpenseItemInput } from '../services/oa'
import { EXPENSE_TYPE } from '../types/oa'
import type { OaExpense, OaExpenseItem } from '../types/oa'

interface Props {
  visible: boolean
  onClose: () => void
  /** 编辑时传入主表;不传为新建 */
  expense?: OaExpense | null
  /** 编辑回填的明细行 */
  items?: OaExpenseItem[] | null
  onSubmitted?: () => void
}

interface ItemRow {
  item_type: string
  amount: string
  invoice_no: string
  remark: string
}

const TYPE_OPTIONS = Object.entries(EXPENSE_TYPE).map(([value, label]) => ({ label, value }))

const emptyRow = (): ItemRow => ({ item_type: '', amount: '', invoice_no: '', remark: '' })

const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const parseDate = (s?: string | null): Date | null => {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** 报销新建/编辑表单(含费用明细行动态增删,items 契约与后端/admin 对齐) */
export default function ExpenseFormSheet({ visible, onClose, expense, items, onSubmitted }: Props) {
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [rows, setRows] = useState<ItemRow[]>([emptyRow()])
  const [occurDate, setOccurDate] = useState<Date | null>(null)
  const [datePickerVisible, setDatePickerVisible] = useState(false)
  const isEdit = !!expense

  // 每次打开时按模式初始化(Popup destroyOnClose 后重新挂载,双保险)
  useEffect(() => {
    if (!visible) return
    if (isEdit) {
      const backfilled = items?.length
        ? toExpenseItemInputs(items).map((it) => ({
            item_type: it.item_type,
            amount: it.amount,
            invoice_no: it.invoice_no || '',
            remark: it.remark || '',
          }))
        : [emptyRow()]
      setRows(backfilled)
      setOccurDate(parseDate(expense!.occur_date))
      form.setFieldsValue({
        title: expense!.title,
        expense_type: expense!.expense_type ? [expense!.expense_type] : [],
        description: expense!.description || '',
      })
    } else {
      setRows([emptyRow()])
      setOccurDate(null)
      form.setFieldsValue({ title: '', expense_type: [], description: '' })
    }
  }, [visible])

  const total = useMemo(
    () => rows.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0),
    [rows],
  )

  const updateRow = (idx: number, key: keyof ItemRow, val: string) =>
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [key]: val } : r)))

  const removeRow = (idx: number) => {
    if (rows.length <= 1) {
      Toast.show('至少保留一行费用明细')
      return
    }
    setRows((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleFinish = async (vals: Record<string, any>) => {
    const type = Array.isArray(vals.expense_type) ? vals.expense_type[0] : vals.expense_type
    // 明细校验,与后端 validateExpenseItems 一致:至少一行、每行金额 > 0
    if (rows.length === 0) {
      Toast.show('请至少添加一行费用明细')
      return
    }
    const badIdx = rows.findIndex((r) => !(parseFloat(r.amount) > 0))
    if (badIdx >= 0) {
      Toast.show(`第 ${badIdx + 1} 行明细金额必须大于 0`)
      return
    }
    const itemInputs: ExpenseItemInput[] = rows.map((r) => ({
      item_type: r.item_type.trim(),
      amount: String(parseFloat(r.amount)),
      invoice_no: r.invoice_no.trim(),
      remark: r.remark.trim(),
    }))
    const payload = {
      title: vals.title,
      expense_type: type || 'OTHER',
      amount: total.toFixed(2),
      occur_date: occurDate ? fmtDate(occurDate) : undefined,
      description: vals.description || undefined,
      items: itemInputs,
    }
    setSubmitting(true)
    try {
      if (isEdit && expense) await updateExpense(expense.id, payload)
      else await createExpense(payload)
      Toast.show({ icon: 'success', content: isEdit ? '已保存' : '已创建' })
      onSubmitted?.()
      onClose()
    } catch {
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Popup
      visible={visible}
      onMaskClick={onClose}
      position="bottom"
      destroyOnClose
      bodyStyle={{ borderTopLeftRadius: 12, borderTopRightRadius: 12, maxHeight: '85vh', overflowY: 'auto' }}
    >
      <div style={{ padding: '16px 16px 24px' }}>
        <div style={{ fontSize: 17, fontWeight: 600, textAlign: 'center', marginBottom: 16 }}>
          {isEdit ? '编辑报销' : '新建报销'}
        </div>
        <Form
          form={form}
          layout="horizontal"
          onFinish={handleFinish}
          footer={
            <Button block color="primary" size="large" loading={submitting} onClick={() => form.submit()}>
              {isEdit ? '保存' : '创建'}
            </Button>
          }
        >
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入报销标题' }]}>
            <Input placeholder="请输入报销标题" />
          </Form.Item>
          <Form.Item name="expense_type" label="类型" rules={[{ required: true, message: '请选择费用类型' }]}>
            <Selector options={TYPE_OPTIONS} columns={3} />
          </Form.Item>
          <Form.Item
            label="发生日期"
            onClick={() => setDatePickerVisible(true)}
            clickable
          >
            {occurDate ? fmtDate(occurDate) : <span style={{ color: 'var(--adm-color-weak, #999)' }}>选填</span>}
          </Form.Item>
          <Form.Item name="description" label="说明">
            <Input placeholder="选填" />
          </Form.Item>
        </Form>

        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
            费用明细<span style={{ fontWeight: 400, fontSize: 12, color: 'var(--adm-color-weak, #999)' }}>(金额合计自动填入报销金额)</span>
          </div>
          {rows.map((r, i) => (
            <div
              key={i}
              style={{ border: '1px solid var(--adm-color-border, #eee)', borderRadius: 8, padding: 12, marginBottom: 12 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 13, color: 'var(--adm-color-weak, #999)' }}>明细 {i + 1}</span>
                <a
                  onClick={() => removeRow(i)}
                  style={{ fontSize: 13, color: 'var(--adm-color-danger, #ff3141)' }}
                >
                  删除
                </a>
              </div>
              <div style={{ marginBottom: 8 }}>
                <Input placeholder="费用项目,如 机票/酒店/办公用品" value={r.item_type} onChange={(v) => updateRow(i, 'item_type', v)} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <div style={{ flex: 1 }}>
                  <Input type="number" placeholder="金额(必填)" value={r.amount} onChange={(v) => updateRow(i, 'amount', v)} />
                </div>
                <div style={{ flex: 1 }}>
                  <Input placeholder="发票号(选填)" value={r.invoice_no} onChange={(v) => updateRow(i, 'invoice_no', v)} />
                </div>
              </div>
              <Input placeholder="备注(选填)" value={r.remark} onChange={(v) => updateRow(i, 'remark', v)} />
            </div>
          ))}
          <div
            onClick={() => setRows((prev) => [...prev, emptyRow()])}
            style={{ textAlign: 'center', padding: 10, borderRadius: 8, border: '1px dashed var(--adm-color-border, #ddd)', fontSize: 14 }}
          >
            + 添加明细行
          </div>
          <div style={{ textAlign: 'right', marginTop: 8, fontSize: 14 }}>
            合计:<span style={{ fontWeight: 600 }}>¥{total.toFixed(2)}</span>
          </div>
        </div>

        <DatePicker
          visible={datePickerVisible}
          onClose={() => setDatePickerVisible(false)}
          value={occurDate ?? undefined}
          title="选择发生日期"
          precision="day"
          onConfirm={(v) => {
            setOccurDate(v)
            setDatePickerVisible(false)
          }}
        />
      </div>
    </Popup>
  )
}
