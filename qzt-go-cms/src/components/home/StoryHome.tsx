import Link from "next/link";
import { getArticles, getHomepageConfig, getSiteConfig } from "@/lib/api";
import { ArticleCard, PartnerCard, ProductCard, TeamCard } from "@/components/Cards";
import { EmptyState } from "@/components/EmptyState";
import { Aurora, DotGrid } from "@/components/fx";
import BlurText from "@/components/reactbits/BlurText";
import GradientText from "@/components/reactbits/GradientText";
import ShinyText from "@/components/reactbits/ShinyText";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HeroShot } from "@/components/HeroShot";
import { Chapter } from "@/components/story/Chapter";
import { Reveal } from "@/components/story/Reveal";
import { Stagger } from "@/components/story/Stagger";
import { SITE } from "@/lib/site";
import {
  AI_CARDS,
  ICONS,
  Icon,
  iconOf,
  parseModules,
  parseStats,
  toPartner,
  toProduct,
  toTeamMember,
} from "./ClassicHome";

/**
 * 叙事首页模板(滚动叙事版)。
 * 数据完全复用现有 CMS 字段(hero_* / stats_json / modules_* / cta_* + 三个精选板块 + 新闻),
 * 不新增后端字段。由 (main)/page.tsx 按 HOME_TEMPLATE 选择渲染, 默认不启用。
 */
