// Package callout 云外呼回拨供应商抽象层。
//
// 回拨模式:系统经线路商同时呼叫销售手机与客户手机,双方接起后通话,
// 话单/录音由线路商 HTTP 回调推送(POST /scrm/public/callout/callback)。
// 定位是「销售发起的客服回拨」,非营销外呼(后者 2026-09 因电话营销监管下线)。
//
// 供应商经 sys_config 键 scrm.callout.provider 切换(mock/aliyun),默认 mock:
//   - mock:骨架验证,由 mock-finish 接口模拟通话完成;
//   - aliyun:阿里云语音服务双呼,AK 走 .env(ALIYUN_VMS_AK/SK),线路资质开通后即用。
package callout

import "context"

// Provider 外呼线路供应商。
type Provider interface {
	// Name 供应商标识(mock/aliyun)。
	Name() string
	// Dial 发起双呼:线路商先呼 salesPhone,接起后再呼 customerPhone。
	// 返回供应商侧通话 ID(回调对账用)。
	Dial(ctx context.Context, salesPhone, customerPhone string) (callID string, err error)
	// Configured 是否已配置凭证。
	Configured() bool
}

// ErrNotConfigured 供应商凭证未配置。
type notConfiguredError struct{ name string }

func (e *notConfiguredError) Error() string {
	return "外呼供应商 " + e.name + " 未配置凭证"
}

// NotConfigured 构造未配置错误。
func NotConfigured(name string) error { return &notConfiguredError{name: name} }
