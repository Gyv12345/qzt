package wxmp

import (
	"context"
	"fmt"
	"time"
)

// published.go 公众号已群发图文同步（material/batchget_material, type=news）。
// 个人订阅号无 freepublish 权限（实测 48001），已群发图文统一沉淀在永久素材库——
// 用素材接口拉取历史文章的标题/摘要/作者/公开链接/封面/群发时间。

// PublishedArticle 一条已群发图文（单图文 news_item[0]）。
type PublishedArticle struct {
	MediaID   string // 所在图文的永久素材 media_id（防重同步键）
	Title     string
	Digest    string
	Author    string
	URL       string    // 公众号文章公开链接
	ThumbURL  string    // 封面图
	PublishAt time.Time // 群发/素材更新时间
}

type batchgetMaterialRequest struct {
	Type   string `json:"type"`
	Offset int    `json:"offset"`
	Count  int    `json:"count"`
}

type batchgetMaterialItem struct {
	MediaID  string `json:"media_id"`
	UpdateAt int64  `json:"update_time"`
	Content  struct {
		NewsItem []struct {
			Title    string `json:"title"`
			Digest   string `json:"digest"`
			Author   string `json:"author"`
			URL      string `json:"url"`
			ThumbURL string `json:"thumb_url"`
		} `json:"news_item"`
	} `json:"content"`
}

type batchgetMaterialResponse struct {
	ErrCode    int                    `json:"errcode"`
	ErrMsg     string                 `json:"errmsg"`
	TotalCount int                    `json:"total_count"`
	ItemCount  int                    `json:"item_count"`
	Item       []batchgetMaterialItem `json:"item"`
}

// ListPublishedNews 拉取一页已群发图文（每页最多 20，返回 total 供分页终止）。
// 取每篇图文的第一条 news_item（行简产线均为单图文）。
func (c *Client) ListPublishedNews(ctx context.Context, offset, count int) ([]PublishedArticle, int, error) {
	token, err := c.GetAccessToken(ctx)
	if err != nil {
		return nil, 0, err
	}
	var resp batchgetMaterialResponse
	if err := c.httpPostJSON(ctx, withToken(apiBase+"/cgi-bin/material/batchget_material", token),
		batchgetMaterialRequest{Type: "news", Offset: offset, Count: count}, &resp); err != nil {
		return nil, 0, fmt.Errorf("拉取公众号已群发图文失败: %w", err)
	}
	if resp.ErrCode != 0 {
		return nil, 0, translateWxErr("拉取公众号已群发图文", resp.ErrCode, resp.ErrMsg)
	}
	out := make([]PublishedArticle, 0, len(resp.Item))
	for _, it := range resp.Item {
		if len(it.Content.NewsItem) == 0 {
			continue
		}
		n := it.Content.NewsItem[0]
		out = append(out, PublishedArticle{
			MediaID:   it.MediaID,
			Title:     n.Title,
			Digest:    n.Digest,
			Author:    n.Author,
			URL:       n.URL,
			ThumbURL:  n.ThumbURL,
			PublishAt: time.Unix(it.UpdateAt, 0),
		})
	}
	return out, resp.TotalCount, nil
}
