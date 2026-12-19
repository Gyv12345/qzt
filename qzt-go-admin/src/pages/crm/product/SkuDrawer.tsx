import { useCallback, useEffect, useState } from 'react'
import {
  App,
  Button,
  Drawer,
  Form,
  Image,
  InputNumber,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { ModalForm, ProFormText } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import ImageUpload from '../../../components/ImageUpload'
import { useMoney } from '../../../utils/format'
import {
  createProductSku,
  deleteProductSku,
  listProductSkus,
  updateProductSku,
} from '../../../services/crm'
import type {
  CrmProduct,
  CrmProductSku,
  CrmProductSkuPayload,
} from '../../../types/crm'

interface SkuDrawerProps {
  product: CrmProduct | null
  open: boolean
  onClose: () => void
}

interface SkuFormValues {
  spec?: string
  sku_no?: string
  price?: number
  cost_price?: number
  image_url?: string
}

/**
 * 商品规格 SKU 管理抽屉。
 * 单规格商品只有一条「默认规格」(随商品价格自动同步),无需手工维护;
 * 需要按规格(颜色/尺码/型号)分别定价、管库存时在此新增规格。
 */
export default function SkuDrawer({ product, open, onClose }: SkuDrawerProps) {
  const { message } = App.useApp()
  const { t } = useTranslation('crmDeal')
  const money = useMoney()
  const [list, setList] = useState<CrmProductSku[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CrmProductSku | null>(null)
  const [form] = Form.useForm<SkuFormValues>()

  const load = useCallback(async () => {
    if (!product) return
    setLoading(true)
    try {
      const res = await listProductSkus(product.id)
      setList(res.list || [])
    } finally {
      setLoading(false)
    }
  }, [product])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    setModalOpen(true)
  }

  const openEdit = (record: CrmProductSku) => {
    setEditing(record)
    form.setFieldsValue({
      spec: record.spec || undefined,
      sku_no: record.sku_no || undefined,
      price: record.price ? Number(record.price) : undefined,
      cost_price: record.cost_price ? Number(record.cost_price) : undefined,
      image_url: record.image_url || undefined,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (values: SkuFormValues) => {
    if (!product) return false
    const payload: CrmProductSkuPayload = {
      spec: values.spec?.trim() || '',
      sku_no: values.sku_no?.trim() || undefined,
      price: values.price,
      cost_price: values.cost_price,
      image_url: values.image_url,
    }
    if (editing) {
      await updateProductSku(product.id, editing.id, payload)
      message.success(t('sku.updated'))
    } else {
      await createProductSku(product.id, payload)
      message.success(t('sku.created'))
    }
    void load()
    return true
  }

  const handleDelete = async (record: CrmProductSku) => {
    if (!product) return
    await deleteProductSku(product.id, record.id)
    message.success(t('sku.deleted'))
    void load()
  }

  const isSingleSpec = list.length === 1 && list[0].spec === ''

  return (
    <Drawer
      title={product ? t('sku.title', { name: product.name }) : t('sku.titlePlain')}
      width={720}
      open={open}
      onClose={onClose}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
        {isSingleSpec
          ? t('sku.singleSpecHint')
          : t('sku.multiSpecHint')}
      </Typography.Paragraph>
      <Table<CrmProductSku>
        rowKey="id"
        size="middle"
        loading={loading}
        dataSource={list}
        pagination={false}
        columns={[
          {
            title: t('sku.spec'),
            dataIndex: 'spec',
            width: 160,
            render: (_, r) =>
              r.spec ? (
                r.spec
              ) : (
                <Tag color="blue">{t('common.defaultSpec')}</Tag>
              ),
          },
          { title: t('sku.skuNo'), dataIndex: 'sku_no', width: 140, render: (_, r) => r.sku_no || '-' },
          {
            title: t('sku.price'),
            dataIndex: 'price',
            width: 100,
            render: (_, r) => (r.price ? money(r.price) : '-'),
          },
          {
            title: t('sku.costPrice'),
            dataIndex: 'cost_price',
            width: 100,
            render: (_, r) => (r.cost_price ? money(r.cost_price) : '-'),
          },
          {
            title: t('sku.image'),
            dataIndex: 'image_url',
            width: 80,
            render: (_, r) =>
              r.image_url ? (
                <Image src={r.image_url} width={40} height={40} style={{ objectFit: 'cover', borderRadius: 4 }} />
              ) : (
                '-'
              ),
          },
          {
            title: t('common.actions'),
            key: 'op',
            width: 120,
            render: (_, r) => (
              <Space>
                <Button type="link" size="small" onClick={() => openEdit(r)}>
                  {t('common.edit')}
                </Button>
                <Popconfirm
                  title={t('sku.deleteConfirm')}
                  description={t('sku.deleteDesc')}
                  okText={t('common.delete')}
                  okButtonProps={{ danger: true }}
                  cancelText={t('common.cancel')}
                  onConfirm={() => handleDelete(r)}
                >
                  <Button type="link" size="small" danger disabled={list.length <= 1}>
                    {t('common.delete')}
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      <Button
        type="dashed"
        block
        icon={<PlusOutlined />}
        style={{ marginTop: 16 }}
        onClick={openCreate}
      >
        {t('sku.add')}
      </Button>

      <ModalForm<SkuFormValues>
        title={editing ? t('sku.editTitle') : t('sku.addTitle')}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={480}
      >
        <ProFormText
          name="spec"
          label={t('sku.specName')}
          placeholder={t('sku.specPlaceholder')}
          tooltip={t('sku.specTooltip')}
        />
        <ProFormText
          name="sku_no"
          label={t('sku.skuNo')}
          placeholder={t('sku.skuNoPlaceholder')}
        />
        <Form.Item name="price" label={t('sku.price')}>
          <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder={t('sku.pricePlaceholder')} />
        </Form.Item>
        <Form.Item name="cost_price" label={t('sku.costPrice')}>
          <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder={t('sku.costPrice')} />
        </Form.Item>
        <Form.Item name="image_url" label={t('sku.image')}>
          <ImageUpload folder="product" />
        </Form.Item>
      </ModalForm>
    </Drawer>
  )
}
