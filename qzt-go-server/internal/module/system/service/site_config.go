package service

import (
	"context"
	"errors"

	"qzt-go-server/internal/model"
	"qzt-go-server/internal/repository"
)

// site_config.go 站点信息服务。后台管理 + 前台公开读取。

// SiteConfigService 站点信息服务。
type SiteConfigService struct {
	repo *repository.SiteConfigRepo
}

func NewSiteConfigService() *SiteConfigService {
	return &SiteConfigService{repo: repository.NewSiteConfigRepo()}
}

// Get 获取站点信息(后台管理 + 前台公开均用此方法)。
func (s *SiteConfigService) Get(ctx context.Context) (*model.SysSiteConfig, error) {
	cfg, err := s.repo.Get(ctx)
	return cfg, repository.NotFoundOr(err, "站点配置不存在")
}

// UpdateSiteConfigRequest 更新站点信息请求。
// 全部字段可选:字段缺省(nil)保留原值,显式传空字符串可清空(后台分步表单需要)。
type UpdateSiteConfigRequest struct {
	SiteName     *string `json:"site_name"`
	LogoURL      *string `json:"logo_url"`
	FaviconURL   *string `json:"favicon_url"`
	HeroBadge    *string `json:"hero_badge"`
	HeroTitle    *string `json:"hero_title"`
	HeroSubtitle *string `json:"hero_subtitle"`
	HeroShotURL  *string `json:"hero_shot_url"`
	Description  *string `json:"description"`

	Theme            *string `json:"theme"`
	StatsJSON        *string `json:"stats_json"`
	ModulesJSON      *string `json:"modules_json"`
	ModulesBadge     *string `json:"modules_badge"`
	ModulesTitle     *string `json:"modules_title"`
	ModulesDesc      *string `json:"modules_desc"`
	TestimonialsJSON *string `json:"testimonials_json"`
	CtaTitle         *string `json:"cta_title"`
	CtaHighlight     *string `json:"cta_highlight"`
	CtaSubtitle      *string `json:"cta_subtitle"`

	ContactPhone   *string `json:"contact_phone"`
	ContactEmail   *string `json:"contact_email"`
	ContactAddress *string `json:"contact_address"`
	WorkHours      *string `json:"work_hours"`

	ICPBeian               *string `json:"icp_beian"`
	PublicSecurityBeian    *string `json:"public_security_beian"`
	PublicSecurityBeianURL *string `json:"public_security_beian_url"`

	Keywords      *string `json:"keywords"`
	GeoRegion     *string `json:"geo_region"`
	GeoPlacename  *string `json:"geo_placename"`
	GeoPosition   *string `json:"geo_position"`
	AnalyticsCode *string `json:"analytics_code"`
	FaqJSON       *string `json:"faq_json"`

	// SEO 主动推送(原 config seo 节)
	SeoSite        *string `json:"seo_site"`
	SeoBaiduToken  *string `json:"seo_baidu_token"`
	SeoIndexnowKey *string `json:"seo_indexnow_key"`
	SeoDailyQuota  *int    `json:"seo_daily_quota"`

	Copyright *string `json:"copyright"`
	McpURL    *string `json:"mcp_url"`
}

// Update 更新站点信息(部分更新:缺省字段保留原值,显式空值/零值覆盖)。
func (s *SiteConfigService) Update(ctx context.Context, req *UpdateSiteConfigRequest) error {
	cfg, err := s.repo.Get(ctx)
	if err != nil {
		return errors.New("站点配置不存在")
	}
	setStr := func(dst *string, src *string) {
		if src != nil {
			*dst = *src
		}
	}
	setStr(&cfg.SiteName, req.SiteName)
	setStr(&cfg.LogoURL, req.LogoURL)
	setStr(&cfg.FaviconURL, req.FaviconURL)
	setStr(&cfg.HeroBadge, req.HeroBadge)
	setStr(&cfg.HeroTitle, req.HeroTitle)
	setStr(&cfg.HeroSubtitle, req.HeroSubtitle)
	setStr(&cfg.HeroShotURL, req.HeroShotURL)
	setStr(&cfg.Description, req.Description)
	setStr(&cfg.Theme, req.Theme)
	setStr(&cfg.StatsJSON, req.StatsJSON)
	setStr(&cfg.ModulesJSON, req.ModulesJSON)
	setStr(&cfg.ModulesBadge, req.ModulesBadge)
	setStr(&cfg.ModulesTitle, req.ModulesTitle)
	setStr(&cfg.ModulesDesc, req.ModulesDesc)
	setStr(&cfg.TestimonialsJSON, req.TestimonialsJSON)
	setStr(&cfg.CtaTitle, req.CtaTitle)
	setStr(&cfg.CtaHighlight, req.CtaHighlight)
	setStr(&cfg.CtaSubtitle, req.CtaSubtitle)
	setStr(&cfg.ContactPhone, req.ContactPhone)
	setStr(&cfg.ContactEmail, req.ContactEmail)
	setStr(&cfg.ContactAddress, req.ContactAddress)
	setStr(&cfg.WorkHours, req.WorkHours)
	setStr(&cfg.ICPBeian, req.ICPBeian)
	setStr(&cfg.PublicSecurityBeian, req.PublicSecurityBeian)
	setStr(&cfg.PublicSecurityBeianURL, req.PublicSecurityBeianURL)
	setStr(&cfg.Keywords, req.Keywords)
	setStr(&cfg.GeoRegion, req.GeoRegion)
	setStr(&cfg.GeoPlacename, req.GeoPlacename)
	setStr(&cfg.GeoPosition, req.GeoPosition)
	setStr(&cfg.AnalyticsCode, req.AnalyticsCode)
	setStr(&cfg.FaqJSON, req.FaqJSON)
	setStr(&cfg.SeoSite, req.SeoSite)
	setStr(&cfg.SeoBaiduToken, req.SeoBaiduToken)
	setStr(&cfg.SeoIndexnowKey, req.SeoIndexnowKey)
	if req.SeoDailyQuota != nil {
		cfg.SeoDailyQuota = *req.SeoDailyQuota
	}
	setStr(&cfg.Copyright, req.Copyright)
	setStr(&cfg.McpURL, req.McpURL)
	return s.repo.Update(ctx, cfg)
}
