import { useEffect, useMemo, useRef, useState } from 'react'
import {
  App,
  Button,
  Col,
  Form,
  Image,
  InputNumber,
  Popconfirm,
  Radio,
  Select,
  Space,
  TreeSelect,
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ProForm,
  ModalForm,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import ExportButtons from '../../../components/ExportButtons'
import { useHomepageFeatureColumns } from '../../../components/HomepageFeature'
import MarkdownEditor from '../../../components/MarkdownEditor'
import ImageUpload from '../../../components/ImageUpload'
import SkuDrawer from './SkuDrawer'
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
  type ProductQuery,
} from '../../../services/crm'
import { getProductCategoryTree } from '../../../services/productCategory'
import type { ProductCategory } from '../../../types/productCategory'
import type {
  CrmProduct,
  CrmProductPayload,
} from '../../../types/crm'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useMoney } from '../../../utils/format'

/** 商品分类选择节点:value 直接用叶子 name(category 字段存名字字符串) */
type ProductCatOption = {
  title: string
  value: string
  disabled?: boolean
  children?: ProductCatOption[]
}

/** 仅叶子可选:有子节点的分类置 disabled */
const toLeafOnlyOptions = (list: ProductCategory[]): ProductCatOption[] =>
  list.map((n) => ({
    title: n.name,
    value: n.name,
    disabled: n.children?.length > 0,
    children: n.children?.length ? toLeafOnlyOptions(n.children) : undefined,
  }))

/** 收集全部叶子分类名(列表筛选用,value=name) */
const collectLeafNames = (list: ProductCategory[], acc: string[] = []): string[] => {
  list.forEach((n) => {
    if (n.children?.length) collectLeafNames(n.children, acc)
    else acc.push(n.name)
  })
  return acc
}

interface ProductFormValues {
  name: string
  product_no?: string
  category?: string
  unit?: string
  standard_price?: number
  cost_price?: number
  status: number
  image_url?: string
  description?: string
}

