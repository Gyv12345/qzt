// externalcontact.go 企微「客户联系」(外部联系人)服务端 API 封装,SCRM 客户同步用。
//
// 注意:本组接口必须用「客户联系 Secret」换来的 access_token(企微后台客户联系页面的
// secret,与自建应用 secret 不同),调用方用 WECOM_EXTERNAL_SECRET 构造独立 Client:
//
//	wecom.NewClient(Config{CorpID: corpid, Secret: extSecret})
//
// corpid 复用 sys_oauth_config provider=wecom 行的 AppID(企微主配置)。
package wecom

import (
	"context"
	"fmt"
	"net/url"
)

// ── get_follow_user_list ──

// getFollowUserListResponse 获取配置了客户联系功能的成员列表响应。
// 官方响应结构为顶层 follow_user 数组(60020 报错响应同形确认),不是 data.userid 嵌套。
type getFollowUserListResponse struct {
	ErrCode    int      `json:"errcode"`
	ErrMsg     string   `json:"errmsg"`
	FollowUser []string `json:"follow_user"`
}

// GetFollowUserList 获取配置了客户联系功能的企业成员列表。
func (c *Client) GetFollowUserList(ctx context.Context) ([]string, error) {
	token, err := c.GetAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	u := fmt.Sprintf("%s/externalcontact/get_follow_user_list?access_token=%s", apiBase, url.QueryEscape(token))
	var resp getFollowUserListResponse
	if err := c.httpGetJSON(ctx, u, &resp); err != nil {
		return nil, fmt.Errorf("获取企微客户联系成员列表失败: %w", err)
	}
	if resp.ErrCode != 0 {
		return nil, fmt.Errorf("企业微信返回错误: errcode=%d errmsg=%s", resp.ErrCode, resp.ErrMsg)
	}
	return resp.FollowUser, nil
}

// ── externalcontact/list ──

type externalContactListResponse struct {
	ErrCode         int      `json:"errcode"`
	ErrMsg          string   `json:"errmsg"`
	ExternalUserIDs []string `json:"external_userid"`
}

// GetExternalContactList 获取指定成员的客户列表(external_userid 集合)。
func (c *Client) GetExternalContactList(ctx context.Context, userID string) ([]string, error) {
	token, err := c.GetAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	u := fmt.Sprintf("%s/externalcontact/list?access_token=%s&userid=%s",
		apiBase, url.QueryEscape(token), url.QueryEscape(userID))
	var resp externalContactListResponse
	if err := c.httpGetJSON(ctx, u, &resp); err != nil {
		return nil, fmt.Errorf("获取企微客户列表失败: %w", err)
	}
	if resp.ErrCode == 84061 {
		return nil, nil // 84061 not external contact: 该成员尚未添加过任何外部客户,等价空列表
	}
	if resp.ErrCode != 0 {
		return nil, fmt.Errorf("企业微信返回错误: errcode=%d errmsg=%s", resp.ErrCode, resp.ErrMsg)
	}
	return resp.ExternalUserIDs, nil
}

// ── externalcontact/get ──

// ExternalFollowUser 客户详情里单条跟进记录(哪个企微员工添加/跟进的)。
// 手机号企微不直接给(隐私),只有员工手填的备注手机号 remark_mobiles——自动绑定的撞库依据。
type ExternalFollowUser struct {
	UserID         string   `json:"userid"`           // 跟进成员 userid
	Remark         string   `json:"remark"`           // 该成员对此客户的备注(常填真实姓名)
	Description    string   `json:"description"`      // 描述
	RemarkCorpName string   `json:"remark_corp_name"` // 备注企业名称
	RemarkMobiles  []string `json:"remark_mobiles"`   // 备注手机号(数组,员工手填)
	AddWay         int      `json:"add_way"`          // 此成员添加此客户的来源(1扫码 2搜手机号 3名片分享 8群聊等)
	CreateTime     int64    `json:"createtime"`       // 添加时间(秒)
}

// ExternalContactDetail 企微外部联系人详情(externalcontact/get 返回裁剪)。
type ExternalContactDetail struct {
	ExternalUserID string               `json:"external_userid"`
	Name           string               `json:"name"`      // 客户昵称
	Type           int                  `json:"type"`      // 1=微信用户 2=企业微信用户
	Position       string               `json:"position"`  // 企业微信用户才有的职位
	CorpName       string               `json:"corp_name"` // 企业微信用户的企业简称
	FollowUser     []ExternalFollowUser `json:"follow_user"`
}

// externalContactGetResponse:follow_user 在响应顶层(与 external_contact 并列),不在其内部。
type externalContactGetResponse struct {
	ErrCode         int                   `json:"errcode"`
	ErrMsg          string                `json:"errmsg"`
	ExternalContact ExternalContactDetail `json:"external_contact"`
	FollowUser      []ExternalFollowUser  `json:"follow_user"`
}

// GetExternalContact 获取单个客户详情(含跟进人/备注手机号)。
// 注意:官方文档写 POST body,但实测企微实现只认 GET + external_userid query 参数
// (POST body 报 40058 missing field),故走 GET。
func (c *Client) GetExternalContact(ctx context.Context, externalUserID string) (*ExternalContactDetail, error) {
	token, err := c.GetAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	u := fmt.Sprintf("%s/externalcontact/get?access_token=%s&external_userid=%s",
		apiBase, url.QueryEscape(token), url.QueryEscape(externalUserID))
	var resp externalContactGetResponse
	if err := c.httpGetJSON(ctx, u, &resp); err != nil {
		return nil, fmt.Errorf("获取企微客户详情失败: %w", err)
	}
	if resp.ErrCode != 0 {
		return nil, fmt.Errorf("企业微信返回错误: errcode=%d errmsg=%s", resp.ErrCode, resp.ErrMsg)
	}
	resp.ExternalContact.ExternalUserID = externalUserID
	resp.ExternalContact.FollowUser = resp.FollowUser
	return &resp.ExternalContact, nil
}
