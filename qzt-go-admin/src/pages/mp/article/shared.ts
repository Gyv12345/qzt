import type { MpArticle } from '../../../types/mp'

/** 文章状态 → Tag 展示映射(文章列表与编辑器共用,避免两处文案漂移) */
export const MP_ARTICLE_STATUS_META: Record<MpArticle['status'], { color: string; text: string }> = {
  draft: { color: 'default', text: '草稿' },
  pushed: { color: 'green', text: '已推草稿箱' },
  failed: { color: 'red', text: '推送失败' },
  published: { color: 'blue', text: '已发布' },
}
