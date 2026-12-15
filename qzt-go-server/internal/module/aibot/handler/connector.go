package handler

// connector.go 连接器实例管理端点(同类型多实例;列表/新建/更新/启停/删除+状态派生)。
// 状态派生:not_configured(secret空) / disabled / running(启用且24h内有成功收发) / enabled。
// secret/aes_key 脱敏(****尾4);更新传 **** 开头保留原值。

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"time"

	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/module/system/errcode"
	"qzt-go-server/internal/repository"
	aibotrepo "qzt-go-server/internal/repository/aibot"
	"qzt-go-server/pkg/xresponse"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// isMaskedSecret 脱敏值判定(**** 开头=保留原值)。
func isMaskedSecret(s string) bool {
	return strings.HasPrefix(s, "****")
}

// ConnectorHandler 连接器管理。
type ConnectorHandler struct{}

func NewConnectorHandler() *ConnectorHandler { return &ConnectorHandler{} }

var connectorTypeWhitelist = map[string]bool{
	aibotmodel.ConnectorTypeMpSub:   true,
	aibotmodel.ConnectorTypeMpSvc:   true,
	aibotmodel.ConnectorTypeWecomKF: true,
}

// connectorView 列表/详情视图(含派生状态)。
type connectorView struct {
	ID             uint     `json:"id"`
	Type           string   `json:"type"`
	Name           string   `json:"name"`
	AppID          string   `json:"app_id"`
	Secret         string   `json:"secret"`           // 脱敏:****尾4;空=未配置
	RefAccountID   uint     `json:"ref_account_id"`   // 引用信源管理账号(>0=secret 留空走引用)
	RefAccountName string   `json:"ref_account_name"` // 引用账号显示名(空=未引用/已失效)
	Token          string   `json:"token"`
	AESKey         string   `json:"aes_key"`   // 脱敏
	OriginID       string   `json:"origin_id"` // 公众号原始 ID gh_(明文多实例路由,可选)
	OpenKfIDs      []string `json:"open_kf_ids"`
	Enabled        bool     `json:"enabled"`
	Status         string   `json:"status"` // not_configured / disabled / running / enabled
	LastOKAt       int64    `json:"last_ok_at"`
	Remark         string   `json:"remark"`
}

// deriveStatus 状态派生(hasSecret=自身或引用账号已有可用 secret)。
func deriveStatus(c *aibotmodel.Connector, hasSecret bool) string {
	if !hasSecret && c.RefAccountID == 0 {
		return "not_configured"
	}
	if c.Enabled != 1 {
		return "disabled"
	}
	if c.LastOKAt > 0 && time.Since(time.Unix(c.LastOKAt, 0)) < 24*time.Hour {
		return "running"
	}
	return "enabled"
}

func toConnectorView(c *aibotmodel.Connector) connectorView {
	secretMask := maskSecret(c.Secret)
	if c.Secret == "" && c.RefAccountID > 0 {
		secretMask = "ref" // 引用模式:自身未存 secret,标记引用状态(secret 永不外露)
	}
	v := connectorView{
		ID: c.ID, Type: c.Type, Name: c.Name, AppID: c.AppID,
		Secret:       secretMask,
		RefAccountID: c.RefAccountID,
		Enabled:      c.Enabled == 1,
		Status:       deriveStatus(c, c.Secret != ""),
		LastOKAt:     c.LastOKAt,
		Remark:       c.Remark,
	}
	if c.RefAccountID > 0 {
		if acc, err := repository.NewMpAccountRepo().GetByID(context.Background(), c.RefAccountID); err == nil && acc != nil {
			v.RefAccountName = acc.Name
		}
	}
	if c.Extra != "" {
		var extra aibotmodel.ConnectorExtra
		if json.Unmarshal([]byte(c.Extra), &extra) == nil {
			v.Token = extra.Token
			v.AESKey = maskSecret(extra.AESKey)
			v.OriginID = extra.OriginID
			v.OpenKfIDs = extra.OpenKfIDs
		}
	}
	return v
}

