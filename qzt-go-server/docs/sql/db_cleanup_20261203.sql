-- ============================================================================
-- db_cleanup_20261203.sql — 数据库冗余清理(第一批)  2026-12-03
--
-- 用途:落地 2026-12-03 qztgo 全库冗余审计(195 表只读审计)的第一批零风险清理项:
--   1. DROP 两张废弃表(全仓 Go/前端零引用):
--      console_accounts(早期运营控制台账号,仅剩 demo_reset.go 备份清单残留,已同步删)
--      crm_customer_pool_hidden_field(仅剩 Model 结构体定义,无任何读写链路,已同步删)
--   2. 7 张表清除单租户残留 tenant_id 列 + 对应索引(全仓代码零引用)
--   3. 2 个左前缀完全冗余索引(被更长的联合索引最左前缀覆盖)
--   4. sys_api 死接口清理(8 条,后端 Gin 路由已不存在)+ 重复登记合并(411/412/413)
--      + casbin 死路径规则清理(19 条)
--   5. sys_role_menu 孤儿行清理(role 1 → 已软删菜单 142/600)
--   6. 测试脏字典硬删(35 TEST_DICT + 36/37/38 历史测试垃圾)+ sys_config id=60 group 补齐
--   7. sys_job_log 14 天保留期兜底清理 + 注册保留期清理任务 sys.joblog.cleanup(id 自动分配,
--      实际为 id=37;处理器在 internal/module/system/service/joblog_cleanup_job.go)
--
-- 执行方式:DBX MCP 或 mysql 客户端直接执行;全部幂等,可重复执行。
-- 同步要求:执行后须同步 qztgo.sql 与服务器 /opt/qzt-server/bin/demo_baseline.sql
--          (见本仓库 db_cleanup 配套的基线手术脚本)。
-- ============================================================================

-- ── 1. 废弃表 ──────────────────────────────────────────────────────────────
DROP TABLE IF EXISTS `console_accounts`;
DROP TABLE IF EXISTS `crm_customer_pool_hidden_field`;

-- ── 2. tenant_id 残留(单租户系统,全仓 Go 代码零引用) ────────────────────────
ALTER TABLE `contract_field_blob`        DROP INDEX `idx_contract_field_blob_tenant_id`,        DROP COLUMN `tenant_id`;
ALTER TABLE `customer_field_blob`        DROP INDEX `idx_customer_field_blob_tenant_id`,        DROP COLUMN `tenant_id`;
ALTER TABLE `follow_up_record_field_blob` DROP INDEX `idx_follow_up_record_field_blob_tenant_id`, DROP COLUMN `tenant_id`;
ALTER TABLE `lead_field_blob`            DROP INDEX `idx_lead_field_blob_tenant_id`,            DROP COLUMN `tenant_id`;
ALTER TABLE `opportunity_field_blob`     DROP INDEX `idx_opportunity_field_blob_tenant_id`,     DROP COLUMN `tenant_id`;
ALTER TABLE `product_field_blob`         DROP INDEX `idx_product_field_blob_tenant_id`,         DROP COLUMN `tenant_id`;
ALTER TABLE `sys_field_change_log`       DROP INDEX `idx_sys_field_change_log_tenant_id`,       DROP COLUMN `tenant_id`;

-- ── 3. 左前缀冗余索引(单列被联合索引最左前缀覆盖) ────────────────────────────
ALTER TABLE `mall_order`   DROP INDEX `idx_mall_order_status`;      -- 被 idx_status_expire(status,expire_at) 覆盖
ALTER TABLE `stage_record` DROP INDEX `idx_stage_record_biz_type`;  -- 被 idx_stage_record_biz_resource_id(biz_type,resource_id,id) 覆盖

-- ── 4. sys_api 死接口 + 重复登记 ──────────────────────────────────────────
-- 4.1 死接口的菜单绑定(路由已不存在:GET /system/menus 实际为 /tree 与 /user;
--     商品价格子表已随 product_price_remove.sql 下线;/crm/customer-pools/capacity
--     与 PUT /hrm/performances/:id 后端已无对应路由;/probe/test 历史探针)
DELETE FROM `sys_menu_api`
 WHERE (sys_menu_id, sys_api_id) IN
       ((4,12),(102,73),(98,118),(98,119),(96,125),(98,126),(930,606));
