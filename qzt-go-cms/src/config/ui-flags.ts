/**
 * 构建期 UI 开关。
 *
 * 静态导出(output: export)下这些值在 `next build` 时固化, 改后需重新构建发布。
 * 回退方式:
 * - 首页: 默认 showcase(产品体验厅 v3); 显式设 NEXT_PUBLIC_HOME_TEMPLATE=classic / story 可回退旧模板。
 * - 内页增强: NEXT_PUBLIC_STORY_ENHANCEMENTS=0 关闭(Reveal/Stagger 直接透传)。
 * - 站点模式: NEXT_PUBLIC_SITE_MODE=tenant 切私有化基础版(见下)。
 */

/**
 * 站点模式(构建期固化):
 * - brand(默认): 行简官方官网 —— 含 DSH 插件页 / 更新日志 / 开源价格 / 行简营销文案 / 行简二维码等。
 * - tenant: 私有化客户站点基础版 —— 只保留后台可配置内容(站点设置/页面/产品/新闻/FAQ 等),
 *   行简专属页面与营销区块全部隐藏; 客户要改 CMS 版式可另做主题定制。
 */
export type SiteMode = "brand" | "tenant";
export const SITE_MODE: SiteMode = process.env.NEXT_PUBLIC_SITE_MODE === "tenant" ? "tenant" : "brand";
export const IS_TENANT = SITE_MODE === "tenant";

export type HomeTemplate = "classic" | "story" | "showcase";

/** 首页模板: showcase(默认, 产品体验厅 v3) | classic(原首页) | story(滚动叙事)。 */
export const HOME_TEMPLATE: HomeTemplate =
  process.env.NEXT_PUBLIC_HOME_TEMPLATE === "classic"
    ? "classic"
    : process.env.NEXT_PUBLIC_HOME_TEMPLATE === "story"
      ? "story"
      : "showcase";

/** 内页叙事增强总开关: 设为 "0" 时增强组件不生效, 页面与原来完全一致。 */
export const STORY_ENHANCEMENTS = process.env.NEXT_PUBLIC_STORY_ENHANCEMENTS !== "0";
