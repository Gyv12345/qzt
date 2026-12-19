import { dateTimeRender } from '../../../utils/datetime'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Card, Col, Modal, Popconfirm, Row, Space, Tag } from 'antd'
import { PlusOutlined, FormOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { APPROVAL_STATUS_MAP, canResubmitApproval} from '../../../types/oa'
import { deleteFormData, listEnabledForms, listFormData, submitFormDataApproval } from '../../../services/oa'
import type { OaFormData, OaFormTemplate } from '../../../types/oa'
import DynamicFormFillModal from './FillModal'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function FormDataPage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [fillOpen, setFillOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState<OaFormTemplate | null>(null)
  const [templates, setTemplates] = useState<OaFormTemplate[]>([])

  // 下拉 valueEnum 稳定引用(内联对象每次渲染重建会干扰搜索表单交互)
  const templateKeyEnum = useMemo(
    () => Object.fromEntries(templates.map((t) => [t.form_key, { text: t.name }])),
    [templates],
  )
  const approvalStatusEnum = useMemo(
    () => ({
      NONE: { text: t('approval.NONE') },
      APPROVING: { text: t('approval.APPROVING') },
      APPROVED: { text: t('approval.APPROVED') },
      UNAPPROVED: { text: t('approval.UNAPPROVED') },
      REVOKED: { text: t('approval.REVOKED') },
    }),
    [],
  )
  const [chooseOpen, setChooseOpen] = useState(false)

  useEffect(() => {
    listEnabledForms().then((res) => setTemplates(res.list || []))
  }, [])

  const handleSubmitApproval = async (record: OaFormData) => {
    await submitFormDataApproval(record.id)
    message.success(t('common.submitted'))
    actionRef.current?.reload()
  }

  const handleDelete = async (id: number) => {
    await deleteFormData(id)
    message.success(t('common.deleted'))
    actionRef.current?.reload()
  }

  const handleAddClick = () => {
    if (templates.length === 0) {
      message.warning(t('formData.noTemplate'))
      return
    }
    if (templates.length === 1) {
      setSelectedTemplate(templates[0])
      setEditingId(null)
      setFillOpen(true)
    } else {
      setChooseOpen(true)
    }
  }

  const columns: ProColumns<OaFormData>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('common.orderNo'), dataIndex: 'data_no', width: 160, search: false },
    { title: t('formData.colTemplate'), dataIndex: 'template_name', width: 140 },
    {
      title: t('formData.colKey'),
      dataIndex: 'template_key',
      width: 120,
      valueType: 'select',
      valueEnum: templateKeyEnum,
      hideInTable: true,
    },
    {
      title: t('common.approvalStatus'),
      dataIndex: 'approval_status',
      width: 100,
      valueType: 'select',
      valueEnum: approvalStatusEnum,
      render: (_, r) => {
        const s = APPROVAL_STATUS_MAP[r.approval_status] ?? APPROVAL_STATUS_MAP.NONE
        return <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag>
      },
    },
    { title: t('common.submitTime'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170, search: false },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 200,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {canResubmitApproval(record.approval_status) && (
            <Popconfirm title={t('common.submitConfirm')} okText={t('common.submit')} cancelText={t('common.cancel')} onConfirm={() => handleSubmitApproval(record)}>
              <Button type="link" size="small">{t('common.submitApproval')}</Button>
            </Popconfirm>
          )}
          {canResubmitApproval(record.approval_status) && (
            <Auth perm="oa:formdata:edit">
              <Button type="link" size="small" onClick={() => {
                const tpl = templates.find((t) => t.id === record.template_id)
                if (tpl) {
                  setSelectedTemplate(tpl)
                  setEditingId(record.id)
                  setFillOpen(true)
                } else {
                  message.warning(t('formData.templateMissing'))
                }
              }}>{t('common.edit')}</Button>
            </Auth>
          )}
          {record.approval_status === 'NONE' && (
            <Auth perm="oa:formdata:delete">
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
      <ProTable<OaFormData>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listFormData({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="oa:formdata:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAddClick}>{t('formData.fill')}</Button>
          </Auth>,
        ]}
        headerTitle={t('formData.listTitle')}
      />

      {/* 选择表单模板 */}
      <Modal
        title={t('formData.chooseTitle')}
        open={chooseOpen}
        onCancel={() => setChooseOpen(false)}
        footer={null}
        width={640}
      >
        <Row gutter={[16, 16]}>
          {templates.map((t) => (
            <Col key={t.id} span={8}>
              <Card
                hoverable
                size="small"
                onClick={() => {
                  setSelectedTemplate(t)
                  setEditingId(null)
                  setChooseOpen(false)
                  setFillOpen(true)
                }}
              >
                <Space direction="vertical" style={{ width: '100%', textAlign: 'center' }}>
                  <FormOutlined style={{ fontSize: 24, color: '#1677ff' }} />
                  <span style={{ fontWeight: 500 }}>{t.name}</span>
                  {t.description && <span style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>{t.description}</span>}
                </Space>
              </Card>
            </Col>
          ))}
        </Row>
      </Modal>

      {/* 填写表单 */}
      {selectedTemplate && (
        <DynamicFormFillModal
          open={fillOpen}
          editingId={editingId}
          template={selectedTemplate}
          onOpenChange={(v) => {
            setFillOpen(v)
            if (!v) setSelectedTemplate(null)
          }}
          onSuccess={() => actionRef.current?.reload()}
        />
      )}
    </>
  )
}
