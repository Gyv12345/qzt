import { useEffect, useState } from 'react'
import { App, Input, Modal, Select, Spin } from 'antd'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation('crmCustomer')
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
      message.warning(t('customer.dial.warning'))
      return
    }
    setSaving(true)
    try {
      await dialCall({ customer_id: customerId, customer_phone: target })
      message.success(t('customer.dial.success'))
      onDialed()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={t('customer.dial.title')}
      onCancel={onClose}
      onOk={submit}
      okText={t('customer.dial.ok')}
      okButtonProps={{ loading: saving }}
      destroyOnHidden
    >
      <div style={{ marginBottom: 12, color: '#888' }}>
        {t('customer.dial.tip')}
      </div>
      <Spin spinning={loading}>
        <Select
          showSearch
          allowClear
          style={{ width: '100%', marginBottom: 12 }}
          placeholder={t('customer.dial.contactPlaceholder')}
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
        placeholder={t('customer.dial.customPlaceholder')}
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
