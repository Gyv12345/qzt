import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Drawer, Form, Segmented, Space } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormSelect,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import {
  createApprovalFlow,
  listApprovalFlows,
  setApprovalFlowEnable,
} from '../../../services/approval'
import type { ApprovalFlow } from '../../../types/approval'
import Designer from './Designer'
import DingFlow from './DingFlow'
import { pageIndexColumn } from '../../../components/IndexTag'

interface FlowFormValues {
  name: string
  form_type: string
  number?: string
}

const FORM_TYPE_OPTIONS = [
  { labelKey: 'flow.list.optContract', value: 'CONTRACT' },
  { labelKey: 'flow.list.optQuotation', value: 'QUOTATION' },
  { labelKey: 'flow.list.optOrder', value: 'ORDER' },
  { labelKey: 'flow.list.optInvoice', value: 'INVOICE' },
]

export default function ApprovalFlowPage() {
  const { t } = useTranslation('approval')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<FlowFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [designId, setDesignId] = useState<number | null>(null)
  // 设计器双模:ding=钉钉式卡片流(默认)/ canvas=React Flow 自由画布
  const [designMode, setDesignMode] = useState<'ding' | 'canvas'>('ding')

  const openCreate = () => {
    form.resetFields()
    form.setFieldsValue({ form_type: 'CONTRACT' })
    setModalOpen(true)
  }

  const openDesign = (record: ApprovalFlow) => {
    setDesignId(record.id)
  }

  const handleSubmit = async (values: FlowFormValues) => {
    const payload = {
      name: values.name,
      form_type: values.form_type,
      number: values.number || undefined,
      enable: 1,
    }
    await createApprovalFlow(payload)
    message.success(t('flow.list.created'))
    actionRef.current?.reload()
    return true
  }

  const handleToggleEnable = async (record: ApprovalFlow) => {
    const next = record.enable === 1 ? 0 : 1
    await setApprovalFlowEnable(record.id, next)
    message.success(next === 1 ? t('flow.list.enabled') : t('flow.list.disabled'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<ApprovalFlow>[] = [
    pageIndexColumn(actionRef),
    { title: t('flow.list.colName'), dataIndex: 'name', width: 200, search: false },
    {
      title: t('flow.list.colFormType'),
      dataIndex: 'form_type',
      width: 120,
      search: false,
      valueEnum: {
        CONTRACT: { text: t('shared.formType.contract') },
        QUOTATION: { text: t('shared.formType.quotation') },
        ORDER: { text: t('shared.formType.order') },
        INVOICE: { text: t('shared.formType.invoice') },
      },
    },
    {
      title: t('flow.list.colEnable'),
      dataIndex: 'enable',
      width: 80,
      search: false,
      valueEnum: {
        1: { text: t('flow.list.enableOn'), status: 'Success' },
        0: { text: t('flow.list.enableOff'), status: 'Default' },
      },
    },
    {
      title: t('flow.list.colCreatedAt'),
      dataIndex: 'created_at',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
    {
      title: t('shared.columns.actions'),
      valueType: 'option',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="approval:flow:enable">
            <Button type="link" size="small" onClick={() => handleToggleEnable(record)}>
              {record.enable === 1 ? t('flow.list.enableOff') : t('flow.list.enableOn')}
            </Button>
          </Auth>
          <Auth perm="approval:flow:design">
            <Button type="link" size="small" onClick={() => openDesign(record)}>
              {t('shared.actions.design')}
            </Button>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<ApprovalFlow>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listApprovalFlows({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="approval:flow:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('flow.list.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('flow.list.title')}
      />
      <ModalForm<FlowFormValues>
        title={t('flow.list.addTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <ProFormText
          name="name"
          label={t('flow.list.colName')}
          rules={[{ required: true, message: t('flow.list.nameRequired') }]}
          placeholder={t('flow.list.namePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormSelect
          name="form_type"
          label={t('flow.list.colFormType')}
          rules={[{ required: true, message: t('flow.list.formTypeRequired') }]}
          options={FORM_TYPE_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="number"
          label={t('flow.list.colNumber')}
          placeholder={t('flow.list.numberPlaceholder')}
          colProps={{ span: 12 }}
        />
      </ModalForm>
      <Drawer
        title={null}
        open={designId !== null}
        onClose={() => {
          setDesignId(null)
          actionRef.current?.reload()
        }}
        width="90%"
        styles={{ body: { padding: 0, height: '100%' } }}
        destroyOnHidden
      >
        {designId !== null && (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                flex: 'none',
                display: 'flex',
                justifyContent: 'center',
                padding: '8px 16px',
                borderBottom: '1px solid #f0f0f0',
                background: 'var(--ant-color-bg-container)',
              }}
            >
              <Segmented
                options={[
                  { label: t('flow.list.modeDing'), value: 'ding' },
                  { label: t('flow.list.modeCanvas'), value: 'canvas' },
                ]}
                value={designMode}
                onChange={(v) => setDesignMode(v as 'ding' | 'canvas')}
              />
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              {designMode === 'ding' ? (
                <DingFlow
                  flowId={designId}
                  onClose={() => {
                    setDesignId(null)
                    actionRef.current?.reload()
                  }}
                />
              ) : (
                <Designer
                  flowId={designId}
                  onClose={() => {
                    setDesignId(null)
                    actionRef.current?.reload()
                  }}
                />
              )}
            </div>
          </div>
        )}
      </Drawer>
    </>
  )
}
