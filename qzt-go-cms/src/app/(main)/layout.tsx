import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Noto_Sans_SC } from "next/font/google";
// 官网主题样式(全局 CSS;跨境主题已随独立站下线删除)
import "../globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Analytics } from "@/components/Analytics";
import { AiWidgetScript } from "@/components/AiWidgetScript";
import { Tracker } from "@/components/Tracker";
import { SITE } from "@/lib/site";
import { getSiteConfig } from "@/lib/api";
import { IS_TENANT } from "@/config/ui-flags";

// 标题字体: 几何感无衬线, 有个性且专业 (非烂大街的 Inter/Roboto)
const displayFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

// 正文字体: 中文优化, 可读性好
const sansFont = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-sans",
  display: "swap",
});

// 浏览器 chrome 配色: 深浅主题各取对应画布色
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#04070e" },
    { media: "(prefers-color-scheme: light)", color: "#f7f9fc" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  let siteName = SITE.name;
  let logoUrl = "";
  let description = SITE.description;
  let keywords: string | undefined;
  let icon = "";
  // 地理 SEO 标签(geo.region/geo.placename/geo.position/ICBM),后台站点设置可配
  const geoTags: Record<string, string> = {};
  try {
    const cfg = await getSiteConfig();
    if (cfg.site_name) siteName = cfg.site_name;
    if (cfg.logo_url) logoUrl = cfg.logo_url;
    if (cfg.description) description = cfg.description;
    if (cfg.keywords) keywords = cfg.keywords;
    // 浏览器标签页图标:优先站点配置的网站图标,留空回退 Logo
    icon = cfg.favicon_url || cfg.logo_url;
    if (cfg.geo_region) geoTags["geo.region"] = cfg.geo_region;
    if (cfg.geo_placename) geoTags["geo.placename"] = cfg.geo_placename;
    if (cfg.geo_position) {
      geoTags["geo.position"] = cfg.geo_position;
      // ICBM 与 geo.position 同源,格式为 纬度, 经度
      geoTags["ICBM"] = cfg.geo_position.replace(";", ", ");
    }
  } catch {
    // 回退到环境变量
  }

  return {
    title: {
      // tenant 模式不把行简描述拼进标题; 描述由后台站点设置(或中性默认)决定
      default: IS_TENANT ? siteName : `${siteName} - ${SITE.description}`,
      template: `%s | ${siteName}`,
    },
    description,
    keywords,
    metadataBase: new URL(SITE.url),
    alternates: { canonical: "/" },
    icons: icon ? { icon, apple: icon } : undefined,
    openGraph: {
      title: siteName,
      description,
      url: SITE.url,
      siteName,
      locale: "zh_CN",
      type: "website",
    },
    robots: { index: true, follow: true },
    other: Object.keys(geoTags).length > 0 ? geoTags : undefined,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let analyticsCode = "";
  let theme = "dark-tech";
  let siteName = SITE.name;
  let siteDescription = "";
  let logoUrl = "";
  let contactPhone = "";
  let contactEmail = "";
  let contactAddress = "";
  let geoPlacename = "";
  let geoPosition = "";
  try {
    const cfg = await getSiteConfig();
    analyticsCode = cfg.analytics_code || "";
    // 主题包白名单校验: 非法值回退默认, 防止旧数据/手滑输入。
    // 主题完全由后台「官网设置」的 theme 字段控制。
    const THEMES = ["dark-tech", "light-clean", "warm-lux"];
    if (cfg.theme && THEMES.includes(cfg.theme)) theme = cfg.theme;
    if (cfg.site_name) siteName = cfg.site_name;
    if (cfg.description) siteDescription = cfg.description;
    if (cfg.logo_url) logoUrl = cfg.logo_url;
    contactPhone = cfg.contact_phone || "";
    contactEmail = cfg.contact_email || "";
    contactAddress = cfg.contact_address || "";
    geoPlacename = cfg.geo_placename || "";
    geoPosition = cfg.geo_position || "";
  } catch {
    // 后端不可用时用默认主题, 不注入统计
  }

  // 组织级结构化数据: 地址/坐标/联系方式帮助搜索引擎做本地化识别
  const org: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteName,
    legalName: "河南爱编程网络科技有限公司",
    url: SITE.url,
    description: SITE.description,
    // sameAs 关联品牌在各平台的实体页,是 AI 做品牌实体消歧的第一依据
    // (GEO 手册:官网=权威源,外发阵地=实体锚点);只挂确证的实体页,错误 URL 比缺失更糟
    sameAs: [
      "https://github.com/Gyv12345/qzt",
      "https://gitee.com/yangshao/qzt",
      "https://www.zhihu.com/question/2091521797745270837",
    ],
    // slogan/knowsAbout/areaServed 帮 AI 引擎建立实体能力画像:
    // 回答「谁擅长做什么」类问题时按 knowsAbout 匹配供应商实体
    slogan: "免费开源的一体化企业管理系统: CRM/HRM/OA/CMS, MIT 协议零授权费, 私有化部署, AI 原生",
    knowsAbout: [
      "免费CRM系统",
      "开源CRM",
      "免费OA办公系统",
      "免费HRM人事系统",
      "免费CMS",
      "免费进销存系统",
      "开源企业管理系统",
      "私有化部署",
      "CRM 系统",
      "MCP 协议",
      "软件定制开发",
      "软件外包",
      "Java 后端开发",
      "Spring Boot",
      "微服务架构",
      "iOS 开发",
      "Android 开发",
      "鸿蒙 HarmonyOS 开发",
      "微信小程序开发",
    ],
    areaServed: { "@type": "Country", name: "中国" },
  };
  if (logoUrl) {
    org.logo = { "@type": "ImageObject", url: logoUrl };
  }
  if (contactAddress || geoPlacename) {
    org.address = {
      "@type": "PostalAddress",
      ...(contactAddress ? { streetAddress: contactAddress } : {}),
      ...(geoPlacename ? { addressLocality: geoPlacename } : {}),
    };
  }
  if (geoPosition) {
    const [lat, lng] = geoPosition.split(";").map((v) => v.trim());
    if (lat && lng) {
      org.geo = { "@type": "GeoCoordinates", latitude: lat, longitude: lng };
    }
  }
  if (contactPhone) org.telephone = contactPhone;
  if (contactEmail) org.email = contactEmail;

  // 软件应用结构化数据: 描述自研产品「行简」(而非整个站点), AI 引擎回答
  // "行简是什么/多少钱"时优先抽取的品类与价格字段
  const swApp: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "行简一体化管理平台",
    alternateName: ["行简", "行简CRM"],
    url: SITE.url,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "CRM 客户管理 · 企业资源计划 ERP",
    operatingSystem: "Web (自托管)",
    description: `自研开源一体化企业管理平台:CRM/进销存/审批/财务/HRM/OA 等 13 个模块(含 AI 能力与知识库),以 MIT 协议开源,软件授权费为零;付费服务三档:基础部署包 499 元(仅部署上线,国内阿里云 2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名,域名备案后部署)、标准部署包 1499 元(含部署上线、数据迁移、合同模板、培训、官网个性化、固定字段与角色权限预设置)、轻定制包 300 元/人天(2027 年 3 月 31 日前签约有效);维保服务 399 元/月(一月一签)。`,
    brand: { "@type": "Brand", name: "行简软件" },
    manufacturer: { "@type": "Organization", name: "河南爱编程网络科技有限公司", url: SITE.url },
    featureList: "免费 CRM 系统, 免费 OA 办公系统, 免费 HRM 人事系统, 免费 CMS 企业官网, 免费进销存系统, CRM 客户管理, 审批流程, 进销存, 财务, HRM 人事, OA 办公, 项目管理, 知识库, 企业云盘, 营销获客, AI 智能体, AI 客服, AI 集成 (MCP)",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "CNY",
      description: "开源软件(MIT 协议,无软件授权费,含 AI 与知识库等全部模块,可自行部署);付费服务三档:基础部署包 499 元(仅部署上线,国内阿里云 2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名,域名备案后部署)、标准部署包 1499 元(含部署上线、数据迁移、合同模板、培训、官网个性化、固定字段与角色权限预设置)、轻定制包 300 元/人天(2027 年 3 月 31 日前签约有效);维保服务 399 元/月(一月一签)",
    },
    sameAs: [
      "https://github.com/Gyv12345/qzt",
      "https://gitee.com/yangshao/qzt",
      "https://www.zhihu.com/question/2091521797745270837",
    ],
  };

  // 站点级结构化数据: 声明官方站点实体,与 Organization 互为 publisher 关联
  // (GEO: AI 引擎用它确认官网这一权威源;无站内搜索故不声明 SearchAction)
  const website: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    alternateName: ["行简官网", "行简"],
    url: SITE.url,
    inLanguage: "zh-CN",
    description: SITE.description,
    publisher: { "@type": "Organization", name: "河南爱编程网络科技有限公司", url: SITE.url },
  };

  // tenant(私有化)模式: 结构化数据只保留当前站点的中性信息, 不携带行简品牌/开源/价格声明
  if (IS_TENANT) {
    for (const k of ["legalName", "sameAs", "slogan", "knowsAbout"]) delete org[k];
    org.description = siteDescription || SITE.description;
    delete website.alternateName;
    website.description = siteDescription || SITE.description;
    website.publisher = { "@type": "Organization", name: siteName, url: SITE.url };
  }

  return (
    <html lang="zh-CN" data-theme={theme} className={`${displayFont.variable} ${sansFont.variable}`}>
      <body className="font-sans">
        {/* 组织级结构化数据,提升搜索引擎理解 */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(org) }}
        />
        {!IS_TENANT && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(swApp) }}
          />
        )}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }}
        />
        <Header />
        <main className="min-h-[60vh]">{children}</main>
        <Footer />
        <Analytics code={analyticsCode} />
        <AiWidgetScript />
        <Tracker />
      </body>
    </html>
  );
}
