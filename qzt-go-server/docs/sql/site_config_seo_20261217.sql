-- ======================================================================
-- 增量段 sys_site_config 补 SEO 主动推送字段(2026-12-17)
-- 背景:config.seo 分节收口,推送配置改由「官网内容→官网设置」页维护。
-- 字段:seo_site(URL前缀+域名白名单)/ seo_baidu_token / seo_indexnow_key / seo_daily_quota。
-- 执行:幂等(先查 information_schema),可重复执行;已同步进 docs/sql/qztgo.sql 基线尾部。
-- ======================================================================
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_site');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_site` varchar(255) NOT NULL DEFAULT '''' COMMENT ''SEO推送站点根地址(URL前缀+域名白名单)''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_baidu_token');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_baidu_token` varchar(255) NOT NULL DEFAULT '''' COMMENT ''百度主动推送token''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_indexnow_key');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_indexnow_key` varchar(255) NOT NULL DEFAULT '''' COMMENT ''IndexNow密钥''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_daily_quota');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_daily_quota` int NOT NULL DEFAULT 10 COMMENT ''每日百度推送上限''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
-- ======================================================================
