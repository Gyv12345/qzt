-- ======================================================================
-- source_manage_20261215.sql — 公众号运营改「信源管理」单页 + 多账号发布(2026-12-15)
--
-- 用途:
--   1. 菜单:公众号运营目录(2390)与三子页(账号管理 2400/文章创作 2391/菜单设置 2397)
--      软删,改为单页「信源管理」(2424,parent=GEO 监测 2210,sort=6,mp/manage/index 三 Tab 聚合);
--      账号管理 Tab 扩四渠道(订阅号/服务号/抖音企业应用/小红书应用,mp_account.account_type 扩枚举)。
--   2. API:POST /geo/sources/:id/publish-accounts(多账号发布,可跨渠道多选:
--      公众号/服务号真发草稿箱,抖音图文走授权账号+变体稿)登记 sys_api 792 并授予超管。
--
-- 对应代码:douyin client ImageUpload/CreateImageItem;geo PublishToPlatforms;
-- mp account_type 扩枚举;前端 mp/manage 三 Tab + 信源库「发布…」多选弹窗。
--
-- 执行方式:DBX MCP(database=qztgo);菜单即时生效,casbin 需重启 qzt-server。
-- ======================================================================

-- 1. 菜单:公众号运营目录+三子页软删
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2390, 2400, 2391, 2397) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (2390, 2400, 2391, 2397) AND `deleted_at` IS NULL;

-- 2. 新增「信源管理」单页(三 Tab 聚合)
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT 2424, 2210, '信源管理', '/mp', 'mp/manage/index', 'ReadOutlined', 6, 1, '', 1, 1, NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = 2424);

-- 3. 多账号发布 API 登记(1011:max+1)
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`)
SELECT 1011, '/geo/sources/:id/publish-accounts', 'POST', 'GEO', '信源多账号发布(跨渠道多选)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_api` WHERE `id` = 792 AND `deleted_at` IS NULL);

-- 4. 授权:超管(信源管理菜单 + 新 API)
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2424);
INSERT IGNORE INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES ('p', 'super_admin', '/geo/sources/:id/publish-accounts', 'POST');
