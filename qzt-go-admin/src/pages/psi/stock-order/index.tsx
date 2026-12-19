import { Tabs } from 'antd'
import { useTranslation } from 'react-i18next'
import StockOrderTable from './StockOrderTable'

/** 其他出入库单:入库单/出库单双 Tab(列表 + 新增 + 详情见 StockOrderTable) */
export default function StockOrderPage() {
  const { t } = useTranslation('psi')
  return (
    <Tabs
      items={[
        { key: 'in', label: t('stockOrder.tabIn'), children: <StockOrderTable direction="in" /> },
        { key: 'out', label: t('stockOrder.tabOut'), children: <StockOrderTable direction="out" /> },
      ]}
    />
  )
}
