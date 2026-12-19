import { useEffect, useState, useCallback } from 'react'
import { App, Button, Descriptions, Drawer, Form, Input, Modal, Select, Spin, Tag, Timeline } from 'antd'
import { useTranslation } from 'react-i18next'
import { getTicket, changeTicketStatus } from '../../../services/crm'
import { TICKET_STATUS, TICKET_PRIORITY, type TicketDetail } from '../../../types/crm'

interface DetailDrawerProps {
  open: boolean
  ticketId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export default function TicketDetailDrawer({ open, ticketId, onOpenChange, onSuccess }: DetailDrawerProps) {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const [detail, setDetail] = useState<TicketDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [statusModal, setStatusModal] = useState(false)
  const [statusForm] = Form.useForm<{ status: number; solution?: string; comment?: string }>()

  const load = useCallback(() => {
    if (!ticketId) return
    setLoading(true)
    getTicket(ticketId).then(setDetail).finally(() => setLoading(false))
  }, [ticketId])

  useEffect(() => { if (open && ticketId) load() }, [open, ticketId, load])

  const openStatusModal = () => {
    statusForm.resetFields()
    statusForm.setFieldsValue({ status: detail?.ticket.status })
    setStatusModal(true)
  }

  const handleStatusChange = async () => {
    if (!ticketId) return
    const values = await statusForm.validateFields()
    await changeTicketStatus(ticketId, values.status, values.solution, values.comment)
    message.success(t('ticket.statusUpdated'))
    setStatusModal(false)
    load()
    onSuccess()
  }

  const ticket = detail?.ticket
  const statusInfo = ticket ? TICKET_STATUS[ticket.status] || TICKET_STATUS[1] : TICKET_STATUS[1]

  return (
    <Drawer title={t('ticket.detailTitle')} open={open} onClose={() => onOpenChange(false)} width={680} destroyOnHidden>
      {loading ? (
        <div style={{ textAlign: 'center', paddingTop: 80 }}><Spin size="large" /></div>
      ) : detail && ticket ? (
        <>
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label={t('ticket.no')}>{ticket.ticket_no}</Descriptions.Item>
            <Descriptions.Item label={t('shared.status')}><Tag color={statusInfo.color}>{statusInfo.text}</Tag></Descriptions.Item>
            <Descriptions.Item label={t('shared.title')} span={2}>{ticket.title}</Descriptions.Item>
            <Descriptions.Item label={t('shared.customer')}>{ticket.customer_name || '-'}</Descriptions.Item>
            <Descriptions.Item label={t('shared.contact')}>{ticket.contact_name || '-'}</Descriptions.Item>
            <Descriptions.Item label={t('shared.phone')}>{ticket.contact_phone || '-'}</Descriptions.Item>
            <Descriptions.Item label={t('shared.priority')}><Tag color={(TICKET_PRIORITY[ticket.priority] || TICKET_PRIORITY[2]).color}>{t((TICKET_PRIORITY[ticket.priority] || TICKET_PRIORITY[2]).textKey, { defaultValue: (TICKET_PRIORITY[ticket.priority] || TICKET_PRIORITY[2]).text })}</Tag></Descriptions.Item>
            <Descriptions.Item label={t('ticket.type')}>{ticket.category || '-'}</Descriptions.Item>
            <Descriptions.Item label={t('shared.createdAt')}>{ticket.created_at}</Descriptions.Item>
            {ticket.description && <Descriptions.Item label={t('ticket.desc')} span={2}>{ticket.description}</Descriptions.Item>}
            {ticket.solution && <Descriptions.Item label={t('ticket.solution')} span={2}>{ticket.solution}</Descriptions.Item>}
          </Descriptions>

          <div style={{ margin: '16px 0 8px' }}>
            <Button type="primary" onClick={openStatusModal}>{t('ticket.changeStatus')}</Button>
          </div>

          <h3>{t('ticket.logs')}</h3>
          <Timeline
            items={(detail.logs || []).map((log) => ({
              children: (
                <div>
                  <div style={{ fontWeight: 500 }}>{log.content}</div>
                  <div style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>
                    {TICKET_STATUS[log.old_status] ? t(TICKET_STATUS[log.old_status].textKey, { defaultValue: TICKET_STATUS[log.old_status].text }) : '-'} → {TICKET_STATUS[log.new_status] ? t(TICKET_STATUS[log.new_status].textKey, { defaultValue: TICKET_STATUS[log.new_status].text }) : '-'} · {log.created_at}
                  </div>
                </div>
              ),
            }))}
          />
        </>
      ) : (
        <div style={{ textAlign: 'center', paddingTop: 80, color: 'var(--ant-color-text-tertiary)' }}>{t('ticket.noData')}</div>
      )}

      <Modal title={t('ticket.changeStatusTitle')} open={statusModal} onOk={handleStatusChange} onCancel={() => setStatusModal(false)} destroyOnHidden>
        <Form form={statusForm} layout="vertical">
          <Form.Item name="status" label={t('ticket.targetStatus')} rules={[{ required: true }]}>
            <Select options={Object.entries(TICKET_STATUS).map(([k, v]) => ({ label: t(v.textKey, { defaultValue: v.text }), value: Number(k) }))} />
          </Form.Item>
          <Form.Item name="solution" label={t('ticket.solutionLabel')}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="comment" label={t('ticket.comment')}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </Drawer>
  )
}
