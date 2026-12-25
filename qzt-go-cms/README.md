# qzt-go-cms

行简企业官网（公开站）——产品 / 团队 / 合作伙伴 / 新闻动态 / 联系表单，内容与营销文案来自 qzt-go-server 的 `cms` 模块，由 admin 后台维护。

## 技术栈

| 类别 | 选型 |
| --- | --- |
| 框架 | Next.js 15（App Router）+ React 19 + TypeScript |
| 样式 | Tailwind CSS 3（语义化 class，双主题包切换：默认深色科技风） |
| 内容 | react-markdown + remark-gfm 渲染后端富文本/Markdown |
| 包管理 | npm，dev 端口 **3000** |

## 快速开始

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # next build（output: export，静态产物在 out/）
npm run lint    # next lint
```

构建期变量（`NEXT_PUBLIC_API_BASE` / `NEXT_PUBLIC_SITE_URL`，可选 `NEXT_PUBLIC_SITE_NAME` / `NEXT_PUBLIC_SITE_DESCRIPTION` / `NEXT_PUBLIC_SITE_MODE`）见 `.env.example`，**注意**：本机 `.env.local` 若写着 `http://localhost:8000` 是历史遗留，实际后端跑在 **9000**，联调前先改。服务器上 `.env.local` 为 `http://127.0.0.1:9000`（rsync 部署时必须 `--exclude '.env*'`，勿覆盖）。

## 站点模式：brand / tenant（私有化）

`NEXT_PUBLIC_SITE_MODE` 是构建期开关，区分「行简官方官网」与「私有化客户站点基座」：

| 模式 | 取值 | 行为 |
| --- | --- | --- |
| brand（默认） | 不设或 `brand` | 行简官方官网：含 DSH 插件页、更新日志、开源价格、首页营销区块、页脚行简二维码等 |
| tenant | `NEXT_PUBLIC_SITE_MODE=tenant` | 私有化客户站点基座：`/dsh`、`/changelog`、`/assessment` 与 `/md/dsh`、`/md/changelog` 返回 404；首页只保留后台可配置内容（Hero / 模块体验台 / 产品 / 合作伙伴 / 团队 / 新闻 / FAQ / CTA），隐藏数据贯通 / AI 原生 / DSH / 价格等行简营销区块；mega 菜单收敛为普通「产品」链接；页脚不显示行简二维码 / GitHub / 关于栏；结构化数据只保留站点自身中性信息 |

私有化构建示例：

```bash
NEXT_PUBLIC_SITE_MODE=tenant \
NEXT_PUBLIC_SITE_NAME="客户公司官网" \
NEXT_PUBLIC_SITE_URL="https://www.customer.com" \
NEXT_PUBLIC_API_BASE="http://127.0.0.1:9000" \
npm run build
```

> 注意：tenant 模式只解决「源码里的行简营销内容」；`qztgo.sql` 基线里的站点配置 / 单页 / 文章等行简示例数据需在客户实例上执行清场脚本 `../qzt-go-server/docs/sql/cms_tenant_blank.sql`（重置站点配置为中性默认值 + 清空 CMS 示例内容；⚠️ 切勿在行简官方生产库执行）。产品/客户/团队属业务数据，在 admin 对应模块按需清理。客户要改 CMS 版式时，再按需做主题/页面定制。

## 页面路由

| 路径 | 说明 |
| --- | --- |
| `/` | 首页——模块墙（`cms_homepage_module` + `cms_homepage_feature` 配置驱动）+ 营销文案（site-config） |
| `/products` `/partners` `/team` | 产品 / 合作伙伴 / 团队（团队仅公开展示「精选」成员） |
| `/news` `/p/[slug]` | 新闻列表 / 文章详情（`/cms/public/articles` 免鉴权接口） |
| `/about` `/contact` | 关于我们 / 联系表单（浏览器直接提交同源 `/prod-api/crm/public/contact`，由 nginx 反代到后端；落库为 CRM 线索进公海） |
| `/md/*`、`/llms.txt`、`/llms-full.txt` | 全站 Markdown 输出（LLM 友好），见 `src/app/(main)/md/` 与 `src/lib/markdown.ts` |
| `robots.ts` / `sitemap.ts` | SEO |

数据获取统一走 `src/lib/api.ts`；站点常量（名称/域名/导航）在 `src/lib/site.ts`，可被 `NEXT_PUBLIC_SITE_NAME` / `NEXT_PUBLIC_SITE_URL` 覆盖。

## 已知行为

- **纯静态导出，线上没有运行时渲染**：`output: export` 下页面里的 `revalidate` 不生效，线上内容 = 最近一次静态发布的快照。admin 后台改完首页模块 / 营销内容 / 文章后，必须在「官网内容 → 官网设置」点「重新生成并发布官网」才生效。
- 浏览器侧请求一律走同源 `/prod-api/*`（nginx 反代并剥前缀）；`NEXT_PUBLIC_API_BASE` 只在构建期抓数据时用，不进浏览器包。
- 主题与营销内容配置化：主题包 + `sys_site_config`（site-config）驱动，admin「内容管理」里维护；本站不写死任何文案域名。

## 部署（rsync 源码 + 静态发布，无常驻进程）

```bash
# ① 本地 rsync 源码（排除 node_modules/.next/.git/.env*——服务器特有的 .env.local 不能覆盖）
rsync -az --delete --exclude node_modules --exclude .next --exclude .git --exclude '._*' --exclude '.env*' \
  -e "ssh -i <pem>" ./ root@<server>:/opt/qzt-cms/

# ② 静态导出并发布：admin「官网内容 → 官网设置」点「重新生成并发布官网」（仅超管，带互斥与状态轮询）；
#    或在服务器直跑等效脚本
ssh -i <pem> root@<server> "/opt/qzt-server/bin/rebuild_static.sh cms"
```

发布脚本（`../qzt-go-server/docs/deploy/rebuild_static.sh` 留档）会强制导出构建期 env（内网 API 地址 + 官网域名）、清 Next fetch 缓存、`npm run build` 后把 `out/` rsync 到 `/opt/qzt-cms-static/`，由 nginx 直接 serve。**没有 `pm2 restart` 这一步**——只 rsync 源码不发布，线上不会变。

> 坑：误覆盖服务器 `.env.local` 会导致构建期内联的站名 / 站点地址出错、页面取不到数据。修复：补回正确的 `.env.local` 后重新发布（`.next` 是可重建的构建缓存，删除无数据损失）。

## 许可与商业服务

版权归 **河南爱编程网络科技有限公司** 所有，基于 [MIT 协议](../LICENSE) 开源——自行部署、使用、修改完全免费。

- **基础部署包**（仅部署上线，按同款国内阿里云配置，域名备案后部署）：**499 元 / 次**
- **标准部署包**（含部署上线、数据迁移、合同模板、培训、官网个性化、固定字段与角色权限预设置）：**1499 元 / 次**
- **轻定制包**（按需定制开发）：**300 元 / 人天**（2027-03-31 前签约有效）
- **维保服务**（可选，一月一签）：**399 元 / 月**

详见[工作区 README](../README.md)「版权与商业服务」。

