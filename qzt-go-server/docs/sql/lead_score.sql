-- lead_score.sql P-F9 轻量线索评分:crm_lead 加评分列 + 评分配置(sys_config) + 定时任务(sys_job 35) + 重算接口权限(sys_api 920 + casbin)。
-- 幂等:可重复执行(守卫 ALTER + WHERE NOT EXISTS + ON DUPLICATE KEY + 先删后插固定授权)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < lead_score.sql。
-- ID 区间:sys_api 920,sys_job 35,sys_config key=crm.lead.score_*,casbin 授权 4 销售角色(同 batch-assign 口径)。

-- ======================================================================
-- 1. crm_lead 加列:score(0-100) + last_scored_at
-- ======================================================================

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_lead' AND COLUMN_NAME = 'score');
SET @ddl := IF(@col = 0, 'ALTER TABLE crm_lead ADD COLUMN score INT NOT NULL DEFAULT 0 COMMENT ''线索评分(0-100)'' AFTER pool_reason', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_lead' AND COLUMN_NAME = 'last_scored_at');
SET @ddl := IF(@col = 0, 'ALTER TABLE crm_lead ADD COLUMN last_scored_at DATETIME NULL DEFAULT NULL COMMENT ''最近评分时间'' AFTER score', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ======================================================================
-- 2. sys_config 评分开关 + 规则 JSON(group=crm;默认关,规则为官方推荐默认集)
-- ======================================================================

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.lead.score_enabled', '线索评分开关', '0', 'bool', 0, 1, 1, 6, '开启后按评分规则定时/动作刷新线索评分并同步等级'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.lead.score_enabled');

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.lead.score_rules', '线索评分规则', '{"sync_level":true,"threshold_a":80,"threshold_b":60,"rules":[{"name":"官网留言来源","dimension":"source","op":"eq","value":"官网留言","score":15,"enabled":true},{"name":"抖音广告来源","dimension":"source","op":"eq","value":"抖音广告","score":10,"enabled":true},{"name":"留了手机号","dimension":"has_phone","op":"eq","value":"1","score":5,"enabled":true},{"name":"近7天有跟进","dimension":"follow_7d","op":"gte","value":"1","score":15,"enabled":true},{"name":"近30天跟进≥3次","dimension":"follow_30d","op":"gte","value":"3","score":10,"enabled":true},{"name":"累计跟进≥5次","dimension":"follow_total","op":"gte","value":"5","score":5,"enabled":true},{"name":"30天未互动衰减","dimension":"idle_days","op":"gt","value":"30","score":-10,"enabled":true}]}', 'json', 0, 1, 1, 7, '评分维度与加减分规则;等级阈值 A/B;命中求和后截断到 0-100'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.lead.score_rules');

-- ======================================================================
-- 3. sys_job id=35 线索评分刷新(每日 02:30,避开 02:00 公海回收与 03:00 演示重置)
-- ======================================================================

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`)
VALUES (35, '线索评分刷新', 'crm', '0 30 2 * * *', 'crm.lead.score', 1, 'P-F9 线索评分:按评分规则全量重算并同步等级;总开关 crm.lead.score_enabled 关闭时跳过')
ON DUPLICATE KEY UPDATE `job_name` = VALUES(`job_name`), `cron_expression` = VALUES(`cron_expression`), `bean_class` = VALUES(`bean_class`), `remark` = VALUES(`remark`);

-- ======================================================================
-- 4. sys_api 920 + casbin 授权(重算接口;/crm/leads/rescore POST)
-- ======================================================================

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (920, '/crm/leads/rescore', 'POST', 'crm', '线索评分批量重算')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` = '/crm/leads/rescore';
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'sale', '/crm/leads/rescore', 'POST'),
('p', 'sales_director', '/crm/leads/rescore', 'POST'),
('p', 'sales_manager', '/crm/leads/rescore', 'POST'),
('p', 'test_role', '/crm/leads/rescore', 'POST');
