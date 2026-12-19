import { App, Alert, Button, DatePicker, Form, InputNumber, Radio, Select, Space, Switch, Typography } from 'antd'
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { ModalForm, ProForm, ProFormDependency } from '@ant-design/pro-components'
import type { Dayjs } from 'dayjs'
import type { CrmPoolRecycleRule, CrmRecycleCondition } from '../../../types/crm'

const { RangePicker } = DatePicker

export interface RecycleConditionFormValue {
  timeField: 'LAST_FOLLOW_TIME' | 'STORAGE_TIME'
  operator: 'DYNAMIC' | 'FIXED'
  days?: number
  range?: [Dayjs, Dayjs] | null
  nullSatisfied?: boolean
}

export interface RecycleRuleFormValues {
  operator: 'AND' | 'OR'
  conditions?: RecycleConditionFormValue[]
}

interface PoolRecycleRuleModalProps {
  open: boolean
  poolId: number
  poolName?: string
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  /** 客户池/线索池各自的保存接口 */
  onSave: (id: number, data: CrmPoolRecycleRule) => Promise<unknown>
}

/** 公海池(客户/线索通用)回收规则表单:AND/OR 条件组(N 天未跟进 / 固定日期区间) */
export default function PoolRecycleRuleModal({
  open,
  poolId,
  poolName,
  onOpenChange,
  onSuccess,
  onSave,
}: PoolRecycleRuleModalProps) {
  const { t } = useTranslation('crmLead')
  const { message } = App.useApp()

  const handleSubmit = async (values: RecycleRuleFormValues) => {
    const conditions: CrmRecycleCondition[] = (values.conditions ?? []).map((c) => ({
      timeField: c.timeField,
      operator: c.operator,
      value:
        c.operator === 'FIXED'
          ? [c.range?.[0], c.range?.[1]].map((d) => d?.format('YYYY-MM-DD') ?? '').join(',')
          : String(c.days ?? 0),
      nullSatisfied: c.nullSatisfied ?? false,
    }))
    await onSave(poolId, {
      operator: values.operator,
      conditions: JSON.stringify(conditions),
    })
    message.success(t('recycleRule.saved'))
    onSuccess()
    return true
  }

  return (
    <ModalForm<RecycleRuleFormValues>
      title={poolName ? t('recycleRule.titleWithName', { name: poolName }) : t('recycleRule.title')}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      initialValues={{ operator: 'AND', conditions: [] }}
      onFinish={handleSubmit}
      width={900}
    >
      <Alert
        type="warning"
        showIcon
        message={t('shared.ruleOverwrite')}
        style={{ marginBottom: 16 }}
      />
      <ProForm.Item name="operator" label={t('recycleRule.operator')} rules={[{ required: true, message: t('recycleRule.operatorRequired') }]}>
        <Radio.Group>
          <Radio.Button value="AND">{t('recycleRule.and')}</Radio.Button>
          <Radio.Button value="OR">{t('recycleRule.or')}</Radio.Button>
        </Radio.Group>
      </ProForm.Item>
      <ProForm.Item label={t('recycleRule.conditions')}>
        <Form.List name="conditions">
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <Space key={field.key} align="baseline" wrap style={{ display: 'flex', marginBottom: 8 }}>
                  <ProForm.Item
                    name={[field.name, 'timeField']}
                    rules={[{ required: true, message: t('recycleRule.timeFieldRequired') }]}
                  >
                    <Select
                      style={{ width: 160 }}
                      placeholder={t('recycleRule.timeFieldPlaceholder')}
                      options={[
                        { label: t('recycleRule.lastFollowTime'), value: 'LAST_FOLLOW_TIME' },
                        { label: t('recycleRule.storageTime'), value: 'STORAGE_TIME' },
                      ]}
                    />
                  </ProForm.Item>
                  <ProForm.Item
                    name={[field.name, 'operator']}
                    rules={[{ required: true, message: t('recycleRule.conditionTypeRequired') }]}
                  >
                    <Select
                      style={{ width: 160 }}
                      placeholder={t('recycleRule.conditionTypePlaceholder')}
                      options={[
                        { label: t('recycleRule.dynamic'), value: 'DYNAMIC' },
                        { label: t('recycleRule.fixed'), value: 'FIXED' },
                      ]}
                    />
                  </ProForm.Item>
                  <ProFormDependency name={['conditions']}>
                    {(values) => {
                      const cond = values?.conditions?.[field.name]
                      return cond?.operator === 'FIXED' ? (
                        <ProForm.Item
                          name={[field.name, 'range']}
                          rules={[{ required: true, message: t('recycleRule.rangeRequired') }]}
                        >
                          <RangePicker />
                        </ProForm.Item>
                      ) : (
                        <ProForm.Item
                          name={[field.name, 'days']}
                          rules={[{ required: true, message: t('recycleRule.daysRequired') }]}
                        >
                          <InputNumber min={1} precision={0} placeholder={t('recycleRule.daysPlaceholder')} style={{ width: 100 }} />
                        </ProForm.Item>
                      )
                    }}
                  </ProFormDependency>
                  <Space size={4}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {t('recycleRule.nullSatisfied')}
                    </Typography.Text>
                    <ProForm.Item name={[field.name, 'nullSatisfied']} valuePropName="checked" noStyle>
                      <Switch size="small" />
                    </ProForm.Item>
                  </Space>
                  <MinusCircleOutlined onClick={() => remove(field.name)} />
                </Space>
              ))}
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                onClick={() =>
                  add({
                    timeField: 'LAST_FOLLOW_TIME',
                    operator: 'DYNAMIC',
                    days: 30,
                    nullSatisfied: false,
                  })
                }
              >
                {t('recycleRule.addCondition')}
              </Button>
            </>
          )}
        </Form.List>
      </ProForm.Item>
    </ModalForm>
  )
}
