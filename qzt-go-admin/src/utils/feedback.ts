import { message as staticMessage } from 'antd'
import type { MessageInstance } from 'antd/es/message/interface'

/**
 * 全局提示实例的注入点。
 * 静态 message 不消费 ConfigProvider 的主题/语言上下文(暗色或自定义主色下样式不一致);
 * App 根组件通过 setMessageApi 注入 App.useApp() 的实例,拦截器等非组件代码经 getMessage() 取用。
 */
let messageApi: MessageInstance | null = null

/** 注入上下文实例(在 antd App 组件树内调用) */
export function setMessageApi(api: MessageInstance) {
  messageApi = api
}

/** 取全局提示:优先注入实例,未注入(极早期/单测)回退静态实例 */
export function getMessage(): MessageInstance {
  return messageApi ?? staticMessage
}
