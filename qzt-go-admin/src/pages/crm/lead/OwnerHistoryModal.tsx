import { useEffect, useState } from 'react'
import { ModalForm } from '@ant-design/pro-components'
import { Space, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import { getLeadOwnerHistory } from '../../../services/lead'
import { useUserStore } from '../../../stores/users'
import type { CrmLead, CrmLeadOwnerHistory } from '../../../types/lead'

interface OwnerHistoryModalProps {
  /** 目标线索(非空即打开),关闭时置 null */
  target: CrmLead | null
  onClose: () => void
}

/** 线索归属历史弹窗:领取/释放/转移/回收流水 */
export default function OwnerHistoryModal({ target, onClose }: OwnerHistoryModalProps) {
  const { t } = useTranslation('crmLead')
  const nickname = useUserStore((s) => s.nickname)
  const [history, setHistory] = useState<CrmLeadOwnerHistory[]>([])
  // 动作文案(组件内构造,接入 i18n)
  const ACTION_TEXT: Record<string, string> = {
    TAKE: t('lead.ownerHistory.take'),
    RELEASE: t('lead.ownerHistory.release'),
    TRANSFER: t('lead.ownerHistory.transfer'),
    RECYCLE: t('lead.ownerHistory.recycle'),
  }

  // 打开时拉取归属历史
  useEffect(() => {
    if (!target) return
    getLeadOwnerHistory(target.id)
      .then((list) => setHistory(list))
      .catch(() => setHistory([]))
  }, [target])

  return (
    <ModalForm
      title={target ? t('lead.ownerHistory.titleWithName', { name: target.name }) : t('lead.ownerHistory.title')}
      open={!!target}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      onFinish={async () => true}
      width={560}
      submitter={false}
    >
      {history.length === 0 ? (
        <div style={{ color: 'var(--ant-color-text-tertiary)', textAlign: 'center', padding: 24 }}>{t('lead.ownerHistory.empty')}</div>
      ) : (
        <div>
          {history.map((h) => (
            <div key={h.id} style={{ padding: '6px 0', borderBottom: '1px solid #f0f0f0' }}>
              <Space>
                <Tag color="blue">{ACTION_TEXT[h.action] || h.action}</Tag>
                <span>{h.owner_id !== null ? nickname(h.owner_id) : t('shared.pool')}</span>
                <span style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>{h.created_at}</span>
              </Space>
              {h.reason && <div style={{ color: 'var(--ant-color-text-secondary)', fontSize: 12, marginTop: 2 }}>{h.reason}</div>}
            </div>
          ))}
        </div>
      )}
    </ModalForm>
  )
}
