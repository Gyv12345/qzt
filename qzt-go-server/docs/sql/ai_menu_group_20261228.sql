-- ======================================================================
-- ai_menu_group_20261228.sql — 系统管理下 AI 菜单聚合为「AI 中心」目录(2026-12-28)
--
-- 用途: 系统管理(1)下 AI 相关菜单散排导致侧栏过长,聚合为「AI 中心」目录(2450):
--       AI 模型(2359)/AI 智能体(2440)/模型代理日志(2446)/AI助手(2413)/AI助手设置(2414)
--       挂到 2450 下;路由 path/component 不变,前端页面零改动。
-- 授权: 拥有任一子菜单的角色自动补授新目录(NOT EXISTS 幂等;当前仅超管)。
-- 执行方式: DBX MCP(database=qztgo)。幂等(NOT EXISTS),可重复执行。
-- 需重启 qzt-server: 否(casbin 未动,菜单即时生效)。
-- 基线同步: qztgo.sql 尾部追加本文件等价段。
-- ======================================================================

-- 1. 「AI 中心」目录
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT 2450, 1, 'AI 中心', '', NULL, 'RobotOutlined', 30, 0, '', 1, 1, NOW(3), NOW(3)
WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = 2450);

-- 2. 五个 AI 菜单挂入目录(路径/组件不变)
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2359;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2440;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2446;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 4, `updated_at` = NOW(3) WHERE `id` = 2413;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 5, `updated_at` = NOW(3) WHERE `id` = 2414;

-- 3. 角色授权补齐(拥有任一子菜单的角色补授目录)
INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT DISTINCT rm.sys_role_id, 2450
FROM `sys_role_menu` rm
WHERE rm.sys_menu_id IN (2359, 2440, 2446, 2413, 2414)
  AND NOT EXISTS (SELECT 1 FROM `sys_role_menu` x WHERE x.sys_role_id = rm.sys_role_id AND x.sys_menu_id = 2450);

-- 4. i18n
INSERT INTO `sys_menu_i18n` (`menu_id`, `lang`, `name`) SELECT 2450, 'en-US', 'AI Center'
WHERE NOT EXISTS (SELECT 1 FROM `sys_menu_i18n` WHERE `menu_id` = 2450 AND `lang` = 'en-US');
