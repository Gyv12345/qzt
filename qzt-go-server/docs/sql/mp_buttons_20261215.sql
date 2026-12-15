-- ============================================================================
-- 信源管理(mp)按钮补齐 + sys_menu_api 关联(2026-12-15)
-- 用途:信源管理(2424,三 Tab 聚合)此前无按钮且未关联任何 API——超管因中间件
--       直接放行不受影响,但非超管角色即使勾选页面也 403,且菜单管理页无按钮可授。
-- 内容:
--   1. 建按钮 2425~2432(挂 2424 下,权限码与前端 <Auth perm> 一一对应):
--      账号 Tab:新增/编辑/删除账号;文章 Tab:新增/编辑/删除文章;
--      菜单 Tab:发布/删除菜单。
--   2. sys_menu_api 关联:页面级 GET(900/904/906/911)挂 2424;
--      按钮级写操作挂对应按钮(901~903/905/907/908/912/913)。
--      AI 生成(909)/推草稿箱(910)前端无调用入口,暂不关联。
--   3. 超管角色 sys_role_menu 补勾(超管鉴权不依赖,仅保菜单树勾选态完整)。
-- 非超管角色生效方式:角色管理页重新保存授权(按菜单勾选集重建 casbin)。
-- 执行:DBX MCP 或 mysql 直接执行;幂等(NOT EXISTS / IGNORE)。
-- ============================================================================

-- 1. 按钮 2425~2432(信源管理 2424 下)
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT x.id, 2424, x.name, '', NULL, '', x.sort, 2, x.perm, 1, 1, NOW(3), NOW(3) FROM (
  SELECT 2425 AS id, '新增账号' AS name, 1 AS sort, 'mp:account:add' AS perm UNION ALL
  SELECT 2426, '编辑账号', 2, 'mp:account:edit' UNION ALL
  SELECT 2427, '删除账号', 3, 'mp:account:delete' UNION ALL
  SELECT 2428, '新增文章', 4, 'mp:article:add' UNION ALL
  SELECT 2429, '编辑文章', 5, 'mp:article:edit' UNION ALL
  SELECT 2430, '删除文章', 6, 'mp:article:delete' UNION ALL
  SELECT 2431, '发布菜单', 7, 'mp:menu:edit' UNION ALL
  SELECT 2432, '删除菜单', 8, 'mp:menu:delete'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = x.id);

-- 2. sys_menu_api:页面级 GET + 按钮级写
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(2424, 900), (2424, 904), (2424, 906), (2424, 911),
(2425, 901), (2426, 902), (2427, 903),
(2428, 905), (2429, 907), (2430, 908),
(2431, 912), (2432, 913);

-- 3. 超管角色补勾(保菜单树勾选态完整)
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 2425), (1, 2426), (1, 2427), (1, 2428), (1, 2429), (1, 2430), (1, 2431), (1, 2432);