// List 连接器列表(GET /aibot/connectors?type=)。
func (h *ConnectorHandler) List(c *gin.Context) {
	list, err := aibotrepo.NewConnectorRepo().ListByType(c.Request.Context(), c.Query("type"))
	if err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	out := make([]connectorView, 0, len(list))
	for i := range list {
		out = append(out, toConnectorView(&list[i]))
	}
	xresponse.OK(c, out)
}

// ConnectorBody 新建/更新体。secret/aes_key 传 **** 开头保留原值;
// 公众号类可传 ref_account_id 引用信源管理账号(mp_account),secret 留空运行时自动取。
type ConnectorBody struct {
	Type         string   `json:"type"`
	Name         string   `json:"name"`
	AppID        string   `json:"app_id"`
	Secret       string   `json:"secret"`
	RefAccountID uint     `json:"ref_account_id"`
	Token        string   `json:"token"`
	AESKey       string   `json:"aes_key"`
	OriginID     string   `json:"origin_id"`
	OpenKfIDs    []string `json:"open_kf_ids"`
	Enabled      *bool    `json:"enabled"`
	Remark       string   `json:"remark"`
}

// Create 新建连接器(POST /aibot/connectors;启用前置校验在 Update 内统一处理,新建默认停用,
// 建完直接传 enabled=true 且凭证齐全亦可一步启用)。
func (h *ConnectorHandler) Create(c *gin.Context) {
	var body ConnectorBody
	if err := c.ShouldBindJSON(&body); err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	if !connectorTypeWhitelist[body.Type] {
		xresponse.Fail(c, errcode.ErrParam, "不支持的连接器类型")
		return
	}
	if strings.TrimSpace(body.Name) == "" {
		xresponse.Fail(c, errcode.ErrParam, "名称不能为空")
		return
	}
	if isMaskedSecret(body.Secret) {
		xresponse.Fail(c, errcode.ErrParam, "新建连接器请输入明文凭证(脱敏值仅更新时用于保留原值)")
		return
	}
	enabled := int8(0)
	if body.Enabled != nil && *body.Enabled {
		// 引用模式下凭据运行时从 mp_account 取(app_id 可能由引用补),跳过本地校验
		isRefMode := body.RefAccountID > 0 && strings.TrimSpace(body.Secret) == ""
		if !isRefMode && (strings.TrimSpace(body.AppID) == "" || strings.TrimSpace(body.Secret) == "") {
			xresponse.Fail(c, errcode.ErrParam, "启用前请填写 AppID 与 Secret,或引用信源管理账号")
			return
		}
		enabled = 1
	}
	extra := buildExtraJSON(body.Token, body.AESKey, body.OriginID, body.OpenKfIDs)
	row := &aibotmodel.Connector{
		Type: body.Type, Name: strings.TrimSpace(body.Name),
		AppID: strings.TrimSpace(body.AppID), Secret: body.Secret,
		RefAccountID: body.RefAccountID,
		Extra:        extra, Enabled: enabled, Remark: body.Remark,
	}
	if err := aibotrepo.NewConnectorRepo().Create(c.Request.Context(), row); err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, toConnectorView(row))
}

