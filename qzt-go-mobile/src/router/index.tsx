import { lazy, Suspense, useEffect, useMemo, useState, type ReactElement } from 'react'
import { Navigate, useRoutes, type RouteObject } from 'react-router-dom'
import { Button, ErrorBlock, SpinLoading } from 'antd-mobile'
import { useAuthStore } from '../stores/auth'
import { fetchUserInfo } from '../services/auth'
import TabBarLayout from '../layouts/TabBarLayout'
import Login from '../pages/login'
import Home from '../pages/home'
import Mine from '../pages/mine'
import Messages from '../pages/messages'
import WecomBind from '../pages/wecom-bind'
import WecomLogin from '../pages/wecom-login'
import WechatLogin from '../pages/wechat-login'
import NotFound from '../pages/error/404'

// 业务详情页懒加载(减少首屏体积)
const CustomerList = lazy(() => import('../pages/customer'))
const CustomerDetail = lazy(() => import('../pages/customer/detail'))
const CustomerPool = lazy(() => import('../pages/customer/pool'))
const LeadList = lazy(() => import('../pages/lead'))
const LeadDetail = lazy(() => import('../pages/lead/detail'))
const LeadPool = lazy(() => import('../pages/lead/pool'))
const OpportunityList = lazy(() => import('../pages/opportunity'))
const OpportunityDetail = lazy(() => import('../pages/opportunity/detail'))
const ContractList = lazy(() => import('../pages/contract'))
const ContractDetail = lazy(() => import('../pages/contract/detail'))
const ApprovalList = lazy(() => import('../pages/approval'))
const ApprovalDetail = lazy(() => import('../pages/approval/detail'))
const WechatBindPage = lazy(() => import('../pages/wechat-bind'))
const NewsList = lazy(() => import('../pages/news'))
const NewsDetail = lazy(() => import('../pages/news/detail'))
const NoticeList = lazy(() => import('../pages/notice'))
const NoticeDetail = lazy(() => import('../pages/notice/detail'))
// OA 办公
const ExpenseList = lazy(() => import('../pages/expense'))
const ExpenseDetail = lazy(() => import('../pages/expense/detail'))
const TripList = lazy(() => import('../pages/trip'))
const TripDetail = lazy(() => import('../pages/trip/detail'))
const LoanList = lazy(() => import('../pages/loan'))
const LoanDetail = lazy(() => import('../pages/loan/detail'))
// 财务
const ReceivableList = lazy(() => import('../pages/finance/receivable'))
const ReceivableDetail = lazy(() => import('../pages/finance/receivable/detail'))
const AccountList = lazy(() => import('../pages/finance/account'))
const VoucherList = lazy(() => import('../pages/finance/voucher'))
const VoucherDetail = lazy(() => import('../pages/finance/voucher/detail'))
const InvoiceList = lazy(() => import('../pages/finance/invoice'))
const InvoiceDetail = lazy(() => import('../pages/finance/invoice/detail'))
// 项目
const ProjectList = lazy(() => import('../pages/project'))
const ProjectDetail = lazy(() => import('../pages/project/detail'))
// HRM
const EmployeeList = lazy(() => import('../pages/hrm/employee'))
const EmployeeDetail = lazy(() => import('../pages/hrm/employee/detail'))
const LeaveList = lazy(() => import('../pages/hrm/leave'))
const LeaveDetail = lazy(() => import('../pages/hrm/leave/detail'))
const ClockPage = lazy(() => import('../pages/clock'))
const MySchedulePage = lazy(() => import('../pages/hrm/my-schedule'))
const DepartmentList = lazy(() => import('../pages/hrm/department'))
const PositionList = lazy(() => import('../pages/hrm/position'))
const PerformanceList = lazy(() => import('../pages/hrm/performance'))
const PerformanceDetail = lazy(() => import('../pages/hrm/performance/detail'))
const JobList = lazy(() => import('../pages/hrm/job'))
const JobDetail = lazy(() => import('../pages/hrm/job/detail'))
const AttendanceSummaryList = lazy(() => import('../pages/hrm/attendance-summary'))
const PayrollList = lazy(() => import('../pages/hrm/payroll'))
// PSI
const PurchaseList = lazy(() => import('../pages/psi/purchase'))
const PurchaseDetail = lazy(() => import('../pages/psi/purchase/detail'))
const SalesList = lazy(() => import('../pages/psi/sales'))
const SalesDetail = lazy(() => import('../pages/psi/sales/detail'))
const StockList = lazy(() => import('../pages/psi/stock'))
const AssetList = lazy(() => import('../pages/psi/asset'))
const SupplierList = lazy(() => import('../pages/psi/supplier'))
const SupplierDetail = lazy(() => import('../pages/psi/supplier/detail'))
const WarehouseList = lazy(() => import('../pages/psi/warehouse'))
const MovementList = lazy(() => import('../pages/psi/movement'))
const PurchaseReturnList = lazy(() => import('../pages/psi/purchase-return'))
const PurchaseReturnDetail = lazy(() => import('../pages/psi/purchase-return/detail'))
const SalesReturnList = lazy(() => import('../pages/psi/sales-return'))
const SalesReturnDetail = lazy(() => import('../pages/psi/sales-return/detail'))
const StockInList = lazy(() => import('../pages/psi/stock-in'))
const StockInDetail = lazy(() => import('../pages/psi/stock-in/detail'))
const StockOutList = lazy(() => import('../pages/psi/stock-out'))
const StockOutDetail = lazy(() => import('../pages/psi/stock-out/detail'))
const StocktakeList = lazy(() => import('../pages/psi/stocktake'))
const StocktakeDetail = lazy(() => import('../pages/psi/stocktake/detail'))
const StockTransferList = lazy(() => import('../pages/psi/stocktransfer'))
const StockTransferDetail = lazy(() => import('../pages/psi/stocktransfer/detail'))
// CRM 补充
const DashboardPage = lazy(() => import('../pages/dashboard'))
const ProductList = lazy(() => import('../pages/product'))
const ProductDetail = lazy(() => import('../pages/product/detail'))
const TicketList = lazy(() => import('../pages/ticket'))
const TicketDetail = lazy(() => import('../pages/ticket/detail'))
const ContactList = lazy(() => import('../pages/contact'))
// OA 新模块
const FollowPlanList = lazy(() => import('../pages/follow-plan'))
const WorkLogList = lazy(() => import('../pages/work-log'))
const ScheduleList = lazy(() => import('../pages/schedule'))
const MeetingBookingList = lazy(() => import('../pages/meeting'))
const KbDocList = lazy(() => import('../pages/kb'))
const KbDocDetail = lazy(() => import('../pages/kb/detail'))
const CloudPage = lazy(() => import('../pages/cloud'))
// AI 营销 / AI 助手(与 admin 同后端,移动端精简版)
const MarketingPage = lazy(() => import('../pages/marketing'))
const AibotPage = lazy(() => import('../pages/aibot'))

