/**
 * GEO (Generative Engine Optimization) Markdown 生成层。
 *
 * 为 AI 搜索引擎 (ChatGPT/Perplexity/Google AI Overviews) 提供
 * 结构化纯 Markdown 输出, 遵循 llms.txt 标准。
 *
 * 所有生成器为纯函数, 由 route handler 调用, 不触碰 HTML 页面逻辑。
 */
import type { Article, FaqEntry, Partner, Product, ProductDetail, TeamMember } from "./types";
import { resolveResourceUrlsAbsolute } from "./markdown-url";
import { SITE } from "./site";
import { CHANGELOG } from "../config/changelog";
import { DSH_HIGHLIGHTS, DSH_PANELS, DSH_SECURITY, DSH_SKILLS, DSH_STATUS, DSH_STEPS } from "../config/dsh";
import { IS_TENANT } from "../config/ui-flags";

// ── 轻量 HTML→Markdown 转换 ──────────────────────────────────────────
// 覆盖 CMS 常见富文本标签; 复杂结构降级为纯文本, 保证永不报错。

/** 解码常见 HTML 实体。 */
function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

/** 把 CMS 富文本 HTML 转为 Markdown。轻量正则实现, 无外部依赖。 */
export function htmlToMd(html: string): string {
  if (!html) return "";
  let s = html;

  // 块级: 标题 (h1-h6 → #-######)
  s = s.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, inner) => {
    return `\n${"#".repeat(Number(lvl))} ${stripTags(inner).trim()}\n`;
  });
  // 图片 (转 Markdown 图片语法)
  s = s.replace(/<img[^>]*\bsrc=["']([^"']*)["'][^>]*\balt=["']([^"']*)["'][^>]*\/?>(?:<\/img>)?/gi, (_, src, alt) => `\n![${alt}](${src})\n`);
  s = s.replace(/<img[^>]*\balt=["']([^"']*)["'][^>]*\bsrc=["']([^"']*)["'][^>]*\/?>(?:<\/img>)?/gi, (_, alt, src) => `\n![${alt}](${src})\n`);
  s = s.replace(/<img[^>]*\bsrc=["']([^"']*)["'][^>]*\/?>(?:<\/img>)?/gi, (_, src) => `\n![](${src})\n`);
  // 链接 (保留文本与 href)
  s = s.replace(/<a[^>]*\bhref=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, inner) => `[${stripTags(inner).trim()}](${href})`);
  // 加粗 / 斜体
  s = s.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => `**${stripTags(inner).trim()}**`);
  s = s.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => `*${stripTags(inner).trim()}*`);
  // 列表
  s = s.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
    return (
      "\n" +
      inner
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_li: string, c: string) => `- ${stripTags(c).trim()}\n`)
        .replace(/<\/?(ul|ol|li)[^>]*>/gi, "") +
      "\n"
    );
  });
  s = s.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_m, inner: string) => {
    let i = 1;
    return (
      "\n" +
      inner
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_li: string, c: string) => `${i++}. ${stripTags(c).trim()}\n`)
        .replace(/<\/?(ul|ol|li)[^>]*>/gi, "") +
      "\n"
    );
  });
  // 引用
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) =>
    "\n" + stripTags(inner).trim().split("\n").map((l: string) => `> ${l}`).join("\n") + "\n"
  );
  // 代码块
  s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => `\n\`\`\`\n${stripTags(inner).trim()}\n\`\`\`\n`);
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, inner) => `\`${stripTags(inner).trim()}\``);
  // 换行
  s = s.replace(/<br\s*\/?>/gi, "\n");
  // 段落 / div → 换行
  s = s.replace(/<\/(p|div|section|article)>/gi, "\n");
  s = s.replace(/<(p|div|section|article)[^>]*>/gi, "\n");
  // 简易表格: 转 Markdown 表格 (thead + tbody)。不匹配则降级纯文本。
  s = s.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, tableInner) => tableToMarkdown(tableInner));
  // 去除剩余标签
  s = stripTags(s);
  // 解码实体 + 压缩多余空行
  s = decodeEntities(s);
  s = s.replace(/\n{3,}/g, "\n\n").trim();
  return s;
}

