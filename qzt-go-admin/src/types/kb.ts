/** 知识库分类 */
export interface KbCategory {
  id: number
  parent_id: number
  name: string
  sort: number
  status: number
  creator_id: number
  created_at: string
  children?: KbCategory[]
}

/** 知识库文档 */
export interface KbDocument {
  id: number
  category_id: number
  title: string
  content: string
  status: string
  creator_id: number
  last_editor_id: number | null
  view_count: number
  /** RAG 切片数（未向量化为 0） */
  chunk_count: number
  /** 解析状态：done=手动录入或解析成功 / processing=文件解析中 / failed=解析失败（content 含原因） */
  ingest_status?: 'done' | 'processing' | 'failed'
  /** 来源文件名（手动录入为空串） */
  source_file?: string
  created_at: string
  updated_at: string
}

/** 文档版本 */
export interface KbVersion {
  id: number
  document_id: number
  content: string
  editor_id: number
  version_note: string
  version_number: number
  created_at: string
}
