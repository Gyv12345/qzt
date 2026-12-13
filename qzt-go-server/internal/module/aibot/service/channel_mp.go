package service

// channel_mp.go 公众号渠道(连接器实例化,同类型多实例)。
// 订阅号=被动回复(4 秒硬截止);服务号=回调立即 success+异步客服消息下发(一轮一条)。
// 多实例路由:安全模式按 receiveid(=appid)精确匹配;明文模式优先 Extra.origin_id(gh_),
// 未配则回落「唯一启用实例」(0 或多个启用实例且无法路由 → 报错提示配 aes_key/origin_id)。

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/pkg/wxcrypt"
	"github.com/gin-gonic/gin"
)

// 微信 XML 消息体。
type wxMessage struct {
	XMLName      xml.Name `xml:"xml"`
	ToUserName   string   `xml:"ToUserName"` // 公众号原始 ID(gh_)
	FromUserName string   `xml:"FromUserName"`
	CreateTime   int64    `xml:"CreateTime"`
	MsgType      string   `xml:"MsgType"`
	Content      string   `xml:"Content"`
	MsgId        string   `xml:"MsgId"`
}

// wxEnvelope 安全模式外层信封。
type wxEnvelope struct {
	XMLName      xml.Name `xml:"xml"`
	Encrypt      string   `xml:"Encrypt"`
	MsgSignature string   `xml:"MsgSignature"`
	TimeStamp    string   `xml:"TimeStamp"`
	Nonce        string   `xml:"Nonce"`
}

// RegisterPublicMP 挂公众号回调路由(channel: mp_sub / mp_svc)。
func RegisterPublicMP(rg *gin.RouterGroup, channel string) {
	rg.GET("/public/"+channel+"/callback", func(c *gin.Context) { mpCallback(c, channel, true) })
	rg.POST("/public/"+channel+"/callback", func(c *gin.Context) { mpCallback(c, channel, false) })
}

// mpCallback GET 握手 / POST 消息。GET 握手无实例上下文——验证所有启用实例中任一 token 匹配即可
// (多实例共用一个回调 URL 时,各实例 Token 配同一值最省事;签名通过即回 echostr)。
func mpCallback(c *gin.Context, channel string, isGet bool) {
	ctx := c.Request.Context()
	creds, err := listEnabledConnectors(ctx, channel)
	if err != nil || len(creds) == 0 {
		c.String(http.StatusNotFound, "no enabled connector")
		return
	}
	q := c.Request.URL.Query()
	if isGet {
		sig := q.Get("signature")
		for _, cr := range creds {
			if wxcrypt.VerifyGet(cr.Extra.Token, sig, q.Get("timestamp"), q.Get("nonce")) {
				c.String(http.StatusOK, "%s", q.Get("echostr"))
				return
			}
		}
		c.String(http.StatusForbidden, "forbidden")
		return
	}

	body, err := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20))
	if err != nil {
		c.String(http.StatusBadRequest, "bad request")
		return
	}

	var msg wxMessage
	var encryptB64 string
	var cred *ConnectorCred
	var aesKey []byte

	// 尝试安全模式解析(有 Encrypt 信封)
	var env wxEnvelope
	if xmlErr := xml.Unmarshal(body, &env); xmlErr == nil && env.Encrypt != "" {
		ts := env.TimeStamp
		if ts == "" {
			ts = q.Get("timestamp")
		}
		// 逐实例验签+解密(receiveid 即 appid,天然路由到对应实例)
		for _, cr := range creds {
			if cr.Extra.AESKey == "" {
				continue
			}
			key, kerr := wxcrypt.AESKey(cr.Extra.AESKey)
			if kerr != nil || !wxcrypt.VerifyPost(cr.Extra.Token, env.MsgSignature, ts, env.Nonce, env.Encrypt) {
				continue
			}
			plainXML, receiveID, derr := wxcrypt.Decrypt(env.Encrypt, key)
			if derr != nil || (receiveID != cr.AppID && receiveID != cr.Extra.OriginID) {
				continue
			}
			if xerr := xml.Unmarshal([]byte(plainXML), &msg); xerr != nil {
				c.String(http.StatusBadRequest, "bad xml")
				return
			}
			cred, aesKey, encryptB64 = cr, key, env.Encrypt
			break
		}
		if cred == nil {
			c.String(http.StatusForbidden, "no matching connector")
			return
		}
	} else {
		// 明文模式:按 ToUserName(gh_)→origin_id 精确匹配;否则要求唯一启用实例
		if err := xml.Unmarshal(body, &msg); err != nil {
			c.String(http.StatusBadRequest, "bad xml")
			return
		}
		cred, _ = matchConnectorByOriginID(ctx, channel, msg.ToUserName)
		if cred == nil {
			cred, _ = soleEnabledConnector(ctx, channel)
		}
		if cred == nil {
			// 多实例明文无法路由:明确报错(提示配 aes_key 或 origin_id)
			c.String(http.StatusForbidden, "ambiguous plaintext callback: configure aes_key or origin_id")
			return
		}
	}

	if msg.MsgType != "text" || strings.TrimSpace(msg.Content) == "" {
		c.String(http.StatusOK, wxcrypt.SuccessReply)
		return
	}

	if channel == aibotmodel.ChannelMpSub {
		replyPassive(c, cred, aesKey, &msg, q.Get("timestamp"), q.Get("nonce"), encryptB64)
		return
	}
	replyAsyncService(c, cred, &msg)
}

