-- ============================================================================
-- mp_sync_published_20261215.sql — 信源管理「文章创作」同步公众号已群发图文
-- 日期: 2026-12-15
-- 用途:
--   1) mp_article 加三列(wx_publish_id 同步防重键 / wx_url 公开链接 / published_at 群发时间)
--   2) 新 API sys_api 1017 POST /mp/articles/sync-published(从公众号永久素材库
--      material/batchget_material 拉已群发图文,个人订阅号无 freepublish 权限实测 48001)
--   3) 页面按钮 sys_menu 2439「同步已发布」(挂 2424 信源管理,权限码 mp:article:sync)
--   4) 超管 casbin 保底规则
-- 幂等: 全部 IF NOT EXISTS / INSERT IGNORE,可重复执行
-- 执行方式: DBX MCP 或 mysql CLI 直接运行;执行后需重启后端(Casbin LoadPolicy)
-- ============================================================================

USE `qztgo`;

-- 1. mp_article 加列(已存在则跳过——用 IF NOT EXISTS 判列的 ALTER 仅 MySQL 8.0+ 支持,退化为过程化检查)
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'qztgo' AND TABLE_NAME = 'mp_article' AND COLUMN_NAME = 'wx_publish_id');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `mp_article` ADD COLUMN `wx_publish_id` varchar(64) NOT NULL DEFAULT '''' COMMENT ''公众号已群发文章标识(永久素材 media_id,同步防重)'' AFTER `wx_media_id`',
  'SELECT ''wx_publish_id 已存在''');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'qztgo' AND TABLE_NAME = 'mp_article' AND COLUMN_NAME = 'wx_url');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `mp_article` ADD COLUMN `wx_url` varchar(500) NOT NULL DEFAULT '''' COMMENT ''公众号文章公开链接'' AFTER `wx_publish_id`',
  'SELECT ''wx_url 已存在''');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'qztgo' AND TABLE_NAME = 'mp_article' AND COLUMN_NAME = 'published_at');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `mp_article` ADD COLUMN `published_at` datetime(3) NULL COMMENT ''公众号发布/群发时间'' AFTER `pushed_at`',
  'SELECT ''published_at 已存在''');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. 新 API 1017(同步已群发图文)
INSERT IGNORE INTO `sys_api` (id, method, path, `group`, description, created_at, updated_at) VALUES
(1017, 'POST', '/mp/articles/sync-published', 'mp', '信源管理-文章创作:从公众号永久素材库同步已群发图文(按素材 media_id 防重)', NOW(3), NOW(3));

-- 3. 按钮 2439 挂在信源管理(2424)下 + 页面(2424)读挂载
INSERT IGNORE INTO `sys_menu` (id, name, parent_id, type, permission, sort, created_at, updated_at) VALUES
(2439, '同步已发布', 2424, 2, 'mp:article:sync', 9, NOW(3), NOW(3));
INSERT IGNORE INTO `sys_menu_api` (sys_menu_id, sys_api_id) VALUES (2424, 1017), (2439, 1017);

-- 4. 超管 casbin 保底(超管实际由中间件短路放行,规则保底一致性)
INSERT IGNORE INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES ('p', 'super_admin', '/mp/articles/sync-published', 'POST');
