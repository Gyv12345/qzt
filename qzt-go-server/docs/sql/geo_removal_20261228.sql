-- ======================================================================
-- geo_removal_20261228.sql — GEO 模块自 qzt 拆除(2026-12-28)
--
-- 背景: GEO(监测矩阵/选题/信源产线)拆分为独立项目 geo-studio(~/project/geo-studio),
--       qzt 不再集成。代码侧: internal/module/geo、internal/model/geo、
--       internal/repository/geo、internal/pkg/{videogen,douyin} 已删,
--       main.go 注册已移除,job_handlers_desc 两条描述已清。
--       本 SQL 负责数据面: job/菜单/API/权限/配置/OAuth 种子清理。
--
-- 保留: geo_* 七张表物理保留(观察期,数据弃用但暂不 DROP); site_config 的
--       geo_region/geo_placename/geo_position SEO 字段与 GEO 模块无关,保留。
-- 注意: 公众号运营菜单(2390)原挂在 GEO 目录(2210)下,本 SQL 还原挂回营销(980)。
--
-- 执行方式: DBX MCP(database=qztgo)。需重启 qzt-server: 是(代码同版发布)。
-- 基线同步: qztgo.sql geo 段删除 + 尾部追加本文件等价段。
-- ======================================================================

-- 1. 定时任务(21 每周监测轮 / 22 每日产线)
DELETE FROM `sys_job` WHERE `id` IN (21, 22);

-- 2. 菜单关联 -> 菜单 -> i18n (2210 目录 + 2211-2231 按钮 + 2296 质检 + 2419-2423 子菜单)
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` IN (2296, 2419, 2420, 2421, 2422, 2423);
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` IN (2296, 2419, 2420, 2421, 2422, 2423);
DELETE FROM `sys_menu_i18n` WHERE `menu_id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_menu_i18n` WHERE `menu_id` IN (2296, 2419, 2420, 2421, 2422, 2423);
DELETE FROM `sys_menu` WHERE `id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_menu` WHERE `id` IN (2296, 2419, 2420, 2421, 2422, 2423);

-- 3. 公众号运营菜单还原挂回营销(980)
UPDATE `sys_menu` SET `parent_id` = 980, `sort` = 7, `updated_at` = NOW(3)
WHERE `id` = 2390 AND `deleted_at` IS NULL;

-- 4. sys_api(GEO 监测 660-674 / 信源 690-710 / 质检 791) + casbin geo 路径
DELETE FROM `sys_api` WHERE `id` BETWEEN 660 AND 674;
DELETE FROM `sys_api` WHERE `id` BETWEEN 690 AND 710;
DELETE FROM `sys_api` WHERE `id` = 791;
DELETE FROM `casbin_rule` WHERE `v1` LIKE '/geo/%';

-- 5. GEO 行为开关(sys_config)
DELETE FROM `sys_config` WHERE `key` IN ('geo.auto_push', 'geo.topic_auto_approve');

-- 6. 抖音 OAuth 种子(redirect 指向 /marketing/geo,GEO 专属;真实抖音凭据在
--    sys_oauth_config 里本行为空值,删除无损失)
DELETE FROM `sys_oauth_config` WHERE `provider` = 'douyin';
