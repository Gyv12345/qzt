-- =============================================================
-- currency.sql — 币种与汇率(sys_currency)
-- 用途:多币种地基。系统以基准币种(is_base=1,恒 CNY)记账;
--       其他币种维护对基准币种的换算率 rate_to_base(1 该币 = rate 基准币);
--       展示层按用户显示币种换算,单据落库仍为基准币种。
-- 执行方式:手动执行(可重复执行,幂等);已同步进 qztgo.sql 基线尾部。
-- ID 分配区间:1-99 固定(种子占 1-6,后续手动新增自增从 100 起)。
-- =============================================================

CREATE TABLE IF NOT EXISTS `sys_currency` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `code` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '币种代码(ISO 4217)',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '币种名称',
  `symbol` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '符号',
  `rate_to_base` decimal(18,8) NOT NULL DEFAULT '1.00000000' COMMENT '对基准币种换算率(1 该币 = rate 基准币)',
  `is_base` tinyint DEFAULT '0' COMMENT '是否基准币种 1-是',
  `sort` bigint DEFAULT '0' COMMENT '排序号',
  `status` tinyint DEFAULT '1' COMMENT '1-启用 0-停用',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_currency_code` (`code`),
  KEY `idx_sys_currency_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='币种与汇率';

-- 种子(汇率示例值,上线后用户在「币种与汇率」页维护)
INSERT INTO `sys_currency` (`id`, `code`, `name`, `symbol`, `rate_to_base`, `is_base`, `sort`, `status`) VALUES
(1, 'CNY', '人民币', '¥', 1.00000000, 1, 1, 1),
(2, 'USD', '美元', '$', 7.20000000, 0, 2, 1),
(3, 'EUR', '欧元', '€', 7.80000000, 0, 3, 1),
(4, 'JPY', '日元', '¥', 0.04800000, 0, 4, 1),
(5, 'HKD', '港币', 'HK$', 0.92000000, 0, 5, 1),
(6, 'GBP', '英镑', '£', 9.10000000, 0, 6, 1)
ON DUPLICATE KEY UPDATE `code` = VALUES(`code`);
