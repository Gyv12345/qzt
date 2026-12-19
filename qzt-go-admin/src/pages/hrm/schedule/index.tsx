import { Tabs } from 'antd'
import { useTranslation } from 'react-i18next'
import ShiftPanel from './ShiftPanel'
import HolidayPanel from './HolidayPanel'
import SchedulePanel from './SchedulePanel'

/** 排班管理:班次/节假日/排班月视图(P14) */
export default function SchedulePage() {
  const { t } = useTranslation('hrm')
  return (
    <Tabs
      items={[
        { key: 'schedule', label: t('schedule.monthView'), children: <SchedulePanel /> },
        { key: 'shift', label: t('schedule.shifts'), children: <ShiftPanel /> },
        { key: 'holiday', label: t('schedule.holiday'), children: <HolidayPanel /> },
      ]}
    />
  )
}
