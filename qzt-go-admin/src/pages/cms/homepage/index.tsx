import { useEffect, useState } from 'react'
import { App, Button, Card, Form, Popconfirm, Space, Steps, Typography } from 'antd'
import type { FormListFieldData, FormListOperation } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import { ProForm, ProFormGroup, ProFormList, ProFormSelect, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import ImageUpload from '../../../components/ImageUpload'
import StaticDeployCard from '../../../components/StaticDeployCard'
import { getSiteConfig, updateSiteConfig } from '../../../services/system'
import type { UpdateSiteConfigRequest } from '../../../types'

/** 数字带条目(表单态;存储为 stats_json) */
interface StatItem {
  num?: string
  label?: string
}

/** 优势网格条目(表单态;存储为 modules_json) */
interface ModuleItem {
  icon?: string
  name?: string
  desc?: string
}

type HomeFormValues = UpdateSiteConfigRequest & {
  stats_list?: StatItem[]
  modules_list?: ModuleItem[]
}

/** 分步表单: 3 步各自独立保存(首页精选已拆到产品/客户/用户业务列表页)。 */
const STEPS = [
  { title: '首屏 Hero', note: '主题、主标题、副标题与产品截图' },
  { title: '核心优势与数字', note: '首页模块墙与数字指标' },
  { title: '底部号召', note: '首页底部 CTA 文案' },
]

/** 模块墙可选图标(与官网前台 ICONS map 一一对应,新增图标需同步前端代码) */
const ICON_OPTIONS = [
  { label: '分层(一站式/全覆盖)', value: 'layers' },
  { label: '显示器(全端/PC)', value: 'monitor' },
  { label: '手机(移动端)', value: 'smartphone' },
  { label: '平板', value: 'tablet' },
  { label: '数据库', value: 'database' },
  { label: '消息对话(AI/客服)', value: 'messageCircle' },
  { label: '用户们(客户/团队)', value: 'users' },
  { label: '文件勾选(审批)', value: 'fileCheck' },
  { label: '包裹(库存/产品)', value: 'box' },
  { label: '钱包(财务)', value: 'wallet' },
  { label: '证件(人事)', value: 'idCard' },
  { label: '日历(办公)', value: 'calendar' },
  { label: '看板(项目)', value: 'kanban' },
  { label: '书本(知识)', value: 'book' },
  { label: '云(云盘)', value: 'cloud' },
  { label: '喇叭(营销)', value: 'megaphone' },
  { label: '购物袋(商城)', value: 'bag' },
  { label: '地球(网站)', value: 'globe' },
  { label: '星星(AI/亮点)', value: 'sparkles' },
]

/** 行删除需二次确认: 替换 ProFormList 默认删除图标, 确认后才移除该行(移除后仍需点「保存」提交) */
function confirmDeleteAction(field: FormListFieldData, action: FormListOperation, label: string) {
  return [
    <Popconfirm
      key="delete"
      title={`确认删除${label}?`}
      okText="删除"
      cancelText="取消"
      onConfirm={() => action.remove(field.name)}
    >
      <DeleteOutlined style={{ color: 'var(--ant-color-text-tertiary)', cursor: 'pointer' }} />
    </Popconfirm>,
  ]
}

export default function HomepageConfigPage() {
  const { message } = App.useApp()
  const [form] = Form.useForm<HomeFormValues>()
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const loadConfig = async () => {
    setLoading(true)
    try {
      const res = await getSiteConfig()
      let stats: StatItem[] = []
      let modules: ModuleItem[] = []
      try {
        stats = res.stats_json ? (JSON.parse(res.stats_json) as StatItem[]) : []
      } catch {
        stats = []
      }
      try {
        modules = res.modules_json
          ? (JSON.parse(res.modules_json) as ModuleItem[]).map((m) => ({
              icon: m.icon,
              name: m.name,
              desc: m.desc,
            }))
          : []
      } catch {
        modules = []
      }
      form.setFieldsValue({
        ...(res as HomeFormValues),
        theme: res.theme || 'dark-tech',
        stats_list: stats,
        modules_list: modules,
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfig()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSave = async () => {
    const values = form.getFieldsValue(true) as Record<string, unknown>
    const payload: Record<string, unknown> = {}

    if (step === 0) {
      for (const k of ['theme', 'hero_badge', 'hero_title', 'hero_subtitle', 'hero_shot_url']) {
        payload[k] = (values[k] as string | undefined) ?? ''
      }
    } else if (step === 1) {
      const modules = ((values.modules_list as ModuleItem[] | undefined) ?? [])
        .filter((m) => m?.name)
        .map((m) => ({ icon: m.icon || 'users', name: m.name, desc: m.desc || '' }))
      const stats = ((values.stats_list as StatItem[] | undefined) ?? []).filter((s) => s?.num && s?.label)
      payload.modules_json = JSON.stringify(modules)
      payload.stats_json = JSON.stringify(stats)
      payload.modules_badge = (values.modules_badge as string | undefined) ?? ''
      payload.modules_title = (values.modules_title as string | undefined) ?? ''
      payload.modules_desc = (values.modules_desc as string | undefined) ?? ''
    } else {
      for (const k of ['cta_title', 'cta_highlight', 'cta_subtitle']) {
        payload[k] = (values[k] as string | undefined) ?? ''
      }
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
        title="官网首页"
        extra={<Typography.Text type="secondary">保存首屏/优势/号召后, 需在下方「静态站发布」重新生成官网</Typography.Text>}
      >
        <Steps
          current={step}
          onChange={setStep}
          items={STEPS.map((s) => ({ title: s.title, description: s.note }))}
          style={{ marginBottom: 24 }}
        />

        <Typography.Paragraph type="secondary" style={{ marginTop: -8 }}>
          产品 / 合作伙伴(客户) / 团队成员(用户) 的「上官网」开关与排序已拆到对应业务列表页(仅超管可见)。
        </Typography.Paragraph>

        <ProForm<HomeFormValues> form={form} grid submitter={false} onFinish={handleSave}>
            {/* 步骤 1 · 首屏 Hero */}
            <div style={{ display: step === 0 ? 'contents' : 'none' }}>
              <ProFormSelect
                name="theme"
                label="官网主题"
                tooltip="整套官网视觉风格, 切换即全站换肤(只改变配色, 页面结构由官网首页模板决定)"
                options={[
                  { label: '暖奢风(白底 + 橙红渐变 George 风)', value: 'warm-lux' },
                  { label: '深色科技(深蓝黑底 + 品牌蓝光晕)', value: 'dark-tech' },
                  { label: '明亮企业(白底大留白 + 品牌蓝)', value: 'light-clean' },
                ]}
                colProps={{ span: 12 }}
              />
              <ProFormText
                name="hero_badge"
                label="首屏小标签"
                placeholder="如 私有化部署 · 数据归企业所有"
                colProps={{ span: 12 }}
              />
              <ProFormText
                name="hero_title"
                label="首屏主标题"
                placeholder="留空则用站点名称"
                colProps={{ span: 24 }}
              />
              <ProFormTextArea
                name="hero_subtitle"
                label="首屏副标题"
                placeholder="留空则用站点描述"
                colProps={{ span: 24 }}
              />
              <ProForm.Item
                name="hero_shot_url"
                label="首屏产品截图"
                tooltip="首页 Hero 浏览器拟真框内的大图, 建议 1440x900 及以上的工作台/仪表盘截图; 留空回退内置默认图。改图后需重新发布生效"
                colProps={{ span: 12 }}
              >
                <ImageUpload folder="site" />
              </ProForm.Item>
            </div>

            {/* 步骤 2 · 核心优势与数字 */}
            <div style={{ display: step === 1 ? 'contents' : 'none' }}>
              <ProFormText name="modules_badge" label="优势区块徽章" placeholder="留空则显示 核心优势" colProps={{ span: 8 }} />
              <ProFormText name="modules_title" label="优势区块标题" placeholder="留空则显示 为什么选择我们" colProps={{ span: 8 }} />
              <ProFormText name="modules_desc" label="优势区块副标题" placeholder="选填" colProps={{ span: 8 }} />
              <ProFormList
                name="modules_list"
                label="首页核心优势"
                tooltip="以图标+标题+一句话展示企业优势/服务承诺; 全部删除则首页不显示此区块"
                colProps={{ span: 24 }}
                creatorRecord={{ icon: 'layers', name: '', desc: '' }}
                creatorButtonProps={{ creatorButtonText: '添加优势项', position: 'bottom' }}
                copyIconProps={false}
                actionRender={(field, action) => confirmDeleteAction(field, action, '该条优势项')}
              >
                <ProFormGroup key="mod" grid>
                  <ProFormSelect name="icon" label="图标" options={ICON_OPTIONS} colProps={{ span: 6 }} />
                  <ProFormText name="name" label="标题" placeholder="如 20 年行业经验" colProps={{ span: 8 }} />
                  <ProFormText name="desc" label="一句话描述" placeholder="如 深耕行业二十年, 服务超 500 家企业" colProps={{ span: 10 }} />
                </ProFormGroup>
              </ProFormList>
              <ProFormList
                name="stats_list"
                label="首页数字带"
                tooltip="主标题下方的硬指标数字(如 13 业务模块 / 500+ 客户); 全部删除则首页不显示数字带"
                colProps={{ span: 24 }}
                creatorRecord={{ num: '', label: '' }}
                creatorButtonProps={{ creatorButtonText: '添加数字', position: 'bottom' }}
                copyIconProps={false}
                actionRender={(field, action) => confirmDeleteAction(field, action, '该条数字')}
              >
                <ProFormGroup key="stat" grid>
                  <ProFormText name="num" label="数字" placeholder="如 13 / 500+" colProps={{ span: 8 }} />
                  <ProFormText name="label" label="说明" placeholder="如 业务模块一体化" colProps={{ span: 16 }} />
                </ProFormGroup>
              </ProFormList>
            </div>

            {/* 步骤 3 · 底部号召 */}
            <div style={{ display: step === 2 ? 'contents' : 'none' }}>
              <ProFormText name="cta_title" label="底部号召标题" placeholder="留空则显示默认号召标题" colProps={{ span: 12 }} />
              <ProFormText
                name="cta_highlight"
                label="号召标题高亮词"
                tooltip="以渐变亮色渲染的重点词, 显示在主标题之后, 可留空"
                placeholder="如 一个系统"
                colProps={{ span: 12 }}
              />
              <ProFormTextArea name="cta_subtitle" label="底部号召副标题" placeholder="留空则显示默认引导文案" colProps={{ span: 24 }} />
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
