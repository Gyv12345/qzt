import { useEffect, useState } from 'react'
import { NavBar, Card, Tag, ErrorBlock, SpinLoading, Button, Dialog, List, Toast } from 'antd-mobile'
import { useNavigate, useParams } from 'react-router-dom'
import { deleteSupplier, getSupplier } from '../../../services/psi'
import { PSI_STATUS_TEXT, type PsiSupplier } from '../../../types/psi'
import SupplierFormSheet from '../../../components/SupplierFormSheet'
import CustomFieldView from '../../../components/CustomFieldView'
import { formatDateTime } from '../../../utils/datetime'
import { useAuthStore } from '../../../stores/auth'

export default function SupplierDetail() {
  const navigate = useNavigate()
  const hasPerm = useAuthStore((s) => s.hasPerm)
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<PsiSupplier | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [showEdit, setShowEdit] = useState(false)

  const reload = () => {
    if (!id) return
    setLoading(true)
    getSupplier(Number(id))
      .then((res) => setData(res))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }
  useEffect(reload, [id])

  if (loading) return <div style={{ textAlign: 'center', padding: 40 }}><SpinLoading /></div>
  if (error || !data) return <ErrorBlock status="empty" />

  const onDelete = async () => {
    const ok = await Dialog.confirm({ content: `确定删除供应商「${data.name}」?` })
    if (!ok) return
    try {
      await deleteSupplier(data.id)
      Toast.show({ icon: 'success', content: '已删除' })
      navigate(-1)
    } catch {
    }
  }

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100%' }}>
      <NavBar onBack={() => navigate(-1)}>供应商详情</NavBar>
      <div style={{ padding: 12 }}>
        <Card title="基本信息" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontWeight: 600 }}>{data.name}</span>
            <Tag color={data.status === 1 ? 'success' : 'default'} fill="outline">{PSI_STATUS_TEXT[data.status] || '-'}</Tag>
          </div>
          <List>
            <List.Item extra={data.supplier_no}>供应商编号</List.Item>
            <List.Item extra={data.contact_person || '-'}>联系人</List.Item>
            <List.Item extra={data.phone || '-'}>电话</List.Item>
            <List.Item extra={data.email || '-'}>邮箱</List.Item>
            <List.Item extra={data.address || '-'}>地址</List.Item>
            <List.Item extra={data.remark || '-'}>备注</List.Item>
            <List.Item extra={formatDateTime(data.created_at)}>创建时间</List.Item>
          </List>
        </Card>

        <div style={{ display: 'flex', gap: 8 }}>
          {hasPerm('psi:supplier:edit') && <Button block color="primary" fill="outline" onClick={() => setShowEdit(true)}>编辑</Button>}
          {hasPerm('psi:supplier:delete') && <Button block color="danger" fill="outline" onClick={onDelete}>删除</Button>}
        </div>
      </div>

      <CustomFieldView formKey="SUPPLIER" values={data.fields} />

      <SupplierFormSheet visible={showEdit} detail={data} onClose={() => setShowEdit(false)} onSubmitted={reload} />
    </div>
  )
}
