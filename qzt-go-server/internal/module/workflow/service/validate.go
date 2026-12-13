// validate.go 画布图校验(P27):与引擎执行语义一致,CRUD 与手动运行前调用。
package service

import (
	"encoding/json"
	"fmt"
	"sort"

	wfmodel "qzt-go-server/internal/model/workflow"
)

// ValidateGraph 解析并校验画布图。
// 规则:恰 1 个 TRIGGER;TRIGGER/ACTION 出边 ≤1;CONDITION 出边 ≥2
// (出边按 sort 升序,前 N-1 条对应 branches[i],最后一条为兜底边);
// 所有边两端节点必须存在;无环(引擎单路径遍历,有环会空转到步数上限)。
func ValidateGraph(graphJSON string) (wfmodel.Graph, error) {
	var g wfmodel.Graph
	if err := json.Unmarshal([]byte(graphJSON), &g); err != nil {
		return g, fmt.Errorf("graph JSON 解析失败: %w", err)
	}
	if len(g.Nodes) == 0 {
		return g, fmt.Errorf("画布为空")
	}
	byNumber := make(map[string]*wfmodel.GraphNode, len(g.Nodes))
	for i := range g.Nodes {
		n := &g.Nodes[i]
		if n.Number == "" || n.NodeType == "" {
			return g, fmt.Errorf("存在缺少编号或类型的节点")
		}
		if _, dup := byNumber[n.Number]; dup {
			return g, fmt.Errorf("节点编号重复: %s", n.Number)
		}
		byNumber[n.Number] = n
	}
	return g, validateGraphLinks(g, byNumber)
}

// validateGraphLinks 度数与连线完整性规则。
func validateGraphLinks(g wfmodel.Graph, byNumber map[string]*wfmodel.GraphNode) error {
	outEdges := make(map[string][]wfmodel.GraphLink)
	for _, l := range g.Links {
		if _, ok := byNumber[l.From]; !ok {
			return fmt.Errorf("连线 from 不存在: %s", l.From)
		}
		if _, ok := byNumber[l.To]; !ok {
			return fmt.Errorf("连线 to 不存在: %s", l.To)
		}
		outEdges[l.From] = append(outEdges[l.From], l)
	}
	for _, l := range outEdges {
		sort.Slice(l, func(i, j int) bool { return l[i].Sort < l[j].Sort })
	}
	for _, n := range g.Nodes {
		edges := outEdges[n.Number]
		switch n.NodeType {
		case wfmodel.NodeTypeTrigger:
			if len(g.Nodes) > 1 && len(edges) != 1 {
				return fmt.Errorf("TRIGGER 出边必须为 1(仅触发器的单节点图除外): %s", n.Number)
			}
		case wfmodel.NodeTypeAction:
			if len(edges) > 1 {
				return fmt.Errorf("ACTION 出边必须 ≤1: %s", n.Number)
			}
		case wfmodel.NodeTypeCondition:
			if len(edges) < 2 {
				return fmt.Errorf("CONDITION 至少 2 条出边(含兜底边): %s", n.Number)
			}
		}
	}
	return validateGraphAcyclic(g, outEdges)
}

// validateGraphAcyclic 环检测(TRIGGER/ACTION 出边 ≤1 + CONDITION 多分支下,
// 引擎走的是"选一条边继续"的单路径,但图中任意环都会让某条路径空转)。
// DFS 三色标记:0 未访问 / 1 在栈(灰) / 2 已完成,回边即环。
func validateGraphAcyclic(g wfmodel.Graph, outEdges map[string][]wfmodel.GraphLink) error {
	const (
		white = 0
		gray  = 1
		black = 2
	)
	state := make(map[string]int, len(g.Nodes))
	var dfs func(from string) error
	dfs = func(from string) error {
		state[from] = gray
		for _, l := range outEdges[from] {
			switch state[l.To] {
			case gray:
				return fmt.Errorf("图中存在环(回边 %s → %s),引擎会无限循环执行", from, l.To)
			case white:
				if err := dfs(l.To); err != nil {
					return err
				}
			}
		}
		state[from] = black
		return nil
	}
	for _, n := range g.Nodes {
		if state[n.Number] == white {
			if err := dfs(n.Number); err != nil {
				return err
			}
		}
	}
	return nil
}
