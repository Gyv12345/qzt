package service

import (
	"testing"

	crmmodel "qzt-go-server/internal/model/crm"
)

// contract_item_test.go 产品明细金额纯函数单测:
// 成交小计 / 明细合计 / 明细变更后合同金额的联动判定(不触 DB)。

// TestItemAmount 成交小计 = 数量 × 单价 × 折扣;折扣非法(≤0 或 >1)按 1 计。
func TestItemAmount(t *testing.T) {
	cases := []struct {
		name                 string
		qty, price, discount string
		want                 string
	}{
		{"不打折", "3", "100", "1", "300"},
		{"85折", "3", "100", "0.85", "255"},
		{"折扣为0按1计", "2", "50", "0", "100"},
		{"折扣大于1按1计", "2", "50", "1.2", "100"},
		{"高精度不截断(截断发生在落库)", "3", "33.33", "0.85", "84.9915"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got := itemAmount(mustDecimal(t, c.qty), mustDecimal(t, c.price), mustDecimal(t, c.discount))
			if got.String() != c.want {
				t.Fatalf("itemAmount(%s,%s,%s) = %s, want %s", c.qty, c.price, c.discount, got.String(), c.want)
			}
		})
	}
}

// TestSumItemAmounts 明细合计按库内小计相加并保留 2 位;空明细为 0。
func TestSumItemAmounts(t *testing.T) {
	items := []crmmodel.CrmContractItem{
		{Amount: mustDecimal(t, "84.9915")},
		{Amount: mustDecimal(t, "10.10")},
		{Amount: mustDecimal(t, "0")},
	}
	if got := sumItemAmounts(items); got.StringFixed(2) != "95.09" {
		t.Fatalf("sumItemAmounts = %s, want 95.09", got.String())
	}
	if got := sumItemAmounts(nil); !got.IsZero() {
		t.Fatalf("空明细合计应为 0, got %s", got.String())
	}
}

// TestLinkedContractTotal 联动判定:有明细且合计为正才回写;删光/合计为0/与原值相同均保留原值不回写。
func TestLinkedContractTotal(t *testing.T) {
	withAmounts := func(amounts ...string) []crmmodel.CrmContractItem {
		items := make([]crmmodel.CrmContractItem, 0, len(amounts))
		for _, a := range amounts {
			items = append(items, crmmodel.CrmContractItem{Amount: mustDecimal(t, a)})
		}
		return items
	}

	cases := []struct {
		name       string
		current    string
		items      []crmmodel.CrmContractItem
		wantTotal  string
		wantChange bool
	}{
		{"明细删光保留原金额", "800", nil, "800", false},
		{"合计为0保留原金额", "800", withAmounts("0", "0"), "800", false},
		{"合计与原金额相同不回写", "300", withAmounts("100", "200"), "300", false},
		{"新增明细后合计变化", "300", withAmounts("100", "200", "50.5"), "350.50", true},
		{"删除明细后合计变化", "300", withAmounts("200"), "200", true},
		{"原手填金额被明细合计覆盖", "1000", withAmounts("100"), "100", true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			total, changed := linkedContractTotal(mustDecimal(t, c.current), c.items)
			if total.StringFixed(2) != mustDecimal(t, c.wantTotal).StringFixed(2) || changed != c.wantChange {
				t.Fatalf("linkedContractTotal(%s) = (%s, %v), want (%s, %v)",
					c.current, total.StringFixed(2), changed, c.wantTotal, c.wantChange)
			}
		})
	}
}