// replyPassive 订阅号:被动回复(同步,4 秒硬截止)。
func replyPassive(c *gin.Context, cred *ConnectorCred, aesKey []byte, msg *wxMessage, timestamp, nonce, encryptB64 string) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 4*time.Second)
	defer cancel()
	reply, handled, err := Handle(ctx, Inbound{
		Channel:    aibotmodel.ChannelMpSub,
		ChannelUID: msg.FromUserName,
		MsgID:      "mp_sub:" + msg.MsgId,
		Text:       msg.Content,
	})
	if err != nil || !handled {
		c.String(http.StatusOK, wxcrypt.SuccessReply)
		return
	}
	if reply == "" {
		reply = fallbackReply
	}
	// 连接器状态:成功收发(异步不阻塞回复)
	go touchConnectorOK(context.Background(), cred.ID)

	out := wxcrypt.TextReply(msg.FromUserName, msg.ToUserName, truncateRunes(reply, 550))
	if aesKey != nil && encryptB64 != "" {
		enc, eerr := wxcrypt.Encrypt(out, cred.AppID, aesKey)
		if eerr != nil {
			c.String(http.StatusOK, wxcrypt.SuccessReply)
			return
		}
		sig := wxcrypt.Sign(cred.Extra.Token, timestamp, nonce, enc)
		c.String(http.StatusOK, "%s", wxcrypt.ReplyEnvelope(enc, timestamp, nonce, sig))
		return
	}
	c.String(http.StatusOK, "%s", out)
}

// replyAsyncService 服务号:立即 success,异步生成走客服消息(该实例凭证下发)。
func replyAsyncService(c *gin.Context, cred *ConnectorCred, msg *wxMessage) {
	c.String(http.StatusOK, wxcrypt.SuccessReply)
	connectorID := cred.ID
	go func() {
		defer func() {
			if p := recover(); p != nil {
				fmt.Println("[aibot] mp_svc async panic:", p)
			}
		}()
		ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
		defer cancel()
		reply, handled, err := Handle(ctx, Inbound{
			Channel:    aibotmodel.ChannelMpSvc,
			ChannelUID: msg.FromUserName,
			MsgID:      "mp_svc:" + msg.MsgId,
			Text:       msg.Content,
		})
		if err != nil || !handled {
			return
		}
		if reply == "" {
			reply = fallbackReply
		}
		if serr := sendKFText(ctx, connectorID, cred, msg.FromUserName, truncateRunes(reply, 550)); serr == nil {
			touchConnectorOK(ctx, connectorID)
		}
	}()
}

// ── access_token 与客服消息发送(按连接器 ID 隔离缓存;多实例互不覆盖) ──

var (
	tokenMu    sync.Mutex
	tokenCache = map[uint]struct {
		token string
		exp   time.Time
	}{}
)

var mpHTTPClient = &http.Client{Timeout: 15 * time.Second}

// getAccessToken 取连接器的接口调用凭证(内存缓存 7000 秒;apiBase 区分公众号/企微)。
func getAccessToken(ctx context.Context, connectorID uint, cred *ConnectorCred, apiBase string) (string, error) {
	tokenMu.Lock()
	defer tokenMu.Unlock()
	if ent, ok := tokenCache[connectorID]; ok && time.Now().Before(ent.exp) {
		return ent.token, nil
	}
	url := fmt.Sprintf("%s/cgi-bin/token?grant_type=client_credential&appid=%s&secret=%s",
		apiBase, cred.AppID, cred.Secret)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", err
	}
	resp, err := mpHTTPClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("token: %w", err)
	}
	defer resp.Body.Close()
	var out struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
		ErrCode     int    `json:"errcode"`
		ErrMsg      string `json:"errmsg"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return "", err
	}
	if out.AccessToken == "" {
		return "", fmt.Errorf("token: errcode=%d %s", out.ErrCode, out.ErrMsg)
	}
	tokenCache[connectorID] = struct {
		token string
		exp   time.Time
	}{out.AccessToken, time.Now().Add(time.Duration(out.ExpiresIn-200) * time.Second)}
	return out.AccessToken, nil
}

// sendKFText 客服消息下发文本(一轮一条整段;走指定连接器凭证)。
func sendKFText(ctx context.Context, connectorID uint, cred *ConnectorCred, openid, text string) error {
	tok, err := getAccessToken(ctx, connectorID, cred, "https://api.weixin.qq.com")
	if err != nil {
		return err
	}
	payload, _ := json.Marshal(map[string]any{
		"touser":  openid,
		"msgtype": "text",
		"text":    map[string]string{"content": text},
	})
	url := "https://api.weixin.qq.com/cgi-bin/message/custom/send?access_token=" + tok
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	resp, err := mpHTTPClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	var out struct {
		ErrCode int    `json:"errcode"`
		ErrMsg  string `json:"errmsg"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return err
	}
	if out.ErrCode != 0 {
		return fmt.Errorf("kf send: errcode=%d %s", out.ErrCode, out.ErrMsg)
	}
	return nil
}
