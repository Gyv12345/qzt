package callout

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
	"time"
)

// aliyun.go 阿里云语音服务双呼(dyvmsapi)自研客户端,无 SDK 依赖(RPC 签名手写,
// 参照 internal/pkg/paypal/stripe 自研模式)。
//
// ⚠ 线路资质开通后注意事项:
//  1. 双呼 API 名与参数以控制台实测为准(阿里云历史上 DialBack/ClickToDial 均有过,
//     线路商资质形态也可能决定改用聚合商)——届时只需调整本文件的 dialRequest/dial();
//  2. 话单回调(通话结果+录音 URL)由控制台配置回调地址 /scrm/public/callout/callback,
//     解析逻辑在 scrm 模块的 callback service,本文件只管发起;
//  3. AK/SK 走 .env: ALIYUN_VMS_AK / ALIYUN_VMS_SK / ALIYUN_VMS_SHOW_NUMBER(外显号码)。

const (
	vmsEndpoint   = "https://dyvmsapi.aliyuncs.com"
	vmsAPIVersion = "2017-05-25"
	httpTimeout   = 15 * time.Second
)

// AliyunProvider 阿里云语音服务供应商。
type AliyunProvider struct {
	accessKeyID     string
	accessKeySecret string
	showNumber      string // 外显号码(资质审核通过后分配)
	hc              *http.Client
}

// NewAliyunProvider 从环境变量构造(.env 注入)。
func NewAliyunProvider() *AliyunProvider {
	return &AliyunProvider{
		accessKeyID:     os.Getenv("ALIYUN_VMS_AK"),
		accessKeySecret: os.Getenv("ALIYUN_VMS_SK"),
		showNumber:      os.Getenv("ALIYUN_VMS_SHOW_NUMBER"),
		hc:              &http.Client{Timeout: httpTimeout},
	}
}

func (p *AliyunProvider) Name() string       { return "aliyun" }
func (p *AliyunProvider) Configured() bool   { return p.accessKeyID != "" && p.accessKeySecret != "" }

// Dial 发起双呼。
// Action 采用 DoubleCall(双向回拨);若控制台实测要求其他 Action/参数,调本函数即可。
func (p *AliyunProvider) Dial(ctx context.Context, salesPhone, customerPhone string) (string, error) {
	if !p.Configured() {
		return "", NotConfigured(p.Name())
	}
	params := map[string]string{
		"Action":           "DoubleCall",
		"Version":          vmsAPIVersion,
		"AccessKeyId":      p.accessKeyID,
		"Format":           "JSON",
		"SignatureMethod":  "HMAC-SHA1",
		"SignatureVersion": "1.0",
		"SignatureNonce":   fmt.Sprintf("%d", time.Now().UnixNano()),
		"Timestamp":        time.Now().UTC().Format("2006-01-02T15:04:05Z"),
		"CallerShowNumber": p.showNumber,
		"Caller":           salesPhone,
		"Callee":           customerPhone,
	}
	signature := p.sign(params, p.accessKeySecret)
	params["Signature"] = signature

	u := vmsEndpoint + "/?" + encodeParams(params)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return "", err
	}
	resp, err := p.hc.Do(req)
	if err != nil {
		return "", fmt.Errorf("阿里云双呼请求失败: %w", err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", err
	}
	var out struct {
		ErrCode   string `json:"Code"`
		ErrMsg    string `json:"Message"`
		CallID    string `json:"CallId"`
		RequestID string `json:"RequestId"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", fmt.Errorf("阿里云响应解析失败: %w (body=%s)", err, truncate(string(body), 200))
	}
	if out.ErrCode != "" && out.ErrCode != "OK" {
		return "", fmt.Errorf("阿里云双呼失败: code=%s msg=%s", out.ErrCode, out.ErrMsg)
	}
	if out.CallID == "" {
		return "", fmt.Errorf("阿里云双呼未返回 CallId: %s", truncate(string(body), 200))
	}
	return out.CallID, nil
}

// sign 阿里云 RPC 风格 HMAC-SHA1 签名。
func (p *AliyunProvider) sign(params map[string]string, secret string) string {
	keys := make([]string, 0, len(params))
	for k := range params {
		if k == "Signature" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var b bytes.Buffer
	for _, k := range keys {
		b.WriteString(percentEncode(k))
		b.WriteString("=")
		b.WriteString(percentEncode(params[k]))
		b.WriteString("&")
	}
	qs := strings.TrimSuffix(b.String(), "&")
	stringToSign := "GET&%2F&" + percentEncode(qs)
	mac := hmac.New(sha1.New, []byte(secret+"&"))
	mac.Write([]byte(stringToSign))
	return base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

// percentEncode 阿里云要求的 URL 编码(多一层 *→%2A、%7E→~ 替换)。
func percentEncode(s string) string {
	e := url.QueryEscape(s)
	e = strings.ReplaceAll(e, "+", "%20")
	e = strings.ReplaceAll(e, "*", "%2A")
	e = strings.ReplaceAll(e, "%7E", "~")
	return e
}

// encodeParams 拼查询串。
func encodeParams(params map[string]string) string {
	keys := make([]string, 0, len(params))
	for k := range params {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(params))
	for _, k := range keys {
		parts = append(parts, k+"="+params[k])
	}
	return strings.Join(parts, "&")
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "..."
}