// Update 更新连接器(PUT /aibot/connectors/:id;kind/type 创建后不可改;secret 脱敏保留)。
func (h *ConnectorHandler) Update(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	var body ConnectorBody
	if err := c.ShouldBindJSON(&body); err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	ctx := c.Request.Context()
	repo := aibotrepo.NewConnectorRepo()
	row, err := repo.GetByID(ctx, uint(id))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			xresponse.NotFound(c, "连接器不存在")
			return
		}
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	row.Name = strings.TrimSpace(body.Name)
	row.AppID = strings.TrimSpace(body.AppID)
	row.Remark = body.Remark
	row.RefAccountID = body.RefAccountID
	if !isMaskedSecret(body.Secret) && body.Secret != "" {
		row.Secret = body.Secret
	} else if body.Secret == "" && body.RefAccountID > 0 {
		// 显式切到引用模式:清空本地 secret
		row.Secret = ""
	}
	if body.Token != "" {
		row.Extra = mergeExtra(row.Extra, "token", body.Token)
	}
	if body.AESKey != "" && !isMaskedSecret(body.AESKey) {
		row.Extra = mergeExtra(row.Extra, "aes_key", body.AESKey)
	}
	if body.OriginID != "" {
		row.Extra = mergeExtra(row.Extra, "origin_id", strings.TrimSpace(body.OriginID))
	}
	if body.OpenKfIDs != nil {
		row.Extra = mergeExtraAny(row.Extra, "open_kf_ids", body.OpenKfIDs)
	}
	if body.Enabled != nil {
		if *body.Enabled {
			// 引用模式下凭据运行时从 mp_account 取(app_id 也可能为空由引用补),跳过本地校验
			isRefMode := row.RefAccountID > 0 && row.Secret == ""
			if !isRefMode && (row.AppID == "" || row.Secret == "") {
				xresponse.Fail(c, errcode.ErrParam, "启用前请填写 AppID 与 Secret,或引用信源管理账号")
				return
			}
		}
		row.Enabled = boolToInt8(*body.Enabled)
	}
	fields := []string{"Name", "AppID", "RefAccountID", "Extra", "Enabled", "Remark"}
	if row.Secret != "" && (!isMaskedSecret(body.Secret) && body.Secret != "") {
		fields = append(fields, "Secret")
	}
	if err := repo.Update(ctx, row, fields...); err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, toConnectorView(row))
}

// Delete 删除连接器(DELETE /aibot/connectors/:id;启用中的拒绝删除——先停用)。
func (h *ConnectorHandler) Delete(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		xresponse.Fail(c, errcode.ErrParam, "参数错误")
		return
	}
	row, err := aibotrepo.NewConnectorRepo().GetByID(c.Request.Context(), uint(id))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			xresponse.NotFound(c, "连接器不存在")
			return
		}
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	if row.Enabled == 1 {
		xresponse.Fail(c, errcode.ErrParam, "启用中的连接器不允许删除,请先停用")
		return
	}
	if err := aibotrepo.NewConnectorRepo().Delete(c.Request.Context(), uint(id)); err != nil {
		xresponse.Fail(c, errcode.ErrServer, err.Error())
		return
	}
	xresponse.OK(c, nil)
}

// buildExtraJSON 组装 Extra JSON(新建用)。
func buildExtraJSON(token, aesKey, originID string, openKfIDs []string) string {
	extra := aibotmodel.ConnectorExtra{
		Token: strings.TrimSpace(token), AESKey: strings.TrimSpace(aesKey),
		OriginID: strings.TrimSpace(originID), OpenKfIDs: openKfIDs,
	}
	b, err := json.Marshal(extra)
	if err != nil {
		return "{}"
	}
	return string(b)
}

// mergeExtra 往既有 Extra JSON 合并一个字符串字段。
func mergeExtra(raw, key, val string) string {
	m := map[string]any{}
	if raw != "" {
		_ = json.Unmarshal([]byte(raw), &m)
	}
	m[key] = strings.TrimSpace(val)
	b, err := json.Marshal(m)
	if err != nil {
		return raw
	}
	return string(b)
}

// mergeExtraAny 往既有 Extra JSON 合并任意字段。
func mergeExtraAny(raw, key string, val any) string {
	m := map[string]any{}
	if raw != "" {
		_ = json.Unmarshal([]byte(raw), &m)
	}
	m[key] = val
	b, err := json.Marshal(m)
	if err != nil {
		return raw
	}
	return string(b)
}
