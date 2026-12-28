-- ======================================================================
-- geo_search_mode_20261227.sql — GEO 平台联网搜索口径(2026-12-27)
--
-- 用途:
--   1. geo_platform 加 search_mode 列: 平台联网搜索口径
--      (none=纯对话记忆口径 / dashscope/hunyuan/zhipu/kimi/volc/qianfan/deepseek=联网)。
--      真实 AI 搜索「先检索再回答」, 纯 chat 只测模型记忆且引用 URL 多为幻觉——
--      两口径不可混统计。各平台触发参数形态见 geo/service/searchmode.go 注释。
--   2. geo_result 加 search_mode 列: 结果条目落口径快照(平台配置事后可改, 历史以此为准)。
--
-- 执行方式: DBX MCP(database=qztgo)。条件式 ALTER, 可重复执行。
-- 需重启 qzt-server: 是(代码随本 SQL 同版发布)。
-- 基线同步: docs/sql/qztgo.sql 的 geo_platform / geo_result CREATE TABLE 已同步加列。
-- ======================================================================

-- 1. geo_platform.search_mode
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'geo_platform' AND COLUMN_NAME = 'search_mode');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `geo_platform` ADD COLUMN `search_mode` varchar(32) NOT NULL DEFAULT ''none'' COMMENT ''联网搜索口径(none/各平台模式)'' AFTER `model`',
  'SELECT ''geo_platform.search_mode 已存在, 跳过''');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. geo_result.search_mode(口径快照)
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'geo_result' AND COLUMN_NAME = 'search_mode');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `geo_result` ADD COLUMN `search_mode` varchar(32) NOT NULL DEFAULT ''none'' COMMENT ''联网搜索口径快照'' AFTER `competitors`',
  'SELECT ''geo_result.search_mode 已存在, 跳过''');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
