-- ======================================================================
-- im_menu_remove_20261228.sql — 下线 PC 管理端「即时通讯」菜单(2026-12-28)
--
-- 背景: IM 后端接口(/im/*)保留(手机端消息功能仍在用),仅下线 PC 管理端菜单入口。
--       id=2381 顶级菜单;无子菜单。
-- 执行方式: DBX MCP(database=qztgo)。需重启 qzt-server: 否。
-- 基线同步: qztgo.sql 尾部追加等价段。
-- ======================================================================

DELETE FROM `sys_role_menu` WHERE `sys_menu_id` = 2381;
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` = 2381;
DELETE FROM `sys_menu_i18n` WHERE `menu_id` = 2381;
DELETE FROM `sys_menu` WHERE `id` = 2381;
