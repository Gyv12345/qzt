-- ============================================================
-- 安全审计(sys_audit_log)+ 安全与水印菜单(2026-12-11)
-- 用途:截图/下载/上传行为记录(操作人 + IP);页面水印全局开关
--   1) sys_audit_log 审计表
--   2) sys_menu 2417「安全与水印」(876 系统配置组,sort 6)
--   3) sys_api 1002-1004
--   4) sys_role_menu (1,2417) + casbin_rule super_admin 授权(GET 列表)
--   5) sys_config 水印全局键 system.watermark.enabled(默认 0)
-- 执行方式:DBX MCP 直执行;发版重启后 Casbin LoadPolicy 生效
-- 幂等:固定 ID 区间先 DELETE 再 INSERT(菜单 2417 / API 1002-1004 / casbin 1970)
-- ============================================================

-- 1) 审计表
CREATE TABLE IF NOT EXISTS `sys_audit_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `user_id` bigint unsigned DEFAULT NULL COMMENT '操作人用户ID(免登录分享下载为 NULL)',
  `username` varchar(64) DEFAULT NULL COMMENT '操作人用户名(冗余,免登录为空)',
  `action` varchar(32) NOT NULL COMMENT '行为类型:upload/download/screenshot',
  `detail` varchar(500) DEFAULT NULL COMMENT '详情(文件名/对象/来源场景)',
  `ip` varchar(64) DEFAULT NULL COMMENT '客户端 IP',
  `user_agent` varchar(255) DEFAULT NULL COMMENT 'User-Agent',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sys_audit_log_action` (`action`),
  KEY `idx_sys_audit_log_user_id` (`user_id`),
  KEY `idx_sys_audit_log_created_at` (`created_at`),
  KEY `idx_sys_audit_log_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='行为审计表(截图/下载/上传)';

-- 2) 菜单:系统配置(876)下「安全与水印」
DELETE FROM `sys_menu` WHERE `id` = 2417;
INSERT INTO `sys_menu`
  (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`)
VALUES
  (2417, 876, '安全与水印', '/system/security', 'system/security/index', 'SafetyOutlined', 6, 1, 'system:audit:list', 1, 1, NOW(3), NOW(3), NULL);

-- 3) 接口注册
DELETE FROM `sys_api` WHERE `id` BETWEEN 1002 AND 1004;
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
  (1002, '/system/audit-logs', 'POST', '系统配置', '上报行为审计(截图/前端下载上报;仅JWT全角色可调)', NOW(3), NOW(3), NULL),
  (1003, '/system/audit-logs', 'GET', '系统配置', '行为审计列表(RBAC)', NOW(3), NOW(3), NULL),
  (1004, '/system/public-settings', 'GET', '系统配置', '公开安全设置(水印开关,免鉴权)', NOW(3), NOW(3), NULL);

-- 4) 超管授权:菜单绑定 + casbin(列表接口;POST 上报与 public-settings 免 RBAC)
DELETE FROM `sys_role_menu` WHERE `sys_role_id` = 1 AND `sys_menu_id` = 2417;
INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2417);

DELETE FROM `casbin_rule` WHERE `id` BETWEEN 1970 AND 1970;
INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
  (1970, 'p', 'super_admin', '/system/audit-logs', 'GET', '', '', '');

-- 5) 页面水印全局开关(0=关;BasicLayout 免鉴权 public-settings 读取)
DELETE FROM `sys_config` WHERE `key` = 'system.watermark.enabled';
INSERT INTO `sys_config`
  (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`, `created_at`, `updated_at`, `deleted_at`)
VALUES
  ('system', 'system.watermark.enabled', '页面水印', '0', 'bool', 0, 1, 1, 0, '开启后 admin 内容区平铺当前登录用户水印(安全与水印页管控)', NOW(3), NOW(3), NULL);

-- 6) 水印透明度(0.01~0.30,安全与水印页 Slider 调节;默认 0.08)
DELETE FROM `sys_config` WHERE `key` = 'system.watermark.opacity';
INSERT INTO `sys_config`
  (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`, `created_at`, `updated_at`, `deleted_at`)
VALUES
  ('system', 'system.watermark.opacity', '水印透明度', '0.08', 'string', 0, 1, 1, 1, '水印字色透明度(0.01~0.30),越大越明显', NOW(3), NOW(3), NULL);
