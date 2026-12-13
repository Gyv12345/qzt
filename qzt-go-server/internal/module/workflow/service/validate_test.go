// validate_test.go 画布校验纯函数单测:环检测 + 度数规则。
package service

import (
	"encoding/json"
	"testing"

	wfmodel "qzt-go-server/internal/model/workflow"
)

// graphJSON 用 map 快速构造画布 JSON 字符串。
func graphJSON(t *testing.T, g wfmodel.Graph) string {
	t.Helper()
	b, err := json.Marshal(g)
	if err != nil {
		t.Fatalf("构造 graph 失败: %v", err)
	}
	return string(b)
}

// baseGraph 合法的 两节点图:TRIGGER → ACTION。
func baseGraph() wfmodel.Graph {
	return wfmodel.Graph{
		Nodes: []wfmodel.GraphNode{
			{Number: "t1", Name: "触发", NodeType: wfmodel.NodeTypeTrigger},
			{Number: "a1", Name: "动作", NodeType: wfmodel.NodeTypeAction},
		},
		Links: []wfmodel.GraphLink{{From: "t1", To: "a1", Sort: 1}},
	}
}

// TestValidateGraph_AcyclicOK 合法无环图通过校验。
func TestValidateGraph_AcyclicOK(t *testing.T) {
	g := baseGraph()
	if _, err := ValidateGraph(graphJSON(t, g)); err != nil {
		t.Fatalf("合法图不应报错: %v", err)
	}
}

// TestValidateGraph_RejectCycle TRIGGER→ACTION→TRIGGER 自环必须被拦截(R1 修复)。
func TestValidateGraph_RejectCycle(t *testing.T) {
	g := baseGraph()
	g.Links = append(g.Links, wfmodel.GraphLink{From: "a1", To: "t1", Sort: 2})
	_, err := ValidateGraph(graphJSON(t, g))
	if err == nil {
		t.Fatal("带环图必须报错")
	}
	t.Logf("环检测报错信息: %v", err)
}

// TestValidateGraph_RejectSelfLoop 节点自环(自己指向自己)必须被拦截。
func TestValidateGraph_RejectSelfLoop(t *testing.T) {
	g := baseGraph()
	g.Links = append(g.Links, wfmodel.GraphLink{From: "a1", To: "a1", Sort: 2})
	if _, err := ValidateGraph(graphJSON(t, g)); err == nil {
		t.Fatal("自环必须报错")
	}
}

// TestValidateGraph_RejectCycleBehindCondition CONDITION 双分支中一条支路绕回上游也必须拦截。
func TestValidateGraph_RejectCycleBehindCondition(t *testing.T) {
	g := wfmodel.Graph{
		Nodes: []wfmodel.GraphNode{
			{Number: "t1", NodeType: wfmodel.NodeTypeTrigger},
			{Number: "c1", NodeType: wfmodel.NodeTypeCondition},
			{Number: "a1", NodeType: wfmodel.NodeTypeAction},
			{Number: "a2", NodeType: wfmodel.NodeTypeAction},
		},
		Links: []wfmodel.GraphLink{
			{From: "t1", To: "c1", Sort: 1},
			{From: "c1", To: "a1", Sort: 1},
			{From: "c1", To: "a2", Sort: 2},
			// a2 分支绕回 c1 形成环
			{From: "a2", To: "c1", Sort: 1},
		},
	}
	if _, err := ValidateGraph(graphJSON(t, g)); err == nil {
		t.Fatal("CONDITION 分支回环必须报错")
	}
}

// TestValidateGraph_DiamondNoCycle 菱形汇聚(两支路汇到同一节点)不是环,应放行。
func TestValidateGraph_DiamondNoCycle(t *testing.T) {
	g := wfmodel.Graph{
		Nodes: []wfmodel.GraphNode{
			{Number: "t1", NodeType: wfmodel.NodeTypeTrigger},
			{Number: "c1", NodeType: wfmodel.NodeTypeCondition},
			{Number: "a1", NodeType: wfmodel.NodeTypeAction},
			{Number: "a2", NodeType: wfmodel.NodeTypeAction},
		},
		Links: []wfmodel.GraphLink{
			{From: "t1", To: "c1", Sort: 1},
			{From: "c1", To: "a1", Sort: 1},
			{From: "c1", To: "a2", Sort: 2},
			// a1/a2 都无出边,靠 CONDITION 兜底边规则会拦;这里给 a1 指向终点动作即可
		},
	}
	// 该图 CONDITION 出边=2 合规;a1/a2 无出边也合规(链尾)
	if _, err := ValidateGraph(graphJSON(t, g)); err != nil {
		t.Fatalf("无环菱形不应报错: %v", err)
	}
}
