-- ======================================================================
-- geo_publish_pkg_20261228.sql — GEO 发布包导出(2026-12-28)
--
-- 用途: 知乎/CSDN 等无发布 API 平台的人肉半自动分发——稿件库新增
--   GET /geo/sources/:id/export-pkg (导出 markdown 发布包,标题即文件名,
--   正文可直接粘贴目标平台编辑器)。配套产线冷却修复(geo_source 不再日更重复)。
--
-- ID 分配: sys_api 674 (664~673 已用,675~689 留扩展);挂信源库菜单 2419。
-- 执行方式: DBX MCP(database=qztgo)。幂等(固定区间先 DELETE 再 INSERT)。
-- 需重启 qzt-server: 是(代码随本 SQL 同版发布)。
-- ======================================================================

DELETE FROM `sys_menu_api` WHERE `sys_api_id` = 674;
DELETE FROM `sys_api` WHERE `id` = 674;

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`) VALUES
  (674, '/geo/sources/:id/export-pkg', 'GET', '营销-GEO监测', '稿件发布包导出(markdown)', NOW(3), NOW(3));

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2419, 674);
