import Link from "next/link";
import { getArticles, getHomepageConfig, getSiteConfig } from "@/lib/api";
import { ArticleCard, ProductCard } from "@/components/Cards";
import { EmptyState } from "@/components/EmptyState";
import { HeroShot } from "@/components/HeroShot";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SITE } from "@/lib/site";
import { parseFaq } from "@/lib/markdown";
import type { FaqEntry, Partner, TeamMember } from "@/lib/types";
import { Stagger } from "@/components/story/Stagger";
import {
  parseModules,
  parseStats,
  toPartner,
  toProduct,
  toTeamMember,
} from "./ClassicHome";
import ModuleExplorer from "./ModuleExplorer";
import PricingPackages from "@/components/PricingPackages";
import { DSH_HOME_BULLETS, DSH_SHOTS } from "@/config/dsh";
import { IS_TENANT } from "@/config/ui-flags";

const GITHUB_URL = "https://github.com/Gyv12345/qzt";

/** 数据贯通链路: 同一套数据从获客走到报表 */
const DATA_FLOW = [
  { name: "线索", module: "CRM" },
  { name: "客户", module: "CRM" },
  { name: "商机", module: "CRM" },
  { name: "合同", module: "CRM" },
  { name: "回款", module: "财务" },
  { name: "凭证", module: "财务" },
  { name: "报表", module: "分析" },
];

/** AI 原生能力(产品级硬编码内容) */
const AI_FEATURES = [
  {
    title: "MCP Server 全功能开放",
    desc: "标准 MCP 协议挂载 /mcp，Claude、Cursor 等 AI 客户端凭 API Key 接入，数百个业务工具可直接调用。",
  },
  {
    title: "AI 审批节点",
    desc: "审批流可插入 AI 决策节点，按置信度自动通过或转人工，全程留痕可追溯。",
  },
  {
    title: "AI 跟进提炼",
    desc: "跟进记录自动提取客户意向、下一步行动与风险，沉淀为团队共享的客户洞察。",
  },
  {
    title: "官网 AI 客服 24h",
    desc: "访客问答与留资自动转入 CRM 线索并推送企业微信，接待与跟进不断档。",
  },
];

/** 从 FAQ 中精选首页展示的 5 条(优先选产品/价格/部署/AI 相关), 不足时按顺序补齐。 */
function pickHomeFaqs(faqs: FaqEntry[], max = 5): FaqEntry[] {
  const keywords = ["行简是什么", "行简收费吗", "支持私有化部署", "AI 能力怎么用", "免费的CRM"];
  const picked: FaqEntry[] = [];
  for (const kw of keywords) {
    const hit = faqs.find((f) => f.q.includes(kw) && !picked.includes(f));
    if (hit) picked.push(hit);
  }
  for (const f of faqs) {
    if (picked.length >= max) break;
    if (!picked.includes(f)) picked.push(f);
  }
  return picked.slice(0, max);
}

/**
 * 官网首页 v3「产品体验厅」模板。
 * 结构: 不对称首屏 → 模块体验台 → 数据贯通 → AI 原生深色带 → 透明价格 → 证据区 → 生态动态 → FAQ/CTA。
 * 数据复用现有 CMS 字段(hero_* / stats_json / modules_json / cta_* + 精选板块 + 新闻), 不新增后端字段。
 */
