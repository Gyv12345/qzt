import { useEffect, useMemo, useState } from 'react'
import {
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Form,
  Popconfirm,
  Row,
  Space,
  Tag,
  Tree,
  type TreeProps,
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProFormDigit,
  ProFormSegmented,
  ProFormText,
  ProFormTreeSelect,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import {
  createProductCategory,
  deleteProductCategory,
  getProductCategoryTree,
  updateProductCategory,
} from '../../../services/productCategory'
import type { ProductCategory, ProductCategoryPayload } from '../../../types/productCategory'

interface PCFormValues {
  name: string
  parent_id: number
  sort?: number
  status: number
}

/** 管理页「上级分类」下拉节点(按 id 选) */
type ParentOption = { title: string; value: number; children?: ParentOption[] }

/** 构建父级选择树;excludeId 用于编辑时排除自身及子孙防环 */
const buildParentOptions = (list: ProductCategory[], excludeId?: number): ParentOption[] =>
  list
    .filter((n) => n.id !== excludeId)
    .map((n) => ({
      title: n.name,
      value: n.id,
      children: n.children?.length ? buildParentOptions(n.children, excludeId) : undefined,
    }))

const findNode = (list: ProductCategory[], id: number): ProductCategory | null => {
  for (const n of list) {
    if (n.id === id) return n
    const hit = n.children?.length ? findNode(n.children, id) : null
    if (hit) return hit
  }
  return null
}

/** 收集所有有子节点的 id 作为默认展开项 */
const collectExpandKeys = (list: ProductCategory[], acc: number[] = []): number[] => {
  list.forEach((n) => {
    if (n.children?.length) {
      acc.push(n.id)
      collectExpandKeys(n.children, acc)
    }
  })
  return acc
}

export default function ProductCategoryPage() {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const [form] = Form.useForm<PCFormValues>()
  const [tree, setTree] = useState<ProductCategory[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<number[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ProductCategory | null>(null)
  const [mode, setMode] = useState<'root' | 'child'>('root')

  const selected = useMemo(
    () => (selectedId == null ? null : findNode(tree, selectedId)),
    [tree, selectedId],
  )

  const loadTree = async () => {
    const data = await getProductCategoryTree()
    setTree(data)
    setExpandedKeys(collectExpandKeys(data))
  }

  useEffect(() => {
    loadTree().catch(() => {})
  }, [])

  const openCreateRoot = () => {
    setEditing(null)
    setMode('root')
    form.resetFields()
    form.setFieldsValue({ parent_id: 0, sort: 0, status: 1 })
    setModalOpen(true)
  }

  const openCreateChild = () => {
    if (!selected) {
      message.warning(t('category.selectFirst'))
      return
    }
    setEditing(null)
    setMode('child')
    form.resetFields()
    form.setFieldsValue({ parent_id: selected.id, sort: 0, status: 1 })
    setModalOpen(true)
  }

  const openEdit = () => {
    if (!selected) {
      message.warning(t('category.selectFirst'))
      return
    }
    setEditing(selected)
    form.resetFields()
    form.setFieldsValue({
      name: selected.name,
      parent_id: selected.parent_id || 0,
      sort: selected.sort ?? 0,
      status: selected.status,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: PCFormValues) => {
    const payload: ProductCategoryPayload = {
      name: values.name.trim(),
      parent_id: values.parent_id || 0,
      sort: values.sort ?? 0,
      status: values.status,
    }
    if (editing) {
      await updateProductCategory(editing.id, payload)
      message.success(t('category.updated'))
    } else {
      await createProductCategory(payload)
      message.success(t('category.created'))
      setSelectedId(null)
    }
    await loadTree()
    return true
  }

  const handleDelete = async (node: ProductCategory) => {
    await deleteProductCategory(node.id)
    message.success(t('category.deleted'))
    setSelectedId(null)
    await loadTree()
  }

  // 编辑时排除自身及子孙节点防止成环
  const parentOptions = useMemo(
    () => [{ title: t('category.rootOption'), value: 0 }, ...buildParentOptions(tree, editing?.id)],
    [tree, editing, t],
  )

  const treeData: TreeProps['treeData'] = useMemo(() => {
    const build = (list: ProductCategory[]): TreeProps['treeData'] =>
      list.map((n) => ({
        key: n.id,
        title: (
          <span style={n.status === 0 ? { color: 'var(--ant-color-text-tertiary)' } : undefined}>
            {n.name}
            {n.status === 0 ? t('category.disabledSuffix') : ''}
          </span>
        ),
        children: n.children?.length ? build(n.children) : undefined,
      }))
    return build(tree)
  }, [tree, t])

  const selectedParent = selected?.parent_id ? findNode(tree, selected.parent_id) : null

  return (
    <Row gutter={16}>
      <Col xs={24} md={10} xl={8}>
        <Card title={t('category.treeTitle')}>
          <Space wrap style={{ marginBottom: 12 }}>
            <Auth perm="crm:productCategory:edit">
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreateRoot}>
                {t('category.addRoot')}
              </Button>
            </Auth>
            <Auth perm="crm:productCategory:edit">
              <Button disabled={!selected} onClick={openCreateChild}>
                {t('category.addChild')}
              </Button>
            </Auth>
            <Auth perm="crm:productCategory:edit">
              <Button disabled={!selected} onClick={openEdit}>
                {t('common.edit')}
              </Button>
            </Auth>
            <Auth perm="crm:productCategory:delete">
              <Popconfirm
                title={t('category.deleteConfirm')}
                description={t('category.deleteDesc')}
                okText={t('common.delete')}
                okButtonProps={{ danger: true }}
                cancelText={t('common.cancel')}
                disabled={!selected}
                onConfirm={() => selected && handleDelete(selected)}
              >
                <Button danger disabled={!selected}>
                  {t('common.delete')}
                </Button>
              </Popconfirm>
            </Auth>
          </Space>
          {tree.length === 0 ? (
            <Empty description={t('category.empty')} />
          ) : (
            <Tree
              blockNode
              treeData={treeData}
              expandedKeys={expandedKeys}
              onExpand={(keys) => setExpandedKeys(keys.map(Number))}
              selectedKeys={selectedId != null ? [selectedId] : []}
              onSelect={(keys) => setSelectedId(keys.length ? Number(keys[0]) : null)}
            />
          )}
        </Card>
      </Col>
      <Col xs={24} md={14} xl={16}>
        <Card title={t('category.detailTitle')}>
          {selected ? (
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label={t('category.name')}>{selected.name}</Descriptions.Item>
              <Descriptions.Item label={t('category.parent')}>
                {selected.parent_id ? selectedParent?.name || selected.parent_id : t('category.rootCategory')}
              </Descriptions.Item>
              <Descriptions.Item label={t('category.sort')}>{selected.sort ?? 0}</Descriptions.Item>
              <Descriptions.Item label={t('common.status')}>
                <Tag color={selected.status === 0 ? 'default' : 'success'}>
                  {selected.status === 0 ? t('common.disabled') : t('common.enabled')}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label={t('category.childCount')}>{selected.children?.length || 0}</Descriptions.Item>
            </Descriptions>
          ) : (
            <Empty description={t('category.selectHint')} />
          )}
        </Card>
      </Col>
      <ModalForm<PCFormValues>
        title={editing ? t('category.editTitle') : mode === 'child' ? t('category.addChildTitle') : t('category.addRootTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={520}
        grid
      >
        <ProFormText
          name="name"
          label={t('category.categoryName')}
          rules={[{ required: true, message: t('category.nameRequired') }]}
          placeholder={t('category.namePlaceholder')}
          colProps={{ span: 24 }}
        />
        <ProFormTreeSelect
          name="parent_id"
          label={t('category.parent')}
          placeholder={t('category.parentPlaceholder')}
          colProps={{ span: 24 }}
          fieldProps={{
            treeData: parentOptions,
            treeDefaultExpandAll: true,
            treeNodeFilterProp: 'title',
            showSearch: true,
          }}
          extra={t('category.parentExtra')}
        />
        <ProFormDigit name="sort" label={t('category.sort')} min={0} precision={0} colProps={{ span: 12 }} />
        <ProFormSegmented
          name="status"
          label={t('common.status')}
          fieldProps={{
            options: [
              { label: t('common.enabled'), value: 1 },
              { label: t('common.disabled'), value: 0 },
            ],
          }}
          colProps={{ span: 12 }}
        />
      </ModalForm>
    </Row>
  )
}