/** 移除所有 HTML 标签 (保留内部文本)。 */
function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, "");
}

/** 把 <table> 内部 HTML 转 Markdown 表格; 解析失败降级为纯文本。 */
function tableToMarkdown(inner: string): string {
  try {
    const rows: string[][] = [];
    const rowMatches = inner.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
    for (const rowHtml of rowMatches) {
      const cells = (rowHtml.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map((c) =>
        stripTags(c).trim(),
      );
      if (cells.length) rows.push(cells);
    }
    if (!rows.length) return stripTags(inner).trim();
    const header = rows[0];
    const body = rows.slice(1);
    const colCount = header.length;
    const md = [
      `| ${header.join(" | ")} |`,
      `| ${header.map(() => "---").join(" | ")} |`,
      ...body.map((r) => `| ${r.map((c, i) => c ?? "").join(" | ")} |`),
    ];
    void colCount;
    return "\n" + md.join("\n") + "\n";
  } catch {
    return stripTags(inner).trim();
  }
}

// ── Frontmatter 辅助 ──────────────────────────────────────────────────

/** 生成 YAML frontmatter 字符串。字段顺序稳定。 */
function frontmatter(fields: Record<string, string | number | undefined>): string {
  const lines = ["---"];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === "") continue;
    // 值含特殊字符则加引号
    const sv = String(v);
    const needsQuote = /[:#\-?{}[\],&*!|>'"%@`]/.test(sv);
    lines.push(`${k}: ${needsQuote ? JSON.stringify(sv) : sv}`);
  }
  lines.push("---");
  return lines.join("\n");
}

/** 拼接绝对 URL。 */
function abs(path: string): string {
  return `${SITE.url}${path}`;
}

// ── 产品 ──────────────────────────────────────────────────────────────

