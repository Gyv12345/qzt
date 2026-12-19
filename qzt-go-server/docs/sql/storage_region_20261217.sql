-- ======================================================================
-- 增量段 sys_storage_config 补 OSS Region / 签名版本(2026-12-17)
-- 背景:config.storage 分节收口,Region/SignatureVersion 是 OSS 账号级属性,
--       原先只能从 yaml(.env 注入)读;改由「文件存储」页维护。
-- 执行:幂等(先查 information_schema),可重复执行;
--       DBX MCP 或 mysql 客户端对 qztgo 库执行;已同步进 docs/sql/qztgo.sql 基线尾部。
-- ======================================================================
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_storage_config' AND COLUMN_NAME = 'oss_region');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_storage_config` ADD COLUMN `oss_region` varchar(64) NOT NULL DEFAULT '''' COMMENT ''OSS Region'' AFTER `oss_private_custom_domain`', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_storage_config' AND COLUMN_NAME = 'oss_signature_version');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_storage_config` ADD COLUMN `oss_signature_version` varchar(8) NOT NULL DEFAULT ''v1'' COMMENT ''OSS 签名版本(v1/v4)'' AFTER `oss_region`', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
-- ======================================================================
