import { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, ErrorBlock } from 'antd-mobile'
import {
  AccountBookOutlined,
  AimOutlined,
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BookOutlined,
  CalendarOutlined,
  CarryOutOutlined,
  ClockCircleOutlined,
  CloudOutlined,
  CompassOutlined,
  CustomerServiceOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  EditOutlined,
  ExportOutlined,
  FileDoneOutlined,
  FileProtectOutlined,
  FileTextOutlined,
  GlobalOutlined,
  GoldOutlined,
  HomeOutlined,
  IdcardOutlined,
  ImportOutlined,
  MoneyCollectOutlined,
  PayCircleOutlined,
  ProfileOutlined,
  ProjectOutlined,
  ReadOutlined,
  RestOutlined,
  RiseOutlined,
  RobotOutlined,
  RollbackOutlined,
  ScheduleOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  SoundOutlined,
  SwapOutlined,
  TeamOutlined,
  TrophyOutlined,
  TruckOutlined,
  UserAddOutlined,
  UserOutlined,
  VideoCameraOutlined,
  WalletOutlined,
} from '@ant-design/icons'
import type { CSSProperties, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth'
import { getDashboardOverview } from '../../services/dashboard'
import { listTodos } from '../../services/approval'
import GradientText from '../../components/reactbits/GradientText'
import ShinyText from '../../components/reactbits/ShinyText'
import CountUp from '../../components/reactbits/CountUp'
import FadeContent from '../../components/reactbits/FadeContent'
// React Bits: Aurora(ogl) 用 lazy 拆独立 chunk, 不进主 bundle
const Aurora = lazy(() => import('../../components/reactbits/Aurora'))
import type { DashboardOverview } from '../../types/dashboard'
import './home.css'

const WEEKDAYS_KEY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

interface GridEntry {
  key: string
  label: string
  icon: ReactNode
  iconBg: string
  path: string
  badge?: number
}

/**
 * 宫格入口 → 所需权限前缀(后端 permission code 的前两段,如 crm:lead)。
 * 权限来源与 RBAC 一致(/system/auth/permissions);超管为 '*';未列出的入口不设限。
 * 只做「有无入口」的粗过滤,细粒度操作限制仍由接口层 403 兜底。
 */
const ENTRY_PERM: Record<string, string> = {
  lead: 'crm:lead',
  'lead-pool': 'crm:lead-pool',
  customer: 'crm:customer',
  'customer-pool': 'crm:pool',
  opp: 'crm:opportunity',
  contract: 'crm:contract',
  'follow-plan': 'crm:follow',
  ticket: 'crm:ticket',
  product: 'crm:product',
  approval: 'approval:',
  purchase: 'psi:purchase-order',
  sales: 'psi:sales-order',
  stock: 'psi:stock',
  movement: 'psi:movement',
  supplier: 'psi:supplier',
  warehouse: 'psi:warehouse',
  asset: 'psi:asset',
  'purchase-return': 'psi:purchase-return',
  'sales-return': 'psi:sales-return',
  'stock-in': 'psi:stock-order',
  'stock-out': 'psi:stock-order',
  expense: 'oa:expense',
  trip: 'oa:trip',
  loan: 'oa:loan',
  worklog: 'oa:worklog',
  schedule: 'oa:schedule',
  meeting: 'oa:meeting',
  notice: 'oa:notice',
  receivable: 'finance:receivable',
  account: 'finance:account',
  voucher: 'finance:voucher',
  invoice: 'finance:invoice',
  project: 'project:list',
  kb: 'kb:document',
  cloud: 'cloud:file',
  marketing: 'marketing:geo',
  aibot: 'aibot:',
  employee: 'hrm:employee',
  leave: 'oa:leave',
  department: 'hrm:department',
  position: 'hrm:position',
  performance: 'hrm:performance',
  job: 'hrm:recruitment',
  'attendance-summary': 'hrm:attendance',
  payroll: 'hrm:payroll-config',
}

/** React Bits FadeContent 包裹的分组宫格区(滚动到视口才显现); 模块级定义避免每次渲染重挂载 */
function FadeSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  if (!children) return null
  return (
    <FadeContent duration={500}>
      <div className="home-section">
        <div className="home-section-title">{title}</div>
        {children}
      </div>
    </FadeContent>
  )
}

