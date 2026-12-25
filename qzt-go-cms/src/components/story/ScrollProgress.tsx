"use client";

import { useEffect, useState } from "react";
import { STORY_ENHANCEMENTS } from "@/config/ui-flags";

/**
 * 阅读进度条: 页面顶部 2px 品牌色细线, 随文档滚动进度伸缩。
 * 用于文章/单页详情。增强关闭时不渲染。
 */
export function ScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!STORY_ENHANCEMENTS) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      setProgress(max > 0 ? Math.min(1, doc.scrollTop / max) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (!STORY_ENHANCEMENTS) return null;
  return (
    <div className="story-progress" aria-hidden="true">
      <span style={{ transform: `scaleX(${progress})` }} />
    </div>
  );
}
