import { useCallback, useEffect, useState } from 'react'
import {
  App,
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tabs,
} from 'antd'
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import Auth from '../../../components/Auth'
import { getStageConfig, updateStageConfig } from '../../../services/crm'
import { OPPORTUNITY_REQUIRED_FIELD_OPTIONS, type StageDef } from '../../../types/crm'

type BizType = 'OPPORTUNITY' | 'CONTRACT'

/** 表单行, _existing 标记是否为服务端已有阶段(已有行 key 不可改) */
interface StageRow extends StageDef {
  _existing?: boolean
}

interface StageFormValues {
  stages: StageRow[]
}

const COLOR_OPTIONS = ['blue', 'green', 'orange', 'red', 'purple', 'cyan', 'geekblue', 'magenta']

/** antd 预设色对应的前景色,用于色点展示 */
const COLOR_DOT: Record<string, string> = {
  blue: '#1677ff',
  green: '#52c41a',
  orange: '#fa8c16',
  red: '#f5222d',
  purple: '#722ed1',
  cyan: '#13c2c2',
  geekblue: '#2f54eb',
  magenta: '#eb2f96',
}

function StageEditor({ bizType }: { bizType: BizType }) {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()
  const [form] = Form.useForm<StageFormValues>()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getStageConfig(bizType)
      const stages: StageRow[] = [...(res.stages ?? [])]
        .sort((a, b) => a.sort - b.sort)
        .map((s) => ({ ...s, _existing: true }))
      form.setFieldsValue({ stages })
    } finally {
      setLoading(false)
    }
  }, [bizType, form])

  useEffect(() => {
    load()
  }, [load])

  const handleSave = async () => {
    const { stages = [] } = await form.validateFields()
    setSaving(true)
    try {
      // 按表单顺序重新编号 sort,并去掉行内标记字段;商机新增配置显式提交,避免保存时丢失
      const payload: StageDef[] = stages.map((s, i) => {
        const base: StageDef = {
          key: s.key,
          label: s.label,
          color: s.color ?? '',
          sort: i,
          probability: s.probability ?? 0,
        }
        if (bizType === 'OPPORTUNITY') {
          return {
            ...base,
            guidance: s.guidance ?? '',
            required_fields: s.required_fields ?? [],
            require_followup: Boolean(s.require_followup),
            stagnant_days: s.stagnant_days ?? 0,
          }
        }
        return base
      })
      await updateStageConfig(bizType, payload)
      message.success(t('stage.saved'))
      await load()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Spin spinning={loading}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('stage.tip')}
      />
      <Form form={form} autoComplete="off" layout="vertical">
        <Form.List name="stages">
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => {
                const existing = !!form.getFieldValue(['stages', field.name, '_existing'])
                return (
                  <Card
                    key={field.key}
                    size="small"
                    title={t('stage.stageN', { index: field.name + 1 })}
                    extra={
                      <Button
                        type="text"
                        danger
                        icon={<MinusCircleOutlined />}
                        onClick={() => remove(field.name)}
                        aria-label={t('stage.deleteStage')}
                      />
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Form.Item name={[field.name, '_existing']} hidden initialValue={false}>
                      <Input />
                    </Form.Item>
                    <Row gutter={[16, 8]}>
                      <Col xs={24} md={12} xl={6}>
                        <Form.Item
                          name={[field.name, 'key']}
                          label={t('stage.keyLabel')}
                          rules={[{ required: true, message: t('stage.keyRequired') }]}
                        >
                          <Input placeholder={t('stage.keyPlaceholder')} disabled={existing} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12} xl={6}>
                        <Form.Item
                          name={[field.name, 'label']}
                          label={t('stage.displayName')}
                          rules={[{ required: true, message: t('stage.displayNameRequired') }]}
                        >
                          <Input placeholder={t('stage.displayNamePlaceholder')} />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={6} xl={4}>
                        <Form.Item name={[field.name, 'color']} label={t('stage.color')}>
                          <Select
                            allowClear
                            placeholder={t('stage.colorPlaceholder')}
                            options={COLOR_OPTIONS.map((c) => ({ label: c, value: c }))}
                            optionRender={(option) => (
                              <Space size={8}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    width: 10,
                                    height: 10,
                                    borderRadius: '50%',
                                    backgroundColor: COLOR_DOT[String(option.value)] ?? '#999',
                                  }}
                                />
                                {option.label}
                              </Space>
                            )}
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={6} xl={4}>
                        <Form.Item name={[field.name, 'sort']} label={t('stage.sort')}>
                          <InputNumber placeholder={t('stage.sortPlaceholder')} style={{ width: '100%' }} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12} xl={6}>
                        <Form.Item name={[field.name, 'probability']} label={t('stage.probability')}>
                          <InputNumber min={0} max={100} placeholder={t('stage.probabilityPlaceholder')} style={{ width: '100%' }} />
                        </Form.Item>
                      </Col>
                    </Row>
                    {bizType === 'OPPORTUNITY' && (
                      <Row gutter={[16, 8]}>
                        <Col span={24}>
                          <Form.Item name={[field.name, 'guidance']} label={t('stage.guidance')}>
                            <Input.TextArea
                              rows={2}
                              placeholder={t('stage.guidancePlaceholder')}
                              maxLength={1000}
                              showCount
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} lg={12}>
                          <Form.Item name={[field.name, 'required_fields']} label={t('stage.requiredFields')}>
                            <Select
                              mode="multiple"
                              allowClear
                              placeholder={t('stage.requiredFieldsPlaceholder')}
                              options={OPPORTUNITY_REQUIRED_FIELD_OPTIONS.map((item) => ({ ...item }))}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={12} lg={6}>
                          <Form.Item
                            name={[field.name, 'require_followup']}
                            label={t('stage.requireFollowup')}
                            valuePropName="checked"
                          >
                            <Switch checkedChildren={t('stage.yes')} unCheckedChildren={t('stage.no')} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} lg={6}>
                          <Form.Item
                            name={[field.name, 'stagnant_days']}
                            label={t('stage.stagnantDays')}
                            tooltip={t('stage.stagnantDaysTip')}
                          >
                            <InputNumber min={0} precision={0} placeholder={t('stage.daysPlaceholder')} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                      </Row>
                    )}
                  </Card>
                )
              })}
              <Form.Item>
                <Button
                  type="dashed"
                  block
                  icon={<PlusOutlined />}
                  onClick={() =>
                    add({
                      _existing: false,
                      ...(bizType === 'OPPORTUNITY'
                        ? { guidance: '', required_fields: [], require_followup: false, stagnant_days: 0 }
                        : {}),
                    })
                  }
                >
                  {t('stage.addStage')}
                </Button>
              </Form.Item>
            </>
          )}
        </Form.List>
      </Form>
      <Space style={{ marginTop: 8 }}>
        <Auth perm="crm:stage:edit">
          <Button type="primary" loading={saving} onClick={handleSave}>
            {t('stage.save')}
          </Button>
        </Auth>
        <Button onClick={load} disabled={loading || saving}>
          {t('stage.reset')}
        </Button>
      </Space>
    </Spin>
  )
}

export default function StagePage() {
  const { t } = useTranslation('crmLead')
  return (
    <Card>
      <Tabs
        defaultActiveKey="OPPORTUNITY"
        items={[
          {
            key: 'OPPORTUNITY',
            label: t('stage.tabOpportunity'),
            children: <StageEditor bizType="OPPORTUNITY" />,
          },
          {
            key: 'CONTRACT',
            label: t('stage.tabContract'),
            children: <StageEditor bizType="CONTRACT" />,
          },
        ]}
      />
    </Card>
  )
}
