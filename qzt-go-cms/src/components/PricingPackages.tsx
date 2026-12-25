import Link from "next/link";
import { Button } from "@/components/ui/button";

/**
 * 三档付费服务套餐（2026-12-25 现行价目：499 / 1499 / 300 人天）。
 * 口径来源：官网 FAQ / llms.txt / SoftwareApplication JSON-LD 保持一致。
 * 开源版 ¥0（MIT 协议，自行部署）为免费基线，三档付费套餐均建立在同一套
 * 开源软件之上，全部模块（含 AI、知识库）不额外收费。
 * 维保服务：399 元 / 月（一月一签，随时可停）。
 * 标准部署包不写具体工期（按排期），含官网个性化 / 固定字段增加 / 角色权限预设置。
 */
export interface ServicePackage {
  id: string;
  name: string;
  tagline: string;
  price: string;
  unit: string;
  summary: string;
  features: string[];
  cta: { label: string; href: string };
  highlight?: boolean;
}

export const SERVICE_PACKAGES: ServicePackage[] = [
  {
    id: "basic",
    name: "基础部署包",
    tagline: "仅部署上线",
    price: "¥499",
    unit: "/ 一次性 · 域名备案后部署",
    summary: "只包含部署上线：按同款国内阿里云基础配置，域名备案完成后部署。",
    features: [
      "国内阿里云同款配置：2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名",
      "域名 ICP 备案完成后部署上线",
      "只包含部署，不含数据迁移 / 合同模板 / 培训",
      "AI 能力与知识库随开源软件免费包含",
    ],
    cta: { label: "预约基础部署", href: "/contact" },
  },
  {
    id: "standard",
    name: "标准部署包",
    tagline: "部署 + 官网个性化 + 权限预设置",
    price: "¥1499",
    unit: "/ 一次性 · 按排期",
    summary: "部署上线与数据迁移、培训之外，可协助官网个性化、增加固定字段、预设置角色权限。",
    features: [
      "部署上线与环境搭建（客户自备服务器）",
      "数据迁移（Excel ≤ 5000 行）+ 合同模板（≤ 3 套）+ 使用培训 1 次",
      "官网个性化：按你想要的官网效果协助定制（需先提供效果与素材）",
      "可协助增加固定字段、预设置角色权限（自定义字段由客户自理）",
    ],
    cta: { label: "预约部署", href: "/contact" },
    highlight: true,
  },
  {
    id: "custom",
    name: "轻定制包",
    tagline: "按需定制开发",
    price: "¥300",
    unit: "/ 人天 · 2027-03-31 前签约有效",
    summary: "按需定制开发，适合已有系统加功能、改流程或对接第三方。",
    features: [
      "按人天计费，需求沟通与技术评估免费",
      "后端 / Web / iOS / Android / 鸿蒙 / 小程序全端",
      "加功能、改流程、对接第三方系统",
      "源码与部署文档随项目交付",
    ],
    cta: { label: "咨询定制", href: "/contact" },
  },
];

/** 三档套餐横向对比（含 AI 与知识库，三档均免费包含）。 */
export const PACKAGE_COMPARE_ROWS: { label: string; values: string[] }[] = [
  { label: "价格", values: ["¥499 / 一次性", "¥1499 / 一次性", "¥300 / 人天"] },
  { label: "计价方式", values: ["一口价（仅部署）", "一口价", "按人天实报实销"] },
  { label: "交付周期", values: ["域名备案完成后部署", "按排期", "评估后按排期"] },
  {
    label: "适合谁",
    values: [
      "只要部署上线，自己已配好同款阿里云资源",
      "要数据迁移、培训、官网个性化与权限预设置",
      "要加功能 / 改流程 / 对接第三方",
    ],
  },
  { label: "软件与全部模块（含 AI、知识库）", values: ["免费开源 · 不限人数", "免费开源 · 不限人数", "免费开源 · 不限人数"] },
  { label: "AI 能力（MCP / AI 审批 / AI 客服）", values: ["免费包含", "免费包含", "免费包含"] },
  { label: "知识库（RAG 检索问答）", values: ["免费包含", "免费包含", "免费包含"] },
  {
    label: "基础环境",
    values: [
      "国内阿里云同款：2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名（需完成备案）",
      "客户自备服务器（2 核 4G 起，云厂商不限）",
      "按需评估",
    ],
  },
  { label: "部署上线", values: ["含（仅部署）", "含", "不含（可另购部署包）"] },
  { label: "数据迁移", values: ["—", "Excel ≤ 5000 行", "按需评估"] },
  { label: "合同模板", values: ["—", "≤ 3 套", "按需开发"] },
  { label: "官网个性化（需先提供效果）", values: ["—", "含：按你想要的官网效果协助定制", "按需开发"] },
  { label: "固定字段 / 角色权限", values: ["—", "可协助增加固定字段、预设置角色权限（自定义字段客户自理）", "按需开发"] },
  { label: "培训", values: ["—", "1 次", "—"] },
  { label: "维保（可选，一月一签）", values: ["¥399 / 月", "¥399 / 月", "¥399 / 月"] },
];

