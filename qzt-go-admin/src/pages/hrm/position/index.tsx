import { useEffect, useRef, useState } from 'react'
import { App, Button, Col, Form, Popconfirm, Space, TreeSelect } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormDigit,
  ProFormRadio,
  ProFormText,
  ProFormTextArea,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import {
  createPosition,
  deletePosition,
  getDepartmentTree,
  listPositions,
  updatePosition,
} from '../../../services/hrm'
import type { HrmDepartment, HrmPosition, HrmPositionPayload } from '../../../types/hrm'
import { pageIndexColumn } from '../../../components/IndexTag'

interface PositionFormValues {
  department_id: number
  name: string
  code: string
  sort?: number
  status: number
  remark?: string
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

const flattenDepartments = (list: HrmDepartment[]): HrmDepartment[] =>
  list.flatMap((d) => [d, ...(d.children?.length ? flattenDepartments(d.children) : [])])

export default function PositionPage() {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<PositionFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HrmPosition | null>(null)
  const [treeData, setTreeData] = useState<DeptTreeNode[]>([])
  const [deptOptions, setDeptOptions] = useState<{ label: string; value: number }[]>([])
  const deptMapRef = useRef<Map<number, string>>(new Map())

  useEffect(() => {
    getDepartmentTree().then((tree) => {
      setTreeData(toTreeData(tree))
      const flat = flattenDepartments(tree)
      deptMapRef.current = new Map(flat.map((d) => [d.id, d.name]))
      setDeptOptions(flat.map((d) => ({ label: d.name, value: d.id })))
    })
  }, [])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ sort: 0, status: 1 })
    setModalOpen(true)
  }

  const openEdit = (record: HrmPosition) => {
    setEditing(record)
    form.setFieldsValue({
      department_id: record.department_id,
      name: record.name,
      code: record.code,
      sort: record.sort,
      status: record.status,
      remark: record.remark || undefined,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: PositionFormValues) => {
    const payload: HrmPositionPayload = {
      department_id: values.department_id,
      name: values.name,
      code: values.code,
      sort: values.sort ?? 0,
      status: values.status,
      remark: values.remark,
    }
    if (editing) {
      await updatePosition(editing.id, payload)
      message.success(t('position.updated'))
    } else {
      await createPosition(payload)
      message.success(t('position.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: HrmPosition) => {
    await deletePosition(record.id)
    message.success(t('position.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<HrmPosition>[] = [
    pageIndexColumn(actionRef),
    { title: t('position.name'), dataIndex: 'name', width: 160, search: false },
    { title: t('position.code'), dataIndex: 'code', width: 140, search: false },
    {
      title: t('position.belongDept'),
      dataIndex: 'department_id',
      width: 140,
      search: false,
      render: (_, r) => deptMapRef.current.get(r.department_id) ?? `#${r.department_id}`,
    },
    { title: t('position.sort'), dataIndex: 'sort', width: 70, search: false },
    {
      title: t('position.status'),
      dataIndex: 'status',
      width: 80,
      search: false,
      valueEnum: {
        1: { text: t('position.enabled'), status: 'Success' },
        0: { text: t('position.disabled'), status: 'Default' },
      },
    },
    {
      title: t('position.remark'),
      dataIndex: 'remark',
      width: 200,
      search: false,
      render: (_, r) => r.remark || '-',
    },
    {
      title: t('position.dept'),
      dataIndex: 'department_id',
      hideInTable: true,
      valueType: 'select',
      fieldProps: { options: deptOptions, showSearch: true, optionFilterProp: 'label' },
    },
    {
      title: t('position.actions'),
      valueType: 'option',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <Auth perm="hrm:position:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('position.edit')}
            </Button>
          </Auth>
          <Auth perm="hrm:position:delete">
            <Popconfirm
              title={t('position.deleteConfirm')}
              okText={t('position.delete')}
              okButtonProps={{ danger: true }}
              cancelText={t('position.cancel')}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger>
                {t('position.delete')}
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      ),
    },
  ]

  return (
    <>
      <ProTable<HrmPosition>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async (params) => {
          const res = await listPositions({
            department_id: params.department_id as number | undefined,
          })
          const list = res.list ?? []
          return { data: list, total: list.length, success: true }
        }}
        pagination={false}
        toolBarRender={() => [
          <Auth perm="hrm:position:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('position.add')}
            </Button>
          </Auth>,
        ]}
        headerTitle={t('position.title')}
      />
      <ModalForm<PositionFormValues>
        title={editing ? t('position.editTitle') : t('position.add')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={640}
        grid
      >
        <Col span={12}>
          <ProForm.Item
            name="department_id"
            label={t('position.belongDept')}
            rules={[{ required: true, message: t('position.deptRequired') }]}
          >
            <TreeSelect
              treeData={treeData}
              treeDefaultExpandAll
              allowClear
              placeholder={t('position.deptPlaceholder')}
            />
          </ProForm.Item>
        </Col>
        <ProFormText
          name="name"
          label={t('position.name')}
          rules={[{ required: true, message: t('position.nameRequired') }]}
          placeholder={t('position.namePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormText
          name="code"
          label={t('position.code')}
          rules={[{ required: true, message: t('position.codeRequired') }]}
          placeholder={t('position.codePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormDigit
          name="sort"
          label={t('position.sort')}
          min={0}
          fieldProps={{ precision: 0 }}
          colProps={{ span: 12 }}
        />
        <ProFormRadio.Group
          name="status"
          label={t('position.status')}
          rules={[{ required: true, message: t('position.statusRequired') }]}
          options={[
            { label: t('position.enabled'), value: 1 },
            { label: t('position.disabled'), value: 0 },
          ]}
          colProps={{ span: 12 }}
        />
        <ProFormTextArea
          name="remark"
          label={t('position.remark')}
          placeholder={t('position.optional')}
          fieldProps={{ rows: 2 }}
          colProps={{ span: 24 }}
        />
      </ModalForm>
    </>
  )
}
