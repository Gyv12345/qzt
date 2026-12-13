-- marketing_forms.sql P3 全渠道线索中心:表单渠道表 + 线索池表 + 菜单(sys_menu 2411-2412) + 接口权限(sys_api 924-930 + casbin super_admin)。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + ON DUPLICATE KEY + INSERT IGNORE + 先删后插固定授权)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < marketing_forms.sql。
-- ID 区间:sys_api 924-930,sys_menu 2411-2412(挂 980 营销目录,与既有口径一致仅授 super_admin 角色 1)。

-- ======================================================================
-- 1. 建表 marketing_form_channel + marketing_pool_lead
-- ======================================================================

CREATE TABLE IF NOT EXISTS `marketing_form_channel` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) NOT NULL COMMENT '渠道名(转CRM线索时作为来源source)',
  `token` varchar(64) NOT NULL COMMENT '提交凭证(URL路径段,32位随机hex)',
  `remark` varchar(255) NULL DEFAULT NULL COMMENT '备注',
  `enabled` tinyint NOT NULL DEFAULT 1 COMMENT '1启用 0停用(停用后公开提交拒绝)',
  `created_by` bigint unsigned NULL DEFAULT NULL COMMENT '创建人',
  `created_at` datetime(3) NULL DEFAULT NULL,
  `updated_at` datetime(3) NULL DEFAULT NULL,
  `deleted_at` datetime(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_token` (`token`),
  KEY `idx_enabled` (`enabled`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '表单渠道(P3全渠道线索中心)';

CREATE TABLE IF NOT EXISTS `marketing_pool_lead` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `channel_id` bigint unsigned NOT NULL COMMENT '渠道ID',
  `channel_name` varchar(64) NOT NULL COMMENT '渠道名(冗余)',
  `name` varchar(64) NOT NULL COMMENT '姓名',
  `phone` varchar(30) NULL DEFAULT NULL COMMENT '电话',
  `email` varchar(100) NULL DEFAULT NULL COMMENT '邮箱',
  `company` varchar(255) NULL DEFAULT NULL COMMENT '公司',
  `message` text NULL COMMENT '留言内容',
  `source_url` varchar(255) NULL DEFAULT NULL COMMENT '提交来源页URL',
  `ip` varchar(64) NULL DEFAULT NULL COMMENT '提交IP',
  `status` tinyint NOT NULL DEFAULT 0 COMMENT '0待处理 1已转CRM 2已忽略',
  `crm_lead_id` bigint unsigned NULL DEFAULT NULL COMMENT '转化后的CRM线索ID',
  `created_at` datetime(3) NULL DEFAULT NULL,
  `updated_at` datetime(3) NULL DEFAULT NULL,
  `deleted_at` datetime(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_channel` (`channel_id`),
  KEY `idx_status` (`status`),
  KEY `idx_phone` (`phone`),
  KEY `idx_crm_lead` (`crm_lead_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '表单渠道线索池(P3全渠道线索中心)';

-- ======================================================================
-- 2. sys_api 924-930(公开提交端点不登记 sys_api,同 mall/public 口径)
-- ======================================================================

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (924, '/marketing/channels', 'GET', 'marketing', '表单渠道列表(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (925, '/marketing/channels', 'POST', 'marketing', '创建表单渠道(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (926, '/marketing/channels/:id', 'PUT', 'marketing', '编辑表单渠道(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (927, '/marketing/channels/:id', 'DELETE', 'marketing', '删除表单渠道(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (928, '/marketing/pool-leads', 'GET', 'marketing', '线索池分页(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (929, '/marketing/pool-leads/:id/convert', 'POST', 'marketing', '池线索转CRM(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (930, '/marketing/pool-leads/:id/ignore', 'POST', 'marketing', '忽略池线索(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

-- ======================================================================
-- 3. casbin(super_admin 全量 7 条;营销菜单既有口径仅授超管)
-- ======================================================================

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND v1 IN ('/marketing/channels', '/marketing/channels/:id', '/marketing/pool-leads', '/marketing/pool-leads/:id/convert', '/marketing/pool-leads/:id/ignore');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'super_admin', '/marketing/channels', 'GET'),
('p', 'super_admin', '/marketing/channels', 'POST'),
('p', 'super_admin', '/marketing/channels/:id', 'PUT'),
('p', 'super_admin', '/marketing/channels/:id', 'DELETE'),
('p', 'super_admin', '/marketing/pool-leads', 'GET'),
('p', 'super_admin', '/marketing/pool-leads/:id/convert', 'POST'),
('p', 'super_admin', '/marketing/pool-leads/:id/ignore', 'POST');

-- ======================================================================
-- 4. sys_menu 2411-2412(挂 980 营销目录) + role_menu
-- ======================================================================

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`)
VALUES (2411, 980, '表单渠道', '/marketing/channel', 'marketing/channel/index', 'SendOutlined', 4, 1, '', 1, 1)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `path` = VALUES(`path`), `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`), `type` = VALUES(`type`), `visible` = VALUES(`visible`), `status` = VALUES(`status`);
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`)
VALUES (2412, 980, '线索池', '/marketing/pool-lead', 'marketing/pool-lead/index', 'InboxOutlined', 5, 1, '', 1, 1)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `path` = VALUES(`path`), `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`), `type` = VALUES(`type`), `visible` = VALUES(`visible`), `status` = VALUES(`status`);

INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2411), (1, 2412);
