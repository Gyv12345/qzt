import { useRef, useState } from 'react'
import { App, Button, Form, Space, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormRadio,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import {
  createHoliday,
  deleteHoliday,
  listHolidays,
  updateHoliday,
} from '../../../services/hrm'
import type { HrmHoliday } from '../../../types/hrm'
import { pageIndexColumn } from '../../../components/IndexTag'

const TYPE_COLOR: Record<string, string> = { HOLIDAY: 'green', WORKDAY: 'orange' }

/** 节假日 Tab */
export default function HolidayPanel() {
  const { t } = useTranslation('hrm')
  const { message, modal } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [formRef] = Form.useForm<HolidayFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HrmHoliday | null>(null)
  // 类型文案随语言变化,组件内构造
  const TYPE_TEXT: Record<string, string> = { HOLIDAY: t('schedule.holidayType'), WORKDAY: t('schedule.makeupType') }

  interface HolidayFormValues {
    holiday_date: string
    name: string
    type: string
  }

  const openCreate = () => {
    setEditing(null)
    formRef.resetFields()
    setModalOpen(true)
  }

  const openEdit = (r: HrmHoliday) => {
    setEditing(r)
    formRef.setFieldsValue({ name: r.name, type: r.type })
    setModalOpen(true)
  }

  const handleSubmit = async (values: HolidayFormValues) => {
    if (editing) {
      await updateHoliday(editing.id, { name: values.name, type: values.type })
      message.success(t('schedule.updated'))
    } else {
      await createHoliday(values)
      message.success(t('schedule.holidayCreated'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = (r: HrmHoliday) => {
    modal.confirm({
      title: t('schedule.deleteHolidayTitle'),
      content: t('schedule.deleteHolidayConfirm'),
      onOk: async () => {
        await deleteHoliday(r.id)
        message.success(t('schedule.deleted'))
        actionRef.current?.reload()
      },
    })
  }

  const columns: ProColumns<HrmHoliday>[] = [
    pageIndexColumn(actionRef),
    { title: t('schedule.date'), dataIndex: 'holiday_date', width: 130, search: false },
    { title: t('schedule.name'), dataIndex: 'name', width: 160, search: false },
    {
      title: t('schedule.type'),
      dataIndex: 'type',
      width: 90,
      search: false,
      render: (_, r) => <Tag color={TYPE_COLOR[r.type]}>{TYPE_TEXT[r.type] ?? r.type}</Tag>,
    },
    {
      title: t('schedule.actions'),
      valueType: 'option',
      width: 120,
      render: (_, r) => (
        <Space>
          <Auth perm="hrm:schedule:edit">
            <Button type="link" size="small" onClick={() => openEdit(r)}>
              {t('schedule.edit')}
            </Button>
          </Auth>
          <Auth perm="hrm:schedule:delete">
            <Button type="link" size="small" danger onClick={() => handleDelete(r)}>
              {t('schedule.delete')}
            </Button>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<HrmHoliday>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        search={false}
        request={async ({ current, pageSize }) => {
          const res = await listHolidays({ page: current, page_size: pageSize })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10 }}
        toolBarRender={() => [
          <Auth perm="hrm:schedule:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('schedule.addHoliday')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('schedule.holidayTitle')}
      />
      <ModalForm<HolidayFormValues>
        form={formRef}
        title={editing ? t('schedule.editHoliday') : t('schedule.addHoliday')}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onFinish={handleSubmit}
        modalProps={{ destroyOnHidden: true }}
        width={440}
      >
        <ProFormText
          name="holiday_date"
          label={t('schedule.dateFmt')}
          rules={[{ required: true, message: t('schedule.dateExample') }]}
          placeholder="2026-10-01"
        />
        <ProFormText name="name" label={t('schedule.name')} rules={[{ required: true, message: t('schedule.nameExample') }]} />
        <ProFormRadio.Group
          name="type"
          label={t('schedule.type')}
          rules={[{ required: true }]}
          options={[
            { label: t('schedule.holidayType'), value: 'HOLIDAY' },
            { label: t('schedule.makeupWorkType'), value: 'WORKDAY' },
          ]}
          initialValue="HOLIDAY"
        />
      </ModalForm>
    </>
  )
}
