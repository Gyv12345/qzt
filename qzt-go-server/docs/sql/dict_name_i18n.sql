-- =============================================================
-- dict_name_i18n.sql — 字典名称多语言文本(sys_dict_i18n)
-- 用途:字典名称的界面可填多语言覆盖,按 (dict_id, lang) 挂接;
--       缺失语言回落 sys_dict.name(中文)。字典项文本见 dict_i18n.sql。
-- 执行方式:手动执行(可重复执行,幂等);已同步进 qztgo.sql 基线尾部。
-- ID 分配区间:自增,无固定区间。
-- =============================================================

CREATE TABLE IF NOT EXISTS `sys_dict_i18n` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `dict_id` bigint unsigned NOT NULL COMMENT '字典ID',
  `lang` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '语言码(BCP-47)',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '该语言字典名称',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_dict_i18n_key` (`dict_id`,`lang`),
  KEY `idx_sys_dict_i18n_created_at` (`created_at`),
  KEY `idx_sys_dict_i18n_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典名称多语言文本';

-- 存量字典 en-US 名称
INSERT INTO `sys_dict_i18n` (`dict_id`, `lang`, `name`) VALUES
(1, 'en-US', 'Customer Status'),
(2, 'en-US', 'Common Status'),
(3, 'en-US', 'Customer Level'),
(4, 'en-US', 'Customer Source'),
(5, 'en-US', 'Industry'),
(6, 'en-US', 'Opportunity Stage'),
(7, 'en-US', 'Contract Stage'),
(8, 'en-US', 'Payment Method'),
(9, 'en-US', 'Product Category'),
(10, 'en-US', 'Product Status'),
(12, 'en-US', 'Follow-up Type'),
(13, 'en-US', 'Customer Pool Reason'),
(14, 'en-US', 'Employee Status'),
(15, 'en-US', 'Gender'),
(16, 'en-US', 'Change Type'),
(17, 'en-US', 'PSI Common Status'),
(18, 'en-US', 'Purchase Order Status'),
(19, 'en-US', 'Sales Order Status'),
(20, 'en-US', 'Return Status'),
(21, 'en-US', 'Stock Movement Type'),
(22, 'en-US', 'Other Inbound Type'),
(23, 'en-US', 'Other Outbound Type'),
(24, 'en-US', 'Lead Status'),
(25, 'en-US', 'Lead Source'),
(26, 'en-US', 'Lead Level'),
(27, 'en-US', 'Lead Pool Reason'),
(28, 'en-US', 'Expense Type'),
(29, 'en-US', 'Leave Type'),
(30, 'en-US', 'Log Type'),
(31, 'en-US', 'Schedule Type'),
(32, 'en-US', 'Schedule Reminder'),
(33, 'en-US', 'Schedule Status'),
(34, 'en-US', 'Meeting Room Status'),
(39, 'en-US', 'Opportunity Lost Reason')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);
