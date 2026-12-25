import { SITE } from "@/lib/site";
import { IS_TENANT } from "@/config/ui-flags";

/** 地址栏显示的站点主机名: brand 模式沿用行简演示地址, tenant 模式取站点自身域名 */
function addressHost(): string {
  if (!IS_TENANT) return "admin.devlovecode.com";
  try {
    return new URL(SITE.url).host;
  } catch {
    return "localhost";
  }
}

/**
 * Hero 产品截图: 浏览器拟真框(三点 chrome + 地址栏) + 玻璃描边 + 底部渐变光晕。
 * 图源 = 站点配置 hero_shot_url(后台「官网首页→首屏产品截图」可传), 留空回退内置默认图。
 * className 可覆盖外层容器定位/尺寸(首屏分栏模板用); priority 用于 LCP 首屏图。
 */
export function HeroShot({
  src,
  className,
  priority = false,
}: {
  src?: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <div className={className ?? "fade-in-up delay-400 relative mx-auto mt-14 w-full max-w-4xl sm:mt-16"}>
      {/* 底部渐变光晕 */}
      <div
        className="absolute -bottom-10 left-1/2 h-40 w-[80%] -translate-x-1/2 rounded-full bg-brand-500/25 blur-3xl"
        aria-hidden="true"
      />
      {/* 浏览器拟真框: card-sheen 顶部光线 + hover 上浮 */}
      <div className="card-sheen relative overflow-hidden rounded-2xl border border-line bg-deep shadow-card-hover transition-all duration-300 hover:-translate-y-1">
        {/* chrome 条 */}
        <div className="flex items-center border-b border-line bg-alt px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </span>
          <span className="mx-auto flex items-center gap-1.5 rounded-md border border-line bg-raised px-3 py-1 text-[11px] text-faint">
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            {addressHost()}
          </span>
          <span className="w-10" aria-hidden="true" />
        </div>
        {/* 截图主体(真实产品界面); tenant 模式未配置自己的截图时不给行简默认图, 显示中性占位 */}
        {IS_TENANT && !src ? (
          <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-3 bg-raised px-6 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 font-display text-2xl font-bold text-white">
              {SITE.name.slice(0, 1)}
            </span>
            <p className="font-display text-lg font-semibold text-strong">{SITE.name}</p>
            <p className="text-xs leading-5 text-muted">
              可在后台「官网设置 → 首屏产品截图」上传您的产品截图
            </p>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src || "/assets/admin-dashboard.png"}
            alt={
              IS_TENANT
                ? `${SITE.name} 产品界面`
                : `行简一体化管理平台工作台实时界面: 销售漏斗、客户分布与财务概览 (${SITE.name})`
            }
            width={1440}
            height={900}
            loading={priority ? "eager" : undefined}
            fetchPriority={priority ? "high" : undefined}
            className="block w-full"
          />
        )}
      </div>
    </div>
  );
}
