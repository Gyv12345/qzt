import type { Metadata } from "next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getPage } from "@/lib/api";
import { SITE } from "@/lib/site";
import { PageHeader } from "@/components/PageHeader";
import { MarkdownImg } from "@/components/MarkdownImg";
import { Reveal } from "@/components/story/Reveal";
import { IS_TENANT } from "@/config/ui-flags";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "关于我们",
  description: IS_TENANT
    ? `${SITE.name} 公司介绍与联系方式。`
    : `${SITE.name} (河南爱编程网络科技有限公司): 自研免费开源的一体化企业管理系统 (CRM/HRM/OA/CMS/进销存/财务, MIT 协议零授权费, 私有化部署), 同时承接软件定制开发 (外包)。`,
  alternates: {
    canonical: "/about",
    types: { "text/markdown": "/md/about" },
  },
};

export default async function AboutPage() {
  // 从 CMS 单页 slug=about 拉取内容; 接口未配置时降级为默认文案。
  // content 为 Markdown(admin 后台 MD 编辑器维护), 服务端渲染为 HTML。
  let title = "关于我们";
  let content = "";
  try {
    const page = await getPage("about");
    if (page.title) title = page.title;
    if (page.content) content = page.content;
  } catch {
    // tenant 模式: 不降落行简公司介绍, 由客户在后台「单页管理」填写 about 内容
    content = IS_TENANT
      ? `${SITE.name} 公司介绍。`
      : `${SITE.name} 的自研产品「行简」是一套免费开源的一体化企业管理系统 (MIT 协议): CRM 客户管理、HRM 人事、OA 办公、CMS 企业官网、进销存、财务、审批流等 13 个模块, 支持私有化部署, 数据归企业所有。

我们同时承接软件定制开发 (外包): 12 年 Java 后端功底, 全端覆盖 Web / iOS / Android / 鸿蒙 / 小程序, 源码完整交付。`;
  }

  return (
    <>
      <div className="hero-mesh relative overflow-hidden border-b border-line">
        <div className="hero-grid absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="container relative py-16">
          <PageHeader title={title} mb="mb-0" />
        </div>
      </div>
      <section className="container py-16">
        <Reveal>
          <article className="prose-content mx-auto max-w-3xl">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ img: MarkdownImg }}>{content}</ReactMarkdown>
          </article>
        </Reveal>
      </section>
    </>
  );
}
