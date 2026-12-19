import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Select, Switch } from 'antd'
import { ModalForm, ProForm, ProFormText } from '@ant-design/pro-components'
import MarkdownEditor from '../../../components/MarkdownEditor'
import FileUpload, { type UploadedFileInfo } from '../../../components/FileUpload'
import { sendMessage } from '../../../services/oa'
import { listUserOptions } from '../../../services/system'

interface EditModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export default function MessageEditModal({ open, onOpenChange, onSuccess }: EditModalProps) {
  const { t } = useTranslation('oa')
  const { message } = App.useApp()
  const [form] = ProForm.useForm()
  const [content, setContent] = useState('')
  const [isMarkdown, setIsMarkdown] = useState(false)
  const [receiverId, setReceiverId] = useState<number | null>(null)
  const [files, setFiles] = useState<UploadedFileInfo[]>([])
  const [users, setUsers] = useState<{ label: string; value: number }[]>([])

  useEffect(() => {
    if (open) {
      listUserOptions().then((res) => {
        setUsers(
          (res.list || []).map((u) => ({
            label: `${u.nickname || u.username}(${u.username})`,
            value: u.id,
          })),
        )
      })
      form.resetFields()
      setContent('')
      setIsMarkdown(false)
      setReceiverId(null)
      setFiles([])
    }
  }, [open, form])

  const handleSubmit = async (values: any) => {
    if (!receiverId) {
      message.error(t('message.receiverRequired'))
      return false
    }
    if (!values.title || !content) {
      message.error(t('message.titleContentRequired'))
      return false
    }

    // 如果有附件,将附件链接追加到内容末尾
    let finalContent = content
    if (files.length > 0) {
      const attachLinks = files.map(f => `\n\n📎 [${f.file_name}](${f.url})`).join('')
      finalContent += attachLinks
    }

    await sendMessage({
      receiver_id: receiverId,
      title: values.title,
      content: finalContent,
      content_type: isMarkdown ? 'markdown' : 'text',
    })

    message.success(t('message.sent'))
    onSuccess()
    return true
  }

  return (
    <ModalForm
      title={t('message.write')}
      form={form}
      open={open}
      onOpenChange={onOpenChange}
      modalProps={{ destroyOnHidden: true, maskClosable: false }}
      onFinish={handleSubmit}
      width={720}
    >
      <div style={{ marginBottom: 16 }}>
        <div style={{ marginBottom: 4 }}>
          <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>{t('message.receiver')}
        </div>
        <Select
          showSearch
          placeholder={t('message.receiverPlaceholder')}
          style={{ width: '100%' }}
          options={users}
          value={receiverId}
          onChange={setReceiverId}
          filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
        />
      </div>

      <ProFormText name="title" label={t('common.title')} rules={[{ required: true, message: t('common.required') }]} colProps={{ span: 24 }} />

      <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12 }}>
        <span>{t('message.markdownMode')}</span>
        <Switch checked={isMarkdown} onChange={setIsMarkdown} />
      </div>

      <div style={{ marginBottom: 16 }}>
        <div style={{ marginBottom: 4 }}>
          <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>{t('message.contentLabel')}
        </div>
        {isMarkdown ? (
          <MarkdownEditor value={content} onChange={setContent} height={250} />
        ) : (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t('message.contentPlaceholder')}
            style={{ width: '100%', minHeight: 150, padding: 8, borderRadius: 6, border: '1px solid #d9d9d9', resize: 'vertical' }}
          />
        )}
      </div>

      <div style={{ marginBottom: 16 }}>
        <div style={{ marginBottom: 4 }}>{t('message.attachment')}</div>
        <FileUpload
          value={files}
          onChange={setFiles}
          folder="message"
        />
      </div>
    </ModalForm>
  )
}
