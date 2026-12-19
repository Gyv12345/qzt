import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import {
  ModalForm,
  ProForm,
  ProFormDatePicker,
  ProFormDigit,
  ProFormSelect,
  ProFormSwitch,
  ProFormText,
  ProFormTextArea,
} from '@ant-design/pro-components'
import UserSelect from '../../components/UserSelect'
import { createTask, updateTask } from '../../services/project'
import { PRIORITY_MAP, TASK_STATUS, type ProjTask } from '../../types/project'

interface TaskEditModalProps {
  open: boolean
  projectId: number
  /** null = 新建,否则编辑回填 */
  task: ProjTask | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  description?: string
  assignee_id?: number
  status?: number
  priority?: number
  start_date?: string
  due_date?: string
  progress?: number
  is_milestone?: boolean
}

/** 表单日期值(字符串或 dayjs)统一转 YYYY-MM-DD 字符串,空值返回 undefined(可空字段) */
const toDateStr = (v: unknown): string | undefined => {
  if (!v) return undefined
  const d = (typeof v === 'string' ? dayjs(v) : (v as Dayjs))
  return d.isValid() ? d.format('YYYY-MM-DD') : undefined
}

/** 任务新增/编辑弹窗(P33:支持开始日期/进度/里程碑) */
export default function TaskEditModal({ open, projectId, task, onOpenChange, onSuccess }: TaskEditModalProps) {
  const { t } = useTranslation('project')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (task) {
      form.setFieldsValue({
        title: task.title,
        description: task.description,
        assignee_id: task.assignee_id || undefined,
        status: task.status || 1,
        priority: task.priority || 2,
        start_date: task.start_date?.slice(0, 10) || undefined,
        due_date: task.due_date?.slice(0, 10) || undefined,
        progress: task.progress ?? 0,
        is_milestone: task.is_milestone === 1,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ status: 1, priority: 2, progress: 0, is_milestone: false })
    }
  }, [open, task, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      description: values.description || '',
      assignee_id: values.assignee_id,
      status: values.status,
      priority: values.priority,
      start_date: toDateStr(values.start_date),
      due_date: toDateStr(values.due_date),
      progress: values.progress ?? 0,
      is_milestone: (values.is_milestone ? 1 : 0) as 0 | 1,
    }
    if (task) {
      await updateTask(task.id, payload)
      message.success(t('taskEdit.updated'))
    } else {
      await createTask({ project_id: projectId, ...payload })
      message.success(t('taskEdit.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={task ? t('taskEdit.editTitle') : t('taskEdit.createTitle')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={640}
      grid
    >
      <ProFormText
        name="title"
        label={t('taskEdit.title')}
        rules={[{ required: true, message: t('taskEdit.titleRequired') }]}
        colProps={{ span: 24 }}
      />
      <ProForm.Item name="assignee_id" label={t('taskEdit.assignee')} colProps={{ span: 12 }}>
        <UserSelect placeholder={t('taskEdit.assigneePlaceholder')} />
      </ProForm.Item>
      <ProFormSelect
        name="status"
        label={t('taskEdit.status')}
        options={Object.entries(TASK_STATUS).map(([k, v]) => ({ label: t(v.textKey), value: Number(k) }))}
        colProps={{ span: 12 }}
      />
      <ProFormSelect
        name="priority"
        label={t('taskEdit.priority')}
        options={Object.entries(PRIORITY_MAP).map(([k, v]) => ({ label: t(v.textKey), value: Number(k) }))}
        colProps={{ span: 12 }}
      />
      <ProFormDatePicker
        name="start_date"
        label={t('taskEdit.startDate')}
        fieldProps={{ style: { width: '100%' } }}
        transform={(v: unknown) => toDateStr(v)}
        colProps={{ span: 12 }}
      />
      <ProFormDatePicker
        name="due_date"
        label={t('taskEdit.dueDate')}
        fieldProps={{ style: { width: '100%' } }}
        transform={(v: unknown) => toDateStr(v)}
        colProps={{ span: 12 }}
      />
      <ProFormDigit
        name="progress"
        label={t('taskEdit.progress')}
        min={0}
        max={100}
        precision={0}
        fieldProps={{ style: { width: '100%' } }}
        colProps={{ span: 12 }}
      />
      <ProFormSwitch
        name="is_milestone"
        label={t('taskEdit.milestone')}
        checkedChildren={t('taskEdit.yes')}
        unCheckedChildren={t('taskEdit.no')}
        colProps={{ span: 12 }}
      />
      <ProFormTextArea name="description" label={t('taskEdit.description')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
