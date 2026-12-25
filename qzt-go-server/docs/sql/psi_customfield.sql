-- psi_customfield.sql
-- 为进销存(PSI)三个实体新增自定义字段能力:供应商(SUPPLIER)/采购订单(PURCHASE_ORDER)/销售订单(SALES_ORDER)。
-- 执行方式:经 DBX MCP「我的阿里云数据库」(database=qztgo)或手动 mysql 执行。幂等,可重复执行。
-- 依赖:sys_module_form / sys_module_field / sys_module_field_blob 已存在(qztgo.sql)。
--
-- 改动:
--   1) 新建 psi_custom_field_value / psi_custom_field_value_blob 两张通用值表
--      (resource_type 区分实体;后续仓库/资产等新实体接入自定义字段无需再建表)。
--   2) 在 sys_module_form 注册三个 PSI 表单模块(INSERT IGNORE 幂等)。
--   3) sys_menu 在进销存配置组(174)下加「自定义字段」菜单(2447,component 复用 crm/field/index,
--      perm psi:custom-field:list),仅分配超管角色(role_id=1)——避免普通 PSI 角色进设计器对 CRM 组 403。
--
-- 菜单 ID 分配区间说明:截至 2026-12-24 基线最大菜单 ID 为 2446,本文件新增 2447。

-- 1) PSI 自定义字段值表(单值)
CREATE TABLE IF NOT EXISTS `psi_custom_field_value` (
  `id` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resource_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '实体类型(SUPPLIER/PURCHASE_ORDER/SALES_ORDER)',
  `resource_id` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '业务实体ID(uint主键字符串化)',
  `field_id` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段ID(sys_module_field.id)',
  `field_value` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_psi_rfv` (`resource_type`,`resource_id`,`field_id`),
  KEY `idx_psi_field_value_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='进销存自定义字段值(单值)';

-- PSI 自定义字段值表(BLOB 大值)
CREATE TABLE IF NOT EXISTS `psi_custom_field_value_blob` (
  `id` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `resource_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '实体类型(SUPPLIER/PURCHASE_ORDER/SALES_ORDER)',
  `resource_id` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '业务实体ID(uint主键字符串化)',
  `field_id` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段ID(sys_module_field.id)',
  `field_value` text COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_psi_blob_rv` (`resource_type`,`resource_id`),
  KEY `idx_psi_field_value_blob_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='进销存自定义字段大值';

-- 2) 注册 PSI 表单模块(字段定义复用 CRM 引擎三表)
INSERT IGNORE INTO `sys_module_form` (`id`, `form_key`, `name`) VALUES
('f_psi_supplier', 'SUPPLIER', '供应商'),
('f_psi_purchase_order', 'PURCHASE_ORDER', '采购订单'),
('f_psi_sales_order', 'SALES_ORDER', '销售订单');

-- 3) 菜单:进销存-配置组下「自定义字段」(component 复用 crm/field/index 设计器页)
INSERT IGNORE INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`)
VALUES (2447, 174, '自定义字段', '/psi/custom-field', 'crm/field/index', 'SettingOutlined', 90, 1, 'psi:custom-field:list', 1, 1, NOW(), NOW(), NULL);

-- 仅分配超管角色(普通 PSI 角色进设计器会对 CRM 组字段 403,故暂不开)
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2447);
