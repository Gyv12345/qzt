/**
 * 资源引用解析(P-S3:库里存标识,出口解析为可访问地址)。
 * 与后端 internal/pkg/storage/public_url.go 同语义,改动必须双端同步。
 * 本端消费 HTML(sanitizeHtml 前替换)与 Markdown,解析为相对入口
 * /prod-api/api/file/pub?k=…(nginx 反代到后端,后端 302 到直链/源站)。
 */
export const RES_SCHEME = 'res://'

const KEY_RE = /^[0-9A-Za-z][0-9A-Za-z/_\-.]{0,499}$/

export function isValidObjectKey(key: string): boolean {
  if (!KEY_RE.test(key)) return false
  return key.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..')
}

function pubEntry(key: string): string {
  return `/prod-api/api/file/pub?k=${encodeURIComponent(key)}`
}

/** 单值字段/正文引用: res://key 或裸 objectKey(含 / 段) → 相对入口;其余原样。 */
export function resolveResourceRef(ref?: string | null): string {
  const r = (ref ?? '').trim()
  if (!r) return ''
  if (r.startsWith(RES_SCHEME)) {
    const key = r.slice(RES_SCHEME.length)
    return isValidObjectKey(key) ? pubEntry(key) : r
  }
  if (
    !/^https?:\/\//i.test(r) &&
    !r.startsWith('/') &&
    !r.startsWith('data:') &&
    r.includes('/') &&
    isValidObjectKey(r)
  ) {
    return pubEntry(r)
  }
  return r
}

/** HTML/Markdown 纯文本中的存储标识替换(res://key → 相对入口),其余原样。
 *  注意:必须在 DOMPurify.sanitize 之前调用(res:// 会被消毒白名单剥掉)。 */
export function resolveResourceRefsInText(text: string): string {
  return (text ?? '').replace(/res:\/\/([0-9A-Za-z][0-9A-Za-z/_.-]*)/g, (m, key: string) =>
    isValidObjectKey(key) ? pubEntry(key) : m,
  )
}
