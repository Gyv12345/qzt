import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CHANGELOG } from "@/config/changelog";
import { SITE } from "@/lib/site";
import { IS_TENANT } from "@/config/ui-flags";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "更新日志",
  description: `${SITE.name} 各版本更新记录: 新功能、修复与体验优化, 按发布时间倒序。`,
  alternates: {
    canonical: "/changelog",
    types: { "text/markdown": "/md/changelog" },
  },
};

export default function ChangelogPage() {
  // tenant(私有化)模式: 更新日志是行简自己的版本记录, 不对外呈现
  if (IS_TENANT) notFound();
  const latest = CHANGELOG[0];
  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div className="hero-grid absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="container relative py-14 sm:py-16">
          <span className="section-badge">Changelog</span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-strong sm:text-4xl">
            更新日志
          </h1>
          <p className="mt-3 max-w-2xl text-muted">
            行简每个版本的新功能、修复与体验优化，按发布时间倒序排列。
          </p>
          {latest && (
            <p className="mt-4 text-sm text-muted">
              当前最新 <span className="font-mono font-semibold text-brandtext">{latest.version}</span>
              <span className="mx-2 text-faint">·</span>
              {latest.date}
              <span className="mx-2 text-faint">·</span>
              {latest.title}
            </p>
          )}
        </div>
      </section>

      <section className="container py-14 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)] lg:gap-16">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <p className="font-display text-sm font-semibold text-strong">版本时间轴</p>
            <p className="mt-2 text-xs leading-6 text-muted">
              共 {CHANGELOG.length} 个版本，最新版本在最上方。每个版本列出新增功能与修复项。
            </p>
            <div className="mt-5 hidden flex-col gap-1.5 lg:flex">
              {CHANGELOG.slice(0, 10).map((e) => (
                <a
                  key={e.version}
                  href={`#${e.version}`}
                  className="font-mono text-xs text-muted no-underline transition-colors hover:text-brandtext"
                >
                  {e.version}
                  <span className="ml-1.5 font-sans text-faint">· {e.title}</span>
                </a>
              ))}
            </div>
            <div className="mt-6">
              <Button asChild variant="secondary" size="sm">
                <Link href="/faq">常见问题</Link>
              </Button>
            </div>
          </aside>

          <ol className="border-t border-line">
            {CHANGELOG.map((e) => (
              <li key={e.version} id={e.version} className="scroll-mt-24 border-b border-line py-8">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-md border border-brand-400/30 bg-brand-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-brandtext">
                    {e.version}
                  </span>
                  <time className="text-xs text-faint">{e.date}</time>
                  <h2 className="w-full font-display text-lg font-bold text-strong sm:ml-1 sm:w-auto">
                    {e.title}
                  </h2>
                </div>

                {e.features.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold tracking-wide text-brandtext">新增</p>
                    <ul className="mt-2 space-y-1.5">
                      {e.features.map((f, i) => (
                        <li key={`${e.version}-f-${i}`} className="flex gap-2 text-sm leading-6 text-normal">
                          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand-400" aria-hidden="true" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {e.fixes.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold tracking-wide text-accent-light">修复</p>
                    <ul className="mt-2 space-y-1.5">
                      {e.fixes.map((f, i) => (
                        <li key={`${e.version}-x-${i}`} className="flex gap-2 text-sm leading-6 text-muted">
                          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
