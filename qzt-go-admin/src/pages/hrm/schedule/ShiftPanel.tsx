import { useRef, useState } from 'react'
import { App, Button, Space } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormDigit,
  ProFormRadio,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { Form } from 'antd'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import {
  createShift,
  deleteShift,
  listShifts,
  updateShift,
} from '../../../services/hrm'
import type { HrmShift } from '../../../types/hrm'
import { pageIndexColumn } from '../../../components/IndexTag'

interface ShiftFormValues {
  name: string
  start_time: string
  end_time: string
  flex_minutes?: number
  cross_day?: number
}

/** 班次设置 Tab */
export default function ShiftPanel() {
  const { t } = useTranslation('hrm')
  const { message, modal } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [formRef] = Form.useForm<ShiftFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HrmShift | null>(null)

  const openCreate = () => {
    setEditing(null)
    formRef.resetFields()
    setModalOpen(true)
  }

  const openEdit = (r: HrmShift) => {
    setEditing(r)
    formRef.setFieldsValue({
      name: r.name,
      start_time: r.start_time,
      end_time: r.end_time,
      flex_minutes: r.flex_minutes,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: ShiftFormValues) => {
    const payload = {
      name: values.name,
      start_time: values.start_time,
      end_time: values.end_time,
      flex_minutes: values.flex_minutes ?? 0,
      cross_day: values.cross_day ?? 0,
      status: 1,
    }
    if (editing) {
      await updateShift(editing.id, payload)
      message.success(t('schedule.shiftUpdated'))
    } else {
      await createShift(payload)
      message.success(t('schedule.shiftCreated'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = (r: HrmShift) => {
    modal.confirm({
      title: t('schedule.deleteShiftTitle'),
      content: t('schedule.deleteShiftConfirm'),
      onOk: async () => {
        await deleteShift(r.id)
        message.success(t('schedule.deleted'))
        actionRef.current?.reload()
      },
    })
  }

  const columns: ProColumns<HrmShift>[] = [
    pageIndexColumn(actionRef),
    { title: t('schedule.name'), dataIndex: 'name', width: 140, search: false },
    { title: t('schedule.startTime'), dataIndex: 'start_time', width: 110, search: false },
    { title: t('schedule.endTime'), dataIndex: 'end_time', width: 110, search: false },
    { title: t('schedule.flexMinutes'), dataIndex: 'flex_minutes', width: 100, search: false },
    { title: t('schedule.crossDay'), dataIndex: 'cross_day', width: 70, search: false, render: (v) => (v ? t('schedule.yes') : t('schedule.no')) },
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
      <ProTable<HrmShift>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        search={false}
        request={async ({ current, pageSize }) => {
          const res = await listShifts({ page: current, page_size: pageSize })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10 }}
        toolBarRender={() => [
          <Auth perm="hrm:schedule:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('schedule.addShift')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('schedule.shifts')}
      />
      <ModalForm<ShiftFormValues>
        form={formRef}
        title={editing ? t('schedule.editShift') : t('schedule.addShift')}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onFinish={handleSubmit}
        modalProps={{ destroyOnHidden: true }}
        width={480}
      >
        <ProFormText
          name="name"
          label={t('schedule.shiftName')}
          rules={[{ required: true, message: t('schedule.shiftNameRequired') }]}
        />
        <ProFormText
          name="start_time"
          label={t('schedule.startTimeFmt')}
          rules={[{ required: true, message: t('schedule.startTimeExample') }]}
          placeholder="09:00:00"
        />
        <ProFormText
          name="end_time"
          label={t('schedule.endTimeFmt')}
          rules={[{ required: true, message: t('schedule.endTimeExample') }]}
          placeholder="18:00:00"
        />
        <ProFormDigit name="flex_minutes" label={t('schedule.flexMinutesField')} min={0} fieldProps={{ precision: 0 }} />
        <ProFormRadio.Group
          name="cross_day"
          label={t('schedule.crossDayShift')}
          options={[
            { label: t('schedule.no'), value: 0 },
            { label: t('schedule.yes'), value: 1 },
          ]}
          initialValue={0}
        />
      </ModalForm>
    </>
  )
}