export default function ProductPage() {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const actionRef = useRef<ActionType>(null)
  // 首页精选(仅超管可见): 上官网开关 + 官网排序
  const homepageColumns = useHomepageFeatureColumns<CrmProduct>('product', {
    featured: t('common.showOnHomepage'),
    sort: t('common.homepageSort'),
  })

  // 产品新增/编辑
  const [form] = Form.useForm<ProductFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmProduct | null>(null)

  // 产品分类树(表单树选择 + 列表筛选项共用)
  const [categoryTree, setCategoryTree] = useState<ProductCategory[]>([])

  useEffect(() => {
    getProductCategoryTree()
      .then(setCategoryTree)
      .catch(() => {})
  }, [])

  const leafNames = useMemo(() => collectLeafNames(categoryTree), [categoryTree])

  // 编辑回填:原 category 字符串在树里找不到同名叶子时,追加禁用附加节点保证回填显示
  const formCatOptions = useMemo(() => {
    const options = toLeafOnlyOptions(categoryTree)
    const editingCat = editing?.category
    if (editingCat && !leafNames.includes(editingCat)) {
      options.unshift({
        title: t('product.edit.legacyCategory', { name: editingCat }),
        value: editingCat,
        disabled: true,
      })
    }
    return options
  }, [categoryTree, editing, leafNames, t])

  // 规格 SKU 管理
  const [skuProduct, setSkuProduct] = useState<CrmProduct | null>(null)
  const [skuOpen, setSkuOpen] = useState(false)

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: 1 } as Partial<ProductFormValues>)
    setModalOpen(true)
  }

  const openEdit = (record: CrmProduct) => {
    setEditing(record)
    form.setFieldsValue({
      name: record.name,
      product_no: record.product_no || undefined,
      category: record.category || undefined,
      unit: record.unit || undefined,
      standard_price: record.standard_price ? Number(record.standard_price) : undefined,
      cost_price: record.cost_price ? Number(record.cost_price) : undefined,
      status: record.status,
      image_url: record.image_url || undefined,
      description: record.description || undefined,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: ProductFormValues) => {
    const payload: CrmProductPayload = {
      name: values.name,
      product_no: values.product_no,
      category: values.category,
      unit: values.unit,
      standard_price: values.standard_price,
      cost_price: values.cost_price,
      status: values.status,
      image_url: values.image_url,
      description: values.description,
    }
    if (editing) {
      await updateProduct(editing.id, payload)
      message.success(t('product.list.updated'))
    } else {
      await createProduct(payload)
      message.success(t('product.list.created'))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: CrmProduct) => {
    await deleteProduct(record.id)
    message.success(t('product.list.deleted'))
    actionRef.current?.reload()
  }

  const columns: ProColumns<CrmProduct>[] = [
    pageIndexColumn(actionRef),
    { title: t('common.productName'), dataIndex: 'keyword', hideInTable: true },
    {
      title: t('common.category'),
      dataIndex: 'category',
      hideInTable: true,
      renderFormItem: () => (
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder={t('product.list.selectCategory')}
          options={leafNames.map((n) => ({ label: n, value: n }))}
        />
      ),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      hideInTable: true,
      renderFormItem: () => (
        <Select
          allowClear
          placeholder={t('product.list.selectStatus')}
          options={[
            { label: t('product.list.onShelf'), value: 1 },
            { label: t('product.list.offShelf'), value: 2 },
          ]}
        />
      ),
    },
    {
      title: t('product.list.image'),
      dataIndex: 'image_url',
      width: 90,
      search: false,
      render: (_, r) =>
        r.image_url ? (
          <Image src={r.image_url} width={56} height={56} style={{ objectFit: 'cover', borderRadius: 6 }} />
        ) : (
          '-'
        ),
    },
    { title: t('common.productName'), dataIndex: 'name', width: 220, search: false },
    {
      title: t('product.list.productNo'),
      dataIndex: 'product_no',
      width: 120,
      search: false,
      render: (_, r) => r.product_no || '-',
    },
    {
      title: t('common.category'),
      dataIndex: 'category',
      width: 100,
      search: false,
      render: (_, r) => r.category || '-',
    },
    {
      title: t('common.unit'),
      dataIndex: 'unit',
      search: false,
      width: 80,
      render: (_, r) => r.unit || '-',
    },
    {
      title: t('product.list.standardPrice'),
      dataIndex: 'standard_price',
      search: false,
      width: 100,
      render: (_, r) => (r.standard_price ? money(r.standard_price) : '-'),
    },
    {
      title: t('product.list.costPrice'),
      dataIndex: 'cost_price',
      search: false,
      width: 100,
      render: (_, r) => (r.cost_price ? money(r.cost_price) : '-'),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      search: false,
      width: 80,
      valueEnum: {
        1: { text: t('product.list.onShelf'), status: 'Success' },
        2: { text: t('product.list.offShelf'), status: 'Default' },
      },
    },
    ...homepageColumns,
    {
      title: t('common.actions'),
      valueType: 'option',
      width: 260,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Auth perm="crm:product:edit">
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
          </Auth>
          <Auth perm="crm:product:edit">
            <Button
              type="link"
              size="small"
              onClick={() => {
                setSkuProduct(record)
                setSkuOpen(true)
              }}
            >
              {t('product.list.sku')}
            </Button>
          </Auth>
          <Auth perm="crm:product:delete">
            <Popconfirm
              title={t('product.list.deleteConfirm')}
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
      <ProTable<CrmProduct, ProductQuery>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await listProducts({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm="crm:product:add" key="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('product.list.add')}
            </Button>
          </Auth>,
          <ExportButtons
            key="export"
            fileName={t('product.list.exportFileName')}
            columns={columns}
            fetchAll={async () => {
              const res = await listProducts({ page: 1, page_size: 1000 })
              return res.list
            }}
          />,
        ]}
        headerTitle={t('product.list.title')}
      />
      <ModalForm<ProductFormValues>
        title={editing ? t('product.edit.editTitle') : t('product.edit.addTitle')}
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
          label={t('common.productName')}
          rules={[{ required: true, message: t('product.edit.nameRequired') }]}
          colProps={{ span: 12 }}
        />
        <ProFormText name="product_no" label={t('product.edit.productNo')} placeholder={t('product.edit.productNo')} colProps={{ span: 12 }} />
        <Col span={12}>
          <ProForm.Item
            name="category"
            label={t('common.category')}
            required
            rules={[{ required: true, message: t('product.edit.categoryRequired') }]}
          >
            <TreeSelect
              treeData={formCatOptions}
              placeholder={t('product.edit.categoryPlaceholder')}
              showSearch
              treeNodeFilterProp="title"
              treeDefaultExpandAll
              allowClear
            />
          </ProForm.Item>
        </Col>
        <ProFormText name="unit" label={t('common.unit')} placeholder={t('product.edit.unitPlaceholder')} colProps={{ span: 12 }} />
        <Col span={12}>
          <ProForm.Item name="standard_price" label={t('product.edit.standardPrice')}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder={t('product.edit.standardPrice')} />
          </ProForm.Item>
        </Col>
        <Col span={12}>
          <ProForm.Item name="cost_price" label={t('product.edit.costPrice')}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder={t('product.edit.costPrice')} />
          </ProForm.Item>
        </Col>
        <Col span={12}>
          <ProForm.Item
            name="status"
            label={t('common.status')}
            rules={[{ required: true, message: t('product.edit.statusRequired') }]}
          >
            <Radio.Group
              options={[
                { label: t('product.list.onShelf'), value: 1 },
                { label: t('product.list.offShelf'), value: 2 },
              ]}
            />
          </ProForm.Item>
        </Col>
        <Col span={24}>
          <ProForm.Item name="image_url" label={t('product.edit.mainImage')}>
            <ImageUpload folder="product" />
          </ProForm.Item>
        </Col>
        <Col span={24}>
          <ProForm.Item name="description" label={t('product.edit.detailLabel')}>
            <MarkdownEditor height={400} placeholder={t('product.edit.detailPlaceholder')} />
          </ProForm.Item>
        </Col>
      </ModalForm>
      <SkuDrawer product={skuProduct} open={skuOpen} onClose={() => setSkuOpen(false)} />
    </>
  )
}
