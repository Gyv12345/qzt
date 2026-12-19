import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Form, Modal, Popconfirm, Space } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormRadio,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import {
  createNotice,
  deleteNotice,
  listNotices,
  publishNotice,
  updateNotice,
  withdrawNotice,
} from '../../../services/oa'
import type { OaNotice } from '../../../types/oa'
import { pageIndexColumn } from '../../../components/IndexTag'
import { formatDateTime } from '../../../utils/datetime'

interface NoticeFormValues {
  title: string
  type: number
  content?: string
}

export default function NoticePage() {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<NoticeFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<OaNotice | null>(null)
  const [previewing, setPreviewing] = useState<OaNotice | null>(null)

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ type: 1 })
    setModalOpen(true)
  }

  const openEdit = (record: OaNotice) => {
    setEditing(record)
    form.setFieldsValue({
      title: record.title,
      type: record.type,
      content: record.content,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: NoticeFormValues) => {
    const payload = {
      title: values.title,
      type: values.type,
      content: values.content || undefined,
    }
    if (editing) {
      await updateNotice(editing.id, payload)
      message.success(t('notice.updated'))
    } else {
      await createNotice(payload)
      message.success(t('notice.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handlePublish = async (record: OaNotice) => {
    await publishNotice(record.id)
    message.success(t('notice.published'))
    actionRef.current?.reload()
  }

  const handleWithdraw = async (record: OaNotice) => {
    await withdrawNotice(record.id)
    message.success(t('notice.withdrawn'))
    actionRef.current?.reload()
  }

  const handleDelete = async (record: OaNotice) => {
    await deleteNotice(record.id)
    message.success(t('notice.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<OaNotice>[] = [
    pageIndexColumn(actionRef),
    { title: t('common.title'), dataIndex: 'title', width: 240, ellipsis: true },
    {
      title: t('common.type'),
      dataIndex: 'type',
      width: 100,
      valueType: 'select',
      valueEnum: {
        1: { text: t('notice.type.notice') },
        2: { text: t('notice.type.announcement') },
      },
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      width: 90,
      search: false,
      valueEnum: {
        0: { text: t('notice.status.draft'), status: 'Default' },
        1: { text: t('notice.status.published'), status: 'Success' },
      },
    },
    {
      title: t('notice.colPublishTime'),
      dataIndex: 'publish_time',
      valueType: 'dateTime',
      width: 170,
      search: false,
      render: (_, record) => formatDateTime(record.publish_time),
    },
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 240,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => setPreviewing(record)}>
            {t('notice.preview')}
          </Button>
          <Auth perm="oa:notice:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          {record.status === 0 && (
            <Auth perm="oa:notice:publish">
              <Popconfirm
                title={t('notice.publishConfirm')}
                okText={t('notice.publish')}
                cancelText={t('common.cancel')}
                onConfirm={() => handlePublish(record)}
              >
                <Button type="link" size="small">
                  {t('notice.publish')}
                </Button>
              </Popconfirm>
            </Auth>
          )}
          {record.status === 1 && (
            <Auth perm="oa:notice:publish">
              <Popconfirm
                title={t('notice.withdrawConfirm')}
                okText={t('notice.withdraw')}
                cancelText={t('common.cancel')}
                onConfirm={() => handleWithdraw(record)}
              >
                <Button type="link" size="small">
                  {t('notice.withdraw')}
                </Button>
              </Popconfirm>
            </Auth>
          )}
          <Auth perm="oa:notice:delete">
            <Popconfirm
              title={t('notice.deleteConfirm')}
              okText={t('common.delete')}
              okButtonProps={{ danger: true }}
              cancelText={t('common.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger>
                {t('common.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<OaNotice>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listNotices({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="oa:notice:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('notice.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('notice.listTitle')}
      />
      <ModalForm<NoticeFormValues>
        title={editing ? t('notice.editTitle') : t('notice.addTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <ProFormText
          name="title"
          label={t('common.title')}
          rules={[{ required: true, message: t('notice.titleRequired') }]}
          placeholder={t('notice.titlePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group
          name="type"
          label={t('common.type')}
          rules={[{ required: true, message: t('notice.typeRequired') }]}
          options={[
            { label: t('notice.type.notice'), value: 1 },
            { label: t('notice.type.announcement'), value: 2 },
          ]}
          colProps={{ span: 12 }}
        />
        <ProFormTextArea
          name="content"
          label={t('notice.content')}
          placeholder={t('notice.contentPlaceholder')}
          fieldProps={{ rows: 6 }}
          colProps={{ span: 24 }}
        />
      </ModalForm>
      <Modal
        title={t('notice.previewTitle')}
        open={!!previewing}
        onCancel={() => setPreviewing(null)}
        footer={null}
        width={640}
        destroyOnHidden
      >
        {previewing && (
          <>
            <h3>{previewing.title}</h3>
            <div style={{ whiteSpace: 'pre-wrap' }}>{previewing.content}</div>
          </>
        )}
      </Modal>
    </>
  )
}
