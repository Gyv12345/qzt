import { useEffect, useState } from 'react'
import { App, Button, Card, Form, Space, Steps, Typography } from 'antd'
import { ProForm, ProFormDigit, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import Auth from '../../../components/Auth'
import { getSiteConfig, updateSiteConfig } from '../../../services/system'
import type { UpdateSiteConfigRequest } from '../../../types'

type SeoFormValues = UpdateSiteConfigRequest

/** 分步表单: 第 1 步 SEO/统计、第 2 步主动推送, 各自独立保存。 */
const STEPS: {
  title: string
  note: string
  keys: (keyof UpdateSiteConfigRequest)[]
}[] = [
  {
    title: '搜索与统计',
    note: '站点描述、关键词、地域 GEO 标签与统计代码',
    keys: ['description', 'keywords', 'geo_region', 'geo_placename', 'geo_position', 'analytics_code'],
  },
  {
    title: '搜索引擎推送',
    note: '官网文章「推送」按钮与每日兜底任务使用; 留空则推送关闭',
    keys: ['seo_site', 'seo_baidu_token', 'seo_indexnow_key', 'seo_daily_quota'],
  },
]

export default function CmsSeoPage() {
  const { message } = App.useApp()
  const [form] = Form.useForm<SeoFormValues>()
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const loadConfig = async () => {
    setLoading(true)
    try {
      const res = await getSiteConfig()
      form.setFieldsValue(res as SeoFormValues)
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
      for (const k of STEPS[0].keys) {
        payload[k] = (values[k] as string | undefined) ?? ''
      }
    } else {
      for (const k of ['seo_site', 'seo_baidu_token', 'seo_indexnow_key']) {
        payload[k] = (values[k] as string | undefined) ?? ''
      }
      const quota = Number(values.seo_daily_quota)
      payload.seo_daily_quota = Number.isFinite(quota) ? quota : 10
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
    <Card
      loading={loading}
      title="SEO 与统计"
      extra={<Typography.Text type="secondary">分步填写, 每步独立保存</Typography.Text>}
    >
      <Steps
        current={step}
        onChange={setStep}
        items={STEPS.map((s) => ({ title: s.title, description: s.note }))}
        style={{ marginBottom: 24 }}
      />
      <ProForm<SeoFormValues> form={form} grid submitter={false} onFinish={handleSave}>
        {/* 步骤 1 · 搜索与统计 */}
        <div style={{ display: step === 0 ? 'contents' : 'none' }}>
          <ProFormTextArea
            name="description"
            label="站点描述"
            tooltip="搜索结果页里展示的网站简介, 建议 80-120 字"
            colProps={{ span: 24 }}
          />
          <ProFormTextArea
            name="keywords"
            label="搜索关键词"
            tooltip="帮助搜索引擎理解网站主题, 多个关键词用英文逗号分隔"
            placeholder="如 企业管理平台,客户管理,进销存"
            colProps={{ span: 24 }}
          />
          <ProFormText
            name="geo_region"
            label="SEO 地域码"
            tooltip="输出到官网 geo.region meta 标签, 帮助搜索引擎(尤其百度)识别企业所在地区域, 提升本地搜索权重"
            placeholder="如 CN-henan-luoyang(国别-省-市, 小写)"
            colProps={{ span: 8 }}
          />
          <ProFormText
            name="geo_placename"
            label="SEO 所在地名"
            tooltip="输出到官网 geo.placename meta 标签, 填写企业所在省市全称"
            placeholder="如 河南省洛阳市"
            colProps={{ span: 8 }}
          />
          <ProFormText
            name="geo_position"
            label="SEO 经纬度"
            tooltip="输出到官网 geo.position / ICBM meta 标签, 格式 纬度;经度(分号分隔), 可从地图拾取坐标"
            placeholder="如 34.6197;112.4540"
            colProps={{ span: 8 }}
          />
          <ProFormTextArea
            name="analytics_code"
            label="统计代码"
            tooltip="第三方统计/埋点脚本(如百度统计、Google Analytics 的 <script> 代码), 会自动注入官网每个页面"
            placeholder="粘贴第三方统计的 <script> 代码"
            colProps={{ span: 24 }}
          />
        </div>

        {/* 步骤 2 · 搜索引擎推送 */}
        <div style={{ display: step === 1 ? 'contents' : 'none' }}>
          <ProFormText
            name="seo_site"
            label="站点域名"
            tooltip="如 https://devlovecode.com; 只有该域名下的 URL 会被推送"
            placeholder="https://devlovecode.com"
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="seo_baidu_token"
            label="百度推送 token"
            tooltip="百度搜索资源平台→普通收录→API 提交 里的 token; 留空则百度通道关闭"
            placeholder="百度主动推送 token"
            colProps={{ span: 12 }}
          />
          <ProFormText
            name="seo_indexnow_key"
            label="IndexNow key"
            tooltip="须与站点根目录 /<key>.txt 内容一致; 留空则 IndexNow 通道关闭"
            placeholder="IndexNow 密钥"
            colProps={{ span: 12 }}
          />
          <ProFormDigit
            name="seo_daily_quota"
            label="每日百度推送上限"
            tooltip="每日兜底任务最多推给百度的条数(与百度每日配额对齐)"
            min={0}
            max={1000}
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
          <Auth perm="cms:seo:save">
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
  )
}