export default async function StoryHome() {
  const [homeCfg, newsRes, siteCfg] = await Promise.all([
    getHomepageConfig().catch(() => null),
    getArticles({ page_size: 4 }).catch(() => ({ list: [], total: 0 })),
    getSiteConfig().catch(() => null),
  ]);

  const heroBadge = siteCfg?.hero_badge || "免费开源 · 私有化部署 · AI 原生";
  const heroTitle = siteCfg?.hero_title || siteCfg?.site_name || SITE.name;
  const heroSubtitle =
    siteCfg?.hero_subtitle ||
    siteCfg?.description ||
    "CRM 客户管理、HRM 人事、OA 办公、CMS 企业官网、进销存、财务、审批流等 13 个模块一体化, MIT 协议软件授权费为零; PC / 移动 H5 / iOS / Android / 桌面端全覆盖, 支持私有化部署, 数据完全归企业所有。";

  const showProducts = homeCfg?.product?.enabled !== false;
  const showPartners = homeCfg?.partner?.enabled !== false;
  const showTeam = homeCfg?.team?.enabled !== false;

  const products = (homeCfg?.product?.items ?? []).slice(0, 6).map(toProduct);
  const partners = homeCfg?.partner?.items?.map(toPartner) ?? [];
  const team = homeCfg?.team?.items?.map(toTeamMember) ?? [];

  const stats = parseStats(siteCfg?.stats_json);
  const modules = parseModules(siteCfg?.modules_json);
  const modulesBadge = siteCfg?.modules_badge || "核心优势";
  const modulesTitle = siteCfg?.modules_title || "为什么选择我们";
  const modulesDesc = siteCfg?.modules_desc || "";
  const ctaTitle = siteCfg?.cta_title || "免费试用行简";
  const ctaHighlight = siteCfg?.cta_highlight || "";
  const ctaSubtitle =
    siteCfg?.cta_subtitle ||
    "在线演示环境直接体验, 或获取源码自行部署 (MIT 协议零授权费); 需要帮助部署或定制开发, 联系我们。";

  return (
    <>
      {/* 场景 01 · Hero 宣言: 现有 hero_* 字段 + 产品截图 + 数字带 */}
      <section className="hero-mesh relative overflow-hidden">
        <div
          className="absolute inset-0 [mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,#000_40%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,#000_40%,transparent_100%)]"
          aria-hidden="true"
        >
          <DotGrid
            dotSize={3}
            gap={28}
            baseColor="#16324f"
            activeColor="#599dd6"
            proximity={140}
            shockRadius={220}
            shockStrength={4}
          />
        </div>
        <div className="container relative pb-20 pt-24 text-center sm:pb-28 sm:pt-32">
          <span className="fade-in-up inline-flex items-center rounded-full border border-brand-400/20 bg-brand-500/10 px-4 py-1.5 text-xs font-medium text-brandtext backdrop-blur-sm">
            <span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-brand-400" />
            <ShinyText text={heroBadge} speed={3} delay={2} color="var(--c-brand-text)" shineColor="var(--c-strong)" />
          </span>
          <h1 className="fade-in-up delay-100 mx-auto mt-7 max-w-4xl font-display text-4xl font-extrabold leading-[1.2] tracking-tight sm:text-5xl md:text-6xl md:leading-[1.15]">
            <GradientText
              as="span"
              colors={["var(--c-grad-from)", "var(--c-grad-via)", "var(--c-grad-to)"]}
              animationSpeed={8}
            >
              {heroTitle}
            </GradientText>
          </h1>
          <BlurText
            text={heroSubtitle}
            animateBy="characters"
            delay={25}
            className="mx-auto mt-6 max-w-2xl text-base leading-8 text-muted sm:text-lg"
            style={{ justifyContent: "center" }}
          />
          <div className="fade-in-up delay-300 mt-10 flex flex-wrap justify-center gap-4">
            <Button asChild>
              <Link href="/p/demo">免费试用行简</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/contact">联系我们</Link>
            </Button>
          </div>

          <HeroShot src={siteCfg?.hero_shot_url || undefined} />

          {stats.length > 0 && (
            <div
              className="fade-in-up delay-400 mx-auto mt-12 grid max-w-2xl gap-4 sm:mt-14 sm:gap-8"
              style={{ gridTemplateColumns: `repeat(${Math.min(stats.length, 4)}, minmax(0, 1fr))` }}
            >
              {stats.map((s) => (
                <div key={s.label}>
                  <p className="font-display text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
                    <span className="text-gradient">{s.num}</span>
                  </p>
                  <p className="mt-1.5 text-xs text-faint sm:text-sm">{s.label}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-6 hidden justify-center sm:flex" aria-hidden="true">
          <span className="story-scroll-hint">滚动探索 ↓</span>
        </div>
      </section>

      {/* 场景 02 · 能力章节: modules_json 逐条进入 */}
      {modules.length > 0 && (
        <Chapter index="01" eyebrow={modulesBadge} title={modulesTitle} desc={modulesDesc || undefined}>
          <div className="grid gap-4 sm:grid-cols-2">
            {modules.map((m, i) => (
              <Reveal key={m.name} delay={(i % 2) * 90} className="h-full">
                <Card hover className="card-sheen h-full p-6">
                  <span className="inline-grid h-11 w-11 place-items-center rounded-xl border border-line bg-raised text-brandtext transition-colors group-hover:border-brand-400/30 group-hover:bg-brand-500/15">
                    <Icon className="h-5 w-5">{iconOf(m.icon)}</Icon>
                  </span>
                  <h3 className="mt-4 font-display text-base font-semibold text-strong">{m.name}</h3>
                  <p className="mt-1.5 text-[13px] leading-6 text-faint">{m.desc}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </Chapter>
      )}

      {/* 场景 03 · AI 原生章节(产品级硬编码卖点) */}
      <Chapter
        index="02"
        eyebrow="AI 原生"
        title="AI 时代的业务系统，不只是给人用的"
        desc="标准协议 × 开放接口 × AI 引擎可见"
        tone="alt"
      >
        <div className="grid gap-4 md:grid-cols-3">
          {AI_CARDS.map((a, i) => (
            <Reveal key={a.name} delay={i * 90} className="h-full">
              <Card hover className="card-sheen h-full p-5">
                <span className="inline-grid h-10 w-10 place-items-center rounded-lg border border-line bg-raised text-brandtext transition-colors group-hover:border-brand-400/30 group-hover:bg-brand-500/15">
                  <Icon>{ICONS[a.icon]}</Icon>
                </span>
                <h3 className="mt-4 font-display text-sm font-semibold text-strong sm:text-base">{a.name}</h3>
                <p className="mt-1 text-xs leading-5 text-faint sm:text-[13px] sm:leading-6">{a.desc}</p>
              </Card>
            </Reveal>
          ))}
        </div>
        <Reveal delay={220}>
          <div className="mt-6 rounded-xl border border-line bg-surface px-5 py-4 text-xs leading-6 text-muted">
            <span className="font-mono">
              Claude → 设置 → 连接器 → 添加 MCP Server：填入地址与 API Key，数百个业务工具全量可用
            </span>
            <Link href="/faq" className="ml-2 text-brandtext no-underline hover:underline">
              AI 能力与 MCP 接入说明 →
            </Link>
          </div>
        </Reveal>
      </Chapter>

      {/* 场景 04 · 精选产品 */}
      {showProducts && (
        <Chapter
          index="03"
          eyebrow="产品与案例"
          title="自研产品与交付案例"
          desc="行简开源平台 · 精选交付案例, 数据实时同步"
        >
          <Stagger className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {products.length > 0 ? (
              products.map((p) => <ProductCard key={p.id} product={p} />)
            ) : (
              <EmptyState text="暂无产品数据" />
            )}
          </Stagger>
          <div className="mt-8">
            <Button asChild variant="secondary">
              <Link href="/products">查看全部产品</Link>
            </Button>
          </div>
        </Chapter>
      )}

      {/* 场景 05 · 生态与团队 */}
      {(showPartners || showTeam) && (
        <Chapter
          index="04"
          eyebrow="生态与团队"
          title="一起把产品做深"
          desc="合作伙伴与团队成员"
          tone="alt"
        >
          {showPartners && (
            <div>
              <h3 className="story-subhead">合作伙伴</h3>
              <Stagger className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                {partners.length > 0 ? (
                  partners.map((p) => <PartnerCard key={p.id} partner={p} />)
                ) : (
                  <EmptyState text="暂无合作方数据" />
                )}
              </Stagger>
            </div>
          )}
          {showTeam && (
            <div className={showPartners ? "mt-14" : ""}>
              <h3 className="story-subhead">我们的团队</h3>
              <Stagger className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-4">
                {team.length > 0 ? (
                  team.map((m) => <TeamCard key={m.id} member={m} />)
                ) : (
                  <EmptyState text="暂无团队成员" />
                )}
              </Stagger>
            </div>
          )}
        </Chapter>
      )}

      {/* 场景 06 · 资讯 */}
      <Chapter index="05" eyebrow="新闻动态" title="最新资讯" desc="产品动态与技术实践">
        <Stagger className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {newsRes.list.length > 0 ? (
            newsRes.list.map((a) => <ArticleCard key={a.id} article={a} />)
          ) : (
            <EmptyState text="暂无新闻" />
          )}
        </Stagger>
        <div className="mt-8">
          <Button asChild variant="secondary">
            <Link href="/news">查看全部资讯</Link>
          </Button>
        </div>
      </Chapter>

      {/* 收束: CTA(现有 cta_* 字段) */}
      <section className="relative overflow-hidden border-t border-line">
        <div className="absolute inset-0 opacity-70" aria-hidden="true">
          <Aurora colorStops={["#0f4c81", "#357cbf", "#8ec0e6"]} amplitude={1.1} blend={0.5} />
        </div>
        <div className="glow-orb left-1/2 top-0 h-64 w-[42rem] -translate-x-1/2 bg-brand-500/15" aria-hidden="true" />
        <div className="container relative py-24 text-center sm:py-28">
          <h2 className="fade-in-up mx-auto max-w-2xl font-display text-3xl font-extrabold leading-tight text-strong sm:text-4xl">
            {ctaTitle}
            {ctaHighlight && <span className="text-gradient"> {ctaHighlight} </span>}
          </h2>
          <p className="fade-in-up delay-100 mx-auto mt-4 max-w-xl text-muted">{ctaSubtitle}</p>
          <div className="fade-in-up delay-200 mt-9 flex flex-wrap justify-center gap-4">
            <Button asChild>
              <Link href="/p/demo">免费体验</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/contact">联系我们</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
