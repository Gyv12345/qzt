import { dateTimeRender } from '../../../utils/datetime'
import { useRef, useState } from 'react'
import { App, Button, Col, Form, Popconfirm, Space, Tag, TreeSelect } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormDigit,
  ProFormRadio,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import UserSelect from '../../../components/UserSelect'
import {
  createDepartment,
  deleteDepartment,
  getDepartmentTree,
  updateDepartment,
} from '../../../services/hrm'
import type { HrmDepartment, HrmDepartmentPayload } from '../../../types/hrm'
import { useUserStore } from '../../../stores/users'

interface DepartmentFormValues {
  parent_id?: number
  name: string
  code: string
  leader_id?: number
  sort?: number
  status: number
}

interface DeptTreeNode {
  title: string
  value: number
  children?: DeptTreeNode[]
}

const toTreeData = (list: HrmDepartment[]): DeptTreeNode[] =>
  list.map((d) => ({
    title: d.name,
    value: d.id,
    children: d.children?.length ? toTreeData(d.children) : undefined,
  }))

export default function DepartmentPage() {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<DepartmentFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HrmDepartment | null>(null)
  const [treeData, setTreeData] = useState<DeptTreeNode[]>([])
  const nickname = useUserStore((s) => s.nickname)

  const openCreate = (parent?: HrmDepartment) => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ parent_id: parent?.id, sort: 0, status: 1 })
    setModalOpen(true)
  }

  const openEdit = (record: HrmDepartment) => {
    setEditing(record)
    form.setFieldsValue({
      parent_id: record.parent_id === 0 ? undefined : record.parent_id,
      name: record.name,
      code: record.code,
      leader_id: record.leader_id ?? undefined,
      sort: record.sort,
      status: record.status,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: DepartmentFormValues) => {
    const payload: HrmDepartmentPayload = {
      parent_id: values.parent_id ?? 0,
      name: values.name,
      code: values.code,
      leader_id: values.leader_id,
      sort: values.sort ?? 0,
      status: values.status,
    }
    if (editing) {
      await updateDepartment(editing.id, payload)
      message.success(t('department.updated'))
    } else {
      await createDepartment(payload)
      message.success(t('department.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: HrmDepartment) => {
    await deleteDepartment(record.id)
    message.success(t('department.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<HrmDepartment>[] = [
    { title: t('department.name'), dataIndex: 'name', width: 220 },
    { title: t('department.code'), dataIndex: 'code', width: 140 },
    {
      title: t('department.leader'),
      dataIndex: 'leader_id',
      width: 120,
      render: (_, r) => (r.leader_id ? nickname(r.leader_id) : '-'),
    },
    { title: t('department.sort'), dataIndex: 'sort', width: 70 },
    {
      title: t('department.status'),
      dataIndex: 'status',
      width: 80,
      render: (_, r) => (r.status === 1 ? <Tag color="green">{t('department.enabled')}</Tag> : <Tag>{t('department.disabled')}</Tag>),
    },
    { title: t('department.createdAt'), dataIndex: 'created_at', valueType: 'dateTime', render: dateTimeRender, width: 170 },
    {
      title: t('department.actions'),
      valueType: 'option',
      width: 190,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <Auth perm="hrm:department:add">
            <Button type="link" size="small" onClick={() => openCreate(record)}>
              {t('department.addChild')}
            </Button>
          </Auth>
          <Auth perm="hrm:department:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('department.edit')}
            </Button>
          </Auth>
          <Auth perm="hrm:department:delete">
            <Popconfirm
              title={t('department.deleteConfirm')}
              description={t('department.deleteWarn')}
              okText={t('department.delete')}
              okButtonProps={{ danger: true }}
              cancelText={t('department.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger>
                {t('department.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<HrmDepartment>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        search={false}
        pagination={false}
        expandable={{ defaultExpandAllRows: true }}
        request={async () => {
          const tree = await getDepartmentTree()
          setTreeData(toTreeData(tree))
          return { data: tree, success: true }
        }}
        toolBarRender={() => [
          <Auth perm="hrm:department:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
              {t('department.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('department.title')}
      />
      <ModalForm<DepartmentFormValues>
        title={editing ? t('department.editTitle') : t('department.add')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <Col span={24}>
          <ProForm.Item name="parent_id" label={t('department.parent')}>
            <TreeSelect
              treeData={treeData}
              treeDefaultExpandAll
              allowClear
              placeholder={t('department.parentPlaceholder')}
            />
          </ProForm.Item>
        </Col>
        <ProFormText
          name="name"
          label={t('department.name')}
          rules={[{ required: true, message: t('department.nameRequired') }]}
          placeholder={t('department.namePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="code"
          label={t('department.code')}
          rules={[{ required: true, message: t('department.codeRequired') }]}
          placeholder={t('department.codePlaceholder')}
          colProps={{ span: 12 }}
        />
        <Col span={12}>
          <ProForm.Item name="leader_id" label={t('department.leader')}>
            <UserSelect placeholder={t('department.leaderPlaceholder')} />
          </ProForm.Item>
        </Col>
        <ProFormDigit
          name="sort"
          label={t('department.sort')}
          min={0}
          fieldProps={{ precision: 0 }}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group
          name="status"
          label={t('department.status')}
          rules={[{ required: true, message: t('department.statusRequired') }]}
          options={[
            { label: t('department.enabled'), value: 1 },
            { label: t('department.disabled'), value: 0 },
          ]}
          colProps={{ span: 12 }}
        />
      </ModalForm>
    </>
  )
}
