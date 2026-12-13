package callout

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
)

// mock.go 骨架验证用供应商:立即返回模拟 callID,
// 通话完成由管理端 mock-finish 接口模拟(真实供应商走话单回调)。

// MockProvider 模拟供应商,恒可用。
type MockProvider struct{}

// NewMockProvider 创建模拟供应商。
func NewMockProvider() *MockProvider { return &MockProvider{} }

func (p *MockProvider) Name() string { return "mock" }

func (p *MockProvider) Configured() bool { return true }

// Dial 返回模拟 callID(mock-<random>)。
func (p *MockProvider) Dial(_ context.Context, salesPhone, customerPhone string) (string, error) {
	if salesPhone == "" || customerPhone == "" {
		return "", fmt.Errorf("mock 双呼需要双方手机号")
	}
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return "mock-" + hex.EncodeToString(b), nil
}
