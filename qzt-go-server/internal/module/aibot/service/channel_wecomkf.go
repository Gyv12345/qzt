package service

// channel_wecomkf.go 企微「微信客服」渠道(连接器实例化,多企微账号并存)。
// 回调通知+拉取模式:回调只含拉取 token,正文 kf/sync_msg 拉取;回复 kf/send_msg(一轮一条)。
// 多实例路由:回调明文 XML ToUserName / 安全模式 receiveid 均为企业 corpid → 按实例 app_id 匹配。
// 转人工自实现(开启 API 回调后企微官方接待规则失效)。

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	aibotmodel "qzt-go-server/internal/model/aibot"
	aibotrepo "qzt-go-server/internal/repository/aibot"
	"qzt-go-server/internal/pkg/notify"
	"qzt-go-server/internal/pkg/wxcrypt"
	"github.com/gin-gonic/gin"
)

// 企微回调加密信封。
type kfCallbackEnvelope struct {
	XMLName      xml.Name `xml:"xml"`
	Encrypt      string   `xml:"Encrypt"`
	MsgSignature string   `xml:"MsgSignature"`
	TimeStamp    string   `xml:"TimeStamp"`
	Nonce        string   `xml:"Nonce"`
}

// kfCallbackPlain 回调通知明文 XML(ToUserName=corpid,即实例 app_id)。
type kfCallbackPlain struct {
	XMLName      xml.Name `xml:"xml"`
	ToUserName   string   `xml:"ToUserName"`
	FromUserName string   `xml:"FromUserName"`
	CreateTime   int64    `xml:"CreateTime"`
	MsgType      string   `xml:"MsgType"`
	Event        string   `xml:"Event"`
	Token        string   `xml:"Token"`
}

// kfPullMsg 拉取到的单条消息(origin=3 客户发)。
type kfPullMsg struct {
	Origin         int    `json:"origin"`
	Msgid          string `json:"msgid"`
	ExternalUserid string `json:"external_userid"`
	Text           struct {
		Content string `json:"content"`
	} `json:"text"`
}

var kfHTTPClient = &http.Client{Timeout: 15 * time.Second}

// RegisterPublicWecomKF 挂企微客服回调路由。
func RegisterPublicWecomKF(rg *gin.RouterGroup) {
	rg.GET("/public/wecom_kf/callback", kfCallback)
	rg.POST("/public/wecom_kf/callback", kfCallback)
}

// kfCallback GET 接入验证 / POST 通知。
func kfCallback(c *gin.Context) {
	ctx := c.Request.Context()
	creds, err := listEnabledConnectors(ctx, aibotmodel.ConnectorTypeWecomKF)
	if err != nil || len(creds) == 0 {
		c.String(http.StatusNotFound, "no enabled connector")
		return
	}
	q := c.Request.URL.Query()
	if c.Request.Method == http.MethodGet {
		sig := q.Get("msg_signature")
		for _, cr := range creds {
			if cr.Extra.AESKey == "" {
				continue
			}
			key, kerr := wxcrypt.AESKey(cr.Extra.AESKey)
			if kerr != nil || !wxcrypt.VerifyGet(cr.Extra.Token, sig, q.Get("timestamp"), q.Get("nonce")) {
				continue
			}
			dec, _, derr := wxcrypt.Decrypt(q.Get("echostr"), key)
			if derr != nil {
				continue
			}
			c.String(http.StatusOK, "%s", dec)
			return
		}
		c.String(http.StatusForbidden, "forbidden")
		return
	}

	body, err := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20))
	if err != nil {
		c.String(http.StatusBadRequest, "bad request")
		return
	}
	var env kfCallbackEnvelope
	if err := xml.Unmarshal(body, &env); err != nil {
		c.String(http.StatusBadRequest, "bad envelope")
		return
	}
	ts := env.TimeStamp
	if ts == "" {
		ts = q.Get("timestamp")
	}
	// 逐实例验签+解密(receiveid=corpid 路由到对应实例)
	var cred *ConnectorCred
	var plain string
	var pullToken string
	for _, cr := range creds {
		if cr.Extra.AESKey == "" {
			continue
		}
		key, kerr := wxcrypt.AESKey(cr.Extra.AESKey)
		if kerr != nil || !wxcrypt.VerifyPost(cr.Extra.Token, env.MsgSignature, ts, env.Nonce, env.Encrypt) {
			continue
		}
		p, receiveID, derr := wxcrypt.Decrypt(env.Encrypt, key)
		if derr != nil || receiveID != cr.AppID {
			continue
		}
		cred, plain = cr, p
		break
	}
	if cred == nil {
		c.String(http.StatusForbidden, "no matching connector")
		return
	}
	var cb kfCallbackPlain
	if err := xml.Unmarshal([]byte(plain), &cb); err != nil {
		c.String(http.StatusBadRequest, "bad xml")
		return
	}
	pullToken = cb.Token

	c.String(http.StatusOK, wxcrypt.SuccessReply) // 先应答

	go func() {
		defer func() {
			if p := recover(); p != nil {
				fmt.Println("[aibot] wecom_kf async panic:", p)
			}
		}()
		ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
		defer cancel()
		pullAndHandleKF(ctx, cred, pullToken)
	}()
}

