import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import styles from './index.module.css';

const features = [
  { title: 'CRM 客户管理', icon: '🎯', desc: '线索 → 客户 → 商机 → 合同 → 回款，完整销售漏斗，公海池、团队协作、跟进管理' },
  { title: '审批流程中心', icon: '✅', desc: '可视化拖拽流程设计器，条件分支、会签加签、审批通过自动更新业务状态' },
  { title: 'PSI 进销存', icon: '📦', desc: '采购、销售、库存、供应商、仓库，出入库流水实时联动' },
  { title: '财务管理', icon: '💰', desc: '会计科目、记账凭证、发票管理，回款自动生成财务凭证' },
  { title: 'HRM 人事管理', icon: '👥', desc: '组织架构、员工全生命周期、考勤薪资、离职一键交接' },
  { title: '自动化工作流', icon: '⚡', desc: 'n8n 式可视化画布编排业务，定时/事件触发、可调用大模型，节点执行轨迹全程可查' },
  { title: 'AI 业务系统', icon: '🤖', desc: '全模块约 340 个业务工具 MCP 开放，Claude / Cursor 等 AI 客户端连上即可用自然语言操作系统' },
  { title: 'CMS 内容管理', icon: '📝', desc: 'Markdown富文本编辑、分类标签管理、一键同步企业官网' },
  { title: '数据分析', icon: '📊', desc: 'CRM/HRM/财务/进销存多维度BI仪表盘，ECharts可视化' },
];

const techStack = [
  { label: 'Go 1.25', color: '#00ADD8' },
  { label: 'React 19', color: '#61DAFB' },
  { label: 'TypeScript', color: '#3178C6' },
  { label: 'Next.js 15', color: '#000000' },
  { label: 'antd 5', color: '#1677FF' },
  { label: 'MySQL', color: '#4479A1' },
  { label: 'Redis', color: '#DC382D' },
  { label: 'Casbin', color: '#3B6CFF' },
];

function HomepageHeader() {
  const { siteConfig } = useDocusaurusContext();
  return (
    <header className={styles.heroBanner}>
      <div className="container">
        <div className={styles.badge}>开源 · 私有部署 · AI 原生</div>
        <Heading as="h1" className={styles.heroTitle}>
          {siteConfig.title}
        </Heading>
        <p className={styles.heroSubtitle}>
          一站式企业管理平台
        </p>
        <p className={styles.heroDesc}>
          CRM · 审批 · 进销存 · 财务 · HRM · 自动化工作流 · AI<br/>
          20 个业务模块，一个系统替代多个SaaS
        </p>
        <div className={styles.buttons}>
          <Link className="button button--primary button--lg" to="/intro">
            📖 快速开始
          </Link>
          <Link className="button button--secondary button--lg" to="/modules/crm">
            🎯 功能模块
          </Link>
          <a className="button button--outline button--lg" href="https://admin.devlovecode.com" target="_blank">
            🚀 在线体验
          </a>
          <a className="button button--outline button--lg" href="https://www.bilibili.com/video/BV1pAWv6hE7C" target="_blank" rel="noopener">
            ▶ 视频演示
          </a>
        </div>
        <div className={styles.techStack}>
          {techStack.map((t) => (
            <span key={t.label} className={styles.techBadge} style={{ borderColor: t.color }}>
              {t.label}
            </span>
          ))}
        </div>
      </div>
    </header>
  );
}

function Feature({ icon, title, desc }) {
  return (
    <div className={styles.featureCard}>
      <div className={styles.featureIcon}>{icon}</div>
      <h3 className={styles.featureTitle}>{title}</h3>
      <p className={styles.featureDesc}>{desc}</p>
    </div>
  );
}

