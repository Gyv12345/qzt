// ai_proxy.go 模型代理端点（OpenAI 兼容）。
package handler

import (
	"bytes"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"qzt-go-server/internal/middleware"
	"qzt-go-server/internal/module/open/service"
	"qzt-go-server/internal/pkg/llm"
)

// maxAIProxyBodyBytes 请求体上限（工具定义与长上下文会让请求很大，但要有界）。
const maxAIProxyBodyBytes = 16 << 20

// maxAIProxyCaptureBytes 非流式响应在内存中捕获上限（用于解析 usage/回复）。
const maxAIProxyCaptureBytes = 2 << 20

// AIProxyHandler 模型代理端点。
type AIProxyHandler struct {
	svc *service.AIProxyService
}

// NewAIProxyHandler 构造 handler。
func NewAIProxyHandler() *AIProxyHandler {
	return &AIProxyHandler{svc: service.NewAIProxyService()}
}

// Models 模型列表
// @Summary  模型列表(行简模型代理)
// @Description  返回当前生效的聊天模型,供 OpenAI 兼容客户端发现;未配置时 data 为空数组
// @Tags     模型代理
// @Produce  json
// @Security BearerAuth
// @Success  200  {object}  service.AIModelList
// @Router   /open/v1/ai/models [get]
func (h *AIProxyHandler) Models(c *gin.Context) {
	c.JSON(http.StatusOK, h.svc.Models())
}

// ChatCompletions 对话补全
// @Summary  OpenAI 兼容对话补全(行简模型代理)
// @Description  用行简 API Key 复用「AI 模型」档案:请求中的 model 会被忽略并替换为当前生效模型;stream/tools 等字段原样透传,响应为 OpenAI 兼容 JSON 或 SSE(text/event-stream);每次调用记录员工、token 与提示词(模型代理日志)
// @Tags     模型代理
// @Accept   json
// @Produce  json
// @Security BearerAuth
// @Param    body  body  object  true  "OpenAI chat completions 请求体"
// @Success  200  {string}  string  "OpenAI 兼容响应(JSON 或 SSE)"
// @Router   /open/v1/ai/chat/completions [post]
func (h *AIProxyHandler) ChatCompletions(c *gin.Context) {
	meta := proxyCallMetaFromContext(c)
	body, err := io.ReadAll(http.MaxBytesReader(c.Writer, c.Request.Body, maxAIProxyBodyBytes))
	// 账本草稿先建好：任何路径（含请求体非法/开关关闭/上游失败）都会落一条日志。
	rec := service.NewProxyCallRecord(meta, body)
	rec.Model = h.svc.EffectiveModel()
	if err != nil {
		msg := "请求体读取失败或超过 16MB 上限"
		rec.MarkError(http.StatusBadRequest, msg)
		h.svc.RecordProxyCall(rec)
		writeProxyError(c, http.StatusBadRequest, msg)
		return
	}

	resp, err := h.svc.ChatCompletion(c.Request.Context(), body)
	switch {
	case errors.Is(err, service.ErrAIProxyDisabled):
		rec.MarkError(http.StatusForbidden, err.Error())
		h.svc.RecordProxyCall(rec)
		writeProxyError(c, http.StatusForbidden, err.Error())
		return
	case errors.Is(err, llm.ErrNotConfigured):
		msg := "AI 模型未配置，请联系管理员在「AI 模型」中启用档案"
		rec.MarkError(http.StatusServiceUnavailable, msg)
		h.svc.RecordProxyCall(rec)
		writeProxyError(c, http.StatusServiceUnavailable, msg)
		return
	case errors.Is(err, llm.ErrNotInitialized):
		msg := "AI 模型网关未初始化"
		rec.MarkError(http.StatusServiceUnavailable, msg)
		h.svc.RecordProxyCall(rec)
		writeProxyError(c, http.StatusServiceUnavailable, msg)
		return
	case err != nil:
		rec.MarkError(http.StatusBadGateway, err.Error())
		h.svc.RecordProxyCall(rec)
		writeProxyError(c, http.StatusBadGateway, err.Error())
		return
	}
	defer resp.Body.Close()

	// 只回写与协议相关的头；不转发 Set-Cookie 等上游私有头。
	for _, name := range []string{"Content-Type", "Cache-Control", "Retry-After"} {
		if v := resp.Header.Get(name); v != "" {
			c.Header(name, v)
		}
	}
	c.Status(resp.StatusCode)

	h.forwardWithCapture(c, resp, rec)
	h.svc.RecordProxyCall(rec)
}

