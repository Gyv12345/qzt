import type { ReactNode } from "react";

/**
 * 章节骨架: 左栏 sticky 标号 + 标题 + 描述, 右栏内容。
 * 纯 CSS sticky(top 24 = 96px, 避开 64px 吸顶 Header), 无客户端 JS。
 */
export function Chapter({
  index,
  eyebrow,
  title,
  desc,
  children,
  id,
  tone = "plain",
}: {
  /** 章节编号, 如 "01" */
  index: string;
  eyebrow?: string;
  title: string;
  desc?: string;
  children: ReactNode;
  id?: string;
  /** plain=透明底, alt=交替浅色底 */
  tone?: "plain" | "alt";
}) {
  return (
    <section
      id={id}
      className={
        tone === "alt"
          ? "border-y border-line bg-alt py-20 sm:py-24"
          : "py-20 sm:py-24"
      }
    >
      <div className="container grid gap-10 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-16">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <span className="story-index" aria-hidden="true">
            {index}
          </span>
          {eyebrow && <span className="section-badge mt-4 inline-block">{eyebrow}</span>}
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
            {title}
          </h2>
          {desc && <p className="mt-3 text-muted">{desc}</p>}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}
