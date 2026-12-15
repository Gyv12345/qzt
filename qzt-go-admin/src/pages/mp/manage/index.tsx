import { Tabs } from 'antd'
import { AccountTab } from '../account'
import { ArticleTab } from '../article'
import { MenuTab } from '../menu'

// mp/manage/index.tsx 信源管理聚合页:公众号运营(账号/文章/菜单)三页合一,
// 挂在 GEO 监测目录下——它是 GEO 稿件的发布出口(选题→产稿→稿件库→推送→公众号后台)。
// 账号管理支持公众号/服务号/抖音企业应用/小红书应用四类配置;文章创作接收稿件库推送的草稿;
// 这里的公众号凭据是全站唯一真源——AI助手设置→渠道接入的公众号连接器可直接引用本页账号,无需重复填 secret。

export default function MpManagePage() {
  return (
    <Tabs
      defaultActiveKey="account"
      items={[
        { key: 'account', label: '账号管理', children: <AccountTab /> },
        { key: 'article', label: '文章创作', children: <ArticleTab /> },
        { key: 'menu', label: '菜单设置', children: <MenuTab /> },
      ]}
    />
  )
}