DELETE FROM `sys_api` WHERE id IN (12, 73, 118, 119, 125, 126, 131, 606);

-- 4.2 重复登记合并:同路由保留早登记(56/57/84),删 411/412/413 并把菜单 631/632/633 改绑保留侧
DELETE FROM `sys_menu_api`
 WHERE (sys_menu_id, sys_api_id) IN ((632,411),(633,412),(631,413));
DELETE FROM `sys_api` WHERE id IN (411, 412, 413);
INSERT IGNORE INTO `sys_menu_api` (sys_menu_id, sys_api_id) VALUES (632, 56), (633, 57), (631, 84);

-- 4.3 casbin 死路径规则(对应上述已删路由,留存无意义)
DELETE FROM `casbin_rule`
 WHERE ptype = 'p'
   AND ( (v1 = '/crm/customer-pools/capacity'   AND v2 = 'POST')
      OR (v1 = '/crm/product-prices/:id'        AND v2 IN ('PUT','DELETE'))
      OR (v1 = '/crm/products/:productId/prices' AND v2 IN ('GET','POST'))
      OR (v1 = '/probe/test'                    AND v2 = 'GET')
      OR (v1 = '/system/menus'                  AND v2 = 'GET')
      OR (v1 = '/hrm/performances/:id'          AND v2 = 'PUT') );

-- ── 5. sys_role_menu 孤儿行(指向 2026-08 已软删的历史目录) ──────────────────
DELETE FROM `sys_role_menu` WHERE sys_role_id = 1 AND sys_menu_id IN (142, 600);

-- ── 6. 测试脏字典 + sys_config 小瑕疵 ─────────────────────────────────────
-- TEST_DICT(MCP 测试)与 36 walkthrough_dict / 37 / 38 均为测试垃圾,全仓零引用,硬删
DELETE FROM `sys_dict_item` WHERE dict_id IN (35, 36, 37, 38);
DELETE FROM `sys_dict` WHERE id IN (35, 36, 37, 38);
-- 公众号写稿提示词配置的 group 为 NULL,补齐
UPDATE `sys_config` SET `group` = 'mp' WHERE id = 60 AND `group` IS NULL;

-- ── 7. sys_job_log 保留期治理 ────────────────────────────────────────────
-- 7.1 一次性瘦身兜底(表自 2026-11-24 重建,当前为空操作,保留以防后续断档)
DELETE FROM `sys_job_log` WHERE created_at < NOW() - INTERVAL 14 DAY;

-- 7.2 注册每日清理任务(处理器 sys.joblog.cleanup,每日 03:40,错开 03:00 每周重置与 03:30 webhook 清理;
--     调度器仅启动时加载 sys_job,须在重启服务前执行本句)
INSERT INTO `sys_job` (`job_name`,`job_group`,`cron_expression`,`bean_class`,`status`,`remark`)
SELECT '任务日志清理','系统','0 40 3 * * *','sys.joblog.cleanup',1,
       '每日 03:40 清理 14 天前的任务执行日志(job24/26 每分钟落库,无保留期则 sys_job_log 无限膨胀)'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_job` WHERE `bean_class` = 'sys.joblog.cleanup');

-- ============================================================================
-- 执行后验证(逐条人工核对):
--   SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='qztgo'
--     AND TABLE_NAME IN ('console_accounts','crm_customer_pool_hidden_field');          -- 期望 0
--   SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='qztgo'
--     AND COLUMN_NAME='tenant_id';                                                      -- 期望 0
--   SELECT COUNT(*) FROM sys_api WHERE id IN (12,73,118,119,125,126,131,411,412,413,606); -- 期望 0
--   SELECT COUNT(*) FROM sys_menu_api WHERE sys_api_id IN (12,73,118,119,125,126,131,411,412,413,606); -- 期望 0
--   SELECT COUNT(*) FROM sys_dict WHERE id IN (35,36,37,38);                            -- 期望 0
--   SELECT id,job_name FROM sys_job WHERE bean_class='sys.joblog.cleanup';              -- 期望 1 行
-- ============================================================================
