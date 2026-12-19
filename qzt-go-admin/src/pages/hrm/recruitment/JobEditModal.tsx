import { useEffect } from 'react'
import { App } from 'antd'
import { ModalForm, ProForm, ProFormDigit, ProFormText, ProFormTextArea } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { createJob, listJobs, updateJob } from '../../../services/hrm'

interface EditModalProps {
  open: boolean
  editingId: number | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface FormValues {
  title: string
  dept_name?: string
  headcount?: number
  salary_range?: string
  education?: string
  experience?: string
  description?: string
  requirement?: string
}

export default function JobEditModal({ open, editingId, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('hrm')
  const { message } = App.useApp()
  const [form] = ProForm.useForm<FormValues>()

  useEffect(() => {
    if (!open) return
    if (editingId) {
      listJobs({ page: 1, page_size: 1 }).then(async (res) => {
        // 需要拿详情,用 list 找到匹配
        const j = res.list.find((x) => x.id === editingId)
        if (j) {
          form.setFieldsValue({
            title: j.title,
            dept_name: j.dept_name,
            headcount: j.headcount,
            salary_range: j.salary_range,
            education: j.education,
            experience: j.experience,
            description: j.description,
            requirement: j.requirement,
          })
        }
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ headcount: 1 })
    }
  }, [open, editingId, form])

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      dept_name: values.dept_name || '',
      headcount: values.headcount || 1,
      salary_range: values.salary_range || '',
      education: values.education || '',
      experience: values.experience || '',
      description: values.description || '',
      requirement: values.requirement || '',
    }
    if (editingId) {
      await updateJob(editingId, payload)
      message.success(t('recruitment.updated'))
    } else {
      await createJob(payload)
      message.success(t('recruitment.created'))
    }
    onSuccess()
    return true
  }

  return (
    <ModalForm<FormValues>
      title={editingId ? t('recruitment.editJob') : t('recruitment.addJob')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={680}
      grid
    >
      <ProFormText name="title" label={t('recruitment.jobTitle')} rules={[{ required: true, message: t('recruitment.inputRequired') }]} colProps={{ span: 12 }} />
      <ProFormText name="dept_name" label={t('recruitment.dept')} colProps={{ span: 12 }} />
      <ProFormDigit name="headcount" label={t('recruitment.headcountLabel')} min={1} colProps={{ span: 12 }} />
      <ProFormText name="salary_range" label={t('recruitment.salaryRange')} placeholder={t('recruitment.salaryPlaceholder')} colProps={{ span: 12 }} />
      <ProFormText name="education" label={t('recruitment.educationLabel')} placeholder={t('recruitment.educationPlaceholder')} colProps={{ span: 12 }} />
      <ProFormText name="experience" label={t('recruitment.experienceLabel')} placeholder={t('recruitment.experiencePlaceholder')} colProps={{ span: 12 }} />
      <ProFormTextArea name="description" label={t('recruitment.description')} colProps={{ span: 24 }} />
      <ProFormTextArea name="requirement" label={t('recruitment.requirement')} colProps={{ span: 24 }} />
    </ModalForm>
  )
}
