import Link from "next/link";
import { getArticles, getHomepageConfig, getSiteConfig } from "@/lib/api";
import { ArticleCard, PartnerCard, ProductCard, TeamCard } from "@/components/Cards";
import { EmptyState } from "@/components/EmptyState";
// DotGrid/Aurora 经 fx 懒加载(gsap/ogl 移出首屏 chunk); 文字动效体量小保持静态引入
import { Aurora, DotGrid } from "@/components/fx";
import BlurText from "@/components/reactbits/BlurText";
import GradientText from "@/components/reactbits/GradientText";
import ShinyText from "@/components/reactbits/ShinyText";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HeroShot } from "@/components/HeroShot";
import { SITE } from "@/lib/site";
import type { HomepageSectionItem, ModuleEntry, Partner, Product, StatEntry, TeamMember } from "@/lib/types";

/**
 * 经典首页模板(原首页, 行为保持不变)。
 * 由 (main)/page.tsx 按构建期开关 HOME_TEMPLATE 选择渲染; 叙事版见 StoryHome.tsx。
 * 静态导出下 revalidate 仅构建期生效, 其配置保留在 page.tsx。
 */

/** 安全解析 JSON 数组配置(数字带/模块墙);解析失败或为空返回 [], 对应区块不渲染。 */
export function parseStats(json?: string): StatEntry[] {
  if (!json) return [];
  try {
    const arr: unknown = JSON.parse(json);
    return Array.isArray(arr) ? arr.filter((s): s is StatEntry => Boolean(s?.num && s?.label)) : [];
  } catch {
    return [];
  }
}
export function parseModules(json?: string): ModuleEntry[] {
  if (!json) return [];
  try {
    const arr: unknown = JSON.parse(json);
    return Array.isArray(arr) ? arr.filter((m): m is ModuleEntry => Boolean(m?.name)) : [];
  } catch {
    return [];
  }
}

// 将首页配置返回的通用条目映射为卡片所需的类型。
export function toProduct(item: HomepageSectionItem): Product {
  return {
    id: item.id,
    name: item.name,
    product_no: "",
    category: item.category || "",
    unit: "",
    standard_price: "0",
    status: 1,
    image_url: item.image_url || "",
    description: item.description || "",
  };
}
export function toPartner(item: HomepageSectionItem): Partner {
  return { id: item.id, name: item.name, level: item.level || "", industry: item.industry || "", source: item.source || "" };
}
export function toTeamMember(item: HomepageSectionItem): TeamMember {
  return { id: item.id, nickname: item.name, avatar: item.avatar || "", position: item.position || "" };
}

/* 模块墙图标 / AI 原生卖点已抽到 ./icons.tsx, 供首页各模板与客户端组件共用 */
import { AI_CARDS, ICONS, Icon, iconOf } from "./icons";
export { AI_CARDS, ICONS, Icon, iconOf };
/** 章节标题: badge + 标题 + 描述 + 右侧「查看全部」 */
export function SectionHead({
  badge,
  title,
  desc,
  moreHref,
}: {
  badge: string;
  title: string;
  desc?: string;
  moreHref?: string;
}) {
  return (
    <div className="fade-in-up mb-10 flex items-end justify-between gap-4">
      <div>
        <span className="section-badge">{badge}</span>
        <h2 className="mt-3.5 font-display text-2xl font-bold text-strong sm:text-3xl">{title}</h2>
        {desc && <p className="mt-2 text-muted">{desc}</p>}
      </div>
      {moreHref && (
        <Link
          href={moreHref}
          className="shrink-0 text-sm font-medium text-muted no-underline transition-colors hover:text-brandtext"
        >
          查看全部 →
        </Link>
      )}
    </div>
  );
}

