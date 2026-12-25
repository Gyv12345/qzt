"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { STORY_ENHANCEMENTS } from "@/config/ui-flags";

/**
 * 列表错落入场: 容器进入视口时, 子项按顺序淡入上移(延时由 CSS nth-child 控制)。
 * 只给容器加状态类, 不改变子项 DOM 结构; 因此可直接用作 grid 容器。
 * 增强关闭或 reduced-motion 时不做任何事。
 */
export function Stagger({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<"idle" | "armed" | "in">("idle");

  useEffect(() => {
    if (!STORY_ENHANCEMENTS) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.9 && rect.bottom > 0) {
      setState("in");
      return;
    }

    setState("armed");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState("in");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`story-stagger${state === "armed" ? " is-armed" : ""}${
        state === "in" ? " is-in" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}
