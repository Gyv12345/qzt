import { defaultUrlTransform, type UrlTransform } from "react-markdown";
import { SITE } from "@/lib/site";

// markdown-url.ts 资源引用与 URL 白名单(P-S3)。
//
// react-markdown v10 默认 urlTransform 白名单只放行 http/https/mailto/irc，
// tel:/sms: 会被剥成空 href（/p/demo 电话链接 href="" 根因）。
// 这里放行 tel:/sms:；res:// 存储标识解析为应用稳定入口；其余沿用默认白名单。

export const allowTelUrlTransform: UrlTransform = (url) =>
  url.startsWith("tel:") || url.startsWith("sms:") ? url : defaultUrlTransform(url);

// ── 资源标识解析(与后端 internal/pkg/storage/public_url.go 同语义,双端同步) ──

export const RES_SCHEME = "res://";

const KEY_RE = /^[0-9A-Za-z][0-9A-Za-z/_\-.]{0,499}$/;

function isValidObjectKey(key: string): boolean {
  if (!KEY_RE.test(key)) return false;
  return key.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
}

function pubEntry(key: string): string {
  return `/prod-api/api/file/pub?k=${encodeURIComponent(key)}`;
}

/** 正文引用(相对入口,浏览器同域解析): res://key → /prod-api/api/file/pub?k=… */
export function resolveResourceUrl(ref: string): string {
  const r = (ref ?? "").trim();
  if (!r.startsWith(RES_SCHEME)) return r;
  const key = r.slice(RES_SCHEME.length);
  return isValidObjectKey(key) ? pubEntry(key) : r;
}

/** Markdown 纯文本出口(md 镜像/llms,AI 引擎与站外读者需要绝对地址):
 *  res://key → {SITE.url}/prod-api/api/file/pub?k=…,其余原样。 */
export function resolveResourceUrlsAbsolute(md: string): string {
  return (md ?? "").replace(/res:\/\/([0-9A-Za-z][0-9A-Za-z/_.-]*)/g, (m, key: string) =>
    isValidObjectKey(key) ? `${SITE.url}${pubEntry(key)}` : m,
  );
}

/** react-markdown urlTransform: 先解析 res:// 标识(解析结果为安全形态直接放行),
 *  再放行 tel:/sms:,其余走默认白名单。
 *  注意:UrlTransform 签名按安装版本可能是 (url[, key, node]),实现只声明 url
 *  即可(参数逆变),但**不要在内部把 UrlTransform 类型的函数按 1 参调用**。 */
export const resourceAwareUrlTransform: UrlTransform = (url) => {
  if (url.startsWith(RES_SCHEME)) {
    const resolved = resolveResourceUrl(url);
    return resolved === url ? "" : resolved; // 非法标识剥成空串(与默认白名单语义一致)
  }
  if (url.startsWith("tel:") || url.startsWith("sms:")) return url;
  return defaultUrlTransform(url);
};
