import { useRef, useState } from 'react'
import { App, Button, Drawer, Modal, Popconfirm, Space, Tag } from 'antd'
import { PlusOutlined, SettingOutlined } from '@ant-design/icons'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { deleteFormTemplate, listFormTemplates, toggleFormTemplate } from '../../../services/oa'
import type { OaFormTemplate } from '../../../types/oa'
import FormTemplateEditModal from './Designer'
import ApprovalFlowSetup from '../../../components/ApprovalFlowSetup'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function FormTemplatePage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [flowTpl, setFlowTpl] = useState<OaFormTemplate | null>(null)

  const handleDelete = async (id: number) => {
    await deleteFormTemplate(id)
    message.success(t('formTemplate.deleted'))
    actionRef.current?.reload()
  }

  const handleToggle = async (id: number) => {
    await toggleFormTemplate(id)
    message.success(t('formTemplate.toggled'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaFormTemplate>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('formTemplate.key'), dataIndex: 'form_key', width: 150, search: false },
    { title: t('formTemplate.name'), dataIndex: 'name', width: 180 },
    {
      title: t('formTemplate.category'),
      dataIndex: 'category',
      width: 120,
      valueType: 'select',
      valueEnum: {
        'business': { text: t('formTemplate.categoryBusiness') },
        'non-business': { text: t('formTemplate.categoryNonBusiness') },
      },
      render: (_, r) => (
        <Tag color={r.category === 'business' ? 'blue' : 'orange'}>
          {r.category === 'business' ? t('formTemplate.categoryBusiness') : t('formTemplate.categoryNonBusiness')}
        </Tag>
      ),
    },
    { title: t('formTemplate.description'), dataIndex: 'description', width: 250, ellipsis: true, search: false },
    {
      title: t('formTemplate.status'),
      dataIndex: 'status',
      width: 80,
      valueType: 'select',
      valueEnum: {
        0: { text: t('formTemplate.disabled') },
        1: { text: t('formTemplate.enabled') },
      },
      render: (_, r) => <Tag color={r.status === 1 ? 'success' : 'default'}>{r.status === 1 ? t('formTemplate.enabled') : t('formTemplate.disabled')}</Tag>,
    },
    {
      title: t('formTemplate.actions'),
      valueType: 'option',
      width: 250,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="oa:form:edit">
            <Button type="link" size="small" onClick={() => { setEditingId(record.id); setEditOpen(true) }}>{t('formTemplate.design')}</Button>
          </Auth>
          <Auth perm="approval:flow:design">
            <Button type="link" size="small" icon={<SettingOutlined />} onClick={() => setFlowTpl(record)}>{t('formTemplate.approvalFlow')}</Button>
          </Auth>
          <Auth perm="oa:form:edit">
            <Button type="link" size="small" onClick={() => handleToggle(record.id)}>
              {record.status === 1 ? t('formTemplate.disabled') : t('formTemplate.enabled')}
            </Button>
          </Auth>
          <Auth perm="oa:form:delete">
            <Popconfirm title={t('formTemplate.deleteConfirm')} okText={t('formTemplate.delete')} okButtonProps={{ danger: true }} cancelText={t('formTemplate.cancel')} onConfirm={() => handleDelete(record.id)}>
              <Button type="link" size="small" danger>{t('formTemplate.delete')}</Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<OaFormTemplate>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const { current, pageSize, ...rest } = params
          const data = await listFormTemplates({ page: current || 1, page_size: pageSize || 10, ...rest })
          return { data: data.list, total: data.total, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="oa:form:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingId(null); setEditOpen(true) }}>{t('formTemplate.add')}</Button>
          </Auth>,
        ]}
        headerTitle={t('formTemplate.title')}
      />
      <Drawer
        title={editingId ? t('formTemplate.titleEdit') : t('formTemplate.titleAdd')}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        width="100%"
        styles={{ body: { padding: 0, overflow: 'auto' } }}
        destroyOnHidden
      >
        <FormTemplateEditModal
          open={editOpen}
          editingId={editingId}
          onClose={() => setEditOpen(false)}
          onSuccess={() => {
            setEditOpen(false)
            actionRef.current?.reload()
          }}
        />
      </Drawer>
      {/* 每个表单模板一条独立审批流(OA_CUSTOM + form_key) */}
      <Modal
        title={flowTpl ? t('formTemplate.flowConfigName', { name: flowTpl.name }) : t('formTemplate.flowConfig')}
        open={flowTpl !== null}
        onCancel={() => setFlowTpl(null)}
        footer={null}
        destroyOnHidden
      >
        {flowTpl && (
          <ApprovalFlowSetup formType="OA_CUSTOM" formKey={flowTpl.form_key} label={flowTpl.name} />
        )}
      </Modal>
    </>
  )
}