/** 三档套餐卡片。 */
export function PricingCards() {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {SERVICE_PACKAGES.map((plan) => (
        <div
          key={plan.id}
          className={`relative flex h-full flex-col rounded-2xl border p-6 shadow-card ${
            plan.highlight ? "border-brand-400/50 bg-surface ring-1 ring-brand-400/20" : "border-line bg-surface"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-strong">{plan.name}</h3>
              <p className="mt-0.5 text-xs text-faint">{plan.tagline}</p>
            </div>
            {plan.highlight && (
              <span className="shrink-0 rounded-full bg-brand-500/15 px-2.5 py-0.5 text-[11px] font-medium text-brandtext">
                推荐
              </span>
            )}
          </div>
          <p className="mt-4 font-display text-3xl font-extrabold tracking-tight text-strong">{plan.price}</p>
          <p className="mt-1.5 text-xs text-muted">{plan.unit}</p>
          <p className="mt-3 text-[13px] leading-6 text-muted">{plan.summary}</p>
          <ul className="mt-4 flex-1 space-y-2.5">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2 text-[13px] leading-6 text-normal">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="mt-0.5 h-4 w-4 shrink-0 text-brandtext"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <Button asChild variant={plan.highlight ? "default" : "secondary"} className="w-full">
              <Link href={plan.cta.href}>{plan.cta.label}</Link>
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 三档套餐横向对比表（移动端横向滚动）。 */
export function PricingCompareTable() {
  return (
    <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-raised">
              <th scope="col" className="px-4 py-3.5 text-xs font-medium text-muted">
                对比项
              </th>
              {SERVICE_PACKAGES.map((plan) => (
                <th key={plan.id} scope="col" className="px-4 py-3.5 font-display text-sm font-semibold text-strong">
                  {plan.name}
                  <span className="ml-1.5 text-xs font-normal text-muted">{plan.price}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PACKAGE_COMPARE_ROWS.map((row, i) => (
              <tr key={row.label} className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-raised/40" : ""}`}>
                <th scope="row" className="whitespace-nowrap px-4 py-3 text-xs font-medium text-muted">
                  {row.label}
                </th>
                {row.values.map((v, j) => (
                  <td key={j} className="px-4 py-3 text-[13px] leading-6 text-normal">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * 三档套餐（卡片 + 对比表 + 开源版说明）。
 * 首页「开源与价格」区块与 FAQ 页复用；仅 brand 模式渲染。
 */
export default function PricingPackages() {
  return (
    <div id="pricing">
      <PricingCards />
      <PricingCompareTable />
      <div className="mt-5 flex flex-col gap-2 rounded-xl border border-line bg-raised/60 px-4 py-3.5 text-xs leading-6 text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold text-strong">开源版 ¥0</span>：MIT 协议，软件与全部模块（含 AI、知识库）免费开源，不限人数与模块，自行部署即可使用。
        </p>
        <Link href="/contact" className="shrink-0 font-medium text-brandtext no-underline hover:underline">
          不确定选哪档？联系我们免费评估 →
        </Link>
      </div>
      <p className="mt-3 text-xs leading-6 text-faint">
        服务器等硬件由企业自备（基础部署包按同款国内阿里云配置：2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名，需完成域名备案；标准部署包与轻定制包 2 核 4G Linux + MySQL/PostgreSQL + Redis 即可）；维保服务 399 元 / 月（一月一签，随时可停）可选；轻定制包 300 元 / 人天为 2027 年 3 月 31 日前签约有效的福利价。报价以最终合同为准。
      </p>
    </div>
  );
}
