/**
 * 资源引用解析(P-S3:库里存标识,出口解析为可访问地址)。
 * 与后端 internal/pkg/storage/public_url.go 同语义,改动必须双端同步。
 *
 * 存储形态:
 *   - res://<objectKey>  正文内嵌资源标识(MarkdownEditor 插图新写入);
 *   - <objectKey>        单值字段存的裸 key(形如 2026/12/02/x.png,含 / 段);
 *   - 完整 URL / 相对路径 存量数据,原样放行。
 *
 * 解析目标:相对入口 /prod-api/api/file/pub?k=<key> —— 各前端域(admin/官网/
 * mall/mobile)的 nginx 都把 /prod-api 反代到后端,无需知道资源域名;
 * 后端再按当前配置 302 到 CDN 直链或源站(P-S2)。
 */
export const RES_SCHEME = 'res://'

const KEY_RE = /^[0-9A-Za-z][0-9A-Za-z/_\-.]{0,499}$/

/** objectKey 形态校验(与后端 ValidObjectKey 同规则)。 */
export function isValidObjectKey(key: string): boolean {
  if (!KEY_RE.test(key)) return false
  return key.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..')
}

/** 应用稳定入口地址(相对,任意前端域下自动命中自家后端)。 */
function publicEntryURL(key: string): string {
  return `/prod-api/api/file/pub?k=${encodeURIComponent(key)}`
}

/** 是否为「裸 objectKey」形态:非 http(s)/data:/站内相对路径,且含目录段。 */
function looksLikeBareKey(ref: string): boolean {
  return !/^https?:\/\//i.test(ref) && !ref.startsWith('/') && !ref.startsWith('data:') && ref.includes('/')
}

/**
 * 资源引用解析:
 *   1. res://<key>          → 应用稳定入口;
 *   2. 裸 objectKey(含 / 段) → 应用稳定入口;
 *   3. 其余原样返回(存量完整 URL、相对路径、空串)。
 */
export function resolveResourceRef(ref?: string | null): string {
  const r = (ref ?? '').trim()
  if (!r) return ''
  if (r.startsWith(RES_SCHEME)) {
    const key = r.slice(RES_SCHEME.length)
    if (isValidObjectKey(key)) return publicEntryURL(key)
    return r // 非法 key 原样放行,不吞内容
  }
  if (looksLikeBareKey(r) && isValidObjectKey(r)) return publicEntryURL(r)
  return r
}

/** 站内相对入口(供需要绝对地址的场景手动拼接 SITE_URL 前缀)。 */
export function isRelativePubEntry(url: string): boolean {
  return url.startsWith('/prod-api/api/file/pub?k=')
}

/**
 * react-markdown v10 的 urlTransform:
 * 先解析 res:// 标识(解析结果为安全形态直接放行),其余走默认白名单
 * (剥 javascript: 等危险协议,与 v10 默认行为一致)。
 */
export function resourceUrlTransform(url: string): string {
  if (url.startsWith(RES_SCHEME)) {
    const resolved = resolveResourceRef(url)
    return resolved === url ? '' : resolved // 非法标识剥成空串(与默认白名单语义一致)
  }
  return defaultUrlTransformSafe(url)
}

function defaultUrlTransformSafe(url: string): string {
  // 与 react-markdown v10 defaultUrlTransform 同口径的精简白名单:
  // http/https/mailto/tel/sms 放行,其余剥空。
  if (/^(https?:|mailto:|tel:|sms:)/i.test(url) || url.startsWith('/') || url.startsWith('#')) {
    return url
  }
  return ''
}
