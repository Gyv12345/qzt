import Link from "next/link";
import { NAV, SITE } from "@/lib/site";
import { getSiteConfig, getPages, getProducts } from "@/lib/api";
import type { CmsPage } from "@/lib/types";
import { summarizeProduct } from "@/lib/megaMenu";
import { IS_TENANT } from "@/config/ui-flags";
import { MobileNav, type MobileNavItem } from "./MobileNav";
import ProductMegaMenu, { type MegaProduct } from "./ProductMegaMenu";

/** 顶部导航。Server Component, 随页面一起 SSR 输出, 利于 SEO。
 *  站点名称和 logo 从后端站点配置动态获取。
 *  导航项: 固定导航(NAV) + 后端动态单页(含外链)。 */
export async function Header() {
  let siteName = SITE.name;
  let logoUrl = "";
  let pages: CmsPage[] = [];
  try {
    const [cfg, pageList] = await Promise.all([getSiteConfig(), getPages()]);
    if (cfg.site_name) siteName = cfg.site_name;
    if (cfg.logo_url) logoUrl = cfg.logo_url;
    pages = pageList;
  } catch {
    // 后端不可用时回退到环境变量
  }

  const navItemClass =
    "whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-medium text-muted no-underline transition-all duration-200 hover:bg-raised hover:text-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/40";

  // 产品 mega 菜单数据(仅 brand 模式): 构建期取官网公开产品(精选), 失败降级为空
  let productItems: MegaProduct[] = [];
  if (!IS_TENANT) {
    try {
      const { list } = await getProducts({ page_size: 50 });
      productItems = list.slice(0, 6).map((p) => ({
        id: p.id,
        name: p.name,
        summary: summarizeProduct(p.description || ""),
      }));
    } catch {
      // 接口不可用时静默降级
    }
  }

  // 移动端抽屉所需的扁平导航数据(固定导航 + 动态单页合并); brand 模式产品项展开为产品子链接
  const mobileItems: MobileNavItem[] = [
    ...NAV.map((item) =>
      item.href === "/products" && !IS_TENANT
        ? {
            href: item.href,
            label: item.label,
            children: [
              ...productItems.map((p) => ({ href: `/products/${p.id}`, label: p.name })),
              { href: "/products", label: "全部产品与服务" },
            ],
          }
        : { href: item.href, label: item.label }
    ),
    ...pages.map((page) =>
      page.link_type === "link" && page.external_url
        ? { href: page.external_url, label: page.title, external: true }
        : { href: `/p/${page.slug}`, label: page.title }
    ),
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-headerbg backdrop-blur-xl backdrop-saturate-150">
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand-400/30 to-transparent" />
      <div className="container flex h-16 items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-display text-lg font-bold text-strong no-underline"
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={siteName} className="h-9 w-auto max-w-[180px] object-contain" />
          ) : (
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-800 font-display text-sm font-bold text-white shadow-glow-sm">
              {siteName.slice(0, 1)}
            </span>
          )}
          <span className="line-clamp-1">{siteName}</span>
        </Link>
        {/* 桌面导航仅 xl(≥1280px) 展开:导航项多(固定+后台单页)时窄屏会溢出折行,以下一律走抽屉 */}
        <nav className="hidden flex-nowrap items-center gap-1 xl:flex">
          {NAV.map((item) =>
            item.href === "/products" && !IS_TENANT ? (
              <ProductMegaMenu key={item.href} products={productItems} />
            ) : (
              <Link key={item.href} href={item.href} className={navItemClass}>
                {item.label}
              </Link>
            )
          )}
          {pages.map((page) =>
            page.link_type === "link" && page.external_url ? (
              <a
                key={page.id}
                href={page.external_url}
                target="_blank"
                rel="noopener noreferrer"
                className={navItemClass}
              >
                {page.title}
              </a>
            ) : (
              <Link key={page.id} href={`/p/${page.slug}`} className={navItemClass}>
                {page.title}
              </Link>
            )
          )}
        </nav>
        {/* P21 站内搜索入口: 原生 GET 表单,无 JS 也能用 */}
        <form action="/search" className="hidden xl:block">
          <input
            type="search"
            name="q"
            placeholder="搜索站内内容"
            aria-label="站内搜索"
            className="w-32 rounded-full border border-line bg-raised px-3.5 py-1.5 text-sm text-strong placeholder:text-faint transition-all duration-300 focus:w-48 focus:border-brand-400/60 focus:outline-none focus:ring-2 focus:ring-brand-400/25"
          />
        </form>
        <MobileNav items={mobileItems} />
      </div>
    </header>
  );
}
