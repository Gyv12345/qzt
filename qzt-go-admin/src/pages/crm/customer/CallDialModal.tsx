import { useEffect, useState } from 'react'
import { App, Input, Modal, Select, Spin } from 'antd'
import { dialCall } from '../../../services/scrm'
import { listContacts } from '../../../services/crm'

/**
 * 拨打电话弹窗:选联系人电话或手输 → 经外呼线路双呼销售与客户(供应商 sys_config 切换,骨架期 mock)。
 * 联系人列表在弹窗打开时拉取(客户详情的联系人面板自持数据,这里轻量复用接口)。
 */

interface CallDialModalProps {
  customerId: number
  open: boolean
  onClose: () => void
  onDialed: () => void
}

export default function CallDialModal({ customerId, open, onClose, onDialed }: CallDialModalProps) {
  const { message } = App.useApp()
  const [phone, setPhone] = useState<string | undefined>()
  const [customPhone, setCustomPhone] = useState('')
  const [saving, setSaving] = useState(false)
  const [options, setOptions] = useState<{ label: string; value: string }[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setLoading(true)
    listContacts({ customer_id: customerId, page: 1, page_size: 50 })
      .then((res) => {
        setOptions(
          res.list
            .filter((c) => c.phone)
            .map((c) => ({ label: `${c.name} · ${c.phone}`, value: c.phone })),
        )
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [open, customerId])

  const submit = async () => {
    const target = customPhone || phone
    if (!target) {
      message.warning('请选择或输入客户手机号')
      return
    }
    setSaving(true)
    try {
      await dialCall({ customer_id: customerId, customer_phone: target })
      message.success('已发起外呼,请留意来电并接起;通话结束后自动写入跟进记录')
      onDialed()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="拨打电话(云外呼回拨)"
      onCancel={onClose}
      onOk={submit}
      okText="呼出"
      okButtonProps={{ loading: saving }}
      destroyOnHidden
    >
      <div style={{ marginBottom: 12, color: '#888' }}>
        线路将先呼叫你的手机,接起后再呼叫客户。当前为 mock 模拟模式,真实线路开通后自动切换。
      </div>
      <Spin spinning={loading}>
        <Select
          showSearch
          allowClear
          style={{ width: '100%', marginBottom: 12 }}
          placeholder="选择联系人电话"
          optionFilterProp="label"
          options={options}
          onChange={(v) => {
            setPhone(v)
            setCustomPhone('')
          }}
          value={customPhone ? undefined : phone}
        />
      </Spin>
      <Input
        placeholder="或手动输入手机号"
        value={customPhone}
        onChange={(e) => {
          setCustomPhone(e.target.value)
          if (e.target.value) setPhone(undefined)
        }}
        maxLength={11}
      />
    </Modal>
  )
}