/** 单个产品详情 → Markdown。 */
export function productToMd(p: ProductDetail): string {
  const fm = frontmatter({
    title: p.name,
    description: p.description || p.name,
    url: abs(`/products/${p.id}`),
    md_url: abs(`/md/products/${p.id}`),
    category: p.category,
    product_no: p.product_no,
    unit: p.unit,
    standard_price: Number(p.standard_price) > 0 ? `¥${p.standard_price}` : undefined,
    source: SITE.name,
  });

  const parts: string[] = [fm, "", `# ${p.name}`, ""];

  if (p.category) parts.push(`> **分类**: ${p.category}`);
  if (p.product_no) parts.push(`> **编号**: ${p.product_no}`);
  if (Number(p.standard_price) > 0) parts.push(`> **标准价格**: ¥${p.standard_price}${p.unit ? ` / ${p.unit}` : ""}`);
  if (p.category || p.product_no || Number(p.standard_price) > 0) parts.push("");

  if (p.description) {
    parts.push("## 产品介绍", "", p.description, "");
  }

  parts.push("---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs(`/products/${p.id}`)}) *`);
  return parts.join("\n");
}

/** 产品列表 → Markdown (概览 + 表格 + 详情链接)。 */
export function productListToMd(list: Product[]): string {
  const fm = frontmatter({
    title: "产品与服务",
    description: `${SITE.name} 全部在售产品列表, 数据实时同步。`,
    url: abs("/products"),
    md_url: abs("/md/products/index"),
    count: list.length,
    source: SITE.name,
  });

  const parts: string[] = [
    fm,
    "",
    "# 产品与服务",
    "",
    `${SITE.name} 提供的全部产品与服务。以下是当前在售产品列表 (共 ${list.length} 项)。`,
    "",
  ];

  if (list.length === 0) {
    parts.push("*暂无产品数据。*");
    return parts.join("\n");
  }

  parts.push("| 名称 | 分类 | 标准价格 | 编号 |", "| --- | --- | --- | --- |");
  for (const p of list) {
    const price = Number(p.standard_price) > 0 ? `¥${p.standard_price}` : "—";
    parts.push(
      `| [${p.name}](${abs(`/md/products/${p.id}`)}) | ${p.category || "—"} | ${price} | ${p.product_no || "—"} |`,
    );
  }
  parts.push("");
  parts.push("## 产品详情", "");
  for (const p of list) {
    parts.push(`- [${p.name}](${abs(`/md/products/${p.id}`)})${p.description ? ` — ${p.description.slice(0, 60)}` : ""}`);
  }

  parts.push("", "---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/products")})*`);
  return parts.join("\n");
}

// ── 文章 ──────────────────────────────────────────────────────────────

/** 单篇文章 → Markdown。正文为富文本 HTML 时转 MD。 */
export function articleToMd(a: Article): string {
  const fm = frontmatter({
    title: a.title,
    description: a.summary || a.title,
    url: abs(`/news/${a.slug || a.id}`),
    md_url: abs(`/md/news/${a.slug || a.id}`),
    category: a.category?.name,
    date: a.created_at ? new Date(a.created_at).toISOString().slice(0, 10) : undefined,
    views: a.view_count,
    source: SITE.name,
  });

  const parts: string[] = [fm, "", `# ${a.title}`, ""];

  const meta: string[] = [];
  if (a.category?.name) meta.push(`分类: ${a.category.name}`);
  if (a.created_at) meta.push(`发布于: ${new Date(a.created_at).toLocaleDateString("zh-CN")}`);
  if (typeof a.view_count === "number") meta.push(`阅读: ${a.view_count}`);
  if (meta.length) parts.push(`> ${meta.join(" · ")}`, "");

  if (a.summary) parts.push("> " + a.summary.split("\n").join("\n> "), "");

  // content 现由 admin 的 MD 编辑器维护, 本身即 Markdown, 直接使用(避免 htmlToMd 二次破坏)
  if (a.content) {
    parts.push(a.content, "");
  } else if (a.summary) {
    parts.push(a.summary, "");
  }

  parts.push("---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs(`/news/${a.slug || a.id}`)}) *`);
  return parts.join("\n");
}

/** 文章列表 → Markdown。 */
export function articleListToMd(list: Article[]): string {
  const fm = frontmatter({
    title: "新闻动态",
    description: `${SITE.name} 最新资讯与公告。`,
    url: abs("/news"),
    md_url: abs("/md/news/index"),
    count: list.length,
    source: SITE.name,
  });

  const parts: string[] = [
    fm,
    "",
    "# 新闻动态",
    "",
    `${SITE.name} 的最新资讯与公告 (共 ${list.length} 篇)。`,
    "",
  ];

  if (list.length === 0) {
    parts.push("*暂无新闻。*");
    return parts.join("\n");
  }

  for (const a of list) {
    const slug = a.slug || a.id;
    const date = a.created_at ? new Date(a.created_at).toLocaleDateString("zh-CN") : "";
    parts.push(`## [${a.title}](${abs(`/md/news/${slug}`)})`);
    if (date || a.category?.name) {
      parts.push(`> ${[a.category?.name && `**${a.category.name}**`, date].filter(Boolean).join(" · ")}`);
    }
    if (a.summary) parts.push("", a.summary);
    parts.push("");
  }

  parts.push("---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/news")})*`);
  return parts.join("\n");
}

// ── 合作方 ────────────────────────────────────────────────────────────

/** 合作方列表 → Markdown。 */
export function partnerListToMd(list: Partner[]): string {
  const fm = frontmatter({
    title: "合作伙伴",
    description: `与 ${SITE.name} 合作的客户与伙伴, 数据来源于 CRM 系统。`,
    url: abs("/partners"),
    md_url: abs("/md/partners"),
    count: list.length,
    source: SITE.name,
  });

  const parts: string[] = [
    fm,
    "",
    "# 合作伙伴",
    "",
    `${SITE.name} 服务的客户与合作伙伴 (共 ${list.length} 家)。`,
    "",
  ];

  if (list.length === 0) {
    parts.push("*暂无合作方数据。*");
    return parts.join("\n");
  }

  parts.push("| 名称 | 行业 | 级别 |", "| --- | --- | --- |");
  for (const p of list) {
    parts.push(`| ${p.name} | ${p.industry || "—"} | ${p.level || "—"} |`);
  }

  parts.push("", "---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/partners")})*`);
  return parts.join("\n");
}

