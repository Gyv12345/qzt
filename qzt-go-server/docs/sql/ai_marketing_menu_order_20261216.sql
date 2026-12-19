-- ======================================================================
-- 增量段 AI 营销菜单名称与排序调整(2026-12-16)
-- 用途:菜单按首次使用路径排列——工作台→平台→提示词→信源→选题→稿件;
--      「GEO 监测」目录改名「内容获客(GEO)」、「监测看板」改名「AI营销工作台」并置顶
--      (前端点击分组默认跳第一个叶子页,见 qzt-go-admin/src/layouts/BasicLayout.tsx firstLeafPath)。
-- 范围:仅 UPDATE name/sort/updated_at;菜单 ID/path/component/permission/
--      parent_id/sys_role_menu/sys_menu_api 全部不动。
-- 执行:幂等(UPDATE 定值),可重复执行;DBX MCP 或手动 mysql 对 qztgo 库执行;
--      已同步追加进 docs/sql/qztgo.sql 基线尾部。
-- ======================================================================
UPDATE `sys_menu` SET `name` = '内容获客（GEO）', `updated_at` = NOW(3) WHERE `id` = 2210 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `name` = 'AI营销工作台', `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2420 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2422 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2421 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 4, `updated_at` = NOW(3) WHERE `id` = 2424 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 5, `updated_at` = NOW(3) WHERE `id` = 2423 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 6, `updated_at` = NOW(3) WHERE `id` = 2419 AND `deleted_at` IS NULL;
