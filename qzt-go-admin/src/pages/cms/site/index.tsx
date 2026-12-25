import { useEffect, useState } from 'react'
import { App, Button, Card, Form, Space, Steps, Typography } from 'antd'
import { ProForm, ProFormText } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import ImageUpload from '../../../components/ImageUpload'
import StaticDeployCard from '../../../components/StaticDeployCard'
import { getSiteConfig, updateSiteConfig } from '../../../services/system'
import type { UpdateSiteConfigRequest } from '../../../types'

type SiteFormValues = UpdateSiteConfigRequest

/** 分步表单: 每步独立保存(只提交本步字段, 空串可清空字段)。 */
const STEPS: {
  title: string
  note: string
  keys: (keyof UpdateSiteConfigRequest)[]
}[] = [
  {
    title: '品牌信息',
    note: '站点名称、Logo、浏览器图标与 AI 工具接入地址',
    keys: ['site_name', 'logo_url', 'favicon_url', 'mcp_url'],
  },
  {
    title: '联系方式',
    note: '显示在官网页脚, 供客户联系',
    keys: ['contact_phone', 'contact_email', 'contact_address', 'work_hours'],
  },
  {
    title: '备案与版权',
    note: '显示在官网页脚底部的工信部/公安备案与版权声明',
    keys: ['icp_beian', 'public_security_beian', 'public_security_beian_url', 'copyright'],
  },
]

export default function SiteConfigPage() {
  const { message } = App.useApp()
  const [form] = Form.useForm<SiteFormValues>()
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const loadConfig = async () => {
    setLoading(true)
    try {
      const res = await getSiteConfig()
      form.setFieldsValue(res as SiteFormValues)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfig()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSave = async () => {
    const keys = STEPS[step].keys
    try {
      await form.validateFields(keys as string[])
    } catch {
      return
    }
    const values = form.getFieldsValue(true) as Record<string, unknown>
    const payload: Record<string, unknown> = {}
    for (const k of keys) {
      // 显式提交空串以支持清空字段(后端按字段是否存在判断是否覆盖)
      payload[k] = (values[k] as string | undefined) ?? ''
    }
    setSaving(true)
    try {
      await updateSiteConfig(payload as UpdateSiteConfigRequest)
      message.success(`「${STEPS[step].title}」已保存`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Space direction="vertical" size={16} style={{ display: 'flex' }}>
      <Card
        loading={loading}
        title="官网设置"
        extra={<Typography.Text type="secondary">分步填写, 每步独立保存</Typography.Text>}
      >
        <Steps
          current={step}
          onChange={setStep}
          items={STEPS.map((s) => ({ title: s.title, description: s.note }))}
          style={{ marginBottom: 24 }}
        />
        <ProForm<SiteFormValues>
          form={form}
          grid
          submitter={false}
          onFinish={handleSave}
        >
          {/* 步骤 1 · 品牌信息 */}
          <div style={{ display: step === 0 ? 'contents' : 'none' }}>
            <ProFormText
              name="site_name"
              label="站点名称"
              tooltip="企业/产品名, 显示在官网页眉页脚、浏览器标签和后台登录页"
              colProps={{ span: 12 }}
            />
            <ProForm.Item name="logo_url" label="网站 Logo" tooltip="官网页眉/页脚展示; 后台顶栏和登录页也会自动使用" colProps={{ span: 12 }}>
              <ImageUpload folder="site" />
            </ProForm.Item>
            <ProForm.Item
              name="favicon_url"
              label="网站图标"
              tooltip="浏览器标签页上显示的小图标, 建议正方形 PNG/ICO; 留空则用 Logo"
              colProps={{ span: 12 }}
            >
              <ImageUpload folder="site" accept="image/x-icon,image/png" />
            </ProForm.Item>
            <ProFormText
              name="mcp_url"
              label="AI 工具接入地址"
              placeholder="如 https://your-domain.com/mcp"
              tooltip="个人中心「API 密钥」页下发给 AI 工具(Claude/Cursor 等)的连接地址; 私有化部署填你的域名根 + /mcp, 留空则自动用当前站点地址 + /mcp"
              colProps={{ span: 12 }}
            />
          </div>

          {/* 步骤 2 · 联系方式 */}
          <div style={{ display: step === 1 ? 'contents' : 'none' }}>
            <ProFormText name="contact_phone" label="联系电话" colProps={{ span: 12 }} />
            <ProFormText name="contact_email" label="联系邮箱" colProps={{ span: 12 }} />
            <ProFormText name="contact_address" label="联系地址" colProps={{ span: 12 }} />
            <ProFormText name="work_hours" label="工作时间" placeholder="如 周一至周五 9:00-18:00" colProps={{ span: 12 }} />
          </div>

          {/* 步骤 3 · 备案与版权 */}
          <div style={{ display: step === 2 ? 'contents' : 'none' }}>
            <ProFormText
              name="icp_beian"
              label="官网备案号"
              tooltip="ICP 备案号, 工信部要求官网展示, 如 京ICP备12345678号"
              placeholder="如 京ICP备12345678号"
              colProps={{ span: 12 }}
            />
            <ProFormText
              name="public_security_beian"
              label="公安备案号"
              placeholder="如 京公网安备11010502099999号"
              colProps={{ span: 12 }}
            />
            <ProFormText
              name="public_security_beian_url"
              label="公安备案链接"
              placeholder="留空则跳转公安部备案官网"
              colProps={{ span: 12 }}
            />
            <ProFormText
              name="copyright"
              label="版权信息"
              placeholder="留空则显示 © 年份 + 站点名称"
              colProps={{ span: 12 }}
            />
          </div>
        </ProForm>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
          <Button disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
            上一步
          </Button>
          <Space>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              切换步骤不会丢失未保存内容, 需点击「保存本步」才写入
            </Typography.Text>
            <Auth perm="system:site:save">
              <Button type="primary" loading={saving} onClick={handleSave}>
                保存本步
              </Button>
            </Auth>
            <Button disabled={step === STEPS.length - 1} onClick={() => setStep((s) => s + 1)}>
              下一步
            </Button>
          </Space>
        </div>
      </Card>
      {/* 发布卡片不套 Auth: 约定码未登记进菜单, hasPerm 恒 false 会误杀超管;
          权限由后端 Casbin 兜底(超管短路, 普通角色 403) */}
      <StaticDeployCard targets={['cms']} />
    </Space>
  )
}
