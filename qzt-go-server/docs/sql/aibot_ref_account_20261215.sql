-- ============================================================================
-- aibot_ref_account_20261215.sql — AI助手渠道接入引用信源管理账号(凭据一处维护)
-- 日期: 2026-12-15
-- 背景: 信源管理(/mp 账号管理)与 AI助手设置(/aibot/setting 渠道接入)此前都要填
--       公众号 AppID/Secret,同一账号配两遍。本迁移后连接器可传 ref_account_id
--       引用信源管理账号,secret 留空运行时自动取——信源管理成为公众号凭据唯一真源。
-- 幂等: IF NOT EXISTS 判列,可重复执行;执行后需重启后端
-- ============================================================================

USE `qztgo`;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'qztgo' AND TABLE_NAME = 'aibot_connector' AND COLUMN_NAME = 'ref_account_id');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `aibot_connector` ADD COLUMN `ref_account_id` bigint unsigned NOT NULL DEFAULT 0 COMMENT ''引用mp_account(信源管理)账号ID;secret留空时运行时取其secret'' AFTER `secret`',
  'SELECT ''ref_account_id 已存在''');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
