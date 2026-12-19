-- ======================================================================
-- 增量段 自动编号计数列补索引(2026-12-16)
-- 背景:numbergen 生成编号时对每张业务表做 COUNT WHERE <x>_no LIKE '前缀+日期%',
--       这些列无索引即每次新建记录全表扫。本补丁给缺索引的 10 个计数列加普通索引
--       (LIKE 'PREFIX%' 是前缀范围,可走索引)。
-- 范围:只补 numbergen 实际计数的列;其余 *_no 列(税号/流水号等)不是计数条件,不动。
-- 执行:幂等(先查 information_schema,已存在则跳过),可重复执行;
--       DBX MCP 或 mysql 客户端对 qztgo 库执行;已同步追加进 docs/sql/qztgo.sql 基线尾部。
-- 并发重号:COUNT+1 在并发下仍可能重号,属既有问题,唯一索引批次另行评估。
-- ======================================================================

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_contract' AND INDEX_NAME = 'idx_crm_contract_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `crm_contract` ADD INDEX `idx_crm_contract_no` (`contract_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_customer' AND INDEX_NAME = 'idx_crm_customer_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `crm_customer` ADD INDEX `idx_crm_customer_no` (`customer_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_customer_contact' AND INDEX_NAME = 'idx_crm_contact_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `crm_customer_contact` ADD INDEX `idx_crm_contact_no` (`contact_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_lead' AND INDEX_NAME = 'idx_crm_lead_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `crm_lead` ADD INDEX `idx_crm_lead_no` (`lead_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_opportunity' AND INDEX_NAME = 'idx_crm_opportunity_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `crm_opportunity` ADD INDEX `idx_crm_opportunity_no` (`opportunity_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_product' AND INDEX_NAME = 'idx_crm_product_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `crm_product` ADD INDEX `idx_crm_product_no` (`product_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follow_up_record' AND INDEX_NAME = 'idx_follow_up_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `follow_up_record` ADD INDEX `idx_follow_up_no` (`follow_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hrm_leave' AND INDEX_NAME = 'idx_hrm_leave_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `hrm_leave` ADD INDEX `idx_hrm_leave_no` (`leave_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hrm_overtime' AND INDEX_NAME = 'idx_hrm_overtime_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `hrm_overtime` ADD INDEX `idx_hrm_overtime_no` (`overtime_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'psi_supplier' AND INDEX_NAME = 'idx_psi_supplier_no');
SET @ddl := IF(@idx_exists = 0, 'ALTER TABLE `psi_supplier` ADD INDEX `idx_psi_supplier_no` (`supplier_no`)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ======================================================================
