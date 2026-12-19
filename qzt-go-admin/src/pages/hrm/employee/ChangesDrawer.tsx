import { Drawer, Space, Spin, Tag, Timeline } from 'antd'
import { useTranslation } from 'react-i18next'
import type { HrmEmployee, HrmEmployeeChange } from '../../../types/hrm'
import { formatDateTime } from '../../../utils/datetime'

interface ChangesDrawerProps {
  open: boolean
  employee: HrmEmployee | null
  changes: HrmEmployeeChange[]
  loading: boolean
  deptName: (id: number | null) => string
  positionName: (id: number | null) => string
  onClose: () => void
}

/** 员工变更履历抽屉(入职/调动/离职 Timeline) */
export default function ChangesDrawer({
  open,
  employee,
  changes,
  loading,
  deptName,
  positionName,
  onClose,
}: ChangesDrawerProps) {
  const { t } = useTranslation('hrm')
  const changeTypeMap: Record<string, { color: string; text: string }> = {
    HIRE: { color: 'green', text: t('employee.chHire') },
    TRANSFER: { color: 'blue', text: t('employee.chTransfer') },
    RESIGN: { color: 'red', text: t('employee.chResign') },
  }
  return (
    <Drawer
      title={employee ? t('employee.changesTitleWithName', { name: employee.name }) : t('employee.changesTitle')}
      open={open}
      onClose={onClose}
      width={480}
    >
      <Spin spinning={loading}>
        {changes.length ? (
          <Timeline
            items={changes.map((c) => {
              const type = changeTypeMap[c.change_type]
              return {
                color: type?.color ?? 'gray',
                children: (
                  <div>
                    <Space size={8}>
                      <Tag color={type?.color}>{type?.text ?? c.change_type}</Tag>
                      <span style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}>
                        {formatDateTime(c.created_at)}
                      </span>
                    </Space>
                    {(c.from_department_id || c.to_department_id) && (
                      <div style={{ marginTop: 4 }}>
                        {t('employee.chDept', { from: deptName(c.from_department_id), to: deptName(c.to_department_id) })}
                      </div>
                    )}
                    {(c.from_position_id || c.to_position_id) && (
                      <div style={{ marginTop: 4 }}>
                        {t('employee.chPos', { from: positionName(c.from_position_id), to: positionName(c.to_position_id) })}
                      </div>
                    )}
                    {c.reason && <div style={{ marginTop: 4 }}>{t('employee.chReason', { reason: c.reason })}</div>}
                  </div>
                ),
              }
            })}
          />
        ) : (
          !loading && <div style={{ color: 'var(--ant-color-text-tertiary)' }}>{t('employee.noChanges')}</div>
        )}
      </Spin>
    </Drawer>
  )
}