const pageFallback = (
  <div style={{ height: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <SpinLoading style={{ '--size': '36px' }} />
  </div>
)

function RequireAuth({ children }: { children: ReactElement }) {
  const accessToken = useAuthStore((s) => s.accessToken)
  if (!accessToken) return <Navigate to="/login" replace />
  return children
}

/** 深链权限守卫:无对应权限码时回到工作台(宫格入口本就按权限隐藏,防止手输 URL 进入 403 废页) */
function RequirePerm({ perm, children }: { perm: string; children: ReactElement }) {
  const hasPerm = useAuthStore((s) => s.hasPerm)
  if (!hasPerm(perm)) return <Navigate to="/home" replace />
  return children
}

export default function AppRoutes() {
  const { accessToken, userLoaded } = useAuthStore()
  const [loadError, setLoadError] = useState(false)

  // 刷新页面/深链接时,先加载用户信息再进入业务页面
  const needUserInfo = !!accessToken && !userLoaded
  useEffect(() => {
    if (needUserInfo) {
      setLoadError(false)
      fetchUserInfo().catch(() => {
        // 401 由拦截器跳转登录页;其他错误给出重试入口
        setLoadError(true)
      })
    }
  }, [needUserInfo])

  const routes = useMemo<RouteObject[]>(
    () => [
      { path: '/login', element: <Login /> },
      { path: '/auth/wecom/bind', element: <WecomBind /> },
      { path: '/auth/wecom/login', element: <WecomLogin /> },
      { path: '/auth/wechat/callback', element: <WechatLogin /> },
      {
        path: '/',
        element: (
          <RequireAuth>
            <TabBarLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <Navigate to="/home" replace /> },
          { path: '/home', element: <Home /> },
          {
            path: '/dashboard',
            element: (
              <Suspense fallback={pageFallback}>
                <DashboardPage />
              </Suspense>
            ),
          },
          { path: '/messages', element: <Messages /> },
          { path: '/mine', element: <Mine /> },
          {
            path: '/marketing',
            element: (
              <RequirePerm perm="marketing:geo:list">
                <Suspense fallback={pageFallback}>
                  <MarketingPage />
                </Suspense>
              </RequirePerm>
            ),
          },
          {
            path: '/aibot',
            element: (
              <RequirePerm perm="aibot:visitor:list">
                <Suspense fallback={pageFallback}>
                  <AibotPage />
                </Suspense>
              </RequirePerm>
            ),
          },
          {
            path: '/wechat-bind',
            element: (
              <Suspense fallback={pageFallback}>
                <WechatBindPage />
              </Suspense>
            ),
          },
          // 非 TabBar 子路由(仍受 RequireAuth 保护,套 TabBarLayout)
          {
            path: '/customer',
            element: (
              <Suspense fallback={pageFallback}>
                <CustomerList />
              </Suspense>
            ),
          },
          {
            path: '/customer/pool',
            element: (
              <Suspense fallback={pageFallback}>
                <CustomerPool />
              </Suspense>
            ),
          },
          {
            path: '/customer/:id',
            element: (
              <Suspense fallback={pageFallback}>
                <CustomerDetail />
              </Suspense>
            ),
          },
          {
            path: '/lead',
            element: (
              <Suspense fallback={pageFallback}>
                <LeadList />
              </Suspense>
            ),
          },
          {
            path: '/lead/pool',
            element: (
              <Suspense fallback={pageFallback}>
                <LeadPool />
              </Suspense>
            ),
          },
          {
            path: '/lead/:id',
            element: (
              <Suspense fallback={pageFallback}>
                <LeadDetail />
              </Suspense>
            ),
          },
          {
            path: '/opportunity',
            element: (
              <Suspense fallback={pageFallback}>
                <OpportunityList />
              </Suspense>
            ),
          },
          {
            path: '/opportunity/:id',
            element: (
              <Suspense fallback={pageFallback}>
                <OpportunityDetail />
              </Suspense>
            ),
          },
          {
            path: '/contract',
            element: (
              <Suspense fallback={pageFallback}>
                <ContractList />
              </Suspense>
            ),
          },
          {
            path: '/contract/:id',
            element: (
              <Suspense fallback={pageFallback}>
                <ContractDetail />
              </Suspense>
            ),
          },
          {
            path: '/approval',
            element: (
              <Suspense fallback={pageFallback}>
                <ApprovalList />
              </Suspense>
            ),
          },
          {
            path: '/approval/:id',
            element: (
              <Suspense fallback={pageFallback}>
                <ApprovalDetail />
              </Suspense>
            ),
          },
          {
            path: '/expense',
            element: <Suspense fallback={pageFallback}><ExpenseList /></Suspense>,
          },
          {
            path: '/expense/:id',
            element: <Suspense fallback={pageFallback}><ExpenseDetail /></Suspense>,
          },
          {
            path: '/trip',
            element: <Suspense fallback={pageFallback}><TripList /></Suspense>,
          },
          {
            path: '/trip/:id',
            element: <Suspense fallback={pageFallback}><TripDetail /></Suspense>,
          },
          {
            path: '/loan',
            element: <Suspense fallback={pageFallback}><LoanList /></Suspense>,
          },
          {
            path: '/loan/:id',
            element: <Suspense fallback={pageFallback}><LoanDetail /></Suspense>,
          },
          {
            path: '/finance/receivable',
            element: <Suspense fallback={pageFallback}><ReceivableList /></Suspense>,
          },
          {
            path: '/finance/receivable/:id',
            element: <Suspense fallback={pageFallback}><ReceivableDetail /></Suspense>,
          },
          {
            path: '/finance/account',
            element: <Suspense fallback={pageFallback}><AccountList /></Suspense>,
          },
          {
            path: '/finance/voucher',
            element: <Suspense fallback={pageFallback}><VoucherList /></Suspense>,
          },
          {
            path: '/finance/voucher/:id',
            element: <Suspense fallback={pageFallback}><VoucherDetail /></Suspense>,
          },
          {
            path: '/finance/invoice',
            element: <Suspense fallback={pageFallback}><InvoiceList /></Suspense>,
          },
          {
            path: '/finance/invoice/:id',
            element: <Suspense fallback={pageFallback}><InvoiceDetail /></Suspense>,
          },
          {
            path: '/project',
            element: <Suspense fallback={pageFallback}><ProjectList /></Suspense>,
          },
          {
            path: '/project/:id',
            element: <Suspense fallback={pageFallback}><ProjectDetail /></Suspense>,
          },
          {
            path: '/hrm/employee',
            element: <Suspense fallback={pageFallback}><EmployeeList /></Suspense>,
          },
          {
            path: '/hrm/employee/:id',
            element: <Suspense fallback={pageFallback}><EmployeeDetail /></Suspense>,
          },
          {
            path: '/hrm/leave',
            element: <Suspense fallback={pageFallback}><LeaveList /></Suspense>,
          },
          {
            path: '/hrm/leave/:id',
            element: <Suspense fallback={pageFallback}><LeaveDetail /></Suspense>,
          },
          {
            path: '/hrm/department',
            element: <Suspense fallback={pageFallback}><DepartmentList /></Suspense>,
          },
          {
            path: '/hrm/position',
            element: <Suspense fallback={pageFallback}><PositionList /></Suspense>,
          },
          {
            path: '/hrm/performance',
            element: <Suspense fallback={pageFallback}><PerformanceList /></Suspense>,
          },
          {
            path: '/hrm/performance/:id',
            element: <Suspense fallback={pageFallback}><PerformanceDetail /></Suspense>,
          },
          {
            path: '/hrm/job',
            element: <Suspense fallback={pageFallback}><JobList /></Suspense>,
          },
          {
            path: '/hrm/job/:id',
            element: <Suspense fallback={pageFallback}><JobDetail /></Suspense>,
          },
          {
            path: '/hrm/attendance-summary',
            element: <Suspense fallback={pageFallback}><AttendanceSummaryList /></Suspense>,
          },
          {
            path: '/hrm/payroll',
            element: <Suspense fallback={pageFallback}><PayrollList /></Suspense>,
          },
          {
            path: '/clock',
            element: <Suspense fallback={pageFallback}><ClockPage /></Suspense>,
          },
          {
            path: '/hrm/my-schedule',
            element: <Suspense fallback={pageFallback}><MySchedulePage /></Suspense>,
          },
          {
            path: '/psi/purchase',
            element: <Suspense fallback={pageFallback}><PurchaseList /></Suspense>,
          },
          {
            path: '/psi/purchase/:id',
            element: <Suspense fallback={pageFallback}><PurchaseDetail /></Suspense>,
          },
          {
            path: '/psi/sales',
            element: <Suspense fallback={pageFallback}><SalesList /></Suspense>,
          },
          {
            path: '/psi/sales/:id',
            element: <Suspense fallback={pageFallback}><SalesDetail /></Suspense>,
          },
          {
            path: '/psi/stock',
            element: <Suspense fallback={pageFallback}><StockList /></Suspense>,
          },
          {
            path: '/psi/asset',
            element: <Suspense fallback={pageFallback}><AssetList /></Suspense>,
          },
          {
            path: '/psi/supplier',
            element: <Suspense fallback={pageFallback}><SupplierList /></Suspense>,
          },
          {
            path: '/psi/supplier/:id',
            element: <Suspense fallback={pageFallback}><SupplierDetail /></Suspense>,
          },
          {
            path: '/psi/warehouse',
            element: <Suspense fallback={pageFallback}><WarehouseList /></Suspense>,
          },
          {
            path: '/psi/movement',
            element: <Suspense fallback={pageFallback}><MovementList /></Suspense>,
          },
          {
            path: '/psi/purchase-return',
            element: <Suspense fallback={pageFallback}><PurchaseReturnList /></Suspense>,
          },
          {
            path: '/psi/purchase-return/:id',
            element: <Suspense fallback={pageFallback}><PurchaseReturnDetail /></Suspense>,
          },
          {
            path: '/psi/sales-return',
            element: <Suspense fallback={pageFallback}><SalesReturnList /></Suspense>,
          },
          {
            path: '/psi/sales-return/:id',
            element: <Suspense fallback={pageFallback}><SalesReturnDetail /></Suspense>,
          },
          {
            path: '/psi/stock-in',
            element: <Suspense fallback={pageFallback}><StockInList /></Suspense>,
          },
          {
            path: '/psi/stocktake',
            element: <Suspense fallback={pageFallback}><StocktakeList /></Suspense>,
          },
          {
            path: '/psi/stocktake/:id',
            element: <Suspense fallback={pageFallback}><StocktakeDetail /></Suspense>,
          },
          {
            path: '/psi/stocktransfer',
            element: <Suspense fallback={pageFallback}><StockTransferList /></Suspense>,
          },
          {
            path: '/psi/stocktransfer/:id',
            element: <Suspense fallback={pageFallback}><StockTransferDetail /></Suspense>,
          },
          {
            path: '/psi/stock-in/:id',
            element: <Suspense fallback={pageFallback}><StockInDetail /></Suspense>,
          },
          {
            path: '/psi/stock-out',
            element: <Suspense fallback={pageFallback}><StockOutList /></Suspense>,
          },
          {
            path: '/psi/stock-out/:id',
            element: <Suspense fallback={pageFallback}><StockOutDetail /></Suspense>,
          },
          {
            path: '/product',
            element: <Suspense fallback={pageFallback}><ProductList /></Suspense>,
          },
          {
            path: '/product/:id',
            element: <Suspense fallback={pageFallback}><ProductDetail /></Suspense>,
          },
          {
            path: '/ticket',
            element: <Suspense fallback={pageFallback}><TicketList /></Suspense>,
          },
          {
            path: '/ticket/:id',
            element: <Suspense fallback={pageFallback}><TicketDetail /></Suspense>,
          },
          {
            path: '/contact',
            element: <Suspense fallback={pageFallback}><ContactList /></Suspense>,
          },
          {
            path: '/work-log',
            element: <Suspense fallback={pageFallback}><WorkLogList /></Suspense>,
          },
          {
            path: '/follow-plan',
            element: <Suspense fallback={pageFallback}><FollowPlanList /></Suspense>,
          },
          {
            path: '/schedule',
            element: <Suspense fallback={pageFallback}><ScheduleList /></Suspense>,
          },
          {
            path: '/meeting',
            element: <Suspense fallback={pageFallback}><MeetingBookingList /></Suspense>,
          },
          {
            path: '/kb',
            element: <Suspense fallback={pageFallback}><KbDocList /></Suspense>,
          },
          {
            path: '/kb/:id',
            element: <Suspense fallback={pageFallback}><KbDocDetail /></Suspense>,
          },
          {
            path: '/cloud',
            element: <Suspense fallback={pageFallback}><CloudPage /></Suspense>,
          },
          {
            path: '/news',
            element: (
              <Suspense fallback={pageFallback}>
                <NewsList />
              </Suspense>
            ),
          },
          {
            path: '/news/:id',
            element: (
              <Suspense fallback={pageFallback}>
                <NewsDetail />
              </Suspense>
            ),
          },
          {
            path: '/notice',
            element: <Suspense fallback={pageFallback}><NoticeList /></Suspense>,
          },
          {
            path: '/notice/:id',
            element: <Suspense fallback={pageFallback}><NoticeDetail /></Suspense>,
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
    [],
  )

  const element = useRoutes(routes)

  if (needUserInfo) {
    if (loadError) {
      return (
        <div style={{ paddingTop: '30vh' }}>
          <ErrorBlock
            status="default"
            title="用户信息加载失败"
            description="请检查网络或后端服务后重试"
          />
          <div style={{ textAlign: 'center', marginTop: 24 }}>
            <Button color="primary" onClick={() => window.location.reload()}>
              重新加载
            </Button>
          </div>
        </div>
      )
    }
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <SpinLoading style={{ '--size': '48px' }} />
      </div>
    )
  }
  return element
}
