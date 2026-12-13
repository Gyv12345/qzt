import { useEffect, useState } from 'react'
import { App, Button, Descriptions, Drawer, Spin, Tabs, Tag } from 'antd'
import { RobotOutlined } from '@ant-design/icons'
import AttachmentsPanel from '../../../components/AttachmentsPanel'
import { DictTag } from '../../../components/DictSelect'
import AiSceneModal from '../../../components/ai/AiSceneModal'
import { useAiEnabled } from '../../../components/ai/useAiEnabled'
import { createFollowRecord, getCustomer, listCustomFields } from '../../../services/crm'
import { listExternalContacts } from '../../../services/scrm'
import { useUserStore } from '../../../stores/users'
import type { CrmCustomField, CrmCustomer, CrmCustomerDetail } from '../../../types/crm'
import CallPanel from './CallPanel'
import CallDialModal from './CallDialModal'
import ContactsPanel from './ContactsPanel'
import ContractsPanel from './ContractsPanel'
import FollowPanel from './FollowPanel'
import OpportunitiesPanel from './OpportunitiesPanel'
import OwnerHistoryPanel from './OwnerHistoryPanel'
import ChangeLogPanel from './ChangeLogPanel'
import TianyanchaSection from './TianyanchaSection'

const STATUS_MAP: Record<number, { text: string; color: string }> = {
  1: { text: '正常', color: 'success' },
  2: { text: '冻结', color: 'warning' },
  3: { text: '流失', color: 'default' },
}

interface DetailDrawerProps {
  customer: CrmCustomer | null
  open: boolean
  onClose: () => void
}