export default function Home() {
  const profile = useAuthStore((s) => s.profile)
  const permissions = useAuthStore((s) => s.permissions)
  const navigate = useNavigate()
  const { t } = useTranslation('home')

  /** 入口是否可见:无权限要求恒可见;超管 '*';否则任一权限以所需前缀开头 */
  const canSee = (key: string) => {
    const need = ENTRY_PERM[key]
    if (!need) return true
    return permissions.includes('*') || permissions.some((p) => p.startsWith(need))
  }

  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [todoCount, setTodoCount] = useState(0)
  const [todoList, setTodoList] = useState<{ id: number; title: string; created_at: string }[]>([])
  const [todoFailed, setTodoFailed] = useState(false)

  useEffect(() => {
    getDashboardOverview()
      .then(setOverview)
      .catch(() => {})
    listTodos({ page: 1, page_size: 3 })
      .then((res) => {
        setTodoCount(res.total)
        setTodoList(
          (res.list ?? [])
            .filter((item) => item.instance != null)
            .map((item) => ({
              id: item.instance!.id,
              title: item.instance!.resource_title || item.instance!.form_type_label || t('approval.fallback'),
              created_at: item.created_at,
            })),
        )
      })
      .catch(() => setTodoFailed(true))
  }, [])

  const now = new Date()
  const dateStr = t('calendar.date', {
    month: now.getMonth() + 1,
    day: now.getDate(),
    weekday: t(`calendar.weekday.${WEEKDAYS_KEY[now.getDay()]}`),
  })

  const ov = overview
  // num 有值时走 React Bits CountUp 数字滚动; 否则(如回款的 compact 格式)静态渲染
  const stats: { label: string; value: string; num?: number }[] = ov
    ? [
        { label: t('ov.customer'), value: String(ov.customer_total), num: ov.customer_total },
        { label: t('ov.opportunity'), value: String(ov.opportunity_total), num: ov.opportunity_total },
        { label: t('ov.contract'), value: String(ov.contract_total), num: ov.contract_total },
        {
          label: t('ov.received'),
          value: Number(ov.received_amount || '0').toLocaleString('zh-CN', { notation: 'compact' }),
        },
      ]
    : []

  // 数据看板(移动端独有,独立分组置顶)
  const dashboardEntries: GridEntry[] = [
    { key: 'dashboard', label: t('entry.dashboard'), icon: <DashboardOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/dashboard' },
  ]

  // 客户管理(对齐后台顶级目录,线索在客户前)
  const crmEntries: GridEntry[] = [
    { key: 'lead', label: t('entry.lead'), icon: <AimOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/lead' },
    { key: 'lead-pool', label: t('entry.leadPool'), icon: <GlobalOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/lead/pool' },
    { key: 'customer', label: t('entry.customer'), icon: <TeamOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/customer' },
    { key: 'customer-pool', label: t('entry.customerPool'), icon: <GlobalOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/customer/pool' },
    { key: 'opp', label: t('entry.opportunity'), icon: <RiseOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/opportunity' },
    { key: 'contract', label: t('entry.contract'), icon: <FileProtectOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/contract' },
    { key: 'follow-plan', label: t('entry.followPlan'), icon: <ScheduleOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/follow-plan' },
    { key: 'ticket', label: t('entry.ticket'), icon: <CustomerServiceOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/ticket' },
    { key: 'product', label: t('entry.product'), icon: <AppstoreOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/product' },
  ]

  // 审批中心
  const approvalEntries: GridEntry[] = [
    {
      key: 'approval',
      label: t('entry.approval'),
      icon: <AuditOutlined />,
      iconBg: 'var(--icon-bg-approval)',
      path: '/approval',
      badge: todoCount || undefined,
    },
  ]

  // 进销存宫格
  const psiEntries: GridEntry[] = [
    { key: 'purchase', label: t('entry.purchase'), icon: <ShoppingCartOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/psi/purchase' },
    { key: 'sales', label: t('entry.sales'), icon: <ShopOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/psi/sales' },
    { key: 'stock', label: t('entry.stock'), icon: <DatabaseOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/psi/stock' },
    { key: 'movement', label: t('entry.movement'), icon: <SwapOutlined />, iconBg: 'var(--icon-bg-approval)', path: '/psi/movement' },
    { key: 'supplier', label: t('entry.supplier'), icon: <TruckOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/psi/supplier' },
    { key: 'warehouse', label: t('entry.warehouse'), icon: <HomeOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/psi/warehouse' },
    { key: 'asset', label: t('entry.asset'), icon: <GoldOutlined />, iconBg: 'var(--icon-bg-settings)', path: '/psi/asset' },
    { key: 'purchase-return', label: t('entry.purchaseReturn'), icon: <RollbackOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/psi/purchase-return' },
    { key: 'sales-return', label: t('entry.salesReturn'), icon: <RollbackOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/psi/sales-return' },
    { key: 'stock-in', label: t('entry.stockIn'), icon: <ImportOutlined />, iconBg: 'var(--icon-bg-approval)', path: '/psi/stock-in' },
    { key: 'stock-out', label: t('entry.stockOut'), icon: <ExportOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/psi/stock-out' },
  ]

  // OA 办公宫格
  const oaEntries: GridEntry[] = [
    { key: 'expense', label: t('entry.expense'), icon: <MoneyCollectOutlined />, iconBg: 'var(--icon-bg-approval)', path: '/expense' },
    { key: 'trip', label: t('entry.trip'), icon: <CompassOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/trip' },
    { key: 'loan', label: t('entry.loan'), icon: <WalletOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/loan' },
    { key: 'worklog', label: t('entry.worklog'), icon: <EditOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/work-log' },
    { key: 'schedule', label: t('entry.schedule'), icon: <CalendarOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/schedule' },
    { key: 'meeting', label: t('entry.meeting'), icon: <VideoCameraOutlined />, iconBg: 'var(--icon-bg-approval)', path: '/meeting' },
    { key: 'news', label: t('entry.news'), icon: <ReadOutlined />, iconBg: 'var(--icon-bg-news)', path: '/news' },
    { key: 'notice', label: t('entry.notice'), icon: <SoundOutlined />, iconBg: 'var(--icon-bg-notice)', path: '/notice' },
  ]

  // 财务管理
  const financeEntries: GridEntry[] = [
    { key: 'receivable', label: t('entry.receivable'), icon: <AccountBookOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/finance/receivable' },
    { key: 'account', label: t('entry.account'), icon: <ProfileOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/finance/account' },
    { key: 'voucher', label: t('entry.voucher'), icon: <FileDoneOutlined />, iconBg: 'var(--icon-bg-approval)', path: '/finance/voucher' },
    { key: 'invoice', label: t('entry.invoice'), icon: <FileTextOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/finance/invoice' },
  ]

  // 项目管理
  const projectEntries: GridEntry[] = [
    { key: 'project', label: t('entry.project'), icon: <ProjectOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/project' },
  ]

  // 知识库
  const kbEntries: GridEntry[] = [
    { key: 'kb', label: t('entry.kb'), icon: <BookOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/kb' },
  ]

  // 网盘
  const cloudEntries: GridEntry[] = [
    { key: 'cloud', label: t('entry.cloud'), icon: <CloudOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/cloud' },
  ]

  // AI 营销 / AI 助手(移动端精简版:营销=选题审批+稿件推送,助手=访客与对话)
  const aiEntries: GridEntry[] = [
    { key: 'marketing', label: t('entry.marketing'), icon: <RiseOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/marketing' },
    { key: 'aibot', label: t('entry.aibot'), icon: <RobotOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/aibot' },
  ]

  // 人事宫格
  const hrmEntries: GridEntry[] = [
    { key: 'employee', label: t('entry.employee'), icon: <UserOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/hrm/employee' },
    { key: 'leave', label: t('entry.leave'), icon: <RestOutlined />, iconBg: 'var(--icon-bg-approval)', path: '/hrm/leave' },
    { key: 'clock', label: t('entry.clock'), icon: <ClockCircleOutlined />, iconBg: 'var(--icon-bg-success, var(--brand))', path: '/clock' },
    { key: 'department', label: t('entry.department'), icon: <ApartmentOutlined />, iconBg: 'var(--icon-bg-crm)', path: '/hrm/department' },
    { key: 'position', label: t('entry.position'), icon: <IdcardOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/hrm/position' },
    { key: 'performance', label: t('entry.performance'), icon: <TrophyOutlined />, iconBg: 'var(--icon-bg-opp)', path: '/hrm/performance' },
    { key: 'job', label: t('entry.job'), icon: <UserAddOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/hrm/job' },
    { key: 'attendance-summary', label: t('entry.attendanceSummary'), icon: <CarryOutOutlined />, iconBg: 'var(--icon-bg-approval)', path: '/hrm/attendance-summary' },
    { key: 'payroll', label: t('entry.payroll'), icon: <PayCircleOutlined />, iconBg: 'var(--icon-bg-contract)', path: '/hrm/payroll' },
  ]

  // 宫格必须由 .home-grid(display:grid 4列) 包裹; 11-04 React Bits 改造时容器丢失导致图标竖排成一条线
  // 按当前用户权限过滤入口(与后端 RBAC 同源),无可见项时整块不渲染
  const renderGrid = (entries: GridEntry[]) => {
    const visible = entries.filter((e) => canSee(e.key))
    if (visible.length === 0) return null
    return (
      <div className="home-grid">
        {visible.map((e) => (
          <div
            key={e.key}
            className="home-grid-item"
            onClick={() => navigate(e.path)}
          >
            <div className="home-grid-icon" style={{ background: e.iconBg, color: 'var(--brand)' }}>
              {e.icon}
              {e.badge ? <span className="home-grid-badge">{e.badge > 99 ? '99+' : e.badge}</span> : null}
            </div>
            <span className="home-grid-label">{e.label}</span>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="home-page">
      {/* 顶部品牌区 */}
      <div className="home-header">
        {/* React Bits Aurora: 弱化极光叠在品牌渐变上(蓝系 hex 浅深主题通用; 无 WebGL 时为空) */}
        <div className="home-header-aurora" aria-hidden>
          <Suspense fallback={null}>
            <Aurora colorStops={['#597ef7', '#1d39c4', '#2f54eb']} amplitude={0.9} blend={0.5} speed={0.5} />
          </Suspense>
        </div>
        <div className="home-brand-row">
          <div>
            <div className="home-greet">
              <GradientText as="span" colors={['#ffffff', '#a9c9ff', '#ffffff']} animationSpeed={6}>
                {t('greeting', { name: profile?.nickname || profile?.username || t('fallbackUser') })}
              </GradientText>
            </div>
            <div className="home-date">
              <ShinyText text={dateStr} speed={3} delay={2} color="rgba(255,255,255,0.8)" shineColor="#ffffff" />
            </div>
          </div>
          <div
            className="home-avatar"
            style={{
              background: 'rgba(255,255,255,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
              fontWeight: 600,
            }}
            onClick={() => navigate('/mine')}
          >
            {profile?.nickname?.[0] || profile?.username?.[0] || 'U'}
          </div>
        </div>
      </div>

      {/* 核心指标(React Bits: 数字走 CountUp 滚动, 非 number 回退静态文本) */}
      {stats.length > 0 && (
        <FadeContent duration={500}>
          <div className="home-stats">
            {stats.map((s) => (
              <div className="home-stat" key={s.label}>
                <div className="home-stat-value">
                  {typeof s.num === 'number' ? <CountUp to={s.num} duration={1.5} /> : s.value}
                </div>
                <div className="home-stat-label">{s.label}</div>
              </div>
            ))}
          </div>
        </FadeContent>
      )}

      {/* 数据看板(移动端独有); FadeContent 滚动显现 */}
      <FadeSection title={t('section.dashboard')}>{renderGrid(dashboardEntries)}</FadeSection>

      {/* AI 营销 / AI 助手 */}
      <FadeSection title={t('section.ai')}>{renderGrid(aiEntries)}</FadeSection>

      {/* 以下分组顺序与 admin 一级菜单一致(官网内容/营销在前,mobile 无官网) */}
      {/* 客户管理 */}
      <FadeSection title={t('section.crm')}>{renderGrid(crmEntries)}</FadeSection>

      {/* 进销存 */}
      <FadeSection title={t('section.psi')}>{renderGrid(psiEntries)}</FadeSection>

      {/* 财务管理 */}
      <FadeSection title={t('section.finance')}>{renderGrid(financeEntries)}</FadeSection>

      {/* 人事管理 */}
      <FadeSection title={t('section.hrm')}>{renderGrid(hrmEntries)}</FadeSection>

      {/* 办公中心 */}
      <FadeSection title={t('section.oa')}>{renderGrid(oaEntries)}</FadeSection>

      {/* 审批中心 */}
      <FadeSection title={t('section.approval')}>{renderGrid(approvalEntries)}</FadeSection>

      {/* 项目管理 */}
      <FadeSection title={t('section.project')}>{renderGrid(projectEntries)}</FadeSection>

      {/* 知识库 */}
      <FadeSection title={t('section.kb')}>{renderGrid(kbEntries)}</FadeSection>

      {/* 网盘 */}
      <FadeSection title={t('section.cloud')}>{renderGrid(cloudEntries)}</FadeSection>


      {/* 审批待办预览 */}
      <div className="home-section">
        <div className="home-section-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {t('todo.title')}
            {todoCount > 0 && (
              <Badge content={todoCount > 99 ? '99+' : todoCount} style={{ '--right': '-8px' } as CSSProperties} />
            )}
          </span>
          <span
            style={{ float: 'right', fontSize: 13, fontWeight: 400, color: 'var(--brand)', cursor: 'pointer' }}
            onClick={() => navigate('/approval')}
          >
            {t('todo.all')}
          </span>
        </div>
        {todoFailed ? (
          <div className="home-empty">
            <ErrorBlock status="empty" description={t('todo.loadFailed')} />
          </div>
        ) : todoList.length === 0 ? (
          <div className="home-empty">{t('todo.empty')}</div>
        ) : (
          todoList.map((item) => (
            <div key={item.id} className="home-todo-item" onClick={() => navigate(`/approval/${item.id}`)}>
              <div className="home-todo-title">
                <span>{item.title}</span>
                <span className="home-todo-time">{item.created_at?.slice(5, 16) || ''}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
