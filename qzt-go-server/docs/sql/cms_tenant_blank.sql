-- =====================================================================
-- 私有化部署(tenant 模式)官网内容清场脚本
--
-- 用途: 客户私有化实例执行 qztgo.sql 基线后, 用本脚本清掉行简官网示例内容:
--   1) sys_site_config 重置为中性默认值(站名/描述/Hero/优势/数字/CTA/联系/SEO/FAQ 全部清空)
--   2) 清空 CMS 示例内容: 单页 / 文章 / 文章版本 / 分类 / 标签 / 首页精选 / 推送日志 / 埋点
--   3) 首页板块表(cms_homepage_module)保留 3 行并启用(产品/合作伙伴/团队; 无精选则不展示)
--
-- ⚠️ 仅在客户私有化实例执行, 切勿在行简官方生产库执行!
-- 配合 CMS 构建期开关: NEXT_PUBLIC_SITE_MODE=tenant npm run build (见 qzt-go-cms/README.md)
--
-- 执行方式: mysql -u<user> -p qztgo < cms_tenant_blank.sql
-- =====================================================================

UPDATE `sys_site_config`
SET `site_name` = '企业官网',
    `logo_url` = '',
    `favicon_url` = '',
    `hero_title` = '',
    `hero_subtitle` = '',
    `hero_shot_url` = '',
    `hero_badge` = '',
    `description` = '',
    `theme` = 'light-clean',
    `stats_json` = '[]',
    `modules_json` = '[]',
    `modules_badge` = '',
    `modules_title` = '',
    `modules_desc` = '',
    `testimonials_json` = NULL,
    `cta_title` = '',
    `cta_highlight` = '',
    `cta_subtitle` = '',
    `contact_phone` = '',
    `contact_email` = '',
    `contact_address` = '',
    `work_hours` = '',
    `icp_beian` = '',
    `public_security_beian` = '',
    `public_security_beian_url` = '',
    `keywords` = '',
    `analytics_code` = '',
    `copyright` = '',
    `mcp_url` = '',
    `geo_region` = '',
    `geo_placename` = '',
    `geo_position` = '',
    `faq_json` = NULL,
    `seo_site` = '',
    `seo_baidu_token` = '',
    `seo_indexnow_key` = '',
    `updated_at` = NOW(3)
WHERE `id` = 1;

-- CMS 示例内容清空(单页 about/demo/privacy/docs、文章、分类、标签、首页精选等)
DELETE FROM `cms_page`;
DELETE FROM `cms_article_tag`;
DELETE FROM `cms_article_version`;
DELETE FROM `cms_article`;
DELETE FROM `cms_tag`;
DELETE FROM `cms_category`;
DELETE FROM `cms_push_log`;
DELETE FROM `cms_track_event`;
DELETE FROM `cms_homepage_feature`;
UPDATE `cms_homepage_module` SET `enabled` = 1;

-- 说明: 产品(官网精选)/客户(合作伙伴)/团队(用户)属于业务数据, 请客户在 admin 对应模块中
-- 按需清理或重新录入; 首页「上官网」开关控制其是否在官网公开展示。
-- 另: crm_public 的联系表单留资会写入客户/线索, 清场后请确认公海池等 CRM 基础配置可用。
