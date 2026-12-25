-- desktop_device_menu_remove.sql
-- 设备管理入口从「系统管理 → 设备管理」菜单迁入个人中心「设备管理」页签(2026-12-24)。
-- 原菜单 2441(/system/desktop-devices,仅超管)与角色授权一并移除;页面组件已删除,
-- 设备列表/撤销接口(/desktop/devices*,sys_api 1046/1047)保留供个人中心调用(mine=1 只看本人)。
-- 执行方式:经 DBX MCP「我的阿里云数据库」(database=qztgo)或手动 mysql 执行。幂等,可重复执行。

DELETE FROM `sys_role_menu` WHERE `sys_menu_id` = 2441;
DELETE FROM `sys_menu` WHERE `id` = 2441;
