import { Result, Button } from 'antd'

// mall/index.tsx 商城管理占位页:商城已独立为单独项目(qzt-go-mall,免登录公开商城站),
// 本后台不再承载商城管理界面。订单/营销等在独立商城后台操作,此处仅保留菜单入口。

export default function MallPlaceholder() {
  return (
    <Result
      status="info"
      title="商城已独立部署"
      subTitle="商城已拆分为独立项目(独立商城站),管理后台不再在此维护。敬请期待新版商城管理后台。"
      extra={
        <Button type="primary" href="https://mall.devlovecode.com/" target="_blank">
          访问独立商城
        </Button>
      }
    />
  )
}
