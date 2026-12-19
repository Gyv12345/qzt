import { useState } from 'react'
import { App, Input, Select } from 'antd'
import { useTranslation } from 'react-i18next'
import { ModalForm, ProForm } from '@ant-design/pro-components'
import { listEnabledLeadPools, releaseLead } from '../../../services/lead'
import type { CrmLead } from '../../../types/lead'

interface ReleaseModalProps {
  /** 目标线索(非空即打开),关闭时置 null */
  target: CrmLead | null
  onClose: () => void
  onSuccess: () => void
}

/** 释放线索到公海弹窗:选择线索池 + 释放原因 */
export default function ReleaseModal({ target, onClose, onSuccess }: ReleaseModalProps) {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const [poolOptions, setPoolOptions] = useState<{ label: string; value: number }[]>([])

  const loadPools = async () => {
    const pools = await listEnabledLeadPools()
    setPoolOptions(pools.map((p) => ({ label: p.name, value: p.id })))
  }

  return (
    <ModalForm<{ pool_id: number; reason?: string }>
      title={target ? t('lead.release.titleWithName', { name: target.name }) : t('lead.release.title')}
      open={!!target}
      onOpenChange={(open) => {
        if (!open) onClose()
        else loadPools()
      }}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={async (values) => {
        if (!target) return false
        await releaseLead(target.id, { pool_id: values.pool_id, reason: values.reason })
        message.success(t('lead.release.success'))
        onSuccess()
        return true
      }}
      width={420}
    >
      <ProForm.Item
        name="pool_id"
        label={t('lead.release.pool')}
        rules={[{ required: true, message: t('lead.release.poolRequired') }]}
      >
        <Select showSearch optionFilterProp="label" options={poolOptions} placeholder={t('lead.release.poolPlaceholder')} />
      </ProForm.Item>
      <ProForm.Item name="reason" label={t('lead.release.reason')}>
        <Input.TextArea rows={3} placeholder={t('lead.release.reasonOptional')} />
      </ProForm.Item>
    </ModalForm>
  )
}
