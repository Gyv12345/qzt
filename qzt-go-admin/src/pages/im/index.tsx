import { Result } from 'antd'

// im/index.tsx 即时通讯占位页:IM 已拆分为独立项目,本后台不再承载即时通讯界面,
// 原单聊/群聊页(im/chat)退役。站内信等基础通知仍在「办公中心」内使用。

export default function ImPlaceholder() {
  return (
    <Result
      status="info"
      title="即时通讯已独立部署"
      subTitle="IM 已拆分为独立项目,敬请期待新版即时通讯。日常消息通知请使用「办公中心 → 站内信」。"
    />
  )
}
