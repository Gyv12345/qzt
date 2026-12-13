import { useEffect, useRef, useState } from 'react'
import { App, Button, Card, Col, Input, Row, Select, Slider, Space, Switch, Tag } from 'antd'
import { SafetyCertificateOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  ProTable,
  type ActionType as TableActionType,
  type ProColumns,
} from '@ant-design/pro-components'
import {
  batchUpdateConfigs,
  getPublicSettings,
  listAuditLogs,
  refreshConfigCache,
} from '../../../services/system'
import type { SysAuditLog } from '../../../types'

/**
 * 安全与水印页(系统配置组)。
 *
 * ① 页面水印:全局开关,写 sys_config `system.watermark.enabled`
 *    (BasicLayout 经免鉴权 /system/public-settings 读取,全用户生效;个人设置抽屉不再提供开关)。
 * ② 行为审计:截图(前端 PrintScreen 上报,尽力而为)/ 下载(私有签名取链、免登录分享下载、
 *    前端下载按钮上报)/ 上传(通用上传、网盘登记、知识库上传)记录操作人 + IP,本页查询。
 */

const WATERMARK_KEY = 'system.watermark.enabled'
const WATERMARK_OPACITY_KEY = 'system.watermark.opacity'

/** 审计行为类型 → 展示文案/颜色 */
const ACTION_META: Record<string, { label: string; color: string }> = {
  upload: { label: '上传', color: 'blue' },
  download: { label: '下载', color: 'geekblue' },
  screenshot: { label: '截图', color: 'orange' },
}

const ACTION_OPTIONS = [
  { value: 'upload', label: '上传' },
  { value: 'download', label: '下载' },
  { value: 'screenshot', label: '截图' },
]