export default function Home() {
  return (
    <Layout title="行简 · 一站式企业管理平台" description="CRM、审批、进销存、财务、HRM、AI一体化管理平台">
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: '行简',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          description: '一站式企业管理平台,包含CRM客户管理、审批流程、进销存、财务、HRM、CMS、AI助手等模块',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' },
          publisher: {
            '@type': 'Organization',
            name: '河南爱编程网络科技有限公司',
            url: 'https://devlovecode.com',
          },
        })}} />
      </head>
      <HomepageHeader />
      <main>
        <section className={styles.features}>
          <div className="container">
            <h2 className={styles.sectionTitle}>核心功能模块</h2>
            <div className={styles.featureGrid}>
              {features.map((f) => (
                <Feature key={f.title} {...f} />
              ))}
            </div>
          </div>
        </section>
        <section className={styles.pricingSection}>
          <div className="container">
            <h2 className={styles.sectionTitle}>收费模式</h2>
            <p className={styles.pricingSubtitle}>软件永久免费开源，付费服务分三档：基础部署包 ¥499、标准部署包 ¥1499、轻定制包 ¥300/人天</p>
            <div className={styles.pricingGrid}>
              <div className={styles.pricingCard}>
                <div className={styles.pricingIcon}>📦</div>
                <h3 className={styles.pricingTitle}>基础部署包</h3>
                <div className={styles.pricingPrice}>¥499<span className={styles.pricingUnit}> / 一次性</span></div>
                <p className={styles.pricingDesc}>
                  只包含部署上线：按同款国内阿里云基础配置，域名备案完成后部署。
                </p>
                <ul className={styles.pricingList}>
                  <li>✅ 国内阿里云同款配置：2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名</li>
                  <li>✅ 域名 ICP 备案完成后部署上线</li>
                  <li>✅ 只包含部署，不含数据迁移 / 合同模板 / 培训</li>
                  <li>✅ AI 能力与知识库随开源软件免费包含</li>
                </ul>
              </div>
              <div className={styles.pricingCard + ' ' + styles.pricingCardHighlight}>
                <div className={styles.pricingBadge}>推荐</div>
                <div className={styles.pricingIcon}>🚀</div>
                <h3 className={styles.pricingTitle}>标准部署包</h3>
                <div className={styles.pricingPrice}>¥1499<span className={styles.pricingUnit}> / 一次性</span></div>
                <p className={styles.pricingDesc}>
                  部署上线与数据迁移、培训之外，可协助官网个性化、增加固定字段、预设置角色权限。
                </p>
                <ul className={styles.pricingList}>
                  <li>✅ 部署上线与环境搭建（服务器自备）</li>
                  <li>✅ 数据迁移（Excel ≤ 5000 行）+ 合同模板（≤ 3 套）+ 使用培训 1 次</li>
                  <li>✅ 官网个性化：按你想要的官网效果协助定制（需先提供效果与素材）</li>
                  <li>✅ 可协助增加固定字段、预设置角色权限（自定义字段由客户自理）</li>
                </ul>
              </div>
              <div className={styles.pricingCard}>
                <div className={styles.pricingIcon}>🛠️</div>
                <h3 className={styles.pricingTitle}>轻定制包</h3>
                <div className={styles.pricingPrice}>¥300<span className={styles.pricingUnit}> / 人天</span></div>
                <p className={styles.pricingDesc}>
                  按需定制开发，适合已有系统加功能、改流程或对接第三方。
                </p>
                <ul className={styles.pricingList}>
                  <li>✅ 按人天计费，需求评估与报价免费</li>
                  <li>✅ 后端 / Web / iOS / Android / 鸿蒙 / 小程序全端</li>
                  <li>✅ 加功能、改流程、对接第三方系统</li>
                  <li>✅ 源码与部署文档随项目交付</li>
                </ul>
              </div>
            </div>
            <div className={styles.pricingTableWrap}>
              <table className={styles.pricingTable}>
                <thead>
                  <tr>
                    <th>对比项</th>
                    <th>基础部署包</th>
                    <th>标准部署包</th>
                    <th>轻定制包</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>价格</td><td>¥499 / 一次性</td><td>¥1499 / 一次性</td><td>¥300 / 人天</td></tr>
                  <tr><td>交付周期</td><td>域名备案完成后部署</td><td>按排期</td><td>评估后按排期</td></tr>
                  <tr><td>适合谁</td><td>只要部署上线，自己已配好同款阿里云资源</td><td>要数据迁移、培训、官网个性化与权限预设置</td><td>加功能 / 改流程 / 对接第三方</td></tr>
                  <tr><td>软件与全部模块（含 AI、知识库）</td><td>免费包含</td><td>免费包含</td><td>免费包含</td></tr>
                  <tr><td>AI 能力（MCP / AI 审批 / AI 客服）</td><td>免费包含</td><td>免费包含</td><td>免费包含</td></tr>
                  <tr><td>知识库（RAG 检索问答）</td><td>免费包含</td><td>免费包含</td><td>免费包含</td></tr>
                  <tr><td>基础环境</td><td>国内阿里云同款：2C4G ECS + 2C2G RDS MySQL + OSS + CDN + 域名（需完成备案）</td><td>客户自备服务器（2 核 4G 起，云厂商不限）</td><td>按需评估</td></tr>
                  <tr><td>部署上线</td><td>含（仅部署）</td><td>含</td><td>不含（可另购部署包）</td></tr>
                  <tr><td>数据迁移</td><td>—</td><td>Excel ≤ 5000 行</td><td>按需评估</td></tr>
                  <tr><td>合同模板</td><td>—</td><td>≤ 3 套</td><td>按需开发</td></tr>
                  <tr><td>官网个性化（需先提供效果）</td><td>—</td><td>含：按你想要的官网效果协助定制</td><td>按需开发</td></tr>
                  <tr><td>固定字段 / 角色权限</td><td>—</td><td>可协助增加固定字段、预设置角色权限（自定义字段客户自理）</td><td>按需开发</td></tr>
                  <tr><td>培训</td><td>—</td><td>1 次</td><td>—</td></tr>
                  <tr><td>维保（可选，一月一签）</td><td>¥399 / 月</td><td>¥399 / 月</td><td>¥399 / 月</td></tr>
                </tbody>
              </table>
            </div>
            <p className={styles.pricingNote}>
              🆓 开源版 ¥0：MIT 协议，软件与全部模块（含 AI、知识库）免费开源、不限人数，自行部署即可使用。维保服务 399 元/月（一月一签，随时可停）可选；轻定制包 300 元/人天为 2027-03-31 前签约有效福利价。
            </p>
          </div>
        </section>
        <section className={styles.ctaSection}>
          <div className="container">
            <h2 className={styles.ctaTitle}>开始使用行简</h2>
            <p className={styles.ctaDesc}>软件免费 · 一次部署 · 数据私有</p>
            <div className={styles.buttons}>
              <Link className="button button--primary button--lg" to="/deployment/overview">
                部署指南
              </Link>
              <Link className="button button--secondary button--lg" to="/architecture/overview">
                架构设计
              </Link>
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}