/** 客户详情抽屉:基本信息 / 联系人 / 跟进记录 / 归属历史 */
export default function DetailDrawer({ customer, open, onClose }: DetailDrawerProps) {
  const { message, modal } = App.useApp()
  const nickname = useUserStore((s) => s.nickname)
  const aiEnabled = useAiEnabled()
  const [detail, setDetail] = useState<CrmCustomerDetail | null>(null)
  const [customFields, setCustomFields] = useState<CrmCustomField[]>([])
  const [loading, setLoading] = useState(false)
  // 企微绑定状态(SCRM 客户同步):客户已关联企微外部联系人时展示标记
  const [wecomBound, setWecomBound] = useState(false)
  // 拨打电话弹窗
  const [dialOpen, setDialOpen] = useState(false)
  // AI 画像弹窗
  const [insightOpen, setInsightOpen] = useState(false)
  const [savingInsight, setSavingInsight] = useState(false)

  useEffect(() => {
    if (!open || !customer) {
      setDetail(null)
      return
    }
    const load = async () => {
      setLoading(true)
      try {
        const [d, fields] = await Promise.all([
          getCustomer(customer.id),
          listCustomFields('CUSTOMER'),
        ])
        setDetail(d)
        setCustomFields(fields)
      } catch {
        // 失败时 fallback 到外部传入的 customer 基本信息(与原行为一致)
        setDetail(null)
      } finally {
        setLoading(false)
      }
      // 企微绑定标记:失败静默(未配置 SCRM 时接口报错不影响详情)
      listExternalContacts({ customer_id: customer.id, page: 1, page_size: 1 })
        .then((res) => setWecomBound(res.total > 0))
        .catch(() => setWecomBound(false))
    }
    load()
  }, [open, customer])

  const c = detail?.customer ?? customer

  return (
    <>
      <Drawer
        title={c ? `客户详情:${c.name}` : '客户详情'}
        width={720}
        open={open}
        onClose={onClose}
        destroyOnHidden
      >
      {c && (
        <Spin spinning={loading}>
        <>
        {/* 基本信息(固定在 Tab 上方) */}
        <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="客户名称">
            {c.name}
            {wecomBound && (
              <Tag color="green" style={{ marginLeft: 8 }}>
                已加企微
              </Tag>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="客户编号">{c.customer_no || '-'}</Descriptions.Item>
          <Descriptions.Item label="等级">
            <DictTag code="CUSTOMER_LEVEL" value={c.level} />
          </Descriptions.Item>
          <Descriptions.Item label="来源">
            <DictTag code="CUSTOMER_SOURCE" value={c.source} />
          </Descriptions.Item>
          <Descriptions.Item label="行业">
            <DictTag code="INDUSTRY" value={c.industry} />
          </Descriptions.Item>
          <Descriptions.Item label="状态">
            {STATUS_MAP[c.status] ? (
              <Tag color={STATUS_MAP[c.status].color}>{STATUS_MAP[c.status].text}</Tag>
            ) : (
              c.status
            )}
          </Descriptions.Item>
          <Descriptions.Item label="负责人">
            {c.in_pool === 1 ? <Tag color="orange">公海</Tag> : nickname(c.owner_id)}
          </Descriptions.Item>
          <Descriptions.Item label="最新跟进时间">
            {c.follow_time ?? '-'}
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">{c.created_at}</Descriptions.Item>
          <Descriptions.Item label="更新时间">{c.updated_at}</Descriptions.Item>
          {customFields.map((f) => (
            <Descriptions.Item key={f.id} label={f.name}>
              {detail?.fields?.[f.id] || '-'}
            </Descriptions.Item>
          ))}
        </Descriptions>

        {/* 天眼查:工商信息查询 + 写入跟进记录(P31) */}
        <TianyanchaSection customerId={c.id} companyName={c.name} open={open} />

        {/* 通话入口:云外呼回拨(骨架期 mock 模式)+ AI 画像(useAiEnabled 门控) */}
        <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
          <Button type="primary" ghost onClick={() => setDialOpen(true)}>
            拨打电话
          </Button>
          {aiEnabled && (
            <Button icon={<RobotOutlined style={{ color: '#722ed1' }} />} onClick={() => setInsightOpen(true)}>
              AI 画像
            </Button>
          )}
        </div>

        <Tabs
          defaultActiveKey="follow"
          items={[
            {
              key: 'follow',
              label: '跟进记录',
              children: <FollowPanel customerId={c.id} />,
            },
            {
              key: 'calls',
              label: '通话记录',
              children: <CallPanel customerId={c.id} />,
            },
            {
              key: 'contacts',
              label: '联系人',
              children: <ContactsPanel customerId={c.id} />,
            },
            {
              key: 'opportunities',
              label: '商机',
              children: <OpportunitiesPanel customerId={c.id} />,
            },
            {
              key: 'contracts',
              label: '合同',
              children: <ContractsPanel customerId={c.id} />,
            },
            {
              key: 'history',
              label: '归属历史',
              children: <OwnerHistoryPanel customerId={c.id} />,
            },
            {
              key: 'changelog',
              label: '变更历史',
              children: <ChangeLogPanel bizType="CUSTOMER" resourceId={c.id} />,
            },
            {
              key: 'attachments',
              label: '附件',
              children: (
                <AttachmentsPanel
                  bizType="CUSTOMER"
                  resourceId={c.id}
                  uploadPerm="crm:customer:edit"
                  deletePerm="crm:customer:edit"
                />
              ),
            },
          ]}
        />
        </>
        </Spin>
      )}
      {c && (
        <CallDialModal
          customerId={c.id}
          open={dialOpen}
          onClose={() => setDialOpen(false)}
          onDialed={() => setDialOpen(false)}
        />
      )}
      {/* AI 画像:拉全部跟进+商机生成四段画像;写入跟进走确认弹窗(人审信任链) */}
      {c && (
        <AiSceneModal
          scenario="customer-insight"
          title="客户 AI 画像"
          description={`画像基于该客户的跟进记录、商机与联系人数据生成,仅供参考;写入跟进前请人工核对。`}
          open={insightOpen && open}
          onClose={() => setInsightOpen(false)}
          renderActions={(output) => (
            <Button
              type="primary"
              loading={savingInsight}
              onClick={() =>
                modal.confirm({
                  title: '将画像写入跟进记录?',
                  content: '以「其他」类型写入本客户的跟进时间线,内容以【AI 画像】前缀标注;写入后所有人可见,请确认已核对内容。',
                  okText: '确认写入',
                  onOk: async () => {
                    setSavingInsight(true)
                    try {
                      await createFollowRecord({
                        type: 'OTHER',
                        content: `【AI 画像】\n${output.trim()}`,
                        follow_time: new Date().toISOString().slice(0, 19).replace('T', ' '),
                        customer_id: c.id,
                      })
                      message.success('画像已写入跟进记录')
                      setInsightOpen(false)
                    } catch (e) {
                      message.error((e as { msg?: string })?.msg || '写入失败,请稍后重试')
                    } finally {
                      setSavingInsight(false)
                    }
                  },
                })
              }
            >
              写入跟进记录
            </Button>
          )}
        />
      )}
      </Drawer>
    </>
  )
}
