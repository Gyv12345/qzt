import { App, Col, DatePicker, Divider, Form, Row, Select, TreeSelect } from 'antd'
import {
  ModalForm,
  ProForm,
  ProFormDependency,
  ProFormRadio,
  ProFormText,
  ProFormTextArea,
} from '@ant-design/pro-components'
import dayjs, { type Dayjs } from 'dayjs'
import { useTranslation } from 'react-i18next'
import UserSelect from '../../../components/UserSelect'
import { createEmployee, updateEmployee } from '../../../services/hrm'
import type { HrmEmployee, HrmEmployeePayload, HrmPosition } from '../../../types/hrm'

export interface EmployeeFormValues {
  emp_no: string
  name: string
  department_id: number
  position_id: number
  gender?: number
  phone?: string
  email?: string
  /** DatePicker 可能返回 dayjs 对象或字符串(编辑回填时) */
  entry_date?: Dayjs | string
  resign_date?: Dayjs | string
  user_id?: number
  status: number
  remark?: string
}

export interface DeptTreeNode {
  title: string
  value: number
  children?: DeptTreeNode[]
}

interface EmployeeEditModalProps {
  open: boolean
  editing: HrmEmployee | null
  treeData: DeptTreeNode[]
  positions: HrmPosition[]
  deptName: (id: number | null) => string
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

/** 把 DatePicker 的值(dayjs 对象或字符串)统一转成 YYYY-MM-DD 字符串 */
const toDateStr = (v: Dayjs | string | undefined | null): string | undefined => {
  if (!v) return undefined
  if (typeof v === 'string') return v.slice(0, 10)
  return v.format('YYYY-MM-DD')
}

/** 员工新增/编辑表单(基本信息/组织信息/联系方式/日期/备注分区) */
export default function EmployeeEditModal({
  open,
  editing,
  treeData,
  positions,
  deptName,
  onOpenChange,
  onSuccess,
}: EmployeeEditModalProps) {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const [form] = Form.useForm<EmployeeFormValues>()

  const positionOptions = positions.map((p) => ({
    label: `${p.name}(${deptName(p.department_id)})`,
    value: p.id,
  }))

  const handleOpenChange = (next: boolean) => {
    if (next) {
      if (editing) {
        form.setFieldsValue({
          emp_no: editing.emp_no,
          name: editing.name,
          department_id: editing.department_id,
          position_id: editing.position_id,
          gender: editing.gender,
          phone: editing.phone || undefined,
          email: editing.email || undefined,
          entry_date: editing.entry_date ? dayjs(editing.entry_date) : undefined,
          resign_date: editing.resign_date ? dayjs(editing.resign_date) : undefined,
          user_id: editing.user_id ?? undefined,
          status: editing.status,
          remark: editing.remark || undefined,
        })
      } else {
        form.resetFields()
        form.setFieldsValue({ status: 1, gender: 1 })
      }
    }
    onOpenChange(next)
  }

  const handleSubmit = async (values: EmployeeFormValues) => {
    try {
      const payload: HrmEmployeePayload = {
        emp_no: values.emp_no,
        name: values.name,
        department_id: values.department_id,
        position_id: values.position_id,
        gender: values.gender,
        phone: values.phone,
        email: values.email,
        entry_date: toDateStr(values.entry_date),
        resign_date: toDateStr(values.resign_date),
        user_id: values.user_id,
        status: values.status,
        remark: values.remark,
      }
      if (editing) {
        await updateEmployee(editing.id, payload)
        message.success(t('employee.updated'))
      } else {
        await createEmployee(payload)
        message.success(t('employee.created'))
      }
      onSuccess()
      return true
    } catch (e) {
      message.error(t('employee.saveFailed', { msg: e instanceof Error ? e.message : String(e) }))
      return false
    }
  }

  return (
    <ModalForm<EmployeeFormValues>
      title={editing ? t('employee.titleEdit') : t('employee.titleAdd')}
      form={form}
      open={open}
      onOpenChange={handleOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      onFinishFailed={(errorInfo) => {
        const msgs = errorInfo.errorFields.map((f) => f.errors.join(', ')).join('; ')
        message.warning(t('employee.validationFailed', { msgs: msgs || t('employee.checkRequired') }))
      }}
      width={680}
    >
      <Divider orientation="left" orientationMargin={0} style={{ marginTop: 0 }}>{t('employee.basicInfo')}</Divider>
      <Row gutter={24}>
        <Col span={12}>
          <ProFormText
            name="emp_no"
            label={t('employee.empNo')}
            rules={[{ required: true, message: t('employee.empNoRequired') }]}
            placeholder={t('employee.empNoPlaceholder')}
          />
        </Col>
        <Col span={12}>
          <ProFormText
            name="name"
            label={t('employee.name')}
            rules={[{ required: true, message: t('employee.nameRequired') }]}
            placeholder={t('employee.namePlaceholder')}
          />
        </Col>
        <Col span={12}>
          <ProFormRadio.Group
            name="gender"
            label={t('employee.gender')}
            options={[{ label: t('employee.male'), value: 1 }, { label: t('employee.female'), value: 2 }]}
          />
        </Col>
        <Col span={12}>
          <ProFormRadio.Group
            name="status"
            label={t('employee.status')}
            rules={[{ required: true, message: t('employee.statusRequired') }]}
            options={[{ label: t('employee.stActive'), value: 1 }, { label: t('employee.stProbation'), value: 2 }, { label: t('employee.stResigned'), value: 3 }]}
          />
        </Col>
      </Row>

      <Divider orientation="left" orientationMargin={0}>{t('employee.orgInfo')}</Divider>
      <Row gutter={24}>
        <Col span={12}>
          <ProForm.Item
            name="department_id"
            label={t('employee.dept')}
            rules={[{ required: true, message: t('employee.deptRequired') }]}
          >
            <TreeSelect treeData={treeData} treeDefaultExpandAll allowClear placeholder={t('employee.deptPlaceholder')} />
          </ProForm.Item>
        </Col>
        <Col span={12}>
          <ProFormDependency name={['department_id']}>
            {({ department_id }) => (
              <ProForm.Item
                name="position_id"
                label={t('employee.position')}
                rules={[{ required: true, message: t('employee.positionRequired') }]}
              >
                <Select
                  allowClear showSearch optionFilterProp="label"
                  placeholder={t('employee.positionPlaceholder')}
                  options={
                    department_id
                      ? positions.filter((p) => p.department_id === department_id).map((p) => ({ label: p.name, value: p.id }))
                      : positionOptions
                  }
                />
              </ProForm.Item>
            )}
          </ProFormDependency>
        </Col>
        <Col span={12}>
          <ProForm.Item name="user_id" label={t('employee.linkedUser')}>
            <UserSelect placeholder={t('employee.linkedUserPlaceholder')} />
          </ProForm.Item>
        </Col>
      </Row>

      <Divider orientation="left" orientationMargin={0}>{t('employee.contactInfo')}</Divider>
      <Row gutter={24}>
        <Col span={12}>
          <ProFormText name="phone" label={t('employee.phone')} placeholder={t('employee.optional')} />
        </Col>
        <Col span={12}>
          <ProFormText name="email" label={t('employee.email')} placeholder={t('employee.optional')} rules={[{ type: 'email', message: t('employee.emailInvalid') }]} />
        </Col>
      </Row>

      <Divider orientation="left" orientationMargin={0}>{t('employee.dateInfo')}</Divider>
      <Row gutter={24}>
        <Col span={12}>
          <ProForm.Item name="entry_date" label={t('employee.entryDate')}>
            <DatePicker style={{ width: '100%' }} placeholder={t('employee.entryDatePlaceholder')} />
          </ProForm.Item>
        </Col>
        {editing && (
          <Col span={12}>
            <ProForm.Item name="resign_date" label={t('employee.resignDate')}>
              <DatePicker style={{ width: '100%' }} placeholder={t('employee.resignDatePlaceholder')} />
            </ProForm.Item>
          </Col>
        )}
      </Row>

      <Divider orientation="left" orientationMargin={0}>{t('employee.remark')}</Divider>
      <ProFormTextArea
        name="remark"
        label={t('employee.remark')}
        placeholder={t('employee.optional')}
        fieldProps={{ rows: 2 }}
      />
    </ModalForm>
  )
}