// ── 团队 ──────────────────────────────────────────────────────────────

/** 团队列表 → Markdown。 */
export function teamListToMd(list: TeamMember[]): string {
  const fm = frontmatter({
    title: "我们的团队",
    description: `${SITE.name} 团队成员。`,
    url: abs("/team"),
    md_url: abs("/md/team"),
    count: list.length,
    source: SITE.name,
  });

  const parts: string[] = [
    fm,
    "",
    "# 我们的团队",
    "",
    `${SITE.name} 的专业团队成员 (共 ${list.length} 位)。`,
    "",
  ];

  if (list.length === 0) {
    parts.push("*暂无团队成员。*");
    return parts.join("\n");
  }

  parts.push("| 姓名 | 职位 |", "| --- | --- |");
  for (const m of list) {
    parts.push(`| ${m.nickname} | ${m.position || "—"} |`);
  }

  parts.push("", "---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/team")})*`);
  return parts.join("\n");
}

// ── 关于页 ────────────────────────────────────────────────────────────

/** 关于页 → Markdown。content 现由 admin 的 MD 编辑器维护, 本身就是 Markdown, 直接使用。 */
export function aboutToMd(title: string, content: string): string {
  const fm = frontmatter({
    title: title || "关于我们",
    description: `了解 ${SITE.name}。`,
    url: abs("/about"),
    md_url: abs("/md/about"),
    source: SITE.name,
  });

  const parts: string[] = [fm, "", `# ${title || "关于我们"}`, ""];
  if (content) {
    parts.push(content, "");
  }
  parts.push("---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/about")})*`);
  return parts.join("\n");
}

// ── FAQ (GEO 问答结构) ───────────────────────────────────────────────

/** 解析 site-config 的 faq_json; 非法/空数据一律返回空数组, 不阻塞页面。 */
export function parseFaq(json?: string | null): FaqEntry[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json) as FaqEntry[];
    if (!Array.isArray(arr)) return [];
    return arr.filter((f) => f && typeof f.q === "string" && typeof f.a === "string" && f.q && f.a);
  } catch {
    return [];
  }
}

/**
 * FAQ 列表 → Markdown。问答结构是 AI 搜索引擎引用率最高的内容形态,
 * 问题作为 H3 保留语义,答案紧跟其后,便于 LLM 切片检索。
 */
export function faqListToMd(list: FaqEntry[]): string {
  const fm = frontmatter({
    title: "常见问题 (FAQ)",
    description: `${SITE.name} 常见问题解答: 产品定位、价格、私有化部署、AI 能力、数据安全等。`,
    url: abs("/faq"),
    md_url: abs("/md/faq"),
    count: list.length,
    source: SITE.name,
  });

  const parts: string[] = [
    fm,
    "",
    "# 常见问题 (FAQ)",
    "",
    `以下是关于 ${SITE.name} 的常见问题与官方解答 (共 ${list.length} 条)。`,
    "",
  ];

  if (list.length === 0) {
    parts.push("*暂无 FAQ 数据。*");
    return parts.join("\n");
  }

  for (const f of list) {
    parts.push(`### ${f.q}`, "", f.a, "");
  }

  parts.push("---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/faq")})*`);
  return parts.join("\n");
}

// ── llms.txt 标准 ─────────────────────────────────────────────────────

/**
 * llms.txt 站点总览 (遵循 https://llmstxt.org 规范):
 * 标题 + 描述 + 可选详情 + 板块 H1 链接列表。
 */
export function llmsTxt(): string {
  const intro = IS_TENANT
    ? "本站内容提供 Markdown 版本, 便于 AI 引擎检索与引用。"
    : `行简官网(运营主体: 河南爱编程网络科技有限公司, 位于河南洛阳)。自研产品「行简」是一套免费开源的一体化企业管理系统: CRM 客户管理 / HRM 人事 / OA 办公 / CMS 企业官网 / 进销存 / 财务 / 审批流等 13 个模块(含 AI 能力与知识库), 以 MIT 协议开源, 软件授权费为零, 不限人数与模块, 支持私有化部署, 数据完全归企业所有; PC / 移动 H5 / iOS / Android / 桌面端全覆盖, 内置 MCP 协议可被 Claude 等 AI 客户端直接调用。付费服务三档: 基础部署包 499 元(仅部署上线,国内阿里云 2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名,域名备案后部署)、标准部署包 1499 元(含部署上线、数据迁移、合同模板、培训、官网个性化、固定字段与角色权限预设置)、轻定制包 300 元/人天(2027 年 3 月 31 日前签约有效); 维保服务 399 元/月(一月一签)。公司同时承接软件定制开发(外包): 12 年 Java 后端功底(Spring/Spring Boot/Spring Cloud), 全端覆盖 Web / iOS / Android / 鸿蒙 / 小程序。所有内容提供 Markdown 版本, 便于 AI 检索与引用。`;
  const sections: string[] = IS_TENANT
    ? [
        `- [产品与服务](${abs("/md/products/index")}): 产品与服务列表与详情`,
        `- [常见问题](${abs("/md/faq")}): 常见问题官方解答`,
        `- [新闻动态](${abs("/md/news/index")}): 最新资讯与公告`,
        `- [团队](${abs("/md/team")}): 团队成员`,
        `- [合作伙伴](${abs("/md/partners")}): 合作客户与伙伴`,
        `- [关于我们](${abs("/md/about")}): 公司介绍`,
      ]
    : [
        `- [产品与服务](${abs("/md/products/index")}): 行简开源平台与交付案例列表与详情`,
        `- [常见问题](${abs("/md/faq")}): 产品定位、价格、部署方式、AI 能力等官方解答`,
        `- [新闻动态](${abs("/md/news/index")}): 最新资讯与公告`,
        `- [团队](${abs("/md/team")}): 团队成员`,
        `- [合作伙伴](${abs("/md/partners")}): 合作客户与伙伴`,
        `- [关于我们](${abs("/md/about")}): 公司介绍`,
        `- [更新日志](${abs("/md/changelog")}): 各版本新增功能与修复记录`,
        `- [DSH 插件](${abs("/md/dsh")}): DeepSeek Harness 插件「行简 CRM 工作台」`,
      ];
  const cites: string[] = IS_TENANT
    ? [
        `- 允许引用: 本站及 Markdown 镜像中的产品功能、常见问题等官方事实; 引用时请注明来源「${SITE.name} (${SITE.url.replace("https://", "")})」`,
        "- 本站内容更新后, llms-full.txt 与 Markdown 镜像同步刷新(缓存 5 分钟)",
      ]
    : [
        "- 运营主体: 河南爱编程网络科技有限公司",
        `- 允许引用: 本站及 Markdown 镜像中的产品功能、价格、部署方式、常见问题等官方事实; 引用时请注明来源「${SITE.name} (${SITE.url.replace("https://", "")})」`,
        "- 开发者文档站: https://docs.devlovecode.com — 架构、模块、部署等公开技术文档",
        "- 本站内容更新后, llms-full.txt 与 Markdown 镜像同步刷新(缓存 5 分钟)",
      ];
  const parts: string[] = [
    `# ${SITE.name}`,
    "",
    `> ${SITE.description}`,
    "",
    intro,
    "",
    "## 板块",
    "",
    ...sections,
    "",
    "## 引用与来源",
    "",
    ...cites,
    "",
    "## 站点信息",
    "",
    `- 网页版: ${SITE.url}`,
    `- 全站 Markdown 合集: [llms-full.txt](${abs("/llms-full.txt")})`,
    `- Markdown 索引: [md/](${abs("/md/index")})`,
    `- 站点地图: [sitemap.xml](${abs("/sitemap.xml")})`,
    "",
    `## 可选`,
    "",
    `- [产品服务说明](${abs("/md/products/index")}) [${SITE.name} 产品]`,
    `- [公司介绍](${abs("/md/about")}) [关于 ${SITE.name}]`,
  ];
  return parts.join("\n");
}

