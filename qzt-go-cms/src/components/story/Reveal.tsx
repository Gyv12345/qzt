"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { STORY_ENHANCEMENTS } from "@/config/ui-flags";

type Direction = "up" | "left" | "scale";

/**
 * 滚动入场: 元素进入视口时播放一次淡入/位移。
 *
 * 渐进增强: 内容默认完整可见, JS 就绪后才隐藏并播放;
 * `prefers-reduced-motion` 或增强开关关闭时不做任何事(内容保持可见)。
 * 已处于首屏的元素直接显示, 避免"先隐藏再出现"的闪烁。
 */
export function Reveal({
  children,
  delay = 0,
  direction = "up",
  className = "",
}: {
  children: ReactNode;
  /** 过渡延迟(ms) */
  delay?: number;
  direction?: Direction;
  className?: string;
}) {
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

  const style: CSSProperties | undefined = delay ? { transitionDelay: `${delay}ms` } : undefined;

  return (
    <div
      ref={ref}
      className={`story-reveal story-reveal--${direction}${state === "armed" ? " is-armed" : ""}${
        state === "in" ? " is-in" : ""
      } ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}
