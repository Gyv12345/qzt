/** 单个 Tour 步骤:selector 定位页面元素(约定 [data-guide="xxx"]);title/description 为 layout ns 的 i18n key,渲染处(GuideProvider)翻译 */
export interface GuideStep {
  /** CSS 选择器,如 '[data-guide="add"]' */
  selector: string
  /** i18n key */
  title: string
  /** i18n key */
  description: string
}

/** 帮助弹窗中的一节:title 与 items 均为 i18n key,渲染处按序渲染为列表 */
export interface HelpSection {
  /** i18n key */
  title: string
  /** 列表项 i18n key,按数组顺序渲染为 ul/li */
  items: string[]
}

/** 一个页面(或全局)的完整向导定义 */
export interface PageGuide {
  /** 唯一 key,如 'crm.customer' / 'global' */
  key: string
  /** i18n key */
  title: string
  /** 操作引导 Tour 步骤,空数组则该页只有帮助弹窗 */
  tour: GuideStep[]
  /** 页面帮助弹窗内容 */
  help: HelpSection[]
}
