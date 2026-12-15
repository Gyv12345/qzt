-- ======================================================================
-- geo_menu_reorg_20261214.sql — GEO 菜单重组 + 公众号运营入营销(2026-12-14)
--
-- 用途:
--   1. GEO 监测从营销下的单页大菜单改为目录(2210 type 1→0),五个功能 Tab 拆成独立子菜单:
--      监测看板(2420)/提示词库(2421)/平台管理(2422)/选题池(2423)/信源库(2419,复用既有行)。
--      对应前端 pages/marketing/geo/{index,prompts,platforms,topics,sources}.tsx 拆页。
--   2. 公众号运营(2390)从一级大菜单搬到营销(980)下(GEO 之后 sort=6),
--      其子菜单(账号管理/文章创作/菜单设置)跟随,path/组件零变化。
--   3. 信源库已在页面层收敛:发布渠道仅微信公众号(可配置可发布;视频/站外分发无链路已移除入口)。
--
-- 执行方式:DBX MCP(database=qztgo);需重启 qzt-server 无(casbin 未动,菜单即时生效)。
-- ======================================================================

-- 1. GEO 监测转目录(type=0,目录不指页面;按钮权限 2211~2231/2296 继续挂本目录下,授权不受影响)
UPDATE `sys_menu`
SET `type` = 0, `path` = '', `component` = NULL, `permission` = '', `updated_at` = NOW(3)
WHERE `id` = 2210 AND `deleted_at` IS NULL;

-- 2. 五个子菜单(权限串沿用原按钮 perms 口径;超管授权见第 4 节)
-- 注意:2415~2417 已被财务科目按钮(2415)/企微客户(2416)/安全与水印(2417)占用,
--      2418 为已软删旧按钮;故五个子菜单采用 2420~2423 + 复用既有信源库 2419(geo_source.sql 创建)。
DELETE FROM sys_menu WHERE id BETWEEN 2415 AND 2418 AND parent_id = 2210 AND name IN ('监测看板','提示词库','平台管理','选题池');
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT x.id, 2210, x.name, x.path, x.comp, x.icon, x.sort, 1, x.perm, 1, 1, NOW(3), NOW(3) FROM (
  SELECT 2420 AS id, '监测看板' AS name, '/marketing/geo' AS path, 'marketing/geo/index' AS comp, 'DashboardOutlined' AS icon, 1 AS sort, 'marketing:geo:list' AS perm UNION ALL
  SELECT 2421, '提示词库', '/marketing/geo/prompts', 'marketing/geo/prompts', 'FileTextOutlined', 2, 'marketing:geo:list' UNION ALL
  SELECT 2422, '平台管理', '/marketing/geo/platforms', 'marketing/geo/platforms', 'ApiOutlined', 3, 'marketing:geo:list' UNION ALL
  SELECT 2423, '选题池', '/marketing/geo/topics', 'marketing/geo/topics', 'BulbOutlined', 4, 'marketing:geo:list'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = x.id);
UPDATE `sys_menu` SET `path` = '/marketing/geo/sources', `component` = 'marketing/geo/sources', `icon` = 'BookOutlined', `sort` = 5, `type` = 1, `status` = 1, `updated_at` = NOW(3) WHERE `id` = 2419;

-- 3. 公众号运营搬入营销(sort=6 排 GEO 之后;子菜单 2400/2391/2397 不动)
UPDATE `sys_menu`
SET `parent_id` = 980, `sort` = 6, `updated_at` = NOW(3)
WHERE `id` = 2390 AND `deleted_at` IS NULL;

-- 4. 超管角色授权五个新子菜单(原 2210 仅超管可见)
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` IN (2415, 2416, 2417, 2418) AND `sys_role_id` = 1;
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2420), (1, 2421), (1, 2422), (1, 2423), (1, 2419);
