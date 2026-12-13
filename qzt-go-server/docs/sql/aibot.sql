-- aibot.sql AI 获客助手:对话机器人(官网挂件/公众号双号/企微微信客服)+kb RAG+线索落 P3 池。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + INSERT IGNORE/INSERT...SELECT WHERE NOT EXISTS + 先删后插固定授权)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < aibot.sql。
-- ID 区间:sys_api 931-933,sys_menu 2413-2414(挂 980 营销目录,当前最大 api=930/menu=2412,仅授 super_admin 角色 1)。
-- 配置持久策略:aibot_* 6 张表结构在本文件(须进基线保证新部署有表),但表内容不进基线种子
--   → demoWeeklyReset 每周一重放基线只 DROP+CREATE 不清数据,配置(话术/开关/渠道凭证)重置免疫。
--   sys_oauth_config 的 3 个 provider 种子行照常进基线(该表在 demo_reset 备份回填名单,凭证填后同样免疫)。
--   公开端点(/aibot/public/*)不登记 sys_api(同 marketing/public 免鉴权口径)。

-- ── 1. 建表(6 张) ──

CREATE TABLE IF NOT EXISTS `aibot_config` (
  `key` varchar(64) NOT NULL COMMENT '配置键',
  `value` text COMMENT '配置值(话术为大段文本)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`key`),
  KEY `idx_aibot_config_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手运行配置(不走sys_config,重置免疫)';

CREATE TABLE IF NOT EXISTS `aibot_visitor` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `channel` varchar(20) NOT NULL COMMENT '来源渠道(web/mp_sub/mp_svc/wecom_kf)',
  `channel_uid` varchar(64) NOT NULL COMMENT '渠道内唯一标识',
  `name` varchar(64) DEFAULT NULL COMMENT '称呼',
  `company` varchar(255) DEFAULT NULL COMMENT '公司',
  `contact` varchar(100) DEFAULT NULL COMMENT '联系方式',
  `profile_json` text COMMENT '画像JSON',
  `intent` varchar(4) DEFAULT NULL COMMENT '意向等级A/B/C/D',
  `intent_reason` varchar(100) DEFAULT NULL COMMENT '定级原因',
  `red_flag` varchar(100) DEFAULT NULL COMMENT '红旗说明',
  `pool_lead_id` bigint unsigned DEFAULT NULL COMMENT '关联线索池行ID',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_aibot_visitor_channel` (`channel`, `channel_uid`),
  KEY `idx_aibot_visitor_intent` (`intent`),
  KEY `idx_aibot_visitor_pool_lead` (`pool_lead_id`),
  KEY `idx_aibot_visitor_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手访客(渠道身份+画像+意向)';

CREATE TABLE IF NOT EXISTS `aibot_message` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `visitor_id` bigint unsigned NOT NULL COMMENT '访客ID',
  `role` varchar(12) NOT NULL COMMENT 'user/assistant',
  `content` text NOT NULL COMMENT '内容',
  `channel` varchar(20) DEFAULT NULL COMMENT '渠道(冗余)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_aibot_message_visitor` (`visitor_id`, `id`),
  KEY `idx_aibot_message_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手对话消息';

CREATE TABLE IF NOT EXISTS `aibot_dedup` (
  `msg_id` varchar(128) NOT NULL COMMENT '渠道消息ID(渠道前缀+原生ID)',
  `seen_at` bigint DEFAULT NULL COMMENT '首次见到时间(unix秒)',
  PRIMARY KEY (`msg_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手渠道消息幂等去重(7天清理)';

CREATE TABLE IF NOT EXISTS `aibot_qualify` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `visitor_id` bigint unsigned NOT NULL COMMENT '访客ID',
  `asked_form` tinyint(1) DEFAULT '0' COMMENT '已问形态',
  `answered_form` tinyint(1) DEFAULT '0' COMMENT '已答形态',
  `asked_budget` tinyint(1) DEFAULT '0' COMMENT '已问预算',
  `answered_budget` tinyint(1) DEFAULT '0' COMMENT '已答预算',
  `asked_timeline` tinyint(1) DEFAULT '0' COMMENT '已问上线时间',
  `answered_timeline` tinyint(1) DEFAULT '0' COMMENT '已答上线时间',
  `contact_asked` tinyint(1) DEFAULT '0' COMMENT '已邀请留资',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_aibot_qualify_visitor` (`visitor_id`),
  KEY `idx_aibot_qualify_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手三连问状态';

CREATE TABLE IF NOT EXISTS `aibot_takeover` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `visitor_id` bigint unsigned NOT NULL COMMENT '访客ID',
  `taken_at` bigint DEFAULT NULL COMMENT '接管时间(unix秒)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_aibot_takeover_visitor` (`visitor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手人工接管(转人工后停自动回)';

-- ── 2. 渠道凭证种子(sys_oauth_config 3 provider,enabled=0 待配置) ──

INSERT INTO `sys_oauth_config` (`provider`, `name`, `enabled`, `app_id`, `app_secret`, `extra`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot_mp_sub', 'AI助手-订阅号', 0, '', '', '{"token":"","aes_key":""}', '官网 AI 助手订阅号渠道(AppID/AppSecret+回调Token/EncodingAESKey)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_oauth_config` WHERE `provider` = 'aibot_mp_sub');

INSERT INTO `sys_oauth_config` (`provider`, `name`, `enabled`, `app_id`, `app_secret`, `extra`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot_mp_svc', 'AI助手-服务号', 0, '', '', '{"token":"","aes_key":""}', '官网 AI 助手服务号渠道(回调+客服消息下发)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_oauth_config` WHERE `provider` = 'aibot_mp_svc');

INSERT INTO `sys_oauth_config` (`provider`, `name`, `enabled`, `app_id`, `app_secret`, `extra`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot_wecom_kf', 'AI助手-企微客服', 0, '', '', '{"token":"","aes_key":"","open_kf_ids":[]}', 'AI 助手企微微信客服渠道(app_id=企业ID, secret=微信客服应用secret)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_oauth_config` WHERE `provider` = 'aibot_wecom_kf');

-- ── 3. sys_api 931-933(管理端点;公开端点不登记) ──

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES
  (931, '/aibot/visitors', 'GET', 'aibot', 'AI助手访客分页'),
  (932, '/aibot/config', 'GET', 'aibot', 'AI助手配置读取'),
  (933, '/aibot/channels', 'GET', 'aibot', 'AI助手渠道凭证状态')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

-- POST 类写端点(visitors/:id 详情/config 保存/channels save)由菜单+casbin 覆盖,
-- sys_api 只登记 GET 查询面(casbin p 规则含 POST 路径,见第 5 节)。

-- ── 4. sys_menu 2413-2414(挂 980 营销目录) + role_menu ──

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT 2413, 980, 'AI助手', '/aibot', 'aibot/index', 'RobotOutlined', 5, 1, 'aibot:visitor:list', 1, 1, NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = 2413);

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT 2414, 980, 'AI助手设置', '/aibot/setting', 'aibot/setting/index', 'SettingOutlined', 6, 1, 'aibot:config:manage', 1, 1, NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = 2414);

INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2413), (1, 2414);

-- ── 5. casbin(super_admin 全部 aibot 管理端点;先删固定路径后插) ──

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v0` = 'super_admin' AND `v1` IN (
  '/aibot/visitors', '/aibot/visitors/:id', '/aibot/config', '/aibot/channels', '/aibot/channels/:provider/save'
);
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/aibot/visitors', 'GET'),
  ('p', 'super_admin', '/aibot/visitors/:id', 'GET'),
  ('p', 'super_admin', '/aibot/config', 'GET'),
  ('p', 'super_admin', '/aibot/config', 'POST'),
  ('p', 'super_admin', '/aibot/channels', 'GET'),
  ('p', 'super_admin', '/aibot/channels/:provider/save', 'POST');

-- ── 6. sys_menu_api(菜单↔API 关联,先删区间后插) ──

DELETE FROM `sys_menu_api` WHERE `sys_menu_id` IN (2413, 2414) OR `sys_api_id` BETWEEN 931 AND 933;
INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2413, 931),
  (2414, 932), (2414, 933);
