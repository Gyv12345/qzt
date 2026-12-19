#!/bin/bash
# ============================================================
# rebuild_static.sh —— 静态站一键重建脚本(仓库留档模板)
#
# 用途: 由后端 POST /deploy/static 以 `/bin/bash rebuild_static.sh <target>` 调用,
#       在服务器上完成 Next.js 静态导出构建并 rsync 发布到静态托管目录。
# 用法: ./rebuild_static.sh cms      (只此一个 target;跨境独立站 storefront 已于 2026-11-27 退役)
# 部署: 拷贝到服务器 /opt/qzt-server/bin/rebuild_static.sh 并 chmod +x;
#       服务器需预装 node/npm/npx/rsync;next.config 需开启 output: 'export'。
# 输出: stdout/stderr 全量落 /opt/qzt-server/logs/rebuild_<target>_<ts>.log
#       (由调用方重定向);本脚本每步 echo 时间戳,失败非零退出,末尾 echo DONE。
# ============================================================
set -euo pipefail

# target 白名单映射(其余值直接失败,绝不透传到下游命令)
case "${1:-}" in
  cms)
    SRC_DIR="/opt/qzt-cms"; DST_DIR="/opt/qzt-cms-static"
    # 构建期 env(API 内网直连;站点域名供 sitemap/canonical/llms 烘焙,缺失则 localhost 进产物)
    # 官网单站(独立站 storefront 2026-11-27 整体删除,(cross) 跨境主题与 STOREFRONT_SITE_URL 一并移除)
    export NEXT_PUBLIC_API_BASE="http://127.0.0.1:9000"
    export NEXT_PUBLIC_SITE_URL="https://devlovecode.com"
    ;;
  *) echo "[error] usage: $0 <cms>, got '${1:-}'"; exit 2 ;;
esac

step() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

step "=== rebuild ${1} start (src=${SRC_DIR} dst=${DST_DIR}) ==="

if [ ! -f "${SRC_DIR}/package.json" ]; then
  step "[error] ${SRC_DIR}/package.json not found"
  exit 1
fi

cd "${SRC_DIR}"
step "npm install ..."
npm install --no-audit --no-fund

# 清掉 Next fetch 缓存(仅 .next/cache/fetch-cache, 保留 webpack 缓存与 next/font 字体缓存):
# CMS 内容(DB/cms_page 等)变更后构建时, 旧 fetch 缓存会让 getPage 命中上次构建的旧响应,
# 新内容烤不进静态页(2026-11-18 /p/demo 加管理员账号时实测复现)。内容变更后必须发布新数据。
if [ -d "${SRC_DIR}/.next/cache/fetch-cache" ]; then
  step "rm fetch-cache (stale getPage data trap) ..."
  rm -rf "${SRC_DIR}/.next/cache/fetch-cache"
fi

step "npm run build (output:export -> out/) ..."
# 走 package.json 的 build 脚本(next build;next.config 已开 output: 'export' + trailingSlash)
npm run build

if [ ! -d out ]; then
  step "[error] build output dir out/ missing (check next.config output: 'export')"
  exit 1
fi

step "rsync publish -> ${DST_DIR} ..."
rsync -a --delete "${SRC_DIR}/out/" "${DST_DIR}/"

step "=== DONE ${1} ==="
