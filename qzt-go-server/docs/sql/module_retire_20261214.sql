-- ======================================================================
-- module_retire_20261214.sql — 四块功能退役/改造(2026-12-14)
--
-- 用途:
--   1. 商城管理(admin)改占位页:商城已独立为 qzt-go-mall 单独项目,
--      admin 三个子页(订单/优惠券/限时特价)退役,一级菜单改指 mall/index 占位页并挪到菜单末尾。
--   2. 即时通讯(admin)改占位页:IM 已拆分独立项目,im/chat 页退役,菜单改指 im/index 并挪到菜单末尾。
--   3. 自动化(P27 工作流)完全退役:菜单树/按钮/API/casbin 全清;
--      后端 module/workflow + model/repository/workflow + MCP tools_workflow 已从代码删除;
--      workflow_definition / workflow_run 表软退役(数据保留,不再读写)。
--   4. 营销渠道账号 + 同步日志退役:菜单/按钮/API/casbin 清理;
--      后端 account/log/sync/job 已从代码删除;sys_job 13(marketing.feiyu.pull)下线;
--      marketing_account / marketing_lead_log 表软退役(数据保留)。
--
-- 对应代码删除(internal/module/workflow、internal/module/marketing 的 account/log/sync/job、
-- internal/mcp/tools_workflow.go 与 tools_marketing.go、admin 对应页面)均在同一提交内。
--
-- 执行方式:DBX MCP(database=qztgo)或手动 mysql;执行后重启 qzt-server(casbin 物化)。
-- ======================================================================

-- ======================================================================
-- 1. 菜单软删
-- ======================================================================
-- 1.1 商城管理子菜单(订单 1001 / 优惠券 2382 / 限时特价 2383)
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (1001, 2382, 2383) AND `deleted_at` IS NULL;

-- 1.2 自动化整树(目录 2320 + 工作流定义 2321 + 执行记录 2322 + 按钮 2323~2326)
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2320, 2321, 2322) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (2320, 2321, 2322) AND `deleted_at` IS NULL;

-- 1.3 营销渠道账号(981,按钮 990~994)+ 同步日志(982)
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (981, 982) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (981, 982) AND `deleted_at` IS NULL;

-- ======================================================================
-- 2. 菜单改造:商城管理 / 即时通讯 → 敬请期待占位页 + 挪到菜单末尾
--    (系统管理 sort=180,二者排 190/200 收尾)
-- ======================================================================
UPDATE `sys_menu`
SET `path` = '/mall', `component` = 'mall/index', `sort` = 190, `updated_at` = NOW(3)
WHERE `id` = 1000 AND `deleted_at` IS NULL;

UPDATE `sys_menu`
SET `path` = '/im', `component` = 'im/index', `sort` = 200, `updated_at` = NOW(3)
WHERE `id` = 2381 AND `deleted_at` IS NULL;

-- ======================================================================
-- 3. sys_api 软删:工作流 830~841(12 条)+ 渠道账号/同步日志 510~517(8 条)
-- ======================================================================
UPDATE `sys_api` SET `deleted_at` = NOW(3) WHERE `id` BETWEEN 830 AND 841 AND `deleted_at` IS NULL;
UPDATE `sys_api` SET `deleted_at` = NOW(3) WHERE `id` BETWEEN 510 AND 517 AND `deleted_at` IS NULL;

-- ======================================================================
-- 4. sys_menu_api 关联清理(已软删 API 的关联一并删除)
-- ======================================================================
DELETE sa FROM `sys_menu_api` sa
JOIN `sys_api` a ON a.`id` = sa.`sys_api_id`
WHERE a.`path` LIKE '/workflow%'
   OR a.`path` LIKE '/marketing/accounts%'
   OR a.`path` LIKE '/marketing/logs%';

-- ======================================================================
-- 5. casbin 规则清理(角色面)
-- ======================================================================
DELETE FROM `casbin_rule`
WHERE `v1` LIKE '/workflow%'
   OR `v1` LIKE '/marketing/accounts%'
   OR `v1` LIKE '/marketing/logs%'
   OR `v1` LIKE '/marketing/oauth%';

-- ======================================================================
-- 6. sys_job 13 抖音线索拉取(marketing.feiyu.pull)下线
-- ======================================================================
UPDATE `sys_job` SET `deleted_at` = NOW(3), `status` = 0 WHERE `id` = 13 AND `deleted_at` IS NULL;

-- 2.1 商城管理原为目录型(type=0),子菜单退役后改为页面型指向占位页
UPDATE `sys_menu` SET `type` = 1 WHERE `id` = 1000 AND `deleted_at` IS NULL;
