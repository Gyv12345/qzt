import { dateTimeRender } from '../../../utils/datetime'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  App,
  Button,
  Col,
  Descriptions,
  Divider,
  Drawer,
  Form,
  Popconfirm,
  Space,
  Table,
  Tag,
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import {
  ModalForm,
  ProForm,
  ProFormDatePicker,
  ProFormDependency,
  ProFormDigit,
  ProFormGroup,
  ProFormList,
  ProFormSelect,
  ProFormText,
  ProTable,
  type ActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import CustomerSelect from '../../../components/CustomerSelect'
import CustomFieldItem, {
  buildFieldValueMap,
  fieldName,
  serializeFieldValues,
} from '../../../components/CustomFields'
import { GuideHelpButton } from '../../../components/guide/GuideHelpButton'
import { listEnabledSuppliers, listEnabledWarehouses, type PsiPageResult } from '../../../services/psi'
import { listContracts, listCustomers, listCustomFields, listProducts, listProductSkus, listContractItems } from '../../../services/crm'
import type { CrmCustomField, CrmFieldValue, CrmProductSku } from '../../../types/crm'
import { pageIndexColumn } from '../../../components/IndexTag'
import { useMoney } from '../../../utils/format'

/** 四类购销单据(采购单/销售单/采购退货/销售退货)公共的列表行/明细行结构 */
export interface OrderDocRecord {
  id: number
  order_no?: string
  return_no?: string
  supplier_id?: number
  customer_id?: number
  warehouse_id: number
  order_date: string
  expected_date?: string | null
  total_quantity: string
  total_amount: string
  discount_amount?: string | null
  status: number
  approval_status?: string
  remark: string
  /** 自定义字段值(field_id -> value),详情时返回 */
  fields?: Record<string, string>
  created_at: string
  items?: OrderDocItemRecord[]
}

export interface OrderDocItemRecord {
  id: number
  product_id: number
  /** 规格 SKU ID(0/缺省 = 历史数据未指定) */
  sku_id?: number
  /** 规格描述(后端详情接口回填,空 = 默认规格) */
  sku_spec?: string
  quantity: string
  received_quantity?: string
  delivered_quantity?: string
  unit_price?: string
  amount?: string
  remark: string
}

export interface OrderDocItemFormValues {
  product_id: number
  sku_id?: number
  quantity: number
  unit_price?: number
  remark?: string
}

/** 表单值:party_id 统一表示 supplier_id / customer_id,由各页映射成精确的 payload */
export interface OrderDocFormValues {
  party_id: number
  /** 关联合同(仅销售单启用,可选) */
  contract_id?: number
  warehouse_id: number
  order_date?: string
  expected_date?: string
  discount_amount?: number
  /** 自定义字段值(customFormKey 传入即启用) */
  fields?: CrmFieldValue[]
  items: OrderDocItemFormValues[]
}

export type PartyKind = 'supplier' | 'customer'

/** 详情抽屉描述字段(顺序即展示顺序) */
export type DetailFieldKey =
  | 'no'
  | 'party'
  | 'warehouse'
  | 'date'
  | 'expected'
  | 'approval'
  | 'totalQuantity'
  | 'totalAmount'
  | 'discount'
  | 'createdAt'
  | 'remark'

export interface DetailFieldDef {
  key: DetailFieldKey
  span?: number
}

export interface OrderDocStockAction {
  perm: string
  /** 按钮文案,如 执行入库 / 执行出库 */
  label: string
  /** 二次确认标题 */
  confirmTitle: string
  /** 成功提示 */
  success: string
  run: (id: number) => Promise<unknown>
}

export interface OrderDocPageProps<T extends OrderDocRecord> {
  /** 单据名称,如 采购单 / 采购退货(按钮、消息、弹窗标题共用) */
  docName: string
  /** 列表标题 */
  listTitle: string
  /** 新增按钮文案 */
  addLabel: string
  /** 日期字段文案:订单日期 / 退货日期 */
  dateLabel: string
  /** 明细列表单文案:单据明细 / 退货明细 */
  itemsLabel: string
  /** 往来对象类型:供应商 / 客户 */
  party: PartyKind
  /** 是否显示「关联合同」下拉(仅销售单启用,按客户联动) */
  contractEnabled?: boolean
  /** 列表与搜索是否含 审批状态(采购单/销售单) */
  showApproval?: boolean
  /** 单据状态文案(键=status 值),传入即显示状态列并支持按状态筛选;
   *  采购单 {1:待入库,2:已入库,3:已关闭} / 销售单 {1:待出库,2:已出库,3:已关闭} / 退货 {1:待处理,2:已完成} */
  statusLabels?: Record<number, string>
  /** 表单与列表是否含 预计到货(仅采购单) */
  showExpectedDate?: boolean
  /** 列表是否含 优惠 列(采购单/销售单) */
  showDiscountInList?: boolean
  /** 详情抽屉宽度,默认 760(退货单 720) */
  drawerWidth?: number
  /** 详情抽屉字段及顺序 */
  detailFields: DetailFieldDef[]
  /** 自定义字段 form_key('PURCHASE_ORDER'/'SALES_ORDER'),传入即启用表单/详情自定义字段 */
  customFormKey?: string
  /** 详情明细表额外数量列:采购单=已收数量,销售单=已发数量 */
  detailItemExtra?: 'received' | 'shipped'
  /** 创建成功提示(默认 `${docName}已创建`,如需 采购退货单已创建 传入覆盖) */
  createMessage?: string
  /** 页面引导(采购单启用:操作列/新增按钮打 data-guide 标记 + 工具栏帮助按钮) */
  guide?: boolean
  perms: {
    add: string
    edit?: string
    delete?: string
  }
  service: {
    list: (params: Record<string, unknown>) => Promise<PsiPageResult<T>>
    get: (id: number) => Promise<T>
    create: (values: OrderDocFormValues) => Promise<unknown>
    /** 传入即支持编辑 */
    update?: (id: number, values: OrderDocFormValues) => Promise<unknown>
    /** 传入即支持删除 */
    remove?: (id: number) => Promise<unknown>
    /** 入库/出库执行动作 */
    stock?: OrderDocStockAction
  }
}

/** 审批状态: NONE 无需审批 / PENDING 审批中 / APPROVED 已通过 / REJECTED 已驳回 */
const APPROVAL_STATUS: Record<string, { text: string; textKey: string; color: string }> = {
  NONE: { text: '无需审批', textKey: 'comp.approval.NONE', color: 'default' },
  PENDING: { text: '审批中', textKey: 'comp.approval.PENDING', color: 'processing' },
  APPROVED: { text: '已通过', textKey: 'comp.approval.APPROVED', color: 'success' },
  REJECTED: { text: '已驳回', textKey: 'comp.approval.REJECTED', color: 'error' },
}

/** 单据状态标签颜色: 1 进行中(待入库/待出库) 2 完成 3 已关闭 */
const STATUS_TAG_COLOR: Record<number, string> = { 1: 'processing', 2: 'success', 3: 'default' }

/** 单据可执行入库/出库:待处理且审批放行(无需审批或已通过) */
function canStock(record: OrderDocRecord): boolean {
  if (record.status !== 1) return false
  const appr = record.approval_status ?? 'NONE'
  return appr === 'NONE' || appr === 'APPROVED'
}

/** 单据可编辑/删除:待处理且不在审批中(驳回/未提交可改,已入库/已关闭不可) */
function canEditDoc(record: OrderDocRecord): boolean {
  return record.status === 1 && record.approval_status !== 'PENDING'
}

// 自定义字段定义(模块级缓存,key=form_key;失败静默为空数组,不阻塞主流程)
const customFieldDefsCache: Record<string, CrmCustomField[]> = {}
const ensureOrderFieldDefs = async (formKey?: string): Promise<CrmCustomField[]> => {
  if (!formKey) return []
  if (customFieldDefsCache[formKey]) return customFieldDefsCache[formKey]
  try {
    const defs = await listCustomFields(formKey)
    customFieldDefsCache[formKey] = defs
    return defs
  } catch {
    customFieldDefsCache[formKey] = []
    return []
  }
}

/**
 * PSI 购销单据公共页面:列表 + 新增/编辑表单 + 详情抽屉。
 * 采购单/销售单/采购退货/销售退货四个页面的骨架完全一致,差异全部收敛为配置:
 * 文案、往来对象类型(supplier/customer)、审批/预计到货/优惠等开关、详情字段顺序与 service 映射。
 */
export default function OrderDocPage<T extends OrderDocRecord>({
  docName,
  listTitle,
  addLabel,
  dateLabel,
  itemsLabel,
  party,
  showApproval,
  statusLabels,
  showExpectedDate,
  showDiscountInList,
  drawerWidth = 760,
  detailFields,
  customFormKey,
  detailItemExtra,
  createMessage,
  guide,
  contractEnabled,
  perms,
  service,
}: OrderDocPageProps<T>) {
  const { t } = useTranslation('psi')
  const { message } = App.useApp()
  const money = useMoney()
  const actionRef = useRef<ActionType>(null)
  const [form] = Form.useForm<OrderDocFormValues>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<T | null>(null)
  // 自定义字段定义与值(field_id -> value,customFormKey 传入即启用)
  const [customFields, setCustomFields] = useState<CrmCustomField[]>([])
  const [fieldValues, setFieldValues] = useState<Map<string, unknown>>(new Map())

  const ensureCustomFields = async () => {
    const defs = await ensureOrderFieldDefs(customFormKey)
    setCustomFields(defs)
    return defs
  }

  const setFieldValue = (fieldId: string, value: unknown) => {
    setFieldValues((prev) => {
      const next = new Map(prev)
      if (value === undefined) next.delete(fieldId)
      else next.set(fieldId, value)
      return next
    })
  }

  // 下拉数据与 id -> 名称映射
  const [parties, setParties] = useState<{ id: number; name: string }[]>([])
  const [warehouses, setWarehouses] = useState<{ id: number; name: string }[]>([])
  const [products, setProducts] = useState<{ id: number; name: string }[]>([])
  // 商品 -> 规格 SKU 列表(懒加载缓存;多于 1 条时明细行才出现「规格」选择)
  const [skuMap, setSkuMap] = useState<Record<number, CrmProductSku[]>>({})

  /** 加载并缓存某商品的规格列表(重复调用直接命中缓存) */
  const ensureSkus = (productId?: number) => {
    if (!productId || skuMap[productId]) return
    listProductSkus(productId)
      .then((res) => setSkuMap((prev) => ({ ...prev, [productId]: res.list ?? [] })))
      .catch(() => {})
  }
  const partyMap = useMemo(() => new Map(parties.map((p) => [p.id, p.name])), [parties])
  const warehouseMap = useMemo(() => new Map(warehouses.map((w) => [w.id, w.name])), [warehouses])
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products])
  const warehouseOptions = useMemo(
    () => warehouses.map((w) => ({ label: w.name, value: w.id })),
    [warehouses],
  )
  const productOptions = useMemo(
    () => products.map((p) => ({ label: p.name, value: p.id })),
    [products],
  )
  const partyOptions = useMemo(
    () => parties.map((p) => ({ label: p.name, value: p.id })),
    [parties],
  )

  // 详情抽屉
  const [detail, setDetail] = useState<T | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)

  // 「关联合同」(仅销售单启用):按所选客户联动加载该客户的合同
  const [contractOptions, setContractOptions] = useState<{ label: string; value: number }[]>([])
  const selectedPartyId = Form.useWatch('party_id', form)
  const prevPartyRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!contractEnabled || party !== 'customer' || !selectedPartyId) {
      setContractOptions([])
      return
    }
    // 换客户后清掉残留的合同选择
    if (prevPartyRef.current !== selectedPartyId) {
      prevPartyRef.current = selectedPartyId
      form.setFieldValue('contract_id', undefined)
    }
    listContracts({ page: 1, page_size: 100, customer_id: selectedPartyId })
      .then((res) =>
        setContractOptions(
          (res.list ?? []).map((c) => ({
            label: `${c.contract_no || `#${c.id}`} ${c.name} ${money(c.total_amount)}`,
            value: c.id,
          })),
        ),
      )
      .catch(() => setContractOptions([]))
  }, [contractEnabled, party, selectedPartyId, form])

  // 「关联合同」联动带入明细:手动选择合同后自动把合同产品明细填入明细行
  // (编辑回填/清空合同不触发;多规格行 sku 留空由行内「规格」下拉必填校验;未关联商品的行跳过并提示)
  const selectedContractId = Form.useWatch('contract_id', form)
  const prevContractRef = useRef<number | undefined>(undefined)
  const suppressContractFillRef = useRef(false)
  useEffect(() => {
    if (!contractEnabled || party !== 'customer') return
    // 编辑回填的合同不触发带入(明细已是单据自身明细)
    if (suppressContractFillRef.current) {
      suppressContractFillRef.current = false
      prevContractRef.current = selectedContractId
      return
    }
    if (!selectedContractId || prevContractRef.current === selectedContractId) return
    prevContractRef.current = selectedContractId
    listContractItems(selectedContractId)
      .then((res) => {
        const list = res ?? []
        const skippable = list.filter((it) => !it.product_id).length
        const lines = list
          .filter((it) => it.product_id)
          .map((it) => ({
            product_id: it.product_id as number,
            sku_id: undefined,
            quantity: Number(it.quantity),
            unit_price: Number(it.unit_price) * Number(it.discount || 1),
          }))
        if (lines.length === 0) {
          message.warning(t('comp.contractNoImportable'))
          return
        }
        lines.forEach((it) => ensureSkus(it.product_id))
        form.setFieldsValue({ items: lines } as OrderDocFormValues)
        message.success(
          skippable > 0
            ? t('comp.contractImportedSkipped', { count: lines.length, skipped: skippable })
            : t('comp.contractImported', { count: lines.length }),
        )
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractEnabled, party, selectedContractId])

  useEffect(() => {
    if (party === 'supplier') {
      listEnabledSuppliers().then(setParties).catch(() => {})
    } else {
      listCustomers({ page: 1, page_size: 100 })
        .then((res) => setParties(res.list ?? []))
        .catch(() => {})
    }
    listEnabledWarehouses().then(setWarehouses).catch(() => {})
    listProducts({ page: 1, page_size: 100 })
      .then((res) => setProducts(res.list ?? []))
      .catch(() => {})
  }, [party])

  const partyLabel = party === 'supplier' ? t('comp.party.supplier') : t('comp.party.customer')

  /** 往来对象显示:可空单据(退货)无 id 时显示 '-' */
  const renderParty = (record: T): ReactNode => {
    const id = record.supplier_id ?? record.customer_id
    if (id == null) return '-'
    return partyMap.get(id) ?? id
  }

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    prevContractRef.current = undefined
    form.setFieldsValue({ items: [{}] } as OrderDocFormValues)
    setFieldValues(new Map())
    if (customFormKey) ensureCustomFields()
    setModalOpen(true)
  }

  const openEdit = async (record: T) => {
    const [detail, defs] = await Promise.all([service.get(record.id), ensureCustomFields()])
    setEditing(detail)
    // 编辑回填的合同不触发「带入合同明细」联动(明细已是单据自身明细)
    suppressContractFillRef.current = true
    prevContractRef.current = (detail as T & { contract_id?: number | null }).contract_id ?? undefined
    // 预载明细商品的规格列表(多规格商品编辑时回填「规格」选择)
    ;(detail.items ?? []).forEach((it) => ensureSkus(it.product_id))
    form.setFieldsValue({
      party_id: detail.supplier_id ?? detail.customer_id,
      contract_id: (detail as T & { contract_id?: number | null }).contract_id ?? undefined,
      warehouse_id: detail.warehouse_id,
      order_date: detail.order_date || undefined,
      expected_date: detail.expected_date || undefined,
      discount_amount: detail.discount_amount != null ? Number(detail.discount_amount) : 0,
      items: (detail.items ?? []).map((it) => ({
        product_id: it.product_id,
        sku_id: it.sku_id || undefined,
        quantity: Number(it.quantity),
        unit_price: it.unit_price != null ? Number(it.unit_price) : undefined,
        remark: it.remark || undefined,
      })),
    })
    setFieldValues(buildFieldValueMap(defs, detail.fields ?? {}))
    setModalOpen(true)
  }

  const handleSubmit = async (values: OrderDocFormValues) => {
    // 明细行规范化:空单价/备注转 undefined,与各页原逻辑一致;
    // sku_id 校验归属(切换商品后残留的 sku 丢弃,由后端解析默认规格)
    const payload: OrderDocFormValues = {
      party_id: values.party_id,
      contract_id: values.contract_id,
      warehouse_id: values.warehouse_id,
      order_date: values.order_date || undefined,
      expected_date: values.expected_date || undefined,
      discount_amount: values.discount_amount ?? undefined,
      items: (values.items ?? []).map((it) => {
        const skuValid = it.sku_id && skuMap[it.product_id]?.some((s) => s.id === it.sku_id)
        return {
          product_id: it.product_id,
          sku_id: skuValid ? it.sku_id : undefined,
          quantity: it.quantity,
          unit_price: it.unit_price ?? undefined,
          remark: it.remark || undefined,
        }
      }),
    }
    const fields = serializeFieldValues(fieldValues)
    // 编辑始终带上(便于清空),新建无值则不带 fields 键
    if (customFormKey && (editing || fields.length > 0)) payload.fields = fields
    if (editing) {
      await service.update?.(editing.id, payload)
      message.success(t('comp.updated', { name: docName }))
    } else {
      await service.create(payload)
      message.success(createMessage ?? t('comp.created', { name: docName }))
    }
    actionRef.current?.reload()
    return true
  }

  const handleDelete = async (record: T) => {
    await service.remove?.(record.id)
    message.success(t('comp.deleted', { name: docName }))
    actionRef.current?.reload()
  }

  const handleStock = async (record: T) => {
    if (!service.stock) return
    await service.stock.run(record.id)
    message.success(service.stock.success)
    actionRef.current?.reload()
  }

  const openDetail = async (record: T) => {
    setDrawerOpen(true)
    setDetailLoading(true)
    if (customFormKey) ensureCustomFields()
    try {
      setDetail(await service.get(record.id))
    } finally {
      setDetailLoading(false)
    }
  }

  const renderApproval = (v?: string) => {
    const s = APPROVAL_STATUS[v ?? '']
    return s ? <Tag color={s.color}>{t(s.textKey, { defaultValue: s.text })}</Tag> : <Tag>{v ?? '-'}</Tag>
  }

  const columns: ProColumns<T>[] = [
    pageIndexColumn(actionRef),
    {
      title: t('common.orderNo'),
      dataIndex: 'order_no',
      width: 180,
      search: false,
      render: (_, record) => (record as { return_no?: string }).return_no ?? record.order_no ?? '-',
    },
    {
      title: partyLabel,
      dataIndex: party === 'supplier' ? 'supplier_id' : 'customer_id',
      width: 160,
      search: false,
      render: (_, record) => renderParty(record),
    },
    {
      title: t('common.warehouse'),
      dataIndex: 'warehouse_id',
      width: 140,
      search: false,
      render: (_, record) => warehouseMap.get(record.warehouse_id) ?? record.warehouse_id,
    },
    { title: dateLabel, dataIndex: 'order_date', valueType: 'date', width: 110, search: false },
    ...(showExpectedDate
      ? [
          {
            title: t('comp.expectedDate'),
            dataIndex: 'expected_date',
            valueType: 'date' as const,
            width: 110,
            search: false,
            render: (_: unknown, record: T) => record.expected_date ?? '-',
          },
        ]
      : []),
    { title: t('common.totalQuantity'), dataIndex: 'total_quantity', width: 100, search: false },
    { title: t('comp.totalAmount'), dataIndex: 'total_amount', width: 110, search: false, render: (_, record) => money(record.total_amount) },
    ...(showDiscountInList
      ? [{ title: t('comp.discount'), dataIndex: 'discount_amount', width: 90, search: false, render: (_: unknown, record: T) => record.discount_amount != null ? money(record.discount_amount) : '-' }]
      : []),
    ...(showApproval
      ? [
          {
            title: t('comp.approvalStatus'),
            dataIndex: 'approval_status',
            width: 100,
            search: false,
            render: (_: unknown, record: T) => renderApproval(record.approval_status),
          },
        ]
      : []),
    {
      title: t('common.createdAt'),
      dataIndex: 'created_at',
      valueType: 'dateTime', render: dateTimeRender,
      width: 170,
      search: false,
    },
    { title: t('common.keyword'), dataIndex: 'keyword', hideInTable: true },
    ...(party === 'supplier'
      ? [
          {
            title: partyLabel,
            dataIndex: 'supplier_id',
            hideInTable: true,
            valueType: 'select' as const,
            fieldProps: {
              options: partyOptions,
              showSearch: true,
              optionFilterProp: 'label',
              allowClear: true,
            },
          },
        ]
      : [
          {
            title: partyLabel,
            dataIndex: 'customer_id',
            hideInTable: true,
            renderFormItem: () => <CustomerSelect />,
          },
        ]),
    {
      title: t('common.status'),
      dataIndex: 'status',
      hideInTable: !statusLabels,
      valueType: 'select',
      width: 90,
      valueEnum: statusLabels
        ? Object.fromEntries(Object.entries(statusLabels).map(([k, v]) => [k, { text: v }]))
        : undefined,
      render: (_, record) =>
        statusLabels?.[record.status] ? (
          <Tag color={STATUS_TAG_COLOR[record.status] ?? 'default'}>{statusLabels[record.status]}</Tag>
        ) : (
          '-'
        ),
    },
    ...(showApproval
      ? [
          {
            title: t('comp.approvalStatus'),
            dataIndex: 'approval_status',
            hideInTable: true,
            valueType: 'select' as const,
            valueEnum: {
              NONE: { text: t('comp.approval.NONE') },
              PENDING: { text: t('comp.approval.PENDING') },
              APPROVED: { text: t('comp.approval.APPROVED') },
              REJECTED: { text: t('comp.approval.REJECTED') },
            },
          },
        ]
      : []),
    {
      title: guide ? <span data-guide="action-column">{t('common.actions')}</span> : t('common.actions'),
      valueType: 'option',
      width: service.update ? 240 : 180,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          {service.update && canEditDoc(record) && (
            <Auth perm={perms.edit ?? ''}>
              <Button type="link" size="small" onClick={() => openEdit(record)}>
                {t('common.edit')}
              </Button>
            </Auth>
          )}
          {service.remove && canEditDoc(record) && (
            <Auth perm={perms.delete ?? ''}>
              <Popconfirm
                title={t('comp.deleteConfirm', { name: docName })}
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
          )}
          {service.stock && canStock(record) && (
            <Auth perm={service.stock.perm}>
              <Popconfirm
                title={service.stock.confirmTitle}
                okText={t('common.execute')}
                cancelText={t('common.cancel')}
                onConfirm={() => handleStock(record)}
              >
                <Button type="link" size="small">
                  {service.stock.label}
                </Button>
              </Popconfirm>
            </Auth>
          )}
          <Button type="link" size="small" onClick={() => openDetail(record)}>
            {t('common.detail')}
          </Button>
        </Space>
      ),
    },
  ]

  const itemColumns = [
    {
      title: t('common.product'),
      dataIndex: 'product_id',
      width: 160,
      render: (v: number) => productMap.get(v) ?? v,
    },
    {
      title: t('common.spec'),
      dataIndex: 'sku_spec',
      width: 110,
      render: (v?: string) => v || t('common.defaultSpec'),
    },
    { title: t('common.quantity'), dataIndex: 'quantity', width: 90 },
    ...(detailItemExtra === 'received'
      ? [{ title: t('comp.receivedQty'), dataIndex: 'received_quantity', width: 90, render: (v?: string) => v ?? '-' }]
      : []),
    ...(detailItemExtra === 'shipped'
      ? [{ title: t('comp.shippedQty'), dataIndex: 'delivered_quantity', width: 90, render: (v?: string) => v ?? '-' }]
      : []),
    { title: t('common.unitPrice'), dataIndex: 'unit_price', width: 100, render: (v?: string) => v != null ? money(v) : '-' },
    { title: t('common.amount'), dataIndex: 'amount', width: 110, render: (v?: string) => v != null ? money(v) : '-' },
    { title: t('common.remark'), dataIndex: 'remark', width: 160, render: (v: string) => v || '-' },
  ]

  const detailDescriptions = (d: T) =>
    detailFields.map((f) => {
      switch (f.key) {
        case 'no':
          return { key: 'no', label: t('common.orderNo'), children: (d as { return_no?: string }).return_no ?? d.order_no ?? '-', span: f.span }
        case 'party':
          return { key: 'party', label: partyLabel, children: renderParty(d), span: f.span }
        case 'warehouse':
          return {
            key: 'warehouse',
            label: t('common.warehouse'),
            children: warehouseMap.get(d.warehouse_id) ?? d.warehouse_id,
            span: f.span,
          }
        case 'date':
          return { key: 'date', label: dateLabel, children: d.order_date, span: f.span }
        case 'expected':
          return {
            key: 'expected',
            label: t('comp.expectedDate'),
            children: d.expected_date ?? '-',
            span: f.span,
          }
        case 'approval':
          return {
            key: 'approval',
            label: t('comp.approvalStatus'),
            children: renderApproval(d.approval_status),
            span: f.span,
          }
        case 'totalQuantity':
          return { key: 'totalQuantity', label: t('common.totalQuantity'), children: d.total_quantity, span: f.span }
        case 'totalAmount':
          return { key: 'totalAmount', label: t('comp.totalAmount'), children: money(d.total_amount), span: f.span }
        case 'discount':
          return {
            key: 'discount',
            label: t('comp.discount'),
            children: d.discount_amount != null ? money(d.discount_amount) : '-',
            span: f.span,
          }
        case 'createdAt':
          return { key: 'createdAt', label: t('common.createdAt'), children: d.created_at, span: f.span }
        case 'remark':
          return { key: 'remark', label: t('common.remark'), children: d.remark || '-', span: f.span }
      }
    })

  return (
    <>
      <ProTable<T>
        // 搜索条件快速变化时合并请求,减少无效后端压力
        debounceTime={300}
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        scroll={{ x: 'max-content' }}
        request={async ({ current, pageSize, ...rest }) => {
          const res = await service.list({ page: current, page_size: pageSize, ...rest })
          return { data: res.list, total: res.total, success: true }
        }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
        toolBarRender={() => [
          <Auth perm={perms.add} key="add">
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={openCreate}
              data-guide={guide ? 'add' : undefined}
            >
              {addLabel}
            </Button>
          </Auth>,
          ...(guide ? [<GuideHelpButton key="guide-help" />] : []),
        ]}
        headerTitle={listTitle}
      />
      <ModalForm<OrderDocFormValues>
        title={editing ? t('comp.editTitle', { name: docName }) : t('comp.addTitle', { name: docName })}
        form={form}
        open={modalOpen}
        onOpenChange={setModalOpen}
        modalProps={{ destroyOnHidden: true, maskClosable: false }}
        onFinish={handleSubmit}
        width={900}
        grid
      >
        {party === 'supplier' ? (
          <ProFormSelect
            name="party_id"
            label={t('comp.party.supplier')}
            rules={[{ required: true, message: t('comp.selectSupplier') }]}
            options={partyOptions}
            fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
            placeholder={t('comp.supplierPlaceholder')}
            colProps={{ span: 12 }}
          />
        ) : (
          <Col span={12}>
            <ProForm.Item
              name="party_id"
              label={t('comp.party.customer')}
              rules={[{ required: true, message: t('comp.selectCustomer') }]}
            >
              <CustomerSelect />
            </ProForm.Item>
          </Col>
        )}
        {contractEnabled && party === 'customer' && (
          <ProFormSelect
            name="contract_id"
            label={t('comp.contractLabel')}
            options={contractOptions}
            fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
            placeholder={selectedPartyId ? t('comp.contractPlaceholder') : t('comp.contractDisabledPlaceholder')}
            disabled={!selectedPartyId}
            allowClear
            colProps={{ span: 12 }}
          />
        )}
        <ProFormSelect
          name="warehouse_id"
          label={t('common.warehouse')}
          rules={[{ required: true, message: t('common.selectWarehouse') }]}
          options={warehouseOptions}
          fieldProps={{ showSearch: true, optionFilterProp: 'label' }}
          placeholder={t('common.warehousePlaceholder')}
          colProps={{ span: 12 }}
        />
        <ProFormDatePicker name="order_date" label={dateLabel} colProps={{ span: 12 }} />
        {showExpectedDate && (
          <ProFormDatePicker name="expected_date" label={t('comp.expectedDate')} colProps={{ span: 12 }} />
        )}
        <ProFormDigit
          name="discount_amount"
          label={t('comp.discountAmount')}
          min={0}
          fieldProps={{ precision: 2 }}
          colProps={{ span: 12 }}
        />
        <ProFormList
          name="items"
          label={itemsLabel}
          colProps={{ span: 24 }}
          creatorButtonProps={{ creatorButtonText: t('common.addItem') }}
          min={1}
          rules={[
            {
              validator: async (_, value) => {
                if (!value || value.length === 0) {
                  throw new Error(t('comp.itemsAtLeastOne'))
                }
              },
            },
          ]}
        >
          <ProFormGroup grid>
            <ProFormSelect
              name="product_id"
              label={t('common.product')}
              rules={[{ required: true, message: t('common.selectProduct') }]}
              options={productOptions}
              fieldProps={{
                showSearch: true,
                optionFilterProp: 'label',
                onChange: (v) => ensureSkus(v as number),
              }}
              placeholder={t('common.productPlaceholder')}
              colProps={{ span: 6 }}
            />
            <ProFormDependency name={['product_id']}>
              {({ product_id }) => {
                const skus = product_id ? skuMap[product_id] : undefined
                if (!skus || skus.length <= 1) return null
                return (
                  <ProFormSelect
                    name="sku_id"
                    label={t('common.spec')}
                    rules={[{ required: true, message: t('common.selectSpec') }]}
                    options={skus.map((s) => ({ label: s.spec || t('common.defaultSpec'), value: s.id }))}
                    placeholder={t('common.specPlaceholder')}
                    colProps={{ span: 5 }}
                  />
                )
              }}
            </ProFormDependency>
            <ProFormDigit
              name="quantity"
              label={t('common.quantity')}
              rules={[{ required: true, message: t('common.inputQuantity') }]}
              min={1}
              fieldProps={{ precision: 0 }}
              colProps={{ span: 5 }}
            />
            <ProFormDigit
              name="unit_price"
              label={t('common.unitPrice')}
              min={0}
              fieldProps={{ precision: 2 }}
              colProps={{ span: 4 }}
            />
            <ProFormText name="remark" label={t('common.remark')} colProps={{ span: 4 }} />
          </ProFormGroup>
        </ProFormList>
        {/* 自定义字段(customFormKey 传入即启用);无定义时不渲染区块 */}
        {customFields.length > 0 && (
          <Col span={24}>
            <Divider plain orientation="left" style={{ margin: '8px 0 16px' }}>
              {t('comp.customFields', { defaultValue: '自定义字段' })}
            </Divider>
          </Col>
        )}
        {customFields.map((f) => (
          <Col span={12} key={f.id}>
            <ProForm.Item label={fieldName(f)}>
              <CustomFieldItem
                field={f}
                value={fieldValues.get(f.id)}
                onChange={(v) => setFieldValue(f.id, v)}
              />
            </ProForm.Item>
          </Col>
        ))}
      </ModalForm>
      <Drawer
        title={t('comp.detailTitle', { name: docName })}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={drawerWidth}
        loading={detailLoading}
      >
        {detail && (
          <>
            <Descriptions column={2} bordered size="small" items={detailDescriptions(detail)} />
            {/* 自定义字段只读展示(按字段定义顺序;fields 为空不渲染区块) */}
            {customFields.length > 0 && Object.keys(detail.fields ?? {}).length > 0 && (
              <Descriptions
                style={{ marginTop: 16 }}
                column={2}
                size="small"
                title={t('comp.customFields', { defaultValue: '自定义字段' })}
                items={customFields
                  .filter((f) => detail.fields?.[f.id])
                  .map((f) => ({
                    key: f.id,
                    label: fieldName(f),
                    children: detail.fields?.[f.id] ?? '-',
                  }))}
              />
            )}
            <Table
              style={{ marginTop: 16 }}
              rowKey="id"
              size="small"
              columns={itemColumns}
              dataSource={detail.items ?? []}
              pagination={false}
              scroll={{ x: 'max-content' }}
            />
          </>
        )}
      </Drawer>
    </>
  )
}
