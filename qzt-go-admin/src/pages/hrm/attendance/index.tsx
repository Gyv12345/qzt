import { useRef } from 'react'
import { ProTable, type ActionType, type ProColumns } from '@ant-design/pro-components'
import { useTranslation } from 'react-i18next'
import { listAttendanceSummary } from '../../../services/hrm'
import type { HrmAttendanceSummary } from '../../../types/hrm'
import { pageIndexColumn } from '../../../components/IndexTag'

export default function AttendancePage() {
  const { t } = useTranslation('hrm')
  const actionRef = useRef<ActionType>(null)

  const columns: ProColumns<HrmAttendanceSummary>[] = [
    pageIndexColumn(actionRef, { width: 60 }),
    { title: t('attendance.empNo'), dataIndex: 'emp_no', width: 100, search: false },
    { title: t('attendance.empName'), dataIndex: 'emp_name', width: 100 },
    { title: t('attendance.dept'), dataIndex: 'dept_name', width: 120, search: false },
    {
      title: t('attendance.month'),
      dataIndex: 'year_month',
      width: 100,
      valueType: 'dateMonth',
      render: (_, r) => r.year_month,
    },
    { title: t('attendance.shouldDays'), dataIndex: 'should_days', width: 80, search: false },
    { title: t('attendance.actualDays'), dataIndex: 'actual_days', width: 80, search: false },
    { title: t('attendance.late'), dataIndex: 'late_count', width: 70, search: false },
    { title: t('attendance.early'), dataIndex: 'early_count', width: 70, search: false },
    { title: t('attendance.miss'), dataIndex: 'miss_count', width: 70, search: false },
    { title: t('attendance.leaveDays'), dataIndex: 'leave_days', width: 70, search: false },
    { title: t('attendance.overtime'), dataIndex: 'overtime_hours', width: 70, search: false },
  ]

  return (
    <ProTable<HrmAttendanceSummary>
      rowKey="id"
      actionRef={actionRef}
      columns={columns}
      scroll={{ x: 'max-content' }}
      request={async (params) => {
        const { current, pageSize, ...rest } = params
        const data = await listAttendanceSummary({
          page: current || 1,
          page_size: pageSize || 10,
          ...rest,
        })
        return { data: data.list || [], total: data.total || 0, success: true }
      }}
      toolBarRender={false}
      headerTitle={t('attendance.title')}
    />
  )
}
