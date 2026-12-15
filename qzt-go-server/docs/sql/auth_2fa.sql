-- auth_2fa.sql — 登录安全(图形验证码 + 2FA/TOTP 双因素)地基。
--
-- 用途:
--   1. sys_user 加列 totp_secret/totp_enabled(TOTP 双因素自助绑定);
--   2. sys_config 全局开关 system.login.captcha.enabled(默认 0 关闭,is_public=1 供登录页免鉴权读取);
--   3. sys_api 登记新端点(captcha/login-2fa/2fa 三件套/reset-2fa);
--   4. casbin:reset-2fa 补 super_admin(超管中间件 bypass casbin,冗余防御,与 kb 上传同配方);
--      关联到用户管理菜单(sys_menu_api)。
--
-- 后端接线:internal/module/system/service/captcha.go(dchest/captcha)+ totp.go(pquerna/otp)
-- + service/auth.go 登录两段式(need_2fa+ticket)+ handler/auth.go。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」database=qztgo,或 mysql qztgo < auth_2fa.sql。
-- 幂等:全部语句可重复执行。

-- ======================================================================
-- 1. sys_user 加列(TOTP)
-- ======================================================================
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user' AND COLUMN_NAME = 'totp_secret');
SET @ddl := IF(@col = 0, 'ALTER TABLE sys_user ADD COLUMN totp_secret VARCHAR(255) NOT NULL DEFAULT '''' COMMENT ''TOTP密钥(绑定流程一次性展示,永不回传;空=未绑定)'' AFTER token_version', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user' AND COLUMN_NAME = 'totp_enabled');
SET @ddl := IF(@col = 0, 'ALTER TABLE sys_user ADD COLUMN totp_enabled TINYINT NOT NULL DEFAULT 0 COMMENT ''TOTP双因素:0未开启/1已开启(开启后账密登录需二次输入动态码)'' AFTER totp_secret', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ======================================================================
-- 2. sys_config 登录验证码全局开关(默认关;is_public=1 登录页免鉴权读)
-- ======================================================================
INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'system', 'system.login.captcha.enabled', '登录验证码', '0', 'bool', 1, 1, 1, 1,
       '开启后登录页(后台/移动端)要求输入图形验证码,防密码爆破;默认关闭,入口在「安全与水印」页'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'system.login.captcha.enabled');

-- ======================================================================
-- 3. sys_api 新端点(1005~1010)
-- ======================================================================
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
  (1005, '/system/auth/captcha', 'GET', 'system', '登录图形验证码(免鉴权)'),
  (1006, '/system/auth/login/2fa', 'POST', 'system', '登录二次验证(2FA 票据+动态码)'),
  (1007, '/system/auth/2fa/setup', 'POST', 'system', '生成 2FA 绑定密钥(本人)'),
  (1008, '/system/auth/2fa/enable', 'POST', 'system', '确认开启 2FA(本人)'),
  (1009, '/system/auth/2fa/disable', 'POST', 'system', '关闭 2FA(本人,验密码)'),
  (1010, '/system/users/:id/reset-2fa', 'PUT', 'system', '管理员重置用户 2FA')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

-- ======================================================================
-- 4. casbin + 菜单关联(reset-2fa 挂用户管理页;超管冗余防御)
-- ======================================================================
DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` = '/system/users/:id/reset-2fa';
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/system/users/:id/reset-2fa', 'PUT');

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`)
SELECT m.id, 1010 FROM `sys_menu` m WHERE m.component = 'system/user/index' AND m.deleted_at IS NULL
LIMIT 1;

-- ======================================================================
-- 5. sys_config 2FA 强制全局开关(2026-12-14 追加):开启后未绑定用户登录后
--    强制完成 2FA 绑定才能使用系统(后端 JWT 中间件拦截,绑定页白名单);
--    关闭(默认)= 用户自助可选绑定。入口在「安全与水印 → 双重验证」Tab。
-- ======================================================================
INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'system', 'system.2fa.required', '强制双重验证', '0', 'bool', 0, 1, 1, 2,
       '开启后所有未绑定 2FA 的用户登录即被要求完成验证器绑定(绑定页白名单外全部拦截);关闭时绑定与否由用户自愿;默认关闭'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'system.2fa.required');

-- ======================================================================
-- 6. crm_contract_item 加 discount 列(2026-12-14):折扣(1=不打折,0.85=85折);
--    amount 语义升级为成交小计(数量*单价*折扣),前端合同创建时联动汇总。
-- ======================================================================
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_contract_item' AND COLUMN_NAME = 'discount');
SET @ddl := IF(@col = 0, 'ALTER TABLE crm_contract_item ADD COLUMN discount DECIMAL(6,4) NOT NULL DEFAULT 1 COMMENT ''折扣(1=不打折,0.85=85折);成交小计=数量*单价*折扣'' AFTER unit_price', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ======================================================================
-- 7. P3 表单渠道/线索池退役(2026-12-14):官网留言/AI 球/aibot/AI 测评四获客入口
--    全部直建 CRM 线索入公海(评分+自动分配),中转池无增益;删渠道/池菜单、
--    API、路由;表软退役(数据保留,不再读写)。删除按钮类子菜单(id=2413+ 若有)一并。
-- ======================================================================
-- 7.1 菜单(表单渠道 2411 / 线索池 2412 及其子按钮)
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2411, 2412) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (2411, 2412) AND `deleted_at` IS NULL;

-- 7.2 API 登记(924~930)软删
UPDATE `sys_api` SET `deleted_at` = NOW(3) WHERE `id` BETWEEN 924 AND 930 AND `deleted_at` IS NULL;

-- 7.3 casbin 规则清理(角色面)
DELETE FROM `casbin_rule` WHERE `v1` IN ('/marketing/channels','/marketing/channels/:id','/marketing/pool-leads','/marketing/pool-leads/:id/convert','/marketing/pool-leads/:id/ignore','/marketing/public/forms/:token');

-- ======================================================================
-- 8. AI 菜单收敛(2026-12-14):删「AI 助手」大菜单(2316)与「AI 对话」(2317)——
--    对话能力由全局 AI 悬浮球承担,独立页重复;「AI 模型」(2359)挪挂系统管理
--    (组件本就在 system/ai-model,仅菜单归属变化)。
-- ======================================================================
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2316, 2317) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 1 WHERE `id` = 2359 AND `deleted_at` IS NULL;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` IN (2316, 2317);