// forwardWithCapture 逐块回写上游响应并旁路采集 usage/回复/错误信息；
// 透传字节不做任何改写，SSE 每块立即 flush。
func (h *AIProxyHandler) forwardWithCapture(c *gin.Context, resp *http.Response, rec *service.ProxyCallRecord) {
	contentType := strings.ToLower(resp.Header.Get("Content-Type"))
	isSSE := strings.Contains(contentType, "text/event-stream") ||
		(rec.Stream && resp.StatusCode < 400 && strings.TrimSpace(contentType) == "")

	var sse *service.SSEProxyCollector
	var rawBuf bytes.Buffer
	if isSSE {
		sse = service.NewSSEProxyCollector()
	}

	buf := make([]byte, 32*1024)
	var readErr error
	var clientWriteErr error
	for {
		n, rerr := resp.Body.Read(buf)
		if n > 0 {
			if isSSE {
				sse.Write(buf[:n])
			} else if rawBuf.Len() < maxAIProxyCaptureBytes {
				remain := maxAIProxyCaptureBytes - rawBuf.Len()
				if n < remain {
					remain = n
				}
				rawBuf.Write(buf[:remain])
			}
			if _, werr := c.Writer.Write(buf[:n]); werr != nil {
				clientWriteErr = werr
				break
			}
			c.Writer.Flush()
		}
		if rerr == io.EOF {
			break
		}
		if rerr != nil {
			readErr = rerr
			break
		}
	}

	if isSSE {
		cap := sse.Finish()
		if resp.StatusCode >= 400 && cap.ErrMsg == "" {
			cap.ErrMsg = "上游返回 HTTP " + strconv.Itoa(resp.StatusCode)
		}
		if readErr != nil && cap.ErrMsg == "" {
			cap.ErrMsg = "响应流中断: " + readErr.Error()
		}
		if clientWriteErr != nil && cap.ErrMsg == "" {
			cap.ErrMsg = "客户端连接中断"
		}
		rec.ApplyResponseCapture(resp.StatusCode, cap)
		return
	}

	raw := rawBuf.Bytes()
	if resp.StatusCode >= 400 {
		rec.ApplyResponseCapture(resp.StatusCode, service.ParseProxyErrorResponse(raw))
	} else if readErr == nil {
		rec.ApplyResponseCapture(resp.StatusCode, service.ParseProxyJSONResponse(raw))
	}
	if readErr != nil {
		rec.Status = "error"
		if rec.ErrMsg == "" {
			rec.ErrMsg = "响应读取中断: " + readErr.Error()
		}
	}
	if clientWriteErr != nil {
		rec.Status = "error"
		if rec.ErrMsg == "" {
			rec.ErrMsg = "客户端连接中断"
		}
	}
}

// proxyCallMetaFromContext 从认证上下文取发起员工与 API Key 信息。
func proxyCallMetaFromContext(c *gin.Context) service.ProxyCallMeta {
	meta := service.ProxyCallMeta{
		UserID:     middleware.GetUserID(c),
		Username:   middleware.GetUsername(c),
		AuthMethod: c.GetString("_auth_method"),
		ClientIP:   c.ClientIP(),
	}
	if v, ok := c.Get("_api_key_id"); ok {
		if id, ok2 := v.(uint); ok2 {
			meta.APIKeyID = id
		}
	}
	if v, ok := c.Get("_api_key_name"); ok {
		if name, ok2 := v.(string); ok2 {
			meta.APIKeyName = name
		}
	}
	return meta
}

// writeProxyError 输出 OpenAI 风格的错误体（该端点对外是 OpenAI 协议，
// 不套行简统一信封，否则客户端解析不到 error.message）。
func writeProxyError(c *gin.Context, status int, message string) {
	c.AbortWithStatusJSON(status, gin.H{"error": gin.H{
		"message": message,
		"type":    "proxy_error",
	}})
}
