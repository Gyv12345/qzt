import request from '../utils/request'
import type { PageParams } from '../types'
import type { KbCategory, KbDocument, KbVersion } from '../types/kb'

interface PageResult<T> { list: T[]; total: number }

// ── 分类 ──

export const listCategories = () =>
  request.get<unknown, { list: KbCategory[] }>('/kb/categories')

export const createCategory = (data: { parent_id?: number; name: string; sort?: number }) =>
  request.post('/kb/categories', data)

export const updateCategory = (id: number, data: { parent_id?: number; name: string; sort?: number }) =>
  request.put(`/kb/categories/${id}`, data)

export const deleteCategory = (id: number) =>
  request.delete(`/kb/categories/${id}`)

// ── 文档 ──

export interface DocQuery extends PageParams {
  category_id?: number
  keyword?: string
  status?: string
}

export const listDocuments = (params?: DocQuery) =>
  request.get<unknown, PageResult<KbDocument>>('/kb/documents', { params })

export const getDocument = (id: number) =>
  request.get<unknown, KbDocument>(`/kb/documents/${id}`)

export const createDocument = (data: { category_id?: number; title: string; content?: string; status?: string }) =>
  request.post<unknown, KbDocument>('/kb/documents', data)

export const updateDocument = (id: number, data: { category_id?: number; title?: string; content?: string; status?: string }) =>
  request.put(`/kb/documents/${id}`, data)

export const deleteDocument = (id: number) =>
  request.delete(`/kb/documents/${id}`)

/** 上传文件创建文档（multipart；服务端异步解析，返回后需轮询详情 ingest_status 直至 done/failed） */
export const uploadKbDocument = (file: File, opts?: { title?: string; category_id?: number }) => {
  const form = new FormData()
  form.append('file', file)
  if (opts?.title) form.append('title', opts.title)
  if (opts?.category_id) form.append('category_id', String(opts.category_id))
  // 大文件（上限 50MB）上传耗时长，走比全局 15s 更长的超时
  return request.post<unknown, KbDocument>('/kb/documents/upload', form, { timeout: 120000 })
}

/** 强制重建文档向量切片（P17 RAG） */
export const reindexDocument = (id: number) =>
  request.post<unknown, { chunks: number }>(`/kb/documents/${id}/reindex`)

// ── 版本 ──

export const listVersions = (docId: number, params?: PageParams) =>
  request.get<unknown, PageResult<KbVersion>>(`/kb/documents/${docId}/versions`, { params })

export const restoreVersion = (docId: number, versionId: number) =>
  request.put(`/kb/documents/${docId}/versions/${versionId}/restore`)

// ── 协同编辑（安全审计 X-03：一次性票据替代 WS URL 里的长期 token） ──

export const getCollabTicket = (id: number) =>
  request.post<unknown, { ticket: string }>(`/kb/documents/${id}/collab-ticket`)