export default async function ExperienceHome() {
  const [homeCfg, newsRes, siteCfg] = await Promise.all([
    getHomepageConfig().catch(() => null),
    getArticles({ page_size: 4 }).catch(() => ({ list: [], total: 0 })),
    getSiteConfig().catch(() => null),
  ]);

  const heroBadge = siteCfg?.hero_badge || (IS_TENANT ? "" : "免费开源 · 私有化部署 · AI 原生");
  const heroTitle = siteCfg?.hero_title || siteCfg?.site_name || SITE.name;
  // tenant 模式不携带行简营销文案, 全部取后台站点配置(留空则不渲染)
  const heroSubtitle =
    siteCfg?.hero_subtitle ||
    siteCfg?.description ||
    (IS_TENANT
      ? ""
      : "CRM 客户管理、HRM 人事、OA 办公、CMS 企业官网、进销存、财务、审批流等 13 个模块一体化，MIT 协议软件授权费为零；PC / 移动 H5 / iOS / Android / 桌面端全覆盖，支持私有化部署，数据完全归企业所有。");

  const showProducts = homeCfg?.product?.enabled !== false;
  const showPartners = homeCfg?.partner?.enabled !== false;
  const showTeam = homeCfg?.team?.enabled !== false;

  const products = (homeCfg?.product?.items ?? []).slice(0, 3).map(toProduct);
  const partners = homeCfg?.partner?.items?.map(toPartner) ?? [];
  const team = homeCfg?.team?.items?.map(toTeamMember) ?? [];

  const stats = parseStats(siteCfg?.stats_json);
  const modules = parseModules(siteCfg?.modules_json);
  const modulesBadge = siteCfg?.modules_badge || "核心能力";
  const modulesTitle = siteCfg?.modules_title || (IS_TENANT ? "核心能力" : "为什么选择行简");
  const modulesDesc = siteCfg?.modules_desc || "";
  const ctaTitle = siteCfg?.cta_title || (IS_TENANT ? "联系我们" : "免费试用行简");
  const ctaHighlight = siteCfg?.cta_highlight || "";
  const ctaSubtitle =
    siteCfg?.cta_subtitle ||
    (IS_TENANT
      ? ""
      : "在线演示环境直接体验，或获取源码自行部署（MIT 协议零授权费）；需要帮助部署或定制开发，联系我们。");

  const allFaqs = parseFaq(siteCfg?.faq_json);
  const faqs = IS_TENANT ? allFaqs.slice(0, 5) : pickHomeFaqs(allFaqs);
  const news = newsRes.list.slice(0, 3);

  return (
    <>
      {/* ── 1 · 首屏 Hero: 左文右图(不对称双栏, 产品截图为主视觉) ── */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="hero-grid absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="glow-orb -top-24 right-[8%] h-80 w-80 bg-brand-500/20" aria-hidden="true" />
        <div className="container relative grid items-center gap-10 py-16 sm:py-20 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] lg:gap-12 lg:py-24">
          <div className="max-w-xl">
            {heroBadge && (
              <span className="section-badge inline-flex items-center gap-2">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
                {heroBadge}
              </span>
            )}
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.15] tracking-tight text-strong sm:text-5xl">
              {heroTitle}
            </h1>
            {heroSubtitle && (
              <p className="mt-5 text-base leading-8 text-muted sm:text-lg">{heroSubtitle}</p>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href={IS_TENANT ? "/products" : "/p/demo"}>
                  {IS_TENANT ? "查看产品" : "免费试用行简"}
                </Link>
              </Button>
              {!IS_TENANT && (
                <Button asChild variant="secondary" size="lg">
                  <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
                    查看源码
                  </a>
                </Button>
              )}
              <Link href="/contact" className="text-sm font-medium text-brandtext no-underline hover:underline">
                联系我们 →
              </Link>
            </div>
            {!IS_TENANT && (
              <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted sm:text-sm">
                {["MIT 开源 · 零授权费", "13 个业务模块", "私有化部署", "AI 原生 · MCP"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <span className="inline-block h-1 w-1 rounded-full bg-brand-400" aria-hidden="true" />
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <HeroShot src={siteCfg?.hero_shot_url || undefined} className="relative w-full" priority />
        </div>
      </section>

      {/* ── 2 · 模块体验台: 左能力列表 + 右拟真产品面板 ── */}
      {modules.length > 0 && (
        <section className="container py-20 sm:py-24">
          <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <span className="section-badge">{modulesBadge}</span>
              <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
                {modulesTitle}
              </h2>
              {modulesDesc && <p className="mt-3 text-muted">{modulesDesc}</p>}
            </div>
            <Link href="/faq" className="shrink-0 text-sm font-medium text-brandtext no-underline hover:underline">
              能力与接入说明 →
            </Link>
          </div>
          <ModuleExplorer modules={modules} />
        </section>
      )}

      {/* ── 3 · 数据贯通: 一个系统跑通全流程(仅 brand 模式) ── */}
      {!IS_TENANT && (
      <section className="border-y border-line bg-alt py-20 sm:py-24">
        <div className="container">
          <div className="max-w-2xl">
            <span className="section-badge">一体化</span>
            <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
              一套数据，从线索一路走到报表
            </h2>
            <p className="mt-3 text-muted">
              不是 13 个各自为战的系统拼起来：客户、审批、库存、财务共用同一套数据、权限与操作日志。
            </p>
          </div>
          <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {DATA_FLOW.map((step, i) => (
              <li
                key={step.name}
                className="relative rounded-xl border border-line bg-surface px-4 py-3 shadow-card"
              >
                <span className="font-mono text-[11px] text-faint">0{i + 1}</span>
                <p className="mt-1 font-display text-base font-semibold text-strong">{step.name}</p>
                <p className="mt-0.5 text-xs text-muted">{step.module}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-2">
            {["同一数据库", "同一套权限", "同一处审批", "全链路留痕"].map((t) => (
              <span key={t} className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* ── 4 · AI 原生(深色展示带, 仅 brand 模式) ── */}
      {!IS_TENANT && (
      <section className="ink-band py-20 sm:py-24">
        <div className="container grid gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-16">
          <div>
            <span className="inline-block rounded-full border border-inkline px-3.5 py-1 text-xs font-medium tracking-wide text-inkwarn">
              AI 原生
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-inkfg sm:text-4xl">
              AI 不是外挂的助手，
              <br />
              而是坐在业务流程里
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-inkmuted sm:text-base">
              统一 LLM 网关 + MCP 工具层 + 人工审批留痕：AI 能读业务数据、能调业务工具、能参与审批，每一步都受权限与审计约束。
            </p>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2">
              {AI_FEATURES.map((f) => (
                <li key={f.title}>
                  <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-inkfg sm:text-base">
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
                    {f.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-6 text-inkmuted sm:text-[13px]">{f.desc}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* MCP 终端拟真演示 */}
          <div className="ink-panel overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-inkline px-4 py-3">
              <span className="flex items-center gap-2 font-mono text-[11px] text-inkmuted">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-inkok" aria-hidden="true" />
                MCP · Streamable HTTP
              </span>
              <span className="font-mono text-[11px] text-inkmuted">POST /mcp</span>
            </div>
            <div className="space-y-3 px-5 py-5 font-mono text-[12px] leading-6 sm:text-[13px]">
              <p>
                <span className="text-inkmuted">user ›</span>{" "}
                <span className="text-inkfg">查一下今天新增的高意向线索</span>
              </p>
              <p className="text-inkmuted">tool_call · crm_lead_list {"{"} stage: &quot;high&quot; {"}"}</p>
              <p>
                <span className="text-inkok">✓</span> <span className="text-inkfg">返回 3 条线索</span>
              </p>
              <p>
                <span className="text-inkmuted">user ›</span>{" "}
                <span className="text-inkfg">给第一条创建下周一跟进计划</span>
              </p>
              <p className="text-inkmuted">tool_call · ai_write_proposal</p>
              <p>
                <span className="text-inkwarn">⏸</span>{" "}
                <span className="text-inkfg">已生成提案，等待人工批准后执行并留痕</span>
              </p>
              <p className="border-t border-inkline pt-4 text-[11px] text-inkmuted">
                ……以及数百个业务工具：客户 / 线索 / 合同 / 审批 / 库存 / 财务
              </p>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* ── 4.5 · DSH 插件: 在 DeepSeek Harness 里直接用行简(仅 brand 模式) ── */}
      {!IS_TENANT && (
      <section className="border-y border-line bg-alt py-20 sm:py-24">
        <div className="container grid items-center gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-14">
          <div>
            <span className="section-badge inline-flex items-center gap-2">
              DeepSeek Harness 插件
              <span className="rounded-full bg-brand-500/15 px-2 py-0.5 text-[11px] font-medium text-brandtext">
                已发布
              </span>
            </span>
            <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
              把行简 CRM 装进 DeepSeek Harness
            </h2>
            <p className="mt-3 text-muted">
              行简不做独立的 AI 客户端，而是做成 DSH 插件「行简 CRM 工作台」：模型路由、MCP 工具、工作台面板、工作流与看板技能、安全护栏，一个插件全给到。
            </p>
            <ul className="mt-6 space-y-2.5">
              {DSH_HOME_BULLETS.map((b) => (
                <li key={b} className="flex items-start gap-2.5 text-sm leading-6 text-normal">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mt-1 h-4 w-4 shrink-0 text-brandtext"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild>
                <Link href="/dsh">了解 DSH 插件</Link>
              </Button>
              <Link href="/changelog" className="text-sm font-medium text-brandtext no-underline hover:underline">
                查看更新日志 →
              </Link>
            </div>
          </div>
          <figure className="relative">
            <div className="overflow-hidden rounded-2xl border border-line bg-deep shadow-card-hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DSH_SHOTS.workbench.src}
                alt={DSH_SHOTS.workbench.alt}
                width={1600}
                height={1000}
                loading="lazy"
                decoding="async"
                className="block w-full"
              />
            </div>
            <figcaption className="mt-2 text-xs leading-5 text-faint">{DSH_SHOTS.workbench.caption}</figcaption>
          </figure>
        </div>
      </section>
      )}

      {/* ── 5 · 开源与价格(仅 brand 模式) ── */}
      {!IS_TENANT && (
      <section className="container py-20 sm:py-24">
        <div className="max-w-2xl">
          <span className="section-badge">开源与价格</span>
          <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
            软件开源免费，服务明码标价
          </h2>
          <p className="mt-3 text-muted">
            MIT 协议开源，不限人数、不限模块；三档付费服务按需选择——基础部署包 ¥499（仅部署上线）、标准部署包 ¥1499（含部署、迁移、培训与官网个性化）、轻定制包 ¥300 / 人天。AI 能力与知识库包含在开源软件内，不额外收费；维保 399 元 / 月（一月一签）。
          </p>
        </div>
        <div className="mt-10">
          <PricingPackages />
        </div>
      </section>
      )}

      {/* ── 6 · 证据区: 数字带 + 精选案例 ── */}
      {(stats.length > 0 || showProducts) && (
        <section className="border-y border-line bg-alt py-20 sm:py-24">
          <div className="container">
            {stats.length > 0 && (
              <div className="grid gap-6 border-b border-line pb-12 sm:grid-cols-2 lg:grid-cols-4">
                {stats.map((s) => (
                  <div key={s.label}>
                    <p className="font-display text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
                      <span className="text-gradient">{s.num}</span>
                    </p>
                    <p className="mt-1.5 text-xs text-muted sm:text-sm">{s.label}</p>
                  </div>
                ))}
              </div>
            )}

            {showProducts && (
              <div className={stats.length > 0 ? "pt-12" : ""}>
                <div className="mb-8 flex items-end justify-between gap-4">
                  <div>
                    <span className="section-badge">{IS_TENANT ? "产品" : "产品与案例"}</span>
                    <h2 className="mt-3.5 font-display text-2xl font-bold text-strong sm:text-3xl">
                      {IS_TENANT ? "产品与服务" : "自研产品与精选交付案例"}
                    </h2>
                  </div>
                  <Link href="/products" className="shrink-0 text-sm font-medium text-brandtext no-underline hover:underline">
                    查看全部 →
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {products.length > 0 ? (
                    products.map((p) => <ProductCard key={p.id} product={p} />)
                  ) : (
                    <EmptyState text="暂无产品数据" />
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── 7 · 生态与动态: 合作伙伴 logo 条 + 团队小条 + 最新资讯 ── */}
      {((showPartners && partners.length > 0) || (showTeam && team.length > 0) || news.length > 0) && (
        <section className="container py-20 sm:py-24">
          {showPartners && partners.length > 0 && (
            <div>
              <div className="mb-6 flex items-end justify-between gap-4">
                <h2 className="font-display text-xl font-bold text-strong sm:text-2xl">合作伙伴</h2>
                <Link href="/partners" className="text-sm font-medium text-brandtext no-underline hover:underline">
                  查看全部 →
                </Link>
              </div>
              <Stagger className="flex flex-wrap gap-3">
                {partners.map((p: Partner) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-2.5"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-800 font-display text-xs font-bold text-white">
                      {p.name.slice(0, 1)}
                    </span>
                    <span>
                      <span className="block text-sm font-medium text-strong">{p.name}</span>
                      {(p.industry || p.level) && (
                        <span className="block text-[11px] text-faint">
                          {[p.industry, p.level].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </Stagger>
            </div>
          )}

          {(showTeam && team.length > 0) || news.length > 0 ? (
            <div
              className={`grid gap-10 lg:grid-cols-2 lg:gap-16 ${
                showPartners && partners.length > 0 ? "mt-14 border-t border-line pt-14" : ""
              }`}
            >
              {showTeam && team.length > 0 && (
                <div>
                  <div className="mb-6 flex items-end justify-between gap-4">
                    <h2 className="font-display text-xl font-bold text-strong sm:text-2xl">团队成员</h2>
                    <Link href="/team" className="text-sm font-medium text-brandtext no-underline hover:underline">
                      查看全部 →
                    </Link>
                  </div>
                  <Stagger className="grid gap-4 sm:grid-cols-2">
                    {team.map((m: TeamMember) => (
                      <div key={m.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                        {m.avatar && m.avatar.trim() !== "" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.avatar}
                            alt={m.nickname}
                            loading="lazy"
                            decoding="async"
                            width={40}
                            height={40}
                            className="h-10 w-10 rounded-full object-cover ring-2 ring-brand-400/25"
                          />
                        ) : (
                          <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-800 font-display text-sm font-bold text-white">
                            {m.nickname.slice(0, 1)}
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-strong">{m.nickname}</span>
                          <span className="block truncate text-xs text-muted">{m.position || "团队成员"}</span>
                        </span>
                      </div>
                    ))}
                  </Stagger>
                </div>
              )}

              {news.length > 0 && (
                <div>
                  <div className="mb-6 flex items-end justify-between gap-4">
                    <h2 className="font-display text-xl font-bold text-strong sm:text-2xl">最新动态</h2>
                    <Link href="/news" className="text-sm font-medium text-brandtext no-underline hover:underline">
                      查看全部 →
                    </Link>
                  </div>
                  <ul className="flex flex-col gap-3">
                    {news.map((a) => (
                      <li key={a.id}>
                        <ArticleCard article={a} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}
        </section>
      )}

      {/* ── 8 · FAQ 精选 + 最终 CTA ── */}
      {faqs.length > 0 && (
        <section className="border-t border-line bg-alt py-20 sm:py-24">
          <div className="container grid gap-10 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-16">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <span className="section-badge">常见问题</span>
              <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
                {IS_TENANT ? "常见问题" : "关于行简，你可能想知道"}
              </h2>
              {!IS_TENANT && (
                <p className="mt-3 text-muted">价格、部署、AI 能力与数据安全，官方作答。</p>
              )}
              <div className="mt-6">
                <Button asChild variant="secondary">
                  <Link href="/faq">查看全部 FAQ</Link>
                </Button>
              </div>
            </div>
            <Accordion type="single" collapsible defaultValue="home-faq-0" className="flex flex-col gap-3">
              {faqs.map((f, i) => (
                <AccordionItem key={f.q} value={`home-faq-${i}`}>
                  <AccordionTrigger>{f.q}</AccordionTrigger>
                  <AccordionContent className="whitespace-pre-line">{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>
      )}

      {/* 收束 CTA */}
      <section className="relative overflow-hidden border-t border-line">
        <div className="glow-orb left-1/2 top-0 h-64 w-[42rem] -translate-x-1/2 bg-brand-500/15" aria-hidden="true" />
        <div className="container relative py-20 text-center sm:py-24">
          <h2 className="mx-auto max-w-2xl font-display text-3xl font-extrabold leading-tight text-strong sm:text-4xl">
            {ctaTitle}
            {ctaHighlight && <span className="text-gradient"> {ctaHighlight} </span>}
          </h2>
          {ctaSubtitle && <p className="mx-auto mt-4 max-w-xl text-muted">{ctaSubtitle}</p>}
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            {IS_TENANT ? (
              <>
                <Button asChild>
                  <Link href="/contact">联系我们</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/products">查看产品</Link>
                </Button>
              </>
            ) : (
              <>
                <Button asChild>
                  <Link href="/p/demo">免费体验</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/contact">联系我们</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