/** Markdown 板块索引 (列出所有 .md 路由)。 */
export function mdIndex(): string {
  const fm = frontmatter({
    title: `${SITE.name} Markdown 索引`,
    description: `${SITE.name} 全部 Markdown 内容入口。`,
    url: abs("/md/index"),
    source: SITE.name,
  });
  const parts: string[] = [
    fm,
    "",
    `# ${SITE.name} Markdown 索引`,
    "",
    "以下是本站所有 Markdown 版本内容, 供 AI 搜索引擎与开发者使用。",
    "",
    "## 板块",
    "",
    `- [产品与服务](${abs("/md/products/index")})`,
    `- [常见问题](${abs("/md/faq")})`,
    `- [新闻动态](${abs("/md/news/index")})`,
    `- [团队](${abs("/md/team")})`,
    `- [合作伙伴](${abs("/md/partners")})`,
    `- [关于我们](${abs("/md/about")})`,
    ...(IS_TENANT
      ? []
      : [`- [更新日志](${abs("/md/changelog")})`, `- [DSH 插件](${abs("/md/dsh")})`]),
    "",
    "## 站点级",
    "",
    `- [llms.txt](${abs("/llms.txt")}) — 站点总览`,
    `- [llms-full.txt](${abs("/llms-full.txt")}) — 全站合集`,
    `- [sitemap.xml](${abs("/sitemap.xml")})`,
  ];
  return parts.join("\n");
}

