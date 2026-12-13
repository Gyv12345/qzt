package kb

import (
	"qzt-go-server/internal/model/base"
)

// KbDocument 知识库文档。
type KbDocument struct {
	ID           uint   `json:"id" gorm:"primaryKey"`
	// 分类ID
	CategoryID   uint   `json:"category_id" gorm:"default:0;index;comment:分类ID"`
	// 标题
	Title        string `json:"title" gorm:"size:200;not null;comment:标题"`
	// 内容(HTML快照)
	Content      string `json:"content" gorm:"type:longtext;comment:内容(HTML快照)"`
	// 状态(draft/published)
	Status       string `json:"status" gorm:"size:20;default:draft;index;comment:状态(draft/published)"`
	// 解析状态:done=手动录入/上传解析成功;processing=文件解析中;failed=解析失败(content 存失败说明)
	IngestStatus string `json:"ingest_status" gorm:"size:20;not null;default:done;comment:解析状态(done/processing/failed)"`
	// 来源文件名(上传追溯;手动录入为空)
	SourceFile string `json:"source_file" gorm:"size:255;not null;default:'';comment:来源文件名"`
	// 创建人ID
	CreatorID    uint   `json:"creator_id" gorm:"comment:创建人ID"`
	// 最后编辑人ID
	LastEditorID *uint  `json:"last_editor_id" gorm:"comment:最后编辑人ID"`
	// 浏览次数
	ViewCount    int    `json:"view_count" gorm:"default:0;comment:浏览次数"`
	// 切片数（P17 RAG，不落库，列表服务层填充）
	ChunkCount   int    `json:"chunk_count" gorm:"-"`
	base.BaseModel
}

func (KbDocument) TableName() string { return "kb_document" }
