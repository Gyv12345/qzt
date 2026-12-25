import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";
import { IS_TENANT } from "@/config/ui-flags";
import {
  DSH_HIGHLIGHTS,
  DSH_INSTALL_CMD,
  DSH_INSTALL_STEPS,
  DSH_NPM_PACKAGE,
  DSH_NPM_URL,
  DSH_NPM_VERSION,
  DSH_PANELS,
  DSH_SECURITY,
  DSH_SHOTS,
  DSH_SKILLS,
  DSH_STATUS,
  DSH_STEPS,
} from "@/config/dsh";

export const metadata: Metadata = {
  title: "DSH 插件 · 行简 CRM 工作台",
  description: `行简 CRM 工作台是 DeepSeek Harness (DSH) 插件: 在 DSH 里直接用行简模型与行简 MCP 操作 CRM 数据, 内置 7 面板工作台、工作流与看板技能、写操作审批与审计护栏。`,
  alternates: {
    canonical: "/dsh",
    types: { "text/markdown": "/md/dsh" },
  },
};

export default function DshPluginPage() {
  // tenant(私有化)模式: DSH 插件页是行简专属发布页, 不对外呈现
  if (IS_TENANT) notFound();
  return (
    <>
      {/* 首屏 */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="hero-grid absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="glow-orb -top-24 right-[10%] h-72 w-72 bg-brand-500/20" aria-hidden="true" />
        <div className="container relative grid items-center gap-10 py-16 sm:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
          <div>
            <span className="section-badge inline-flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
              DeepSeek Harness 插件
            </span>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.15] tracking-tight text-strong sm:text-5xl">
              把行简 CRM 装进
              <br />
              DeepSeek Harness
            </h1>
            <p className="mt-5 text-base leading-8 text-muted sm:text-lg">
              行简不做另一个 AI 客户端，而是做成 DSH 插件「行简 CRM 工作台」：
              复用行简后台的模型配置，通过 MCP 连接 CRM 数据，工作流、快捷指令、定时任务、技能与安全护栏一个插件全给到。
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild>
                <Link href="#install">立即安装</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/changelog">查看更新日志</Link>
              </Button>
            </div>
            <p className="mt-5 inline-flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-1.5 text-xs text-muted">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              {DSH_STATUS}
            </p>
          </div>

          <figure className="relative">
            <div className="overflow-hidden rounded-2xl border border-line bg-deep shadow-card-hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DSH_SHOTS.workbench.src}
                alt={DSH_SHOTS.workbench.alt}
                width={1600}
                height={1000}
                fetchPriority="high"
                className="block w-full"
              />
            </div>
            <figcaption className="mt-3 text-xs leading-5 text-faint">{DSH_SHOTS.workbench.caption}</figcaption>
          </figure>
        </div>
      </section>

      {/* 核心能力 */}
      <section className="container py-20 sm:py-24">
        <div className="max-w-2xl">
          <span className="section-badge">为什么做成插件</span>
          <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
            客户不用再多装一个客户端
          </h2>
          <p className="mt-3 text-muted">
            在已有的 AI 工作台里多一个「行简 CRM」入口：模型、MCP、审批、定时任务都在身边。
          </p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {DSH_HIGHLIGHTS.map((h) => (
            <div key={h.title} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
              <h3 className="font-display text-base font-semibold text-strong sm:text-lg">{h.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted">{h.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7 个面板 */}
      <section className="border-y border-line bg-alt py-20 sm:py-24">
        <div className="container">
          <div className="max-w-2xl">
            <span className="section-badge">工作台</span>
            <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
              7 个面板，覆盖从查询到执行
            </h2>
            <p className="mt-3 text-muted">
              DSH 侧边栏「行简 CRM」入口，工作台面板与对话联动：看数据、发起任务、确认写操作、管理技能。
            </p>
          </div>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DSH_PANELS.map((p, i) => (
              <li key={p.name} className="rounded-xl border border-line bg-surface p-5 shadow-card">
                <span className="font-mono text-[11px] text-faint">0{i + 1}</span>
                <h3 className="mt-1 font-display text-base font-semibold text-strong">{p.name}</h3>
                <p className="mt-1.5 text-[13px] leading-6 text-muted">{p.desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 插件技能 */}
      <section className="container py-20 sm:py-24">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <span className="section-badge">插件技能</span>
            <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
              可看、可改的 SKILL.md
            </h2>
            <p className="mt-3 text-muted">
              行简的 CRM 技能直接展示在工作台里：可以查看规则、按自己的业务改提示词；修改保存在 DSH profile 覆盖层，不改插件包，升级不丢。
            </p>
            <div className="mt-7 space-y-4">
              {DSH_SKILLS.map((s) => (
                <div key={s.name} className="rounded-xl border border-line bg-surface p-5">
                  <p className="font-mono text-xs font-semibold text-brandtext">{s.name}</p>
                  <p className="mt-1.5 text-[13px] leading-6 text-muted">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
          <figure>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DSH_SHOTS.skills.src}
                alt={DSH_SHOTS.skills.alt}
                width={1600}
                height={1000}
                loading="lazy"
                decoding="async"
                className="block w-full"
              />
            </div>
            <figcaption className="mt-3 text-xs leading-5 text-faint">{DSH_SHOTS.skills.caption}</figcaption>
          </figure>
        </div>
      </section>

      {/* 安全护栏(深色带) */}
      <section className="ink-band py-20 sm:py-24">
        <div className="container">
          <div className="max-w-2xl">
            <span className="inline-block rounded-full border border-inkline px-3.5 py-1 text-xs font-medium tracking-wide text-inkwarn">
              安全护栏
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-inkfg sm:text-4xl">
              让 AI 能干活，也不乱动数据
            </h2>
            <p className="mt-3 text-sm leading-7 text-inkmuted sm:text-base">
              跨行简与 DSH 两侧的权限体系：读操作按 API Key 所属角色的数据权限；写操作必须人工确认并留痕。
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {DSH_SECURITY.map((s) => (
              <div key={s.title} className="ink-panel rounded-xl p-5">
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-inkfg">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 shrink-0 text-inkok"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  {s.title}
                </h3>
                <p className="mt-2 text-xs leading-6 text-inkmuted">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 使用方式 */}
      <section className="container py-20 sm:py-24">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <figure className="order-2 lg:order-1">
            <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DSH_SHOTS.usage.src}
                alt={DSH_SHOTS.usage.alt}
                width={1600}
                height={1000}
                loading="lazy"
                decoding="async"
                className="block w-full"
              />
            </div>
            <figcaption className="mt-3 text-xs leading-5 text-faint">{DSH_SHOTS.usage.caption}</figcaption>
          </figure>
          <div className="order-1 lg:order-2">
            <span className="section-badge">怎么用</span>
            <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
              选中预设，直接开口
            </h2>
            <ol className="mt-7 space-y-4">
              {DSH_STEPS.map((s, i) => (
                <li key={s.step} className="flex gap-4">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-raised font-mono text-xs font-semibold text-brandtext">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-semibold text-strong sm:text-base">{s.step}</h3>
                    <p className="mt-1 text-[13px] leading-6 text-muted">{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-6 rounded-xl border border-line bg-surface px-4 py-3 text-xs leading-6 text-muted">
              插件配置只需两样：行简服务地址与一个 <span className="font-mono">qzt_</span> API Key（在行简后台「API Key」创建）。
              API Key 继承创建者的数据权限。
            </p>
          </div>
        </div>
      </section>

      {/* 安装 */}
      <section id="install" className="scroll-mt-20 border-t border-line bg-alt py-20 sm:py-24">
        <div className="container">
          <div className="max-w-2xl">
            <span className="section-badge">安装</span>
            <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
              一条命令，装进 DeepSeek Harness
            </h2>
            <p className="mt-3 text-muted">
              插件已发布到 npm（<span className="font-mono">{DSH_NPM_PACKAGE}@{DSH_NPM_VERSION}</span>）。
              前提：已安装 DeepSeek Harness（DSH 0.3.0-rc.4）。
            </p>
          </div>
          <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-12">
            <div>
              <pre className="whitespace-pre-wrap break-all rounded-xl border border-inkline bg-inkbg p-5 font-mono text-sm leading-6 text-inkfg">
                <code>{DSH_INSTALL_CMD}</code>
              </pre>
              <p className="mt-3 text-xs leading-6 text-faint">
                版本与说明见 npm 页面：{" "}
                <a
                  href={DSH_NPM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brandtext no-underline hover:underline"
                >
                  npmjs.com/package/{DSH_NPM_PACKAGE}
                </a>
              </p>
            </div>
            <ol className="space-y-4">
              {DSH_INSTALL_STEPS.map((s, i) => (
                <li key={s.step} className="flex gap-4">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface font-mono text-xs font-semibold text-brandtext">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-semibold text-strong sm:text-base">{s.step}</h3>
                    <p className="mt-1 text-[13px] leading-6 text-muted">{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden border-t border-line">
        <div className="glow-orb left-1/2 top-0 h-64 w-[42rem] -translate-x-1/2 bg-brand-500/15" aria-hidden="true" />
        <div className="container relative py-20 text-center sm:py-24">
          <h2 className="mx-auto max-w-2xl font-display text-3xl font-extrabold leading-tight text-strong sm:text-4xl">
            现在就把行简 CRM 装进 DeepSeek Harness
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted">
            插件{DSH_STATUS}。运行一条命令即可安装，配置行简服务地址与 qzt_ API Key 就能用。
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <Button asChild>
              <a href={DSH_NPM_URL} target="_blank" rel="noopener noreferrer">
                npm 页面
              </a>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/changelog">查看更新日志</Link>
            </Button>
          </div>
          <p className="mt-6 text-xs text-faint">{SITE.name}</p>
        </div>
      </section>
    </>
  );
}
