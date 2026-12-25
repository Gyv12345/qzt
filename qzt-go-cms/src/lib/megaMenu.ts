/** 「产品」mega 菜单静态配置(平台能力清单 + 右侧转化卡)。
 *  产品本体(行简一体化管理平台 / 行简商城 / 行简 IM)在构建期由公开接口取,
 *  此处只放稳定的平台模块清单; 改模块清单需重新构建发布静态站。 */

export interface MegaModule {
  name: string;
  desc: string;
  href: string;
}

/** 行简一体化管理平台的模块清单(全部指向产品总览页, 模块详情见产品描述) */
export const PLATFORM_MODULES: MegaModule[] = [
  { name: "CRM 客户管理", desc: "线索、客户、商机、合同、回款", href: "/products/1" },
  { name: "进销存", desc: "采购、销售、库存、盘点", href: "/products/1" },
  { name: "财务", desc: "凭证、发票、应收应付、报表", href: "/products/1" },
  { name: "人事 HRM", desc: "员工、考勤、招聘、绩效、薪酬", href: "/products/1" },
  { name: "OA 办公", desc: "报销、借款、出差、会议、日程", href: "/products/1" },
  { name: "审批流", desc: "流程设计器、加签退回、AI 审批", href: "/products/1" },
  { name: "项目管理", desc: "任务、甘特图、进度跟踪", href: "/products/1" },
  { name: "知识库", desc: "文档中心、RAG 检索问答", href: "/products/1" },
  { name: "官网 CMS", desc: "官网内容、SEO / GEO、AI 获客", href: "/products/1" },
  { name: "企业云盘", desc: "文件存储、分享与权限", href: "/products/1" },
  { name: "营销获客", desc: "线索池、公海、AI 内容产线", href: "/products/1" },
  { name: "AI / MCP", desc: "智能体、AI 提案、MCP 工具", href: "/products/1" },
];

/** 从产品 Markdown 描述提取一句话简介(去标题/加粗/链接, 取第一句, 超长截断) */
export function summarizeProduct(description: string, max = 44): string {
  if (!description) return "";
  const lines = description
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  const first = (lines[0] || "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  const sentence = first.split("。")[0] || first;
  const text = /[。！？!?]$/.test(sentence) ? sentence : `${sentence}。`;
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