export default function SecurityPage() {
  const { message } = App.useApp()
  const [wmEnabled, setWmEnabled] = useState(false)
  const [wmSaving, setWmSaving] = useState(false)
  /** 水印透明度(0.01~0.30,Slider 调节) */
  const [wmOpacity, setWmOpacity] = useState(0.08)
  const [opacitySaving, setOpacitySaving] = useState(false)
  const tableRef = useRef<TableActionType | null>(null)
  const [action, setAction] = useState<string | undefined>()
  const [username, setUsername] = useState('')
  const [keyword, setKeyword] = useState('')

  useEffect(() => {
    getPublicSettings()
      .then((cfg) => {
        setWmEnabled(!!cfg?.watermark_enabled)
        if (cfg?.watermark_opacity) setWmOpacity(cfg.watermark_opacity)
      })
      .catch(() => {})
  }, [])

  const handleToggleWatermark = async (checked: boolean) => {
    setWmSaving(true)
    try {
      await batchUpdateConfigs([{ key: WATERMARK_KEY, value: checked ? '1' : '0' }])
      await refreshConfigCache().catch(() => {})
      setWmEnabled(checked)
      message.success(checked ? '页面水印已开启,全用户生效' : '页面水印已关闭')
    } finally {
      setWmSaving(false)
    }
  }

  const handleSaveOpacity = async () => {
    setOpacitySaving(true)
    try {
      await batchUpdateConfigs([{ key: WATERMARK_OPACITY_KEY, value: String(wmOpacity) }])
      await refreshConfigCache().catch(() => {})
      message.success('水印透明度已保存,全用户生效')
    } finally {
      setOpacitySaving(false)
    }
  }

  const columns: ProColumns<SysAuditLog>[] = [
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 170,
    },
    {
      title: '类型',
      dataIndex: 'action',
      width: 90,
      render: (_, r) => {
        const meta = ACTION_META[r.action]
        return <Tag color={meta?.color ?? 'default'}>{meta?.label ?? r.action}</Tag>
      },
    },
    {
      title: '操作人',
      dataIndex: 'username',
      width: 130,
      render: (v) => v || <Tag>免登录</Tag>,
    },
    {
      title: 'IP',
      dataIndex: 'ip',
      width: 170,
      render: (_, r) => (
        // IP 与归属地竖排:归属地 Tag 横排会挤压详情列
        <div style={{ lineHeight: 1.5 }}>
          <div>{r.ip || '-'}</div>
          {r.region ? <div style={{ fontSize: 12, color: 'var(--ant-color-text-tertiary)' }}>{r.region}</div> : null}
        </div>
      ),
    },
    {
      title: '详情',
      dataIndex: 'detail',
      ellipsis: { showTitle: true },
      render: (v) => <span>{(v as string) || '-'}</span>,
    },
  ]

  return (
    <div>
      <Card
        title={
          <Space size={10}>
            <SafetyCertificateOutlined style={{ color: 'var(--ant-color-primary)' }} />
            页面水印
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        <Row gutter={16} align="middle">
          <Col span={12}>
            <Space size={12}>
              <Switch checked={wmEnabled} loading={wmSaving} onChange={handleToggleWatermark} />
              <span style={{ fontSize: 14 }}>{wmEnabled ? '已开启' : '已关闭'}</span>
            </Space>
          </Col>
        </Row>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 460, marginTop: 16 }}>
          <span style={{ fontSize: 13, color: 'var(--ant-color-text-secondary)', flexShrink: 0 }}>透明度</span>
          <Slider
            min={0.01}
            max={0.3}
            step={0.01}
            value={wmOpacity}
            onChange={(v) => setWmOpacity(v)}
            style={{ flex: 1, minWidth: 200, marginInline: 0 }}
            tooltip={{ formatter: (v) => `${((v ?? 0) * 100).toFixed(0)}%` }}
          />
          <span style={{ fontSize: 13, width: 44, flexShrink: 0 }}>{(wmOpacity * 100).toFixed(0)}%</span>
          <Button size="small" loading={opacitySaving} onClick={handleSaveOpacity}>
            保存
          </Button>
        </div>
        <div
          style={{
            marginTop: 14,
            padding: '10px 14px',
            borderRadius: 8,
            background: 'var(--ant-color-fill-quaternary)',
            fontSize: 13,
            lineHeight: 1.9,
            color: 'var(--ant-color-text-secondary)',
          }}
        >
          开启后 admin 内容区平铺水印,内容为<b>当前登录用户</b>(昵称(用户名)),页面被截屏外传时可溯源。
          <br />
          同页面的「行为审计」会记录<b>截图 / 下载 / 上传</b>三类行为的操作人与 IP:
          上传(通用上传 / 网盘登记 / 知识库)与下载(私有文件取链 / 网盘分享下载)由后端自动记录;
          截图依赖浏览器按键监听(PrintScreen 键),系统级截图工具无法感知,属尽力而为。
        </div>
      </Card>

      <Card
        title={
          <Space size={10}>
            <SafetyCertificateOutlined style={{ color: 'var(--ant-color-primary)' }} />
            行为审计
          </Space>
        }
        extra={
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => tableRef.current?.reload()}
          >
            刷新
          </Button>
        }
      >
        <Space wrap style={{ marginBottom: 12 }}>
          <Select
            allowClear
            placeholder="全部类型"
            style={{ width: 130 }}
            options={ACTION_OPTIONS}
            value={action}
            onChange={(v) => setAction(v)}
          />
          <Input
            allowClear
            placeholder="操作人用户名"
            style={{ width: 160 }}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <Input
            allowClear
            placeholder="详情关键词"
            style={{ width: 200 }}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Button
            type="primary"
            onClick={() => tableRef.current?.reload()}
          >
            查询
          </Button>
        </Space>
        <ProTable<SysAuditLog>
          rowKey="id"
          columns={columns}
          actionRef={tableRef}
          search={false}
          options={false}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          request={async (params) => {
            const res = await listAuditLogs({
              page: params.current ?? 1,
              page_size: params.pageSize ?? 20,
              action,
              username: username.trim() || undefined,
              keyword: keyword.trim() || undefined,
            })
            return { data: res.list ?? [], total: res.total ?? 0, success: true }
          }}
        />
      </Card>
    </div>
  )
}
