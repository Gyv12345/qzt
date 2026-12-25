/** 站点级常量, 供 SEO 与导航使用。 */
import { IS_TENANT } from "@/config/ui-flags";

export const SITE = {
  // 私有化(tenant)模式用中性默认值, 不携带行简品牌文案; 可由 env 或后台站点设置覆盖
  name: process.env.NEXT_PUBLIC_SITE_NAME ?? (IS_TENANT ? "企业官网" : "行简官网"),
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  description:
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION ??
    (IS_TENANT
      ? "企业一体化管理平台: 客户管理、办公、审批、进销存与财务, 一套系统管好整个企业。"
      : "免费开源的一体化企业管理系统: CRM 客户管理 / HRM 人事 / OA 办公 / CMS 企业官网 / 进销存 / 财务 / 审批流等 13 个模块, MIT 协议零授权费, 支持私有化部署与 AI 集成; 另承接软件定制开发(外包)"),
};

export const NAV = [
  { href: "/", label: "首页" },
  { href: "/products", label: "产品" },
  { href: "/faq", label: "常见问题" },
  { href: "/partners", label: "合作伙伴" },
  { href: "/team", label: "团队" },
  { href: "/news", label: "新闻动态" },
  { href: "/contact", label: "联系我们" },
] as const;
