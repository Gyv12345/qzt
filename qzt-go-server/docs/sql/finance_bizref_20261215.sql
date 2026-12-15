-- ============================================================================
-- 财务业务关联打通:回款记录全局分页端点(2026-12-15)
-- 用途:财务「业务类型+业务 ID」从手填改为联动选择,其中回款记录(CONTRACT_PAYMENT)
--       此前只有按合同嵌套查询(POST /crm/contracts/:id/payment-records),
--       联动选择缺全局分页端点,补登记 GET /crm/payment-records。
-- 配套代码:bizref.go 业务类型白名单+存在性校验(三处 Create 已挂);
--       payment.go ListRecords(handler/service/repo);router 路由。
-- 执行:DBX MCP 或 mysql 直接执行;幂等(NOT EXISTS / IGNORE)。
-- ============================================================================

-- 1. sys_api 登记(1016,分配前已核对 MAX(id)=1015)
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`)
SELECT 1016, '/crm/payment-records', 'GET', 'CRM', '回款记录全局分页(财务业务关联选择器)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_api` WHERE `id` = 1016 AND deleted_at IS NULL);

-- 2. API 挂合同管理页面菜单(89):角色勾选合同页即获得该 API
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (89, 1016);

-- 3. 超管 casbin(超管实际由中间件短路放行,规则保底一致性)
INSERT IGNORE INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES ('p', 'super_admin', '/crm/payment-records', 'GET');

-- ============================================================================
-- R82 补充:勾选合同管理菜单(89)的非超管角色补 casbin 规则
-- (新 API 挂菜单后,存量角色的 casbin 不自动更新,需等效重新保存授权;
--  勾选集未变,只补新 API 的规则。重启后端 LoadPolicy 生效。)
-- ============================================================================
INSERT IGNORE INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'sale', '/crm/payment-records', 'GET'),
('p', 'sales_manager', '/crm/payment-records', 'GET'),
('p', 'finance', '/crm/payment-records', 'GET'),
('p', 'test_role', '/crm/payment-records', 'GET'),
('p', 'sales_director', '/crm/payment-records', 'GET');
