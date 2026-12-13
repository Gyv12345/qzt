-- aibot_connector.sql aibot 二期:连接器实例化(多实例模型)——渠道配置从「固定三卡片/每类型一行」
-- 重构为「连接器列表/同类型多实例」:两个服务号、多个企微账号并存;新渠道只加 type 值。
-- 数据迁移:sys_oauth_config 的 aibot_mp_sub/aibot_mp_svc/aibot_wecom_kf 三行迁入本表(幂等,凭证原样搬迁);
-- 迁移后 sys_oauth_config 的 aibot_* 三行弃用保留(后端不再读;由 demo_reset 备份回填机制自然携带,无害)。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + INSERT...SELECT WHERE NOT EXISTS)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < aibot_connector.sql。
-- 配置持久:aibot_connector 不进基线内容段(每周重置免疫,同 aibot_config 口径);建表段进基线。

CREATE TABLE IF NOT EXISTS `aibot_connector` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `type` varchar(20) NOT NULL COMMENT '连接器类型(mp_sub/mp_svc/wecom_kf,新增渠道追加)',
  `name` varchar(100) NOT NULL COMMENT '实例显示名',
  `app_id` varchar(128) NOT NULL DEFAULT '' COMMENT 'appid或corpid(回调匹配实例)',
  `secret` varchar(255) NOT NULL DEFAULT '' COMMENT '凭证secret',
  `extra` text COMMENT '扩展配置JSON(token/aes_key/open_kf_ids)',
  `enabled` tinyint NOT NULL DEFAULT '0' COMMENT '1启用0停用',
  `last_ok_at` bigint NOT NULL DEFAULT '0' COMMENT '最近成功收发时间(unix秒)',
  `remark` varchar(255) NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_aibot_connector_type` (`type`),
  KEY `idx_aibot_connector_appid` (`app_id`),
  KEY `idx_aibot_connector_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手连接器实例(同类型多实例,回调按appid匹配)';

-- 迁移:旧 sys_oauth_config aibot_* 三行 → aibot_connector(凭证原样搬迁;幂等,以 appid+type 防重)
INSERT INTO `aibot_connector` (`type`, `name`, `app_id`, `secret`, `extra`, `enabled`, `remark`, `created_at`, `updated_at`)
SELECT 'mp_sub', '订阅号(迁移)', o.app_id, o.app_secret, COALESCE(NULLIF(o.extra, ''), '{}'), o.enabled, '迁自 sys_oauth_config', NOW(3), NOW(3)
FROM `sys_oauth_config` o
WHERE o.provider = 'aibot_mp_sub' AND o.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM `aibot_connector` c WHERE c.type = 'mp_sub' AND c.app_id = o.app_id AND c.deleted_at IS NULL);

INSERT INTO `aibot_connector` (`type`, `name`, `app_id`, `secret`, `extra`, `enabled`, `remark`, `created_at`, `updated_at`)
SELECT 'mp_svc', '服务号(迁移)', o.app_id, o.app_secret, COALESCE(NULLIF(o.extra, ''), '{}'), o.enabled, '迁自 sys_oauth_config', NOW(3), NOW(3)
FROM `sys_oauth_config` o
WHERE o.provider = 'aibot_mp_svc' AND o.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM `aibot_connector` c WHERE c.type = 'mp_svc' AND c.app_id = o.app_id AND c.deleted_at IS NULL);

INSERT INTO `aibot_connector` (`type`, `name`, `app_id`, `secret`, `extra`, `enabled`, `remark`, `created_at`, `updated_at`)
SELECT 'wecom_kf', '企微客服(迁移)', o.app_id, o.app_secret, COALESCE(NULLIF(o.extra, ''), '{}'), o.enabled, '迁自 sys_oauth_config', NOW(3), NOW(3)
FROM `sys_oauth_config` o
WHERE o.provider = 'aibot_wecom_kf' AND o.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM `aibot_connector` c WHERE c.type = 'wecom_kf' AND c.app_id = o.app_id AND c.deleted_at IS NULL);


-- ── aibot 连接器 CRUD casbin/sys_api(2026-12-05;旧 /aibot/channels 端点退役) ──
DELETE FROM `sys_menu_api` WHERE `sys_api_id` = 933;
DELETE FROM `sys_api` WHERE `id` = 933 AND `path` = '/aibot/channels';
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES
  (937, '/aibot/connectors', 'GET', 'aibot', 'AI助手连接器列表'),
  (938, '/aibot/connectors', 'POST', 'aibot', 'AI助手连接器新建')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v0` = 'super_admin' AND `v1` IN ('/aibot/connectors', '/aibot/connectors/:id', '/aibot/connectors/:id/delete');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/aibot/connectors', 'GET'),
  ('p', 'super_admin', '/aibot/connectors', 'POST'),
  ('p', 'super_admin', '/aibot/connectors/:id', 'PUT'),
  ('p', 'super_admin', '/aibot/connectors/:id/delete', 'POST');

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (2414, 937), (2414, 938);
