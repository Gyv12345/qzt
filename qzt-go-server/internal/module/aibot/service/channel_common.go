package service

// channel_common.go 连接器实例读取(aibot_connector 表,同类型多实例)。
// 回调路由:消息里的 appid(公众号=wx appid/企微=corpid)匹配实例;明文模式 XML 只有
// 原始 ID(gh_),无法路由多实例——多实例场景要求配 aes_key(安全模式),单实例可明文。

import (
	"context"
	"encoding/json"
	"strings"

	aibotmodel "qzt-go-server/internal/model/aibot"
	aibotrepo "qzt-go-server/internal/repository/aibot"
	"qzt-go-server/internal/repository"
)

// ConnectorCred 连接器凭证视图(从 Connector 行解出 Extra)。
type ConnectorCred struct {
	ID      uint
	Type    string
	Name    string
	Enabled bool
	AppID   string
	Secret  string
	Extra   aibotmodel.ConnectorExtra
}

// credOf Connector 行 → 凭证视图。
func credOf(ctx context.Context, c *aibotmodel.Connector) *ConnectorCred {
	out := &ConnectorCred{
		ID: c.ID, Type: c.Type, Name: c.Name,
		Enabled: c.Enabled == 1, AppID: c.AppID, Secret: c.Secret,
	}
	// 公众号类连接器 secret 留空=引用信源管理账号(mp_account)取其 secret(凭据一处维护)
	if out.Secret == "" && c.RefAccountID > 0 && (c.Type == "mp_sub" || c.Type == "mp_svc") {
		if acc, err := repository.NewMpAccountRepo().GetByID(ctx, c.RefAccountID); err == nil && acc != nil {
			if out.AppID == "" {
				out.AppID = acc.AppID
			}
			out.Secret = acc.AppSecret
		}
	}
	if c.Extra != "" {
		_ = json.Unmarshal([]byte(c.Extra), &out.Extra)
	}
	return out
}

// listEnabledConnectors 按类型取全部启用连接器。
func listEnabledConnectors(ctx context.Context, typ string) ([]*ConnectorCred, error) {
	rows, err := aibotrepo.NewConnectorRepo().ListEnabledByType(ctx, typ)
	if err != nil {
		return nil, err
	}
	out := make([]*ConnectorCred, 0, len(rows))
	for i := range rows {
		out = append(out, credOf(ctx, &rows[i]))
	}
	return out, nil
}

// matchConnector 按类型+appid 匹配连接器(安全模式回调路由;receiveid 即 appid/corpid)。
func matchConnector(ctx context.Context, typ, appID string) (*ConnectorCred, error) {
	appID = strings.TrimSpace(appID)
	if appID == "" {
		return nil, nil
	}
	row, err := aibotrepo.NewConnectorRepo().GetByAppID(ctx, typ, appID)
	if err != nil {
		return nil, nil // 无匹配实例(调用方按未配置处理)
	}
	return credOf(ctx, row), nil
}

// matchConnectorByOriginID 按 Extra.origin_id(公众号原始 ID gh_)匹配(明文模式多实例)。
// 未配置 origin_id 时返回 nil——调用方回落「唯一启用实例」规则。
func matchConnectorByOriginID(ctx context.Context, typ, originID string) (*ConnectorCred, error) {
	originID = strings.TrimSpace(originID)
	if originID == "" {
		return nil, nil
	}
	rows, err := listEnabledConnectors(ctx, typ)
	if err != nil {
		return nil, err
	}
	for _, c := range rows {
		if c.Extra.OriginID == originID {
			return c, nil
		}
	}
	return nil, nil
}

// soleEnabledConnector 该类型的唯一启用实例(明文模式单实例路由);0 或多个返回 nil。
func soleEnabledConnector(ctx context.Context, typ string) (*ConnectorCred, error) {
	rows, err := listEnabledConnectors(ctx, typ)
	if err != nil || len(rows) != 1 {
		return nil, err
	}
	return rows[0], nil
}

// touchConnectorOK 连接器最近成功收发(管理台状态派生)。
func touchConnectorOK(ctx context.Context, id uint) {
	_ = aibotrepo.NewConnectorRepo().TouchOK(ctx, id)
}
