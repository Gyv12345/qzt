-- customer_value.sql P-F12 客户价值分析(RFM):物化表 + 阈值配置 + 定时任务(sys_job 36) + 页面菜单(sys_menu 2410) + 接口权限(sys_api 921-923 + casbin)。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + WHERE NOT EXISTS + ON DUPLICATE KEY + 先删后插固定授权)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < customer_value.sql。
-- ID 区间:sys_api 921-923,sys_job 36,sys_menu 2410,sys_config key=crm.rfm.thresholds,菜单授 super_admin(1)/sales_manager(4)/sales_director(9)。

-- ======================================================================
-- 1. 建表 crm_customer_value(每客户一行,job/手动全量重建)
-- ======================================================================

CREATE TABLE IF NOT EXISTS `crm_customer_value` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint unsigned NOT NULL COMMENT '客户ID',
  `customer_name` varchar(255) NOT NULL COMMENT '客户名称',
  `owner_id` bigint unsigned NULL DEFAULT NULL COMMENT '负责人ID(公海客户为NULL)',
  `last_payment_date` date NULL DEFAULT NULL COMMENT '最近回款日期(从未回款为NULL)',
  `r_days` int NULL DEFAULT NULL COMMENT '距最近回款天数(从未回款为NULL)',
  `contract_count` int NOT NULL DEFAULT 0 COMMENT '未软删合同数(F)',
  `total_amount` decimal(14,2) NOT NULL DEFAULT 0 COMMENT '累计回款金额(M)',
  `r_level` tinyint NOT NULL DEFAULT 0 COMMENT 'R高低(1高 0低)',
  `f_level` tinyint NOT NULL DEFAULT 0 COMMENT 'F高低(1高 0低)',
  `m_level` tinyint NOT NULL DEFAULT 0 COMMENT 'M高低(1高 0低)',
  `segment` varchar(32) NOT NULL DEFAULT '' COMMENT '八象限分层',
  `computed_at` datetime NULL DEFAULT NULL COMMENT '计算时间',
  `created_at` datetime(3) NULL DEFAULT NULL,
  `updated_at` datetime(3) NULL DEFAULT NULL,
  `deleted_at` datetime(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_customer` (`customer_id`),
  KEY `idx_segment` (`segment`),
  KEY `idx_owner` (`owner_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '客户价值分析物化表(RFM,P-F12)';

-- ======================================================================
-- 2. sys_config 阈值(group=crm)
-- ======================================================================

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.rfm.thresholds', 'RFM价值分层阈值', '{"r_days":90,"f_count":2,"m_amount":10000}', 'json', 0, 1, 1, 8, 'R=距最近回款天数≤r_days为高;F=合同数≥f_count为高;M=累计回款≥m_amount为高'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.rfm.thresholds');

-- ======================================================================
-- 3. sys_job id=36 客户价值刷新(每日 03:10,避开 02:30 评分与周一 03:00 演示重置)
-- ======================================================================

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`)
VALUES (36, '客户价值分析刷新', 'crm', '0 10 3 * * *', 'crm.customer_value.refresh', 1, 'P-F12 客户价值 RFM:全量聚合合同数/累计回款/最近回款并重建物化表')
ON DUPLICATE KEY UPDATE `job_name` = VALUES(`job_name`), `cron_expression` = VALUES(`cron_expression`), `bean_class` = VALUES(`bean_class`), `remark` = VALUES(`remark`);

-- ======================================================================
-- 4. sys_api 921-923 + casbin(管理层视角,页面仅授销售管理层与超管)
-- ======================================================================

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (921, '/crm/customer-values', 'GET', 'crm', '客户价值分页(P-F12)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (922, '/crm/customer-values/distribution', 'GET', 'crm', '客户价值八象限分布(P-F12)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (923, '/crm/customer-values/refresh', 'POST', 'crm', '客户价值手动重算(P-F12)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` IN ('/crm/customer-values', '/crm/customer-values/distribution', '/crm/customer-values/refresh');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'super_admin', '/crm/customer-values', 'GET'),
('p', 'super_admin', '/crm/customer-values/distribution', 'GET'),
('p', 'super_admin', '/crm/customer-values/refresh', 'POST'),
('p', 'sales_director', '/crm/customer-values', 'GET'),
('p', 'sales_director', '/crm/customer-values/distribution', 'GET'),
('p', 'sales_director', '/crm/customer-values/refresh', 'POST'),
('p', 'sales_manager', '/crm/customer-values', 'GET'),
('p', 'sales_manager', '/crm/customer-values/distribution', 'GET'),
('p', 'sales_manager', '/crm/customer-values/refresh', 'POST');

-- ======================================================================
-- 5. sys_menu 2410 客户价值分析(挂 128 客户管理目录,sort 20) + role_menu
-- ======================================================================

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`)
VALUES (2410, 128, '客户价值分析', '/crm/customer-value', 'crm/customer-value/index', 'FundOutlined', 20, 1, '', 1, 1)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `path` = VALUES(`path`), `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`), `type` = VALUES(`type`), `visible` = VALUES(`visible`), `status` = VALUES(`status`);

INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2410), (4, 2410), (9, 2410);