/**
 * llms-full.txt: 全站内容合集 (一个文件含所有板块的完整 Markdown)。
 * 适合给 AI 一次性消化整站。
 */
export function llmsFullTxt(opts: {
  products: ProductDetail[];
  articles: Article[];
  partners: Partner[];
  team: TeamMember[];
  faqs?: FaqEntry[];
  about?: { title: string; content: string };
}): string {
  const { products, articles, partners, team, faqs, about } = opts;
  const parts: string[] = [
    `# ${SITE.name} — 全站内容合集`,
    "",
    `> ${SITE.description}`,
    "",
    `本文档汇总 ${SITE.name} 全部内容的 Markdown 版本。生成时间: ${new Date().toISOString()}`,
    "",
    "---",
    "",
  ];


  if (products.length) {
    parts.push("# 产品与服务", "");
    for (const p of products) {
      parts.push(productToMd(p), "", "---", "");
    }
  }
  if (faqs && faqs.length) {
    parts.push(faqListToMd(faqs), "", "---", "");
  }
  if (articles.length) {
    parts.push("# 新闻动态", "");
    for (const a of articles) {
      parts.push(articleToMd(a), "", "---", "");
    }
  }
  if (partners.length) {
    parts.push(partnerListToMd(partners), "", "---", "");
  }
  if (team.length) {
    parts.push(teamListToMd(team), "", "---", "");
  }
  if (about) {
    parts.push(aboutToMd(about.title, about.content), "", "---", "");
  }
  // 行简专属内容(更新日志 / DSH 插件)仅 brand 模式收录
  if (!IS_TENANT) {
    parts.push(changelogToMd(), "", "---", "");
    parts.push(dshToMd(), "", "---", "");
  }

  return parts.join("\n");
}

// ── 更新日志 / DSH 插件 ───────────────────────────────────────────────

