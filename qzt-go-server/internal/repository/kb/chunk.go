package kb

import (
	"context"
	"sync/atomic"

	kbmodel "qzt-go-server/internal/model/kb"
	"qzt-go-server/internal/repository"
)

// ChunkRepo 知识库文档切片 repository。切片是派生数据（reindex 硬删重建），
// 全部走硬删除，不经过软删除。
type ChunkRepo struct {
	repository.BaseRepo[kbmodel.KbChunk]
}

func NewChunkRepo() *ChunkRepo { return &ChunkRepo{} }

// chunkDataVersion 切片数据版本号:任何写入/删除后递增,检索侧的内存向量缓存据此失效。
var chunkDataVersion atomic.Uint64

// ChunkDataVersion 当前切片数据版本(向量缓存的失效判据)。
func ChunkDataVersion() uint64 { return chunkDataVersion.Load() }

// DeleteByDoc 硬删某文档的全部切片（reindex / 文档删除时调用）。
func (r *ChunkRepo) DeleteByDoc(ctx context.Context, docID uint) error {
	if err := repository.DBFrom(ctx).Unscoped().
		Where("document_id = ?", docID).
		Delete(&kbmodel.KbChunk{}).Error; err != nil {
		return err
	}
	chunkDataVersion.Add(1)
	return nil
}

// ReplaceDocChunks 事务内替换某文档切片：硬删旧 + 批量插入新。
func (r *ChunkRepo) ReplaceDocChunks(ctx context.Context, docID uint, chunks []kbmodel.KbChunk) error {
	err := repository.Transaction(ctx, func(tx context.Context) error {
		if err := r.DeleteByDoc(tx, docID); err != nil {
			return err
		}
		if len(chunks) == 0 {
			return nil
		}
		return repository.DBFrom(tx).Create(&chunks).Error
	})
	if err != nil {
		return err
	}
	chunkDataVersion.Add(1)
	return nil
}

// ListByDoc 按文档取切片（含 failed，供详情展示切片数/失败状态）。
func (r *ChunkRepo) ListByDoc(ctx context.Context, docID uint) ([]kbmodel.KbChunk, error) {
	var list []kbmodel.KbChunk
	err := repository.DBFrom(ctx).
		Where("document_id = ?", docID).
		Order("seq ASC").Find(&list).Error
	return list, err
}

// ListReadyMeta 取全部已向量化切片的检索元数据(不含正文,正文命中后再按 id 取)。
// 剔除 embedding 为空/NULL 与 status != ready，防脏数据混入检索。
func (r *ChunkRepo) ListReadyMeta(ctx context.Context) ([]kbmodel.KbChunk, error) {
	var list []kbmodel.KbChunk
	err := repository.DBFrom(ctx).
		Select("id", "document_id", "seq", "embedding").
		Where("status = ? AND embedding IS NOT NULL AND embedding != ''", "ready").
		Find(&list).Error
	return list, err
}

// ContentByIDs 按切片 id 批量取正文(检索 top-K 命中后才取,避免全量表读取)。
func (r *ChunkRepo) ContentByIDs(ctx context.Context, ids []uint) (map[uint]string, error) {
	out := make(map[uint]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	var rows []kbmodel.KbChunk
	if err := repository.DBFrom(ctx).Select("id", "content").Where("id IN ?", ids).Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.ID] = row.Content
	}
	return out, nil
}

// CountByDoc 文档切片数（admin 列表展示）。
func (r *ChunkRepo) CountByDoc(ctx context.Context, docID uint) (int64, error) {
	var n int64
	err := repository.DBFrom(ctx).Model(&kbmodel.KbChunk{}).
		Where("document_id = ?", docID).Count(&n).Error
	return n, err
}

// CountByDocs 批量统计多文档切片数（admin 列表一次填充，单条 GROUP BY）。
func (r *ChunkRepo) CountByDocs(ctx context.Context, docIDs []uint) (map[uint]int64, error) {
	out := make(map[uint]int64, len(docIDs))
	if len(docIDs) == 0 {
		return out, nil
	}
	var rows []struct {
		DocumentID uint   `gorm:"column:document_id"`
		Status     string `gorm:"column:status"`
		N          int64  `gorm:"column:n"`
	}
	err := repository.DBFrom(ctx).Model(&kbmodel.KbChunk{}).
		Select("document_id, status, COUNT(*) AS n").
		Where("document_id IN ?", docIDs).
		Group("document_id, status").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		out[r.DocumentID] += r.N
	}
	return out, nil
}

// ListSimple（DocumentRepo 扩展，P17）全量文档 id+标题（检索命中标题映射用，kb 文档量小直接取）。
func (r *DocumentRepo) ListSimple(ctx context.Context) ([]kbmodel.KbDocument, error) {
	var list []kbmodel.KbDocument
	err := repository.DBFrom(ctx).Select("id", "title").Find(&list).Error
	return list, err
}
