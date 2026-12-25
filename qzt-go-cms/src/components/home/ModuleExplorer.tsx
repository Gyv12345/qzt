"use client";

import { Fragment, useState } from "react";
import type { ModuleEntry } from "@/lib/types";
import { Icon, iconOf } from "./icons";

interface ModuleDetail {
  /** 体验要点(2~4 条) */
  bullets: string[];
  /** 业务链路/组成示意(可选) */
  flow?: string[];
}

/** 按能力名称关键词补充演示细节; 未命中时回退为 desc 拆分要点。 */
const DETAIL_RULES: { match: RegExp; detail: ModuleDetail }[] = [
  {
    match: /一站式|全覆盖|进销存|CRM|客户/,
    detail: {
      bullets: [
        "线索、客户、商机、合同、回款一体化跟踪",
        "进销存、财务、审批共用同一套数据与权限",
        "数据权限按部门 / 本人自动隔离",
      ],
      flow: ["线索", "客户", "商机", "合同", "回款", "凭证"],
    },
  },
  {
    match: /全端|多端|终端/,
    detail: {
      bullets: [
        "PC 管理后台 · 移动端 H5，同一套账号体系",
        "iOS / Android 原生 App 与桌面端",
        "全端复用同一套接口，数据实时一致",
      ],
      flow: ["PC 后台", "移动 H5", "iOS", "Android", "桌面端"],
    },
  },
  {
    match: /AI|智能|MCP/,
    detail: {
      bullets: [
        "内置 MCP Server，数百个业务工具直连 AI 客户端",
        "审批流 AI 节点参与决策，低置信度自动转人工",
        "AI 写操作先提案、人工批准后执行并全程留痕",
      ],
      flow: ["业务数据", "MCP 工具", "AI 客户端", "人审提案"],
    },
  },
  {
    match: /源码|开源|买断|交付/,
    detail: {
      bullets: [
        "MIT 协议开源，软件授权费为零、不限人数",
        "源码 / 接口 / 文档完整开放，可审计可二开",
        "基础部署 ¥499 · 标准部署 ¥1499 · 轻定制 ¥300/人天",
      ],
      flow: ["源码", "基础部署", "标准部署", "轻定制", "维保"],
    },
  },
  {
    match: /私有化|数据|主权|安全/,
    detail: {
      bullets: [
        "数据落在企业自己的服务器，业务数据不经过第三方",
        "默认本地磁盘存储，内部使用零云服务依赖",
        "OSS / S3 对象存储与 CDN 后台可插拔切换",
      ],
      flow: ["Linux 服务器", "MySQL", "Redis", "静态前端"],
    },
  },
];

function detailOf(mod: ModuleEntry): ModuleDetail {
  const hit = DETAIL_RULES.find((r) => r.match.test(mod.name));
  if (hit) return hit.detail;
  const bullets = (mod.desc || "")
    .split(/[，,、；;]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  return { bullets };
}

/**
 * 模块体验台(客户端交互): 左侧能力切换, 右侧拟真产品面板展示要点与链路。
 * 数据来自站点配置 modules_json, 不新增后端字段。
 */
export default function ModuleExplorer({ modules }: { modules: ModuleEntry[] }) {
  const [active, setActive] = useState(0);
  const current = modules[Math.min(active, modules.length - 1)];
  if (!current) return null;
  const detail = detailOf(current);

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
      {/* 左侧: 能力列表(移动端横向滚动) */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
        role="tablist"
        aria-label="核心能力切换"
      >
        {modules.map((m, i) => {
          const selected = i === Math.min(active, modules.length - 1);
          return (
            <button
              key={m.name}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActive(i)}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/50 ${
                selected
                  ? "border-brand-400/50 bg-brand-500/10 text-strong shadow-card"
                  : "border-line bg-surface text-muted hover:border-brand-400/30 hover:text-strong"
              }`}
            >
              <span
                className={`inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${
                  selected ? "border-brand-400/40 bg-brand-500/15 text-brandtext" : "border-line bg-raised text-muted"
                }`}
              >
                <Icon className="h-4 w-4">{iconOf(m.icon)}</Icon>
              </span>
              <span className="whitespace-nowrap">{m.name}</span>
            </button>
          );
        })}
      </div>

      {/* 右侧: 拟真产品面板 */}
      <div
        role="tabpanel"
        className="experience-panel relative overflow-hidden rounded-2xl border border-line shadow-card"
      >
        <div className="flex items-center gap-2 border-b border-line bg-alt px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </span>
          <span className="mx-auto text-[11px] text-faint">行简 · {current.name}</span>
          <span className="w-10" aria-hidden="true" />
        </div>

        <div className="p-5 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="inline-grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line bg-raised text-brandtext">
              <Icon className="h-6 w-6">{iconOf(current.icon)}</Icon>
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-xl font-bold text-strong sm:text-2xl">{current.name}</h3>
              {current.desc && <p className="mt-2 text-sm leading-7 text-muted">{current.desc}</p>}
            </div>
          </div>

          {detail.flow && detail.flow.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-2" aria-label="链路示意">
              {detail.flow.map((step, i) => (
                <Fragment key={step}>
                  <span className="rounded-lg border border-line bg-raised px-3 py-1.5 font-display text-xs font-semibold text-strong sm:text-sm">
                    {step}
                  </span>
                  {i < detail.flow!.length - 1 && (
                    <span className="text-faint" aria-hidden="true">
                      →
                    </span>
                  )}
                </Fragment>
              ))}
            </div>
          )}

          {detail.bullets.length > 0 && (
            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {detail.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2 text-[13px] leading-6 text-normal">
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
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