// pullAndHandleKF 用回调 token 拉取消息并逐条处理(只处理 origin=3 客户发的文本)。
func pullAndHandleKF(ctx context.Context, cred *ConnectorCred, pullToken string) {
	if pullToken == "" {
		return
	}
	accessToken, err := getAccessToken(ctx, cred.ID, cred, "https://qyapi.weixin.qq.com")
	if err != nil {
		fmt.Println("[aibot] wecom_kf token:", err)
		return
	}
	u := fmt.Sprintf("https://qyapi.weixin.qq.com/cgi-bin/kf/sync_msg?token=%s", url.QueryEscape(pullToken))
	payload, _ := json.Marshal(map[string]any{"limit": 100})
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, u, bytes.NewReader(payload))
	resp, err := kfHTTPClient.Do(req)
	if err != nil {
		fmt.Println("[aibot] wecom_kf sync_msg:", err)
		return
	}
	defer resp.Body.Close()
	var out struct {
		ErrCode int         `json:"errcode"`
		ErrMsg  string      `json:"errmsg"`
		MsgList []kfPullMsg `json:"msg_list"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		fmt.Println("[aibot] wecom_kf decode:", err)
		return
	}
	if out.ErrCode != 0 {
		fmt.Printf("[aibot] wecom_kf sync_msg errcode=%d %s\n", out.ErrCode, out.ErrMsg)
		return
	}
	for _, m := range out.MsgList {
		handleKFMsg(ctx, cred, accessToken, m)
	}
}

// handleKFMsg 单条消息处理。
func handleKFMsg(ctx context.Context, cred *ConnectorCred, accessToken string, m kfPullMsg) {
	if m.Origin != 3 || m.Text.Content == "" || m.ExternalUserid == "" {
		return
	}
	text := strings.TrimSpace(m.Text.Content)
	if containsHumanHandoff(text) {
		handleKFHumanHandoff(ctx, accessToken, cred, m)
		return
	}
	reply, handled, err := Handle(ctx, Inbound{
		Channel:    aibotmodel.ChannelWecomKF,
		ChannelUID: m.ExternalUserid,
		MsgID:      "wecom_kf:" + m.Msgid,
		Text:       text,
	})
	if err != nil || !handled || reply == "" {
		return
	}
	if serr := sendWecomKFText(ctx, accessToken, m.ExternalUserid, truncateRunes(reply, 550)); serr == nil {
		touchConnectorOK(ctx, cred.ID)
	}
}

// handleKFHumanHandoff 转人工:标记接管+通知+给客户确认。
func handleKFHumanHandoff(ctx context.Context, accessToken string, cred *ConnectorCred, m kfPullMsg) {
	v, err := aibotrepo.NewVisitorRepo().UpsertVisitor(ctx, aibotmodel.ChannelWecomKF, m.ExternalUserid)
	if err != nil {
		return
	}
	_ = aibotrepo.NewMessageRepo().Create(ctx, &aibotmodel.Message{
		VisitorID: v.ID, Role: "user", Content: m.Text.Content, Channel: aibotmodel.ChannelWecomKF,
	})
	if err := aibotrepo.NewTakeoverRepo().TakeOver(ctx, v.ID); err != nil {
		fmt.Println("[aibot] wecom_kf takeover:", err)
	}
	notify.Dispatch(ctx, 1, "🤝 官网线索-AI助手转人工",
		fmt.Sprintf("客户 %s 要求人工接待(%s),AI 助手已停自动回复,请在企业微信客服后台接待。最后消息: %s",
			m.ExternalUserid, cred.Name, truncateRunes(m.Text.Content, 100)), "/aibot")
	_ = sendWecomKFText(ctx, accessToken, m.ExternalUserid, "好的,正在为您转接人工,请稍等~")
}

// containsHumanHandoff 转人工关键词(「人力资源」不算)。
func containsHumanHandoff(s string) bool {
	s = strings.ToLower(s)
	if strings.Contains(s, "人力资源") {
		return false
	}
	return s == "转人工" || s == "人工" || strings.Contains(s, "转人工") ||
		strings.Contains(s, "人工客服") || s == "转接人工"
}

// sendWecomKFText kf/send_msg 下发文本。
func sendWecomKFText(ctx context.Context, accessToken, externalUserid, text string) error {
	payload, _ := json.Marshal(map[string]any{
		"touser":  externalUserid,
		"msgtype": "text",
		"text":    map[string]string{"content": text},
	})
	u := "https://qyapi.weixin.qq.com/cgi-bin/kf/send_msg?access_token=" + accessToken
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, u, bytes.NewReader(payload))
	resp, err := kfHTTPClient.Do(req)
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
