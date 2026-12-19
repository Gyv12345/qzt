---
sidebar_label: CMS 部署
sidebar_position: 4
---

# CMS 官网部署（单站静态导出）

CMS 官网采用**单站静态导出**（Next.js `output: export` + `trailingSlash`，仅保留 `(main)` 路由组）：在构建期预渲染为纯静态产物（`out/`），经 rsync 发布到服务器 `/opt/qzt-cms-static/`，由 nginx 直接 serve。**服务器上没有任何常驻 Node 进程**（pm2 进程列表为空），无需 Node 进程管理或重启步骤。原跨境独立站（storefront）已于 2026-11-27 下线，不再提供多语言与跨境路由。

## 部署架构

```
Admin 后台「官网内容 → 官网设置」点「重新生成并发布官网」
   │
   ▼
POST /deploy/static  {"target": "cms"}                  （超管专用）
   │  进程内单飞互斥：同一时刻仅一个重建任务；异步执行
   ▼
服务器执行 /opt/qzt-server/bin/rebuild_static.sh cms
   │  npm install → 清 .next/cache/fetch-cache → next build（静态导出 out/）→ rsync 发布
   ▼
┌────────────────────────────────────────────────────┐
│  cms → /opt/qzt-cms-static/（主域名）               │
└────────────────────────────────────────────────────┘
   │
   ▼
nginx 直接 serve 新产物，构建完成即生效
```

## 服务信息

| 项 | 值 |
|----|----|
| 域名 | 主域名（官网） |
| 技术栈 | Next.js 静态导出（`output: export` + `trailingSlash`，构建期预渲染） |
| 源码目录 | `/opt/qzt-cms/` |
| 产物目录 | `/opt/qzt-cms-static/` |
| 进程管理 | 无（nginx 纯静态 serve，无常驻 Node 进程） |
| 日志 | `/opt/qzt-server/logs/rebuild_cms_<时间戳>.log` |

## 日常发布：一键按钮

官网为构建期快照（静态导出下页面里的 `revalidate` 不产生运行时刷新）。内容运营（文章、产品、站点配置）更新后，必须通过 **Admin 后台**发布一次才会在线上生效：

1. 进入「**官网内容 → 官网设置**」页，找到「静态站发布」卡片；
2. 点击「**重新生成并发布官网**」（仅 `cms` 一个发布目标，请求 `POST /deploy/static`，请求体 `{"target": "cms"}`）；
3. 后端触发服务器端重建脚本（异步），页面轮询 `GET /deploy/status` 展示进度与日志尾（末 30 行；返回中 `running` 为字符串，空串 = 空闲，否则为正在执行的 target）。

:::note 触发条件与权限
该入口为超管专用（Casbin 超管短路放行，`sys_api` 表不登记 `/deploy/*`，普通角色无策略不可达）；进行中重复触发会被后端进程内互斥锁拒绝并提示正在执行的 target。构建期环境变量（`NEXT_PUBLIC_API_BASE` 内网后端地址、`NEXT_PUBLIC_SITE_URL` 官网域名）由脚本强制导出，与后端进程环境无关。
:::

## 静态导出的三个关键适配

Next.js 静态导出对运行时能力有硬性限制，项目内已做适配：

| 限制 | 适配方式 |
|------|---------|
| middleware 与 API 代理 route handler 不支持导出 | 浏览器侧请求一律走同源 `/prod-api/*`（nginx 反代到后端 9000 并剥前缀），例如联系表单直接提交 `/prod-api/crm/public/contact` |
| sitemap / robots 元文件 | 显式声明 `dynamic = "force-static"`，构建期生成 |
| `generateStaticParams` 返回空数组即构建失败 | 列表页与详情页的构建参数全部依赖后端可达（构建期从 API 拉数据） |

## 手动重建（服务器侧）

需要 SSH 操作时（如脚本版本迭代、排查构建失败），可在服务器直接执行：

```bash
# 与一键按钮等效（仅 cms 一个 target）
# 执行步骤：npm install → 清 .next/cache/fetch-cache → npm run build → rsync -a --delete out/ 到 /opt/qzt-cms-static/
/opt/qzt-server/bin/rebuild_static.sh cms

# 查看最近一次构建日志
ls -t /opt/qzt-server/logs/rebuild_*.log | head -1
tail -50 /opt/qzt-server/logs/rebuild_cms_<时间戳>.log
```

单飞互斥由后端进程内内存锁实现（`internal/module/deploy/service/runner.go`），**脚本本身没有锁文件**。在服务器上手动直跑脚本时，请避开后台正在发布的时刻，避免并发写入同一目录。

## 源码更新

站点代码变更的发布流程：

```bash
# 本地 rsync 源码到服务器（排除依赖与构建产物、服务器特有 env）
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude out \
  --exclude .git --exclude '.env*' --exclude '._*' \
  -e "ssh -i <key>" ./ root@服务器IP:/opt/qzt-cms/
```

:::warning 不要覆盖服务器 `.env`
`/opt/qzt-cms/.env.local` 是服务器特有的，rsync 必须排除 `.env*`。一旦被本地文件覆盖，构建产物会内联错误的站名或站点地址，页面取不到数据；修复方式是恢复正确的 `.env.local` 后重新发布（`.next` 是可重建的构建缓存，删除无数据损失）。
:::

源码同步后进入「官网内容 → 官网设置」点「重新生成并发布官网」（或手动跑脚本）完成发布；**只同步源码不发布，线上不会变**。

## 部署后验证

```bash
# 官网首页
curl -sI https://你的域名/ | head -1        # 200

# 历史独立站子域（已下线，整域 301 跳回官网主域）
curl -sI https://storefront.你的域名/ | head -1   # 301

# 主域 API 反代（联系表单等同源直连）
curl -s https://你的域名/prod-api/system/version | head -c 200
```
