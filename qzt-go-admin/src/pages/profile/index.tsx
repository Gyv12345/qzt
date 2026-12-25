import { useEffect, useRef, useState } from 'react'
import { Avatar, Button, Card, Col, Descriptions, Row, Space, Spin, Statistic, Tabs, Tag, theme, Typography } from 'antd'
import { ArrowLeftOutlined, CheckCircleOutlined, EditOutlined } from '@ant-design/icons'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../stores/auth'
import { getDashboardOverview } from '../../services/dashboard'
import { BasicInfoTab, PasswordTab, TwoFactorTab, DeviceTab, WecomTab, ApiKeyTab } from '../../components/layout/ProfileCenter'
import type { DashboardOverview } from '../../types/dashboard'

export default function ProfilePage() {
  const profile = useAuthStore((s) => s.profile)
  const { token } = theme.useToken()
  const navigate = useNavigate()
  const { t } = useTranslation('profile')
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('basic')
  const tabsRef = useRef<HTMLDivElement>(null)

  // 「编辑资料」按钮:切到基本信息 tab 并滚动聚焦到右栏编辑区
  const focusEdit = () => {
    setActiveTab('basic')
    tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    getDashboardOverview()
      .then(setOverview)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const joinDate = profile?.created_at ? new Date(profile.created_at).getFullYear() : null

  const stats = overview
    ? [
        { title: t('stats.customers'), value: overview.customer_total, path: '/crm/customer' },
        { title: t('stats.opportunities'), value: overview.opportunity_total, path: '/crm/opportunity' },
        { title: t('stats.contracts'), value: overview.contract_total, path: '/crm/contract' },
        { title: t('stats.approvalPending'), value: overview.approval_pending, path: '/approval/todo' },
      ]
    : []

  return (
    <div style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      {/* ── 顶部导航栏 ── */}
      <div
        style={{
          background: token.colorBgContainer,
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate(-1)}
          style={{ fontSize: 16 }}
        />
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t('title')}
        </Typography.Title>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
        {/* ── 个人名片 ── */}
        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
            <Avatar size={80} src={profile?.avatar || undefined}>
              {profile?.nickname?.[0] || profile?.username?.[0]}
            </Avatar>
            <div style={{ flex: 1, minWidth: 200 }}>
              <Space align="center" size={12}>
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {profile?.nickname || t('fallbackUser')}
                </Typography.Title>
                <Typography.Text type="secondary">@{profile?.username}</Typography.Text>
              </Space>
              <div style={{ marginTop: 8 }}>
                <Space size={[4, 8]} wrap>
                  {profile?.roles?.map((r) => (
                    <Tag color="blue" key={r.id}>{r.name}</Tag>
                  ))}
                  {profile?.wecom_user_id ? (
                    <Tag color="green" icon={<CheckCircleOutlined />}>{t('wecomLinked')}</Tag>
                  ) : (
                    <Tag>{t('wecomUnlinked')}</Tag>
                  )}
                  {joinDate && <Tag>{t('joinedIn', { year: joinDate })}</Tag>}
                </Space>
              </div>
            </div>
            <Button
              type="primary"
              icon={<EditOutlined />}
              onClick={focusEdit}
            >
              {t('editProfile')}
            </Button>
          </div>
        </Card>

        <Row gutter={[16, 16]}>
          {/* ── 左栏 ── */}
          <Col xs={24} lg={8}>
            <Card title={t('info.title')} style={{ marginBottom: 16 }}>
              <Descriptions column={1} size="small">
                <Descriptions.Item label={t('info.nickname')}>{profile?.nickname || '-'}</Descriptions.Item>
                <Descriptions.Item label={t('info.username')}>{profile?.username || '-'}</Descriptions.Item>
                <Descriptions.Item label={t('info.email')}>{profile?.email || '-'}</Descriptions.Item>
                <Descriptions.Item label={t('info.phone')}>{profile?.phone || '-'}</Descriptions.Item>
                <Descriptions.Item label={t('info.roles')}>
                  {profile?.roles?.map((r) => r.name).join('、') || '-'}
                </Descriptions.Item>
                <Descriptions.Item label={t('info.wecom')}>
                  {profile?.wecom_user_id || t('info.unbound')}
                </Descriptions.Item>
                <Descriptions.Item label={t('info.joinedAt')}>
                  {profile?.created_at?.slice(0, 10) || '-'}
                </Descriptions.Item>
              </Descriptions>
            </Card>

            {profile?.employee && (
              <Card title={t('employee.title')} style={{ marginBottom: 16 }}>
                <Descriptions column={1} size="small">
                  <Descriptions.Item label={t('employee.empNo')}>{profile.employee.emp_no || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('employee.name')}>{profile.employee.name || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('employee.dept')}>{profile.employee.dept_name || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('employee.position')}>{profile.employee.pos_name || '-'}</Descriptions.Item>
                  <Descriptions.Item label={t('employee.entryDate')}>{profile.employee.entry_date?.slice(0, 10) || '-'}</Descriptions.Item>
                </Descriptions>
              </Card>
            )}

            <Card title={t('myData')}>
              {loading ? (
                <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
              ) : (
                <Row gutter={[16, 16]}>
                  {stats.map((s) => (
                    <Col span={12} key={s.title}>
                      <Link to={s.path}>
                        <Statistic
                          title={s.title}
                          value={s.value}
                          valueStyle={{ fontSize: 22, fontWeight: 600 }}
                        />
                      </Link>
                    </Col>
                  ))}
                </Row>
              )}
            </Card>
          </Col>

          {/* ── 右栏：Tabs ── */}
          <Col xs={24} lg={16}>
            <div ref={tabsRef}>
            <Card>
              <Tabs
                activeKey={activeTab}
                onChange={setActiveTab}
                items={[
                  { key: 'basic', label: t('tabs.basic'), children: <BasicInfoTab /> },
                  { key: 'password', label: t('tabs.password'), children: <PasswordTab /> },
                  { key: 'twofa', label: t('tabs.twofa'), children: <TwoFactorTab /> },
                  { key: 'devices', label: t('tabs.device'), children: <DeviceTab /> },
                  { key: 'wecom', label: t('tabs.wecom'), children: <WecomTab /> },
                  { key: 'apikey', label: 'API Key', children: <ApiKeyTab /> },
                ]}
              />
            </Card>
            </div>
          </Col>
        </Row>
      </div>
    </div>
  )
}