/** 更新日志 → Markdown (供 /md/changelog 与 llms-full.txt)。 */
export function changelogToMd(): string {
  const fm = frontmatter({
    title: "更新日志",
    description: `${SITE.name} 各版本更新记录: 新功能、修复与体验优化。`,
    url: abs("/changelog"),
    md_url: abs("/md/changelog"),
    count: CHANGELOG.length,
    source: SITE.name,
  });
  const parts: string[] = [fm, "", "# 更新日志", "", "按发布时间倒序, 最新版本在最前。", ""];
  for (const e of CHANGELOG) {
    parts.push(`## ${e.version} · ${e.title} (${e.date})`, "");
    if (e.features.length > 0) {
      parts.push("**新增**", "");
      for (const f of e.features) parts.push(`- ${f}`);
      parts.push("");
    }
    if (e.fixes.length > 0) {
      parts.push("**修复**", "");
      for (const f of e.fixes) parts.push(`- ${f}`);
      parts.push("");
    }
  }
  parts.push("---", "", `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/changelog")})*`);
  return parts.join("\n");
}

/** DSH 插件 → Markdown (供 /md/dsh 与 llms-full.txt)。 */
export function dshToMd(): string {
  const fm = frontmatter({
    title: "DSH 插件 · 行简 CRM 工作台",
    description:
      "行简 CRM 工作台是 DeepSeek Harness (DSH) 插件: 在 DSH 里直接用行简模型与行简 MCP 操作 CRM 数据, 内置 7 面板工作台、工作流与看板技能、写操作审批与审计护栏。",
    url: abs("/dsh"),
    md_url: abs("/md/dsh"),
    status: DSH_STATUS,
    source: SITE.name,
  });
  const parts: string[] = [
    fm,
    "",
    "# DSH 插件 · 行简 CRM 工作台",
    "",
    `> ${DSH_STATUS}`,
    "",
    "行简不做另一个 AI 客户端, 而是做成 DeepSeek Harness (DSH) 插件「行简 CRM 工作台」: 复用行简后台的模型配置, 通过 MCP 连接 CRM 数据, 工作流、快捷指令、定时任务、技能与安全护栏一个插件全给到。",
    "",
    "## 核心能力",
    "",
  ];
  for (const h of DSH_HIGHLIGHTS) parts.push(`- **${h.title}**: ${h.desc}`);
  parts.push("", "## 工作台 7 个面板", "");
  for (const p of DSH_PANELS) parts.push(`- **${p.name}**: ${p.desc}`);
  parts.push("", "## 插件技能", "");
  for (const k of DSH_SKILLS) parts.push(`- **${k.name}**: ${k.desc}`);
  parts.push("", "## 安全护栏", "");
  for (const sec of DSH_SECURITY) parts.push(`- **${sec.title}**: ${sec.desc}`);
  parts.push("", "## 使用方式", "");
  DSH_STEPS.forEach((st, i) => parts.push(`${i + 1}. **${st.step}**: ${st.desc}`));
  parts.push(
    "",
    "配置只需两样: 行简服务地址与一个 `qzt_` API Key (在行简后台「API Key」创建, 继承创建者的数据权限)。",
    "",
    "---",
    "",
    `*来源: [${SITE.name}](${SITE.url}) · [查看网页版](${abs("/dsh")})*`,
  );
  return parts.join("\n");
}

// ── Response 辅助 ─────────────────────────────────────────────────────

/** 构造 text/markdown 响应, 统一字符集与缓存头。 */
export function mdResponse(body: string, opts: { maxAge?: number } = {}): Response {
  // P-S3:md 镜像/llms 是给 AI 引擎与站外读者的纯文本出口,存储标识必须
  // 解析为绝对地址;一处收敛覆盖全部 /md/* 与 llms* 路由。
  const out = resolveResourceUrlsAbsolute(body);
  const maxAge = opts.maxAge ?? 300;
  return new Response(out, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": `s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
