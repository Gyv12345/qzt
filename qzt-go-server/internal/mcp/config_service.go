package mcp

import (
	syservice "qzt-go-server/internal/module/system/service"
)

// config_service.go MCP tools 调用的系统配置 service 封装。
// 复用 system service,简化参数。

// ── 企业微信(OAuth) ──

func newOauthSvc() *syservice.OauthConfigService { return syservice.NewOauthConfigService() }

type oauthCreateReq struct {
	Provider    string
	Name        string
	AppID       string
	AppSecret   string
	AgentID     string
	RedirectURI string
}

func (r *oauthCreateReq) toService() *syservice.CreateOauthConfigRequest {
	return &syservice.CreateOauthConfigRequest{
		Provider: r.Provider, Name: r.Name, AppID: r.AppID, AppSecret: r.AppSecret,
		AgentID: r.AgentID, RedirectURI: r.RedirectURI,
	}
}

type oauthUpdateReq struct {
	Name        string
	AppID       string
	AppSecret   string
	AgentID     string
	RedirectURI string
	Extra       string
	Sort        int
	Remark      string
}

func (r *oauthUpdateReq) toService() *syservice.UpdateOauthConfigRequest {
	return &syservice.UpdateOauthConfigRequest{
		Name: r.Name, AppID: r.AppID, AppSecret: r.AppSecret,
		AgentID: r.AgentID, RedirectURI: r.RedirectURI, Extra: r.Extra, Sort: r.Sort, Remark: r.Remark,
	}
}

// ── 站点设置 ──

func newSiteSvc() *syservice.SiteConfigService { return syservice.NewSiteConfigService() }

type siteUpdateReq struct {
	SiteName               string
	LogoURL                string
	FaviconURL             string
	Description            string
	HeroBadge              string
	HeroTitle              string
	HeroSubtitle           string
	HeroShotURL            string
	ContactPhone           string
	ContactEmail           string
	ContactAddress         string
	WorkHours              string
	ICPBeian               string
	PublicSecurityBeian    string
	PublicSecurityBeianURL string
	Keywords               string
	GeoRegion              string
	GeoPlacename           string
	GeoPosition            string
	AnalyticsCode          string
	FaqJSON                string
	Copyright              string
	McpURL                 string
}

// optPtr 把 MCP 传参里的空串视为「未传」(不修改原值), 与旧版部分更新语义一致。
func optPtr(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

func (r *siteUpdateReq) toService() *syservice.UpdateSiteConfigRequest {
	return &syservice.UpdateSiteConfigRequest{
		SiteName: optPtr(r.SiteName), LogoURL: optPtr(r.LogoURL), FaviconURL: optPtr(r.FaviconURL),
		Description: optPtr(r.Description),
		HeroBadge:   optPtr(r.HeroBadge), HeroTitle: optPtr(r.HeroTitle), HeroSubtitle: optPtr(r.HeroSubtitle),
		HeroShotURL: optPtr(r.HeroShotURL),
		ContactPhone: optPtr(r.ContactPhone), ContactEmail: optPtr(r.ContactEmail),
		ContactAddress: optPtr(r.ContactAddress), WorkHours: optPtr(r.WorkHours),
		ICPBeian: optPtr(r.ICPBeian), PublicSecurityBeian: optPtr(r.PublicSecurityBeian),
		PublicSecurityBeianURL: optPtr(r.PublicSecurityBeianURL),
		Keywords:               optPtr(r.Keywords), AnalyticsCode: optPtr(r.AnalyticsCode), Copyright: optPtr(r.Copyright),
		GeoRegion: optPtr(r.GeoRegion), GeoPlacename: optPtr(r.GeoPlacename), GeoPosition: optPtr(r.GeoPosition),
		FaqJSON: optPtr(r.FaqJSON),
		McpURL:  optPtr(r.McpURL),
	}
}

// _ 避免 model unused
