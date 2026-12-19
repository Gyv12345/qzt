package service

// analyze.go 画像分析:每轮回复后异步让模型从最近对话提取固定 JSON 字段。
// 模型只提取已有信息,缺的字段留空不猜测;失败返回旧画像(不阻断主链)。自 leadbot 迁入。

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/pkg/llm"
)

// analyzeProfile 画像提取。返回合并后的画像。
func analyzeProfile(ctx context.Context, v *aibotmodel.Visitor, msgs []aibotmodel.Message) (aibotmodel.Profile, error) {
	old := parseProfileJSON(v.ProfileJSON)

	var sb strings.Builder
	for _, m := range msgs {
		who := "用户"
		if m.Role == "assistant" {
			who = "助手"
		}
		sb.WriteString(who + ": " + truncateRunes(m.Content, 300) + "\n")
	}
	oldJSON, _ := json.Marshal(old)

	prompt := fmt.Sprintf(`请从下面的对话中提取用户画像。规则:
1. 只提取用户明确说过或明显能判断的信息;没有的信息一律留空字符串,禁止猜测、禁止编造。
2. 已有画像字段保留原值,除非对话中有更新。
3. red_flag 只在这些情况填内容:用户只想白嫖免费方案且无购买服务意愿、要求先免费做 demo、明示自己是同行/竞品调研;否则留空。
4. need_type 只能是这些值之一:自用选型 / 定制开发 / 学习了解 / 同行 / 闲聊;无法判断留空。
5. topic 概括用户在咨询什么主题,不超过 8 个字,如「华为云部署OA」「代理记账CRM」「发票OCR定制」;无法概括留空。
6. 只输出 JSON,不要任何解释。

已有画像: %s

对话:
%s

输出格式: {"role":"","industry":"","scale":"","need_type":"","need_desc":"","budget":"","timeline":"","red_flag":"","topic":""}`, string(oldJSON), sb.String())

	resp, err := llm.Chat(ctx, llm.ChatRequest{
		Messages: []llm.Message{
			{Role: "system", Content: "你是信息提取器。只输出 JSON。"},
			{Role: "user", Content: prompt},
		},
		MaxTokens: 300,
		Feature:   "aibot.analyze",
	})
	if err != nil {
		return old, fmt.Errorf("analyze: llm: %w", err)
	}
	np, err := parseModelProfileJSON(resp.Content)
	if err != nil {
		return old, fmt.Errorf("analyze: parse: %w", err)
	}
	return mergeProfile(old, np), nil
}

// parseModelProfileJSON 从模型输出提取 JSON(容忍围栏与前后杂文)。
func parseModelProfileJSON(s string) (aibotmodel.Profile, error) {
	s = strings.TrimSpace(s)
	if i := strings.Index(s, "{"); i >= 0 {
		if j := strings.LastIndex(s, "}"); j > i {
			s = s[i : j+1]
		}
	}
	var p aibotmodel.Profile
	if err := json.Unmarshal([]byte(s), &p); err != nil {
		return p, err
	}
	return p, nil
}

// mergeProfile 合并画像:新值非空才覆盖旧值(防模型把旧字段洗成空)。
func mergeProfile(old, next aibotmodel.Profile) aibotmodel.Profile {
	if next.Role != "" {
		old.Role = next.Role
	}
	if next.Industry != "" {
		old.Industry = next.Industry
	}
	if next.Scale != "" {
		old.Scale = next.Scale
	}
	if next.NeedType != "" {
		old.NeedType = next.NeedType
	}
	if next.NeedDesc != "" {
		old.NeedDesc = next.NeedDesc
	}
	if next.Budget != "" {
		old.Budget = next.Budget
	}
	if next.Timeline != "" {
		old.Timeline = next.Timeline
	}
	if next.RedFlag != "" {
		old.RedFlag = next.RedFlag
	}
	if next.Topic != "" {
		old.Topic = next.Topic
	}
	return old
}