export default async function ClassicHome() {
  // 并行拉取首页板块配置 + 新闻 + 站点配置。
  // 首页配置接口返回各板块的开关状态和精选条目详情;
  // 接口失败时降级为空(不渲染对应板块)。
  const [homeCfg, newsRes, siteCfg] = await Promise.all([
    getHomepageConfig().catch(() => null),
    getArticles({ page_size: 4 }).catch(() => ({ list: [], total: 0 })),
    getSiteConfig().catch(() => null),
  ]);

  // Hero 区域配置(从站点配置读,留空回退到行简产品介绍)
  const heroBadge = siteCfg?.hero_badge || "免费开源 · 私有化部署 · AI 原生";
  const heroTitle = siteCfg?.hero_title || siteCfg?.site_name || SITE.name;
  const heroSubtitle = siteCfg?.hero_subtitle || siteCfg?.description
    || "CRM 客户管理、HRM 人事、OA 办公、CMS 企业官网、进销存、财务、审批流等 13 个模块一体化, MIT 协议软件授权费为零; PC / 移动 H5 / iOS / Android / 桌面端全覆盖, 支持私有化部署, 数据完全归企业所有。";

  // 从首页配置中提取各板块数据(产品最多展示排头 6 项,其余通过「查看全部」进入单页)
  const showProducts = homeCfg?.product?.enabled !== false;
  const showPartners = homeCfg?.partner?.enabled !== false;
  const showTeam = homeCfg?.team?.enabled !== false;

  const products = (homeCfg?.product?.items ?? []).slice(0, 6).map(toProduct);
  const partners = homeCfg?.partner?.items?.map(toPartner) ?? [];
  const team = homeCfg?.team?.items?.map(toTeamMember) ?? [];

  // 数字带/优势网格/CTA: 站点配置驱动, 留空则不渲染或回退中性文案
  const stats = parseStats(siteCfg?.stats_json);
  const modules = parseModules(siteCfg?.modules_json);
  const modulesBadge = siteCfg?.modules_badge || "核心优势";
  const modulesTitle = siteCfg?.modules_title || "为什么选择我们";
  const modulesDesc = siteCfg?.modules_desc || "";
  const ctaTitle = siteCfg?.cta_title || "免费试用行简";
  const ctaHighlight = siteCfg?.cta_highlight || "";
  const ctaSubtitle = siteCfg?.cta_subtitle || "在线演示环境直接体验, 或获取源码自行部署 (MIT 协议零授权费); 需要帮助部署或定制开发, 联系我们。";

  return (
    <>
      {/* Hero: 深蓝黑底 + 交互式点阵(React Bits DotGrid, 鼠标滑过点亮/推动) + 大标题 + 数字带 */}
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

          {/* Hero 产品截图: 浏览器拟真框 + 底部光晕(素材=生产环境真实工作台) */}
          <HeroShot src={siteCfg?.hero_shot_url || undefined} />

          {/* 数字带: 硬指标, 配置为空则不渲染 */}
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
      </section>

      {/* 选型决策框架: 五角度 (站点配置 modules_json 驱动) */}
      {modules.length > 0 && (
        <section className="container py-20 sm:py-24">
          <SectionHead badge={modulesBadge} title={modulesTitle} desc={modulesDesc || undefined} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((m, i) =>
              i === 0 ? (
                // 大卡: 首条自动跨 2 列(bento)——5 卡时 sm 2 列/large 3 列布局均恰好填满无洞
                <Card key={m.name} hover className="card-sheen p-6 sm:col-span-2">
                  <div className="flex items-start gap-4">
                    <span className="inline-grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line bg-raised text-brandtext transition-colors group-hover:border-brand-400/30 group-hover:bg-brand-500/15">
                      <Icon className="h-6 w-6">{iconOf(m.icon)}</Icon>
                    </span>
                    <div>
                      <h3 className="font-display text-base font-semibold text-strong sm:text-lg">{m.name}</h3>
                      <p className="mt-1.5 text-[13px] leading-6 text-faint sm:text-sm">{m.desc}</p>
                    </div>
                  </div>
                </Card>
              ) : (
                <Card key={m.name} hover className="card-sheen p-5">
                  <span className="inline-grid h-10 w-10 place-items-center rounded-lg border border-line bg-raised text-brandtext transition-colors group-hover:border-brand-400/30 group-hover:bg-brand-500/15">
                    <Icon>{iconOf(m.icon)}</Icon>
                  </span>
                  <h3 className="mt-4 font-display text-sm font-semibold text-strong sm:text-base">{m.name}</h3>
                  <p className="mt-1 text-xs leading-5 text-faint sm:text-[13px] sm:leading-6">{m.desc}</p>
                </Card>
              )
            )}
          </div>
        </section>
      )}

      {/* AI 原生区块: 行简产品级卖点 (硬编码) */}
      <section className="border-y border-line bg-alt py-20 sm:py-24">
        <div className="container">
          <SectionHead badge="AI 原生" title="AI 时代的业务系统，不只是给人用的" desc="标准协议 × 开放接口 × AI 引擎可见" />
          <div className="grid gap-4 md:grid-cols-3">
            {AI_CARDS.map((a) => (
              <Card key={a.name} hover className="card-sheen p-5">
                <span className="inline-grid h-10 w-10 place-items-center rounded-lg border border-line bg-raised text-brandtext transition-colors group-hover:border-brand-400/30 group-hover:bg-brand-500/15">
                  <Icon>{ICONS[a.icon]}</Icon>
                </span>
                <h3 className="mt-4 font-display text-sm font-semibold text-strong sm:text-base">{a.name}</h3>
                <p className="mt-1 text-xs leading-5 text-faint sm:text-[13px] sm:leading-6">{a.desc}</p>
              </Card>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-line bg-surface px-5 py-4 text-xs leading-6 text-muted">
            <span className="font-mono">Claude → 设置 → 连接器 → 添加 MCP Server：填入地址与 API Key，数百个业务工具全量可用</span>
            <Link href="/faq" className="ml-2 text-brandtext no-underline hover:underline">AI 能力与 MCP 接入说明 →</Link>
          </div>
        </div>
      </section>

      {/* 产品精选 */}
      {showProducts && (
        <section className="border-y border-line bg-alt py-20 sm:py-24">
          <div className="container">
            <SectionHead badge="产品与案例" title="自研产品与交付案例" desc="行简开源平台 · 精选交付案例, 数据实时同步" moreHref="/products" />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
              {products.length > 0 ? (
                products.map((p) => <ProductCard key={p.id} product={p} />)
              ) : (
                <EmptyState text="暂无产品数据" />
              )}
            </div>
          </div>
        </section>
      )}

      {/* 合作伙伴 */}
      {showPartners && (
        <section className="container py-20 sm:py-24">
          <SectionHead badge="合作伙伴" title="他们正在使用" desc="我们服务的客户" moreHref="/partners" />
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
            {partners.length > 0 ? (
              partners.map((p) => <PartnerCard key={p.id} partner={p} />)
            ) : (
              <EmptyState text="暂无合作方数据" />
            )}
          </div>
        </section>
      )}

      {/* 团队 */}
      {showTeam && (
        <section className="border-y border-line bg-alt py-20 sm:py-24">
          <div className="container">
            <SectionHead badge="我们的团队" title="专业的人, 做专业的事" desc="为您服务" moreHref="/team" />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-4">
              {team.length > 0 ? (
                team.map((m) => <TeamCard key={m.id} member={m} />)
              ) : (
                <EmptyState text="暂无团队成员" />
              )}
            </div>
          </div>
        </section>
      )}

      {/* 新闻动态 */}
      <section className="container py-20 sm:py-24">
        <SectionHead badge="新闻动态" title="最新资讯" desc="产品动态与技术实践" moreHref="/news" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {newsRes.list.length > 0 ? (
            newsRes.list.map((a) => <ArticleCard key={a.id} article={a} />)
          ) : (
            <EmptyState text="暂无新闻" />
          )}
        </div>
      </section>

      {/* CTA 收尾: 极光背景(React Bits Aurora) + 光晕 + 大标题 + 行动按钮 */}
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
          <p className="fade-in-up delay-100 mx-auto mt-4 max-w-xl text-muted">
            {ctaSubtitle}
          </p>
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
