import type { Metadata } from "next";
import { getSiteConfig } from "@/lib/api";
import { parseFaq } from "@/lib/markdown";
import { SITE } from "@/lib/site";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/story/Reveal";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import PricingPackages from "@/components/PricingPackages";
import { IS_TENANT } from "@/config/ui-flags";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "常见问题 (FAQ)",
  description: `${SITE.name} 常见问题官方解答: 产品定位、价格、私有化部署、AI 能力、数据安全、部署环境等。`,
  alternates: {
    canonical: "/faq",
    types: { "text/markdown": "/md/faq" },
  },
};

/**
 * /faq — 常见问题页 (GEO 核心)。
 * 问答结构是 AI 搜索引擎引用率最高的内容形态:
 * - 折叠用 shadcn Accordion 渲染(Content forceMount: 问答全文仍在静态 HTML 里, 爬虫可见)
 * - 同步输出 FAQPage JSON-LD(与页面可见内容一致)
 * - Markdown 版本在 /md/faq, 已收录进 llms.txt
 */
export default async function FaqPage() {
  const cfg = await getSiteConfig().catch(() => null);
  const faqs = parseFaq(cfg?.faq_json);

  const jsonLd =
    faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }
      : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <div className="hero-mesh relative overflow-hidden border-b border-line">
        <div className="hero-grid absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="container relative py-16">
          <PageHeader
            title="常见问题"
            subtitle={`关于 ${cfg?.site_name || SITE.name} 的定位、价格、部署与 AI 能力的官方解答`}
            mb="mb-0"
          />
        </div>
      </div>
      {!IS_TENANT && (
        <section className="container pt-14">
          <div className="mx-auto max-w-5xl">
            <div className="max-w-2xl">
              <span className="section-badge">服务套餐</span>
              <h2 className="mt-3.5 font-display text-3xl font-bold tracking-tight text-strong sm:text-4xl">
                三档套餐放在一起对比
              </h2>
              <p className="mt-3 text-muted">
                软件开源免费（MIT 协议）；付费服务分三档：基础部署包 ¥499（仅部署上线）、标准部署包 ¥1499（含部署、迁移、培训与官网个性化）、轻定制包 ¥300 / 人天。AI 能力与知识库三档均包含，不额外收费；维保 399 元 / 月（一月一签）。
              </p>
            </div>
            <div className="mt-8">
              <PricingPackages />
            </div>
          </div>
        </section>
      )}
      <section className="container py-16">
        <div className="mx-auto max-w-3xl">
          {faqs.length === 0 ? (
            <p className="text-center text-muted">暂未配置常见问题, 有任何疑问欢迎通过页脚联系方式咨询。</p>
          ) : (
            <Reveal>
              <Accordion type="single" collapsible defaultValue="faq-0" className="flex flex-col gap-3">
                {faqs.map((f, i) => (
                  <AccordionItem key={i} value={`faq-${i}`}>
                    <AccordionTrigger>{f.q}</AccordionTrigger>
                    <AccordionContent className="whitespace-pre-line">{f.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Reveal>
          )}
        </div>
      </section>
    </>
  );
}
