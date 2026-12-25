"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { PLATFORM_MODULES } from "@/lib/megaMenu";

export interface MegaProduct {
  id: number;
  name: string;
  summary: string;
}

const GITHUB_URL = "https://github.com/Gyv12345/qzt";
const DOCS_URL = "https://docs.devlovecode.com";

/**
 * 桌面端「产品」mega 菜单:
 * - 鼠标悬停/键盘聚焦打开, 离开/失焦/Esc/点击外部/路由切换关闭
 * - 面板常驻 DOM(closed 用 invisible + inert), 站内链接可被搜索引擎抓取
 * - 三栏: 产品(接口数据) / 平台模块(静态清单) / 开源与体验转化卡
 */
export default function ProductMegaMenu({ products }: { products: MegaProduct[] }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname = usePathname();

  // 路由切换后收起
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // 打开时监听 Esc / 点击外部
  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const openNow = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setOpen(true);
  };
  // 轻微延迟: 鼠标从「产品」移到面板之间不抖动
  const closeSoon = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  };

  return (
    <div
      ref={wrapRef}
      onMouseEnter={openNow}
      onMouseLeave={closeSoon}
      onBlur={(e) => {
        if (wrapRef.current && !wrapRef.current.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <Link
        href="/products"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="product-mega-panel"
        onFocus={openNow}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-medium no-underline transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/40 ${
          open ? "bg-raised text-strong" : "text-muted hover:bg-raised hover:text-strong"
        }`}
      >
        产品
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </Link>

      <div
        id="product-mega-panel"
        role="region"
        aria-label="产品导航"
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-x-0 top-16 z-40 max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-line bg-surface shadow-card transition-all duration-200 ${
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0"
        }`}
      >
        <div className="container grid gap-8 py-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.3fr)_minmax(0,0.85fr)] lg:gap-10">
          {/* 栏 1 · 产品(构建期由公开接口取) */}
          <div>
            <p className="border-b border-line pb-2 font-display text-xs font-semibold tracking-wider text-muted">
              产品
            </p>
            <ul className="mt-4 space-y-4">
              {products.map((p) => (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="group block no-underline">
                    <span className="flex items-center gap-2 font-display text-[15px] font-semibold text-strong transition-colors group-hover:text-brandtext">
                      <span className="h-3.5 w-0.5 rounded-full bg-brand-400" aria-hidden="true" />
                      {p.name}
                    </span>
                    {p.summary && (
                      <span className="mt-1 block pl-2.5 text-xs leading-5 text-muted">{p.summary}</span>
                    )}
                    <span className="mt-1 block pl-2.5 text-xs font-medium text-brandtext">了解详情 →</span>
                  </Link>
                </li>
              ))}
              {products.length === 0 && (
                <li>
                  <Link href="/products" className="text-sm font-medium text-brandtext no-underline hover:underline">
                    查看全部产品 →
                  </Link>
                </li>
              )}
            </ul>
          </div>

          {/* 栏 2 · 平台模块(静态清单) */}
          <div>
            <p className="border-b border-line pb-2 font-display text-xs font-semibold tracking-wider text-muted">
              平台能力 · 一套系统全覆盖
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1">
              {PLATFORM_MODULES.map((m) => (
                <li key={m.name}>
                  <Link
                    href={m.href}
                    className="group flex flex-col rounded-md px-1.5 py-1.5 no-underline transition-colors hover:bg-raised"
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-normal transition-colors group-hover:text-brandtext">
                      <span className="text-brandtext" aria-hidden="true">
                        |
                      </span>
                      {m.name}
                    </span>
                    <span className="pl-3 text-[11px] leading-4 text-faint">{m.desc}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* 栏 3 · 开源 / 体验转化卡 */}
          <div className="rounded-2xl border border-line bg-raised p-5">
            <p className="font-display text-base font-semibold text-strong">免费开源 · 私有化部署</p>
            <p className="mt-2 text-xs leading-5 text-muted">
              MIT 协议，软件授权费为零，不限人数与模块；数据完全归企业所有。
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/p/demo"
                className="rounded-lg bg-brand-600 px-4 py-2 text-center text-sm font-medium text-white no-underline transition-colors hover:bg-brand-500"
              >
                在线体验
              </Link>
              <Link
                href="/contact"
                className="rounded-lg border border-line bg-surface px-4 py-2 text-center text-sm font-medium text-normal no-underline transition-colors hover:border-brand-400/50 hover:text-strong"
              >
                联系我们
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <Link href="/faq" className="text-brandtext no-underline hover:underline">
                常见问题
              </Link>
              <a
                href={DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brandtext no-underline hover:underline"
              >
                文档中心
              </a>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brandtext no-underline hover:underline"
              >
                GitHub
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
