-- ============================================================================
-- AI助手(aibot)按钮补齐 + sys_api 缺口补登 + sys_menu_api 关联(2026-12-15)
-- 用途:AI助手(2413)/AI助手设置(2414)此前无按钮、无 Auth 判断,且 5 条写 API
--       从未登记 sys_api(超管中间件放行不受影响,非超管勾了页面也只能读)。
-- 内容:
--   1. 补登 sys_api 5 条:933 访客详情 GET(历史空缺)/1012 聚类 POST/
--      1013 配置保存 POST/1014 连接器更新 PUT(含启停)/1015 连接器删除 POST。
--   2. 建按钮 2433~2438:AI助手(聚类分析/检索测试)+ AI助手设置(保存设置/
--      新增连接器/编辑连接器/删除连接器),权限码与前端 <Auth perm> 一一对应。
--   3. sys_menu_api:页面级 GET 挂页面(2413:931/933/934/935;2414:932/937),
--      按钮级写挂对应按钮;清掉 2414 页面级遗留挂载的 936/938(写操作应挂按钮)。
--   4. 超管角色 sys_role_menu 补勾(鉴权不依赖,保菜单树勾选态完整)。
-- 前端同批改动:aibot/index.tsx(聚类/检索测试)、aibot/setting/index.tsx
-- (保存/连接器增删改/启停)包 <Auth perm>;见 git 提交。
-- 非超管角色生效方式:角色管理页重新保存授权(按菜单勾选集重建 casbin)。
-- 执行:DBX MCP 或 mysql 直接执行;幂等(NOT EXISTS / IGNORE)。
-- ============================================================================

-- 1. 补登 sys_api(933 补历史空缺;1012 起)
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`)
SELECT x.id, x.path, x.method, 'aibot', x.`desc`, NOW(3), NOW(3) FROM (
  SELECT 933 AS id, '/aibot/visitors/:id' AS path, 'GET' AS method, 'AI助手访客详情' AS `desc` UNION ALL
  SELECT 1012, '/aibot/unknowns/cluster', 'POST', 'AI助手未知问题聚类' UNION ALL
  SELECT 1013, '/aibot/config', 'POST', 'AI助手配置保存' UNION ALL
  SELECT 1014, '/aibot/connectors/:id', 'PUT', 'AI助手连接器更新(含启停)' UNION ALL
  SELECT 1015, '/aibot/connectors/:id/delete', 'POST', 'AI助手连接器删除'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_api` WHERE `id` = x.id AND deleted_at IS NULL);

-- 2. 按钮 2433~2438
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT x.id, x.pid, x.name, '', NULL, '', x.sort, 2, x.perm, 1, 1, NOW(3), NOW(3) FROM (
  SELECT 2433 AS id, 2413 AS pid, '聚类分析' AS name, 1 AS sort, 'aibot:unknown:cluster' AS perm UNION ALL
  SELECT 2434, 2413, '检索测试', 2, 'aibot:retrieval:test' UNION ALL
  SELECT 2435, 2414, '保存设置', 1, 'aibot:config:save' UNION ALL
  SELECT 2436, 2414, '新增连接器', 2, 'aibot:connector:add' UNION ALL
  SELECT 2437, 2414, '编辑连接器', 3, 'aibot:connector:edit' UNION ALL
  SELECT 2438, 2414, '删除连接器', 4, 'aibot:connector:delete'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = x.id);

-- 3. sys_menu_api 关联(读挂页面/写挂按钮)+ 清 2414 遗留写挂载
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(2413, 931), (2413, 933), (2413, 934), (2413, 935),
(2414, 932), (2414, 937),
(2433, 1012), (2434, 936), (2435, 1013), (2436, 938), (2437, 1014), (2438, 1015);
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` = 2414 AND `sys_api_id` IN (936, 938);

-- 4. 超管角色补勾
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 2433), (1, 2434), (1, 2435), (1, 2436), (1, 2437), (1, 2438);
