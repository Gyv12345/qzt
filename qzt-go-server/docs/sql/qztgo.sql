-- ════════════════════════════════════════════════════════════════════════════
-- qztgo 全库初始化脚本(地基): 全部表结构 + 种子/配置/官网内容数据
-- 来源: 生产库 qztgo DBX 全量导出(2026-11-11),已按 docs/sql/README.md 口径脱敏:
--   · 剔除运行日志/流水: sys_job_log/sys_operation_log/sys_login_log/sys_field_change_log/sys_llm_usage/cms_track_event/cms_push_log/oa_message/sys_attachment/cloud_file/geo_run/geo_result/geo_source/kb_document/oa_notice/stage_record
--   · 剔除业务运行数据: 审批实例/任务/记录、CRM 业务记录(线索/客户/联系人/商机/合同/回款/跟进/工单)、HRM(员工/候选人/考勤/绩效/招聘)、OA(报销/出差/借款/日志/日程/会议预订/表单数据)、PSI 全部单据、商城订单、财务凭证/应收应付/发票、项目/任务、每记录自定义字段值(customer_field/lead_field 及 *_blob)
--   · 剔除含真实密钥的表数据: sys_oauth_config(企微/服务号 secret)/sys_storage_config(OSS/S3 AK-SK,首次启动由 config storage 节自动播种,后台可改)/sys_api_key/marketing_account/open_webhook —— 部署后在后台重新配置
--   · admin 种子密码 = 123456(演示密码),首次登录后必须立即修改;其手机/邮箱/企微ID/头像已置空
--   · 保留: 全部 DDL + 地基种子(角色/用户/菜单/API/字典/casbin/定时任务) + 配置(公海/阶段/科目/组织/表单模板/合同模板/自定义字段定义/GEO 题目与平台) + 官网 CMS 内容 + 审批流定义 + 演示账号(密码 123456)
-- 执行: 首次初始化直接全量导入本文件(自带 CREATE DATABASE/USE);增量升级对照 docs/sql/README.md 索引
-- ════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;
-- Database setup
CREATE DATABASE IF NOT EXISTS `qztgo` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `qztgo`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `approval_add_sign_task`;

CREATE TABLE `approval_add_sign_task` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '加签类型(BEFORE前加签/AFTER后加签)',
  `task_id` bigint unsigned NOT NULL COMMENT '新加签生成的任务ID',
  `sign_task_id` bigint unsigned NOT NULL COMMENT '被加签的原任务ID',
  `root_task_id` bigint unsigned DEFAULT NULL COMMENT '加签链根任务ID',
  `initiator_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '加签发起人ID(减签权限判定:仅发起人可撤回自己发起的加签)',
  `sort` bigint NOT NULL COMMENT '加签顺序',
  `comment` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_add_sign_task_task_id` (`task_id`),
  KEY `idx_approval_add_sign_task_sign_task_id` (`sign_task_id`),
  KEY `idx_approval_add_sign_task_root_task_id` (`root_task_id`),
  KEY `idx_approval_add_sign_task_created_at` (`created_at`),
  KEY `idx_approval_add_sign_task_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='加签任务';

DROP TABLE IF EXISTS `approval_flow`;

CREATE TABLE `approval_flow` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `current_version_id` bigint unsigned DEFAULT NULL COMMENT '当前激活版本ID',
  `number` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '流程编号',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '流程名称',
  `form_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '表单类型(CONTRACT/QUOTATION/ORDER/INVOICE)',
  `form_key` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '表单标识(OA_CUSTOM 按模板细分,空=通用)',
  `create_execute` tinyint DEFAULT '1' COMMENT '新建触发(1启用0禁用)',
  `update_execute` tinyint DEFAULT '1' COMMENT '更新触发',
  `submitter_can_revoke` tinyint DEFAULT '1' COMMENT '提交人可撤回',
  `allow_batch_process` tinyint DEFAULT '0' COMMENT '允许批量处理',
  `allow_withdraw` tinyint DEFAULT '0' COMMENT '允许撤回',
  `allow_add_sign` tinyint DEFAULT '0' COMMENT '允许加签',
  `duplicate_approver_rule` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'FIRST_ONLY' COMMENT '重复审批人规则',
  `require_comment` tinyint DEFAULT '0' COMMENT '强制备注',
  `enable` tinyint DEFAULT '1' COMMENT '启用(1是0否)',
  `status_permissions` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '基于业务状态的字段权限JSON',
  `description` varchar(3000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '描述',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `is_preset` tinyint DEFAULT '0' COMMENT '系统预置(1是0否),预置流程不可删除',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_flow_form_type` (`form_type`,`form_key`),
  KEY `idx_approval_flow_enable` (`enable`),
  KEY `idx_approval_flow_created_at` (`created_at`),
  KEY `idx_approval_flow_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='流程主表';

INSERT INTO `approval_flow` (`id`, `current_version_id`, `number`, `name`, `form_type`, `form_key`, `create_execute`, `update_execute`, `submitter_can_revoke`, `allow_batch_process`, `allow_withdraw`, `allow_add_sign`, `duplicate_approver_rule`, `require_comment`, `enable`, `status_permissions`, `description`, `created_at`, `updated_at`, `deleted_at`, `is_preset`) VALUES
(2, 33, '', '合同审批流程', 'CONTRACT', '', 1, 1, 1, 0, 0, 1, 'FIRST_ONLY', 0, 1, '', '', '2026-08-03 17:04:16.831', '2026-08-18 19:53:59.673', NULL, 1),
(3, 12, '', 'MCP测试-报价审批', 'QUOTATION', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, '', '', '2026-08-05 13:58:35.728', '2026-08-12 12:09:16.024', NULL, 1),
(4, 3, '', '订单审批流程', 'ORDER', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 1, '', '', '2026-08-05 13:58:56.389', '2026-08-05 13:59:27.647', NULL, 1),
(5, 25, '', '报销审批流程', 'EXPENSE', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 1, '', '', '2026-08-06 20:55:57.712', '2026-08-19 16:23:45.193', NULL, 1),
(6, 8, '', '请假审批流程', 'LEAVE', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 1, '', '', '2026-08-06 21:28:59.281', '2026-08-06 21:29:00.545', NULL, 1),
(7, 9, '', '出差审批流程', 'TRIP', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 1, '', '', '2026-08-06 21:33:38.557', '2026-08-06 21:33:39.776', NULL, 1),
(8, 26, '', '借款审批流程', 'LOAN', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 1, '', '', '2026-08-06 22:13:11.928', '2026-08-19 17:09:23.832', NULL, 1),
(9, 14, '', '发票审批', 'INVOICE', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, '', '', NULL, '2026-08-16 23:47:39.361', NULL, 1),
(10, NULL, '', '采购订单审批', 'PURCHASE_ORDER', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, NULL, NULL, NULL, NULL, NULL, 1),
(11, NULL, '', '销售订单审批', 'SALES_ORDER', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, NULL, NULL, NULL, NULL, NULL, 1),
(12, NULL, '', '采购退货审批', 'PURCHASE_RETURN', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, NULL, NULL, NULL, NULL, NULL, 1),
(13, NULL, '', '销售退货审批', 'SALES_RETURN', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, NULL, NULL, NULL, NULL, NULL, 1),
(14, 27, '', '会议预订审批', 'MEETING_BOOKING', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 1, '', '', NULL, '2026-08-19 20:27:13.390', NULL, 1),
(15, NULL, '', '自定义表单审批', 'OA_CUSTOM', '', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, NULL, NULL, NULL, NULL, NULL, 1),
(23, NULL, '', 'vehicle_booking审批', 'OA_CUSTOM', 'vehicle_booking', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, '', '', '2026-08-10 18:31:04.382', '2026-08-10 18:31:04.382', NULL, 1),
(24, 13, '', 'supply_request审批', 'OA_CUSTOM', 'supply_request', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 1, '', '', '2026-08-10 18:37:05.939', '2026-08-13 17:15:14.970', NULL, 1),
(25, 28, '', '1审批', 'OA_CUSTOM', '1', 1, 1, 1, 0, 0, 0, 'FIRST_ONLY', 0, 0, '', '', '2026-08-19 22:05:22.443', '2026-08-19 22:07:12.532', NULL, 1);

DROP TABLE IF EXISTS `approval_flow_version`;

CREATE TABLE `approval_flow_version` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `flow_id` bigint unsigned NOT NULL COMMENT '所属流程ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_flow_version_flow_id` (`flow_id`),
  KEY `idx_approval_flow_version_created_at` (`created_at`),
  KEY `idx_approval_flow_version_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=35 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='流程版本';

INSERT INTO `approval_flow_version` (`id`, `flow_id`, `created_at`, `updated_at`, `deleted_at`) VALUES
(2, 2, '2026-08-03 17:04:17.429', '2026-08-03 17:04:17.429', NULL),
(3, 4, '2026-08-05 13:59:17.008', '2026-08-05 13:59:17.008', NULL),
(5, 2, '2026-08-06 13:09:57.290', '2026-08-06 13:09:57.290', NULL),
(6, 5, '2026-08-06 20:56:23.360', '2026-08-06 20:56:23.360', NULL),
(7, 5, '2026-08-06 20:57:24.281', '2026-08-06 20:57:24.281', NULL),
(8, 6, '2026-08-06 21:29:00.540', '2026-08-06 21:29:00.540', NULL),
(9, 7, '2026-08-06 21:33:39.770', '2026-08-06 21:33:39.770', NULL),
(10, 8, '2026-08-06 22:13:13.209', '2026-08-06 22:13:13.209', NULL),
(11, 14, '2026-08-10 17:37:49.301', '2026-08-10 17:37:49.301', NULL),
(12, 3, '2026-08-12 12:09:11.883', '2026-08-12 12:09:11.883', NULL),
(13, 24, '2026-08-13 17:15:12.092', '2026-08-13 17:15:12.092', NULL),
(14, 9, '2026-08-16 23:47:39.352', '2026-08-16 23:47:39.352', NULL),
(15, 14, '2026-08-17 09:54:59.893', '2026-08-17 09:54:59.893', NULL),
(16, 14, '2026-08-17 09:59:47.226', '2026-08-17 09:59:47.226', NULL),
(17, 14, '2026-08-17 10:00:19.666', '2026-08-17 10:00:19.666', NULL),
(18, 14, '2026-08-17 10:00:52.869', '2026-08-17 10:00:52.869', NULL),
(19, 2, '2026-08-17 12:22:31.607', '2026-08-17 12:22:31.607', NULL),
(20, 14, '2026-08-17 12:42:21.298', '2026-08-17 12:42:21.298', NULL),
(21, 14, '2026-08-17 12:45:18.758', '2026-08-17 12:45:18.758', NULL),
(22, 14, '2026-08-17 12:55:18.593', '2026-08-17 12:55:18.593', NULL),
(23, 14, '2026-08-17 13:02:49.524', '2026-08-17 13:02:49.524', NULL),
(24, 14, '2026-08-17 14:13:10.264', '2026-08-17 14:13:10.264', NULL),
(25, 5, '2026-08-19 16:23:45.188', '2026-08-19 16:23:45.188', NULL),
(26, 8, '2026-08-19 17:09:23.827', '2026-08-19 17:09:23.827', NULL),
(27, 14, '2026-08-19 20:27:13.385', '2026-08-19 20:27:13.385', NULL),
(28, 25, '2026-08-19 22:07:07.460', '2026-08-19 22:07:07.460', NULL),
(33, 2, '2026-11-13 21:08:22.856', '2026-11-13 21:08:22.856', NULL);

DROP TABLE IF EXISTS `approval_instance`;

CREATE TABLE `approval_instance` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `flow_version_id` bigint unsigned NOT NULL COMMENT '流程版本ID',
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '表单类型(CONTRACT/QUOTATION/...)',
  `resource_id` bigint unsigned NOT NULL COMMENT '业务资源ID',
  `submitter_id` bigint unsigned NOT NULL COMMENT '提交人ID',
  `current_node_id` bigint unsigned DEFAULT NULL COMMENT '当前节点ID',
  `approval_status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '审批状态(PENDING/APPROVING/APPROVED/...)',
  `submit_time` datetime DEFAULT NULL COMMENT '提审时间',
  `approval_time` datetime DEFAULT NULL COMMENT '审批完成时间',
  `execute_timing` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '触发时机(CREATE/UPDATE/DELETE)',
  `comment` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `update_fields` varchar(2000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '本次更新字段(逗号分隔)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_instance_flow_version_id` (`flow_version_id`),
  KEY `idx_instance_resource` (`type`,`resource_id`),
  KEY `idx_approval_instance_submitter_id` (`submitter_id`),
  KEY `idx_approval_instance_created_at` (`created_at`),
  KEY `idx_approval_instance_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=252 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='业务资源提审实例';

DROP TABLE IF EXISTS `approval_node`;

CREATE TABLE `approval_node` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `flow_version_id` bigint unsigned NOT NULL COMMENT '所属版本ID',
  `number` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '节点编号',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '节点名称',
  `node_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '节点类型(START/APPROVER/CONDITION/DEFAULT/END)',
  `execute_timing` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '触发时机(CREATE/UPDATE/DELETE)',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_node_flow_version_id` (`flow_version_id`),
  KEY `idx_approval_node_created_at` (`created_at`),
  KEY `idx_approval_node_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=122 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='审批节点';

INSERT INTO `approval_node` (`id`, `flow_version_id`, `number`, `name`, `node_type`, `execute_timing`, `sort`, `created_at`, `updated_at`, `deleted_at`) VALUES
(4, 2, 'n1', '开始', 'START', 'CREATE', 1, '2026-08-03 17:04:17.511', '2026-08-03 17:04:17.511', NULL),
(5, 2, 'n2', '经理审批', 'APPROVER', '', 2, '2026-08-03 17:04:17.585', '2026-08-03 17:04:17.585', NULL),
(6, 2, 'n3', '结束', 'END', '', 3, '2026-08-03 17:04:17.661', '2026-08-03 17:04:17.661', NULL),
(7, 3, 'start', '发起人', 'START', '', 1, '2026-08-05 13:59:17.009', '2026-08-05 13:59:17.009', NULL),
(8, 3, 'n1', '部门经理审批', 'APPROVAL', '', 2, '2026-08-05 13:59:17.010', '2026-08-05 13:59:17.010', NULL),
(9, 3, 'end', '结束', 'END', '', 3, '2026-08-05 13:59:17.010', '2026-08-05 13:59:17.010', NULL),
(15, 5, 'start', '开始', 'START', '', 1, '2026-08-06 13:09:57.291', '2026-08-06 13:09:57.291', NULL),
(16, 5, 'n1', '金额条件判断', 'CONDITION', '', 2, '2026-08-06 13:09:57.291', '2026-08-06 13:09:57.291', NULL),
(17, 5, 'n2', '部门领导审批', 'APPROVER', '', 3, '2026-08-06 13:09:57.292', '2026-08-06 13:09:57.292', NULL),
(18, 5, 'n3', '经理审批', 'APPROVER', '', 4, '2026-08-06 13:09:57.293', '2026-08-06 13:09:57.293', NULL),
(19, 5, 'end', '结束', 'END', '', 5, '2026-08-06 13:09:57.294', '2026-08-06 13:09:57.294', NULL),
(20, 6, 'start', '', '', '', 0, '2026-08-06 20:56:23.361', '2026-08-06 20:56:23.361', NULL),
(21, 6, 'approver1', '部门审批', '', '', 0, '2026-08-06 20:56:23.362', '2026-08-06 20:56:23.362', NULL),
(22, 6, 'end', '', '', '', 0, '2026-08-06 20:56:23.363', '2026-08-06 20:56:23.363', NULL),
(23, 7, 'start', '', 'START', '', 0, '2026-08-06 20:57:24.282', '2026-08-06 20:57:24.282', NULL),
(24, 7, 'approver1', '部门审批', 'APPROVER', '', 0, '2026-08-06 20:57:24.282', '2026-08-06 20:57:24.282', NULL),
(25, 7, 'end', '', 'END', '', 0, '2026-08-06 20:57:24.283', '2026-08-06 20:57:24.283', NULL),
(26, 8, 'start', '', 'START', '', 0, '2026-08-06 21:29:00.541', '2026-08-06 21:29:00.541', NULL),
(27, 8, 'mgr', '主管审批', 'APPROVER', '', 0, '2026-08-06 21:29:00.542', '2026-08-06 21:29:00.542', NULL),
(28, 8, 'end', '', 'END', '', 0, '2026-08-06 21:29:00.543', '2026-08-06 21:29:00.543', NULL),
(29, 9, 'start', '', 'START', '', 0, '2026-08-06 21:33:39.771', '2026-08-06 21:33:39.771', NULL),
(30, 9, 'mgr', '主管审批', 'APPROVER', '', 0, '2026-08-06 21:33:39.772', '2026-08-06 21:33:39.772', NULL),
(31, 9, 'end', '', 'END', '', 0, '2026-08-06 21:33:39.773', '2026-08-06 21:33:39.773', NULL),
(32, 10, 'start', '', 'START', '', 0, '2026-08-06 22:13:13.211', '2026-08-06 22:13:13.211', NULL),
(33, 10, 'mgr', '主管审批', 'APPROVER', '', 0, '2026-08-06 22:13:13.211', '2026-08-06 22:13:13.211', NULL),
(34, 10, 'end', '', 'END', '', 0, '2026-08-06 22:13:13.212', '2026-08-06 22:13:13.212', NULL),
(35, 11, 'start', '开始', 'START', 'CREATE', 1, '2026-08-10 17:37:49.302', '2026-08-10 17:37:49.302', NULL),
(36, 11, 'end', '结束', 'END', '', 2, '2026-08-10 17:37:49.303', '2026-08-10 17:37:49.303', NULL),
(37, 11, 'approver_1786354665836_1', '审批节点', 'APPROVER', '', 3, '2026-08-10 17:37:49.304', '2026-08-10 17:37:49.304', NULL),
(38, 12, 'START', '开始', 'START', '', 1, '2026-08-12 12:09:11.884', '2026-08-12 12:09:11.884', NULL),
(39, 12, 'APPROVE1', '部门经理审批', 'APPROVAL', '', 2, '2026-08-12 12:09:11.885', '2026-08-12 12:09:11.885', NULL),
(40, 12, 'END', '结束', 'END', '', 3, '2026-08-12 12:09:11.886', '2026-08-12 12:09:11.886', NULL),
(41, 13, 'start', '开始', 'START', 'CREATE', 1, '2026-08-13 17:15:12.093', '2026-08-13 17:15:12.093', NULL),
(42, 13, 'end', '结束', 'END', '', 2, '2026-08-13 17:15:12.094', '2026-08-13 17:15:12.094', NULL),
(43, 13, 'approver_1786612501052_1', '审批节点', 'APPROVER', '', 3, '2026-08-13 17:15:12.095', '2026-08-13 17:15:12.095', NULL),
(44, 14, 's', '开始', 'START', '', 1, '2026-08-16 23:47:39.353', '2026-08-16 23:47:39.353', NULL),
(45, 14, 'c1', '金额条件', 'CONDITION', '', 2, '2026-08-16 23:47:39.354', '2026-08-16 23:47:39.354', NULL),
(46, 14, 'm', '经理审批', 'APPROVER', '', 3, '2026-08-16 23:47:39.355', '2026-08-16 23:47:39.355', NULL),
(47, 14, 'e', '结束', 'END', '', 4, '2026-08-16 23:47:39.356', '2026-08-16 23:47:39.356', NULL),
(48, 15, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 09:54:59.894', '2026-08-17 09:54:59.894', NULL),
(49, 15, 'apr1', '主管审批', 'APPROVER', '', 2, '2026-08-17 09:54:59.895', '2026-08-17 09:54:59.895', NULL),
(50, 15, 'end', '结束', 'END', '', 3, '2026-08-17 09:54:59.896', '2026-08-17 09:54:59.896', NULL),
(51, 16, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 09:59:47.227', '2026-08-17 09:59:47.227', NULL),
(52, 16, 'apr1', '角色审批', 'APPROVER', '', 2, '2026-08-17 09:59:47.228', '2026-08-17 09:59:47.228', NULL),
(53, 16, 'end', '结束', 'END', '', 3, '2026-08-17 09:59:47.228', '2026-08-17 09:59:47.228', NULL),
(54, 17, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 10:00:19.667', '2026-08-17 10:00:19.667', NULL),
(55, 17, 'apr1', '直属上级审批', 'APPROVER', '', 2, '2026-08-17 10:00:19.668', '2026-08-17 10:00:19.668', NULL),
(56, 17, 'end', '结束', 'END', '', 3, '2026-08-17 10:00:19.668', '2026-08-17 10:00:19.668', NULL),
(57, 18, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 10:00:52.870', '2026-08-17 10:00:52.870', NULL),
(58, 18, 'apr1', '部门负责人审批', 'APPROVER', '', 2, '2026-08-17 10:00:52.871', '2026-08-17 10:00:52.871', NULL),
(59, 18, 'end', '结束', 'END', '', 3, '2026-08-17 10:00:52.872', '2026-08-17 10:00:52.872', NULL),
(60, 19, 'start', '开始', 'START', '', 1, '2026-08-17 12:22:31.608', '2026-08-17 12:22:31.608', NULL),
(61, 19, 'n2', '经理审批', 'APPROVER', '', 2, '2026-08-17 12:22:31.609', '2026-09-09 10:36:09.163', NULL),
(62, 19, 'n3', '经理审批', 'APPROVER', '', 3, '2026-08-17 12:22:31.610', '2026-08-17 12:22:31.610', NULL),
(63, 19, 'end', '结束', 'END', '', 4, '2026-08-17 12:22:31.611', '2026-08-17 12:22:31.611', NULL),
(64, 19, 'cond_1786940502292_1', '条件A', 'CONDITION', '', 5, '2026-08-17 12:22:31.612', '2026-08-17 12:22:31.612', NULL),
(65, 19, 'cond_1786940502292_2', '条件B', 'CONDITION', '', 6, '2026-08-17 12:22:31.613', '2026-08-17 12:22:31.613', NULL),
(66, 20, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 12:42:21.299', '2026-08-17 12:42:21.299', NULL),
(67, 20, 'end', '结束', 'END', '', 2, '2026-08-17 12:42:21.300', '2026-08-17 12:42:21.300', NULL),
(68, 20, 'approver_1786354665836_1', '审批节点', 'APPROVER', '', 3, '2026-08-17 12:42:21.301', '2026-08-17 12:42:21.301', NULL),
(69, 20, 'cond_1786941581430_1', '条件A', 'CONDITION', '', 4, '2026-08-17 12:42:21.302', '2026-08-17 12:42:21.302', NULL),
(70, 20, 'cond_1786941581430_2', '条件B', 'CONDITION', '', 5, '2026-08-17 12:42:21.302', '2026-08-17 12:42:21.302', NULL),
(71, 20, 'cond_1786941591577_7', '条件C', 'CONDITION', '', 6, '2026-08-17 12:42:21.303', '2026-08-17 12:42:21.303', NULL),
(72, 21, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 12:45:18.761', '2026-08-17 12:45:18.761', NULL),
(73, 21, 'condA', '大会议', 'CONDITION', '', 2, '2026-08-17 12:45:18.762', '2026-08-17 12:45:18.762', NULL),
(74, 21, 'aprDir', '总监审批', 'APPROVER', '', 3, '2026-08-17 12:45:18.763', '2026-08-17 12:45:18.763', NULL),
(75, 21, 'condB', '中会议', 'CONDITION', '', 4, '2026-08-17 12:45:18.763', '2026-08-17 12:45:18.763', NULL),
(76, 21, 'aprEmp', '经理审批', 'APPROVER', '', 5, '2026-08-17 12:45:18.764', '2026-08-17 12:45:18.764', NULL),
(77, 21, 'aprAdmin', '主管审批', 'APPROVER', '', 6, '2026-08-17 12:45:18.765', '2026-08-17 12:45:18.765', NULL),
(78, 21, 'end', '结束', 'END', '', 7, '2026-08-17 12:45:18.766', '2026-08-17 12:45:18.766', NULL),
(79, 22, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 12:55:18.595', '2026-08-17 12:55:18.595', NULL),
(80, 22, 'apr1', '总监审批', 'APPROVER', '', 2, '2026-08-17 12:55:18.596', '2026-08-17 12:55:18.596', NULL),
(81, 22, 'apr2', '经理审批', 'APPROVER', '', 3, '2026-08-17 12:55:18.597', '2026-08-17 12:55:18.597', NULL),
(82, 22, 'end', '结束', 'END', '', 4, '2026-08-17 12:55:18.598', '2026-08-17 12:55:18.598', NULL),
(83, 23, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 13:02:49.525', '2026-08-17 13:02:49.525', NULL),
(84, 23, 'apr1', '总监审批', 'APPROVER', '', 2, '2026-08-17 13:02:49.526', '2026-08-17 13:02:49.526', NULL),
(85, 23, 'end', '结束', 'END', '', 3, '2026-08-17 13:02:49.526', '2026-08-17 13:02:49.526', NULL),
(86, 24, 'start', '开始', 'START', 'CREATE', 1, '2026-08-17 14:13:10.265', '2026-08-17 14:13:10.265', NULL),
(87, 24, 'apr1', '总监审批', 'APPROVER', '', 2, '2026-08-17 14:13:10.266', '2026-08-17 14:13:10.266', NULL),
(88, 24, 'end', '结束', 'END', '', 3, '2026-08-17 14:13:10.267', '2026-08-17 14:13:10.267', NULL),
(89, 25, 'start', '', 'START', '', 1, '2026-08-19 16:23:45.188', '2026-08-19 16:23:45.188', NULL),
(90, 25, 'approver1', '部门审批', 'APPROVER', '', 2, '2026-08-19 16:23:45.189', '2026-08-19 16:23:45.189', NULL),
(91, 25, 'end', '', 'END', '', 3, '2026-08-19 16:23:45.190', '2026-08-19 16:23:45.190', NULL),
(92, 26, 'start', '', 'START', '', 1, '2026-08-19 17:09:23.828', '2026-08-19 17:09:23.828', NULL),
(93, 26, 'mgr', '主管审批', 'APPROVER', '', 2, '2026-08-19 17:09:23.828', '2026-08-19 17:09:23.828', NULL),
(94, 26, 'end', '', 'END', '', 3, '2026-08-19 17:09:23.829', '2026-08-19 17:09:23.829', NULL),
(95, 27, 'start', '开始', 'START', 'CREATE', 1, '2026-08-19 20:27:13.386', '2026-08-19 20:27:13.386', NULL),
(96, 27, 'end', '结束', 'END', '', 2, '2026-08-19 20:27:13.386', '2026-08-19 20:27:13.386', NULL),
(97, 27, 'approver_1786354665836_1', '审批节点', 'APPROVER', '', 3, '2026-08-19 20:27:13.387', '2026-08-19 20:27:13.387', NULL),
(98, 28, 'start', '开始', 'START', 'CREATE', 1, '2026-08-19 22:07:07.460', '2026-08-19 22:07:07.460', NULL),
(99, 28, 'end', '结束', 'END', '', 2, '2026-08-19 22:07:07.461', '2026-08-19 22:07:07.461', NULL),
(115, 33, 'start', '开始', 'START', '', 1, '2026-11-13 21:08:22.857', '2026-11-13 21:08:22.857', NULL),
(116, 33, 'n2', '经理审批', 'APPROVER', '', 2, '2026-11-13 21:08:22.858', '2026-11-13 21:08:22.858', NULL),
(117, 33, 'n3', '总监审批', 'APPROVER', '', 3, '2026-11-13 21:08:22.859', '2026-11-13 21:08:22.859', NULL),
(118, 33, 'end', '结束', 'END', '', 4, '2026-11-13 21:08:22.860', '2026-11-13 21:08:22.860', NULL);

DROP TABLE IF EXISTS `approval_node_approver`;

CREATE TABLE `approval_node_approver` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT 'PK=approval_node.id(共享主键)',
  `flow_version_id` bigint unsigned NOT NULL COMMENT '所属流程版本ID',
  `approval_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'AUTO_PASS' COMMENT '审批类型',
  `multi_approver_mode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '多审批人模式(ALL/ANY/SEQUENTIAL)',
  `empty_approver_action` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'AUTO_PASS' COMMENT '空审批人处理',
  `fallback_approver` bigint unsigned DEFAULT NULL COMMENT '兜底审批人ID',
  `same_submitter_action` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'SKIP' COMMENT '提交人本人处理(SKIP/ALLOW/ASSIGN_SUPERIOR)',
  `approver_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '审批人类型(MEMBER/SUPERIOR/ROLE 等)',
  `approver_direction` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'BOTTOM_UP' COMMENT '解析方向',
  `cc_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '抄送人类型',
  `cc_list` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '抄送人JSON数组',
  `approver_list` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '审批人JSON数组(按approver_type不同解析)',
  `pass_post_config` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '通过后操作配置JSON(字段更新+webhook)',
  `reject_post_config` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '驳回后操作配置JSON',
  `field_permissions` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '字段权限JSON数组',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_node_approver_flow_version_id` (`flow_version_id`),
  KEY `idx_approval_node_approver_created_at` (`created_at`),
  KEY `idx_approval_node_approver_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=122 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='节点审批人配置(PK 与 ApprovalNode 共享主键)';

INSERT INTO `approval_node_approver` (`id`, `flow_version_id`, `approval_type`, `multi_approver_mode`, `empty_approver_action`, `fallback_approver`, `same_submitter_action`, `approver_type`, `approver_direction`, `cc_type`, `cc_list`, `approver_list`, `pass_post_config`, `reject_post_config`, `field_permissions`, `created_at`, `updated_at`, `deleted_at`) VALUES
(5, 2, 'AUTO_PASS', 'ANY', 'AUTO_PASS', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[1]', '', '', '', '2026-08-03 17:04:17.735', '2026-08-03 17:04:17.735', NULL),
(8, 3, 'SEQUENCE', 'ALL', 'PASS', NULL, 'SKIP', 'DEPT_LEADER', 'BOTTOM_UP', '', '', '', '', '', '', '2026-08-05 13:59:17.011', '2026-08-05 13:59:17.011', NULL),
(17, 5, 'SEQUENCE', 'ALL', 'REJECT', NULL, 'SKIP', 'DEPT_LEADER', 'BOTTOM_UP', '', '', '', '', '', '', '2026-08-06 13:09:57.295', '2026-08-06 13:09:57.295', NULL),
(18, 5, 'SEQUENCE', 'ALL', 'REJECT', NULL, 'SKIP', 'USER', 'BOTTOM_UP', '', '', '1', '', '', '', '2026-08-06 13:09:57.295', '2026-08-06 13:09:57.295', NULL),
(27, 8, 'SEQUENCE', 'ALL', 'REJECT', NULL, 'SKIP', 'USER', 'BOTTOM_UP', NULL, NULL, '[5]', NULL, NULL, NULL, '2026-09-09 10:36:39.619', '2026-09-09 10:36:39.619', NULL),
(30, 9, 'SEQUENCE', 'ALL', 'REJECT', NULL, 'SKIP', 'USER', 'BOTTOM_UP', NULL, NULL, '[5]', NULL, NULL, NULL, '2026-09-09 10:36:39.455', '2026-09-09 10:36:39.455', NULL),
(37, 11, 'AUTO_PASS', 'ANY', 'AUTO_PASS', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[]', '', '', '', '2026-08-10 17:37:49.305', '2026-08-10 17:37:49.305', NULL),
(39, 12, 'SEQUENCE', 'ANY', 'PASS', NULL, 'SKIP', 'ROLE', 'BOTTOM_UP', '', '', '4', '', '', '', '2026-08-12 12:09:11.887', '2026-08-12 12:09:11.887', NULL),
(43, 13, 'AUTO_PASS', 'ANY', 'AUTO_PASS', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[]', '', '', '', '2026-08-13 17:15:12.095', '2026-08-13 17:15:12.095', NULL),
(49, 15, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[12]', '', '', '', '2026-08-17 09:54:59.896', '2026-08-17 09:54:59.896', NULL),
(52, 16, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'ROLE', 'BOTTOM_UP', '', '', '[9]', '', '', '', '2026-08-17 09:59:47.229', '2026-08-17 09:59:47.229', NULL),
(55, 17, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'SUPERIOR', 'BOTTOM_UP', '', '', '[]', '', '', '', '2026-08-17 10:00:19.669', '2026-08-17 10:00:19.669', NULL),
(58, 18, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'DEPT_HEAD', 'BOTTOM_UP', '', '', '[]', '', '', '', '2026-08-17 10:00:52.872', '2026-08-17 10:00:52.872', NULL),
(61, 19, 'SEQUENCE', 'ALL', 'REJECT', NULL, 'SKIP', 'USER', 'BOTTOM_UP', '', '', '[5]', '', '', '', '2026-08-17 12:22:31.613', '2026-09-09 10:36:09.571', NULL),
(62, 19, 'SEQUENCE', 'ALL', 'REJECT', NULL, 'SKIP', 'USER', 'BOTTOM_UP', '', '', '[5]', '', '', '', '2026-08-17 12:22:31.614', '2026-08-17 12:22:31.614', NULL),
(68, 20, 'AUTO_PASS', 'ANY', 'AUTO_PASS', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[]', '', '', '', '2026-08-17 12:42:21.304', '2026-08-17 12:42:21.304', NULL),
(74, 21, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[12]', '', '', '', '2026-08-17 12:45:18.767', '2026-08-17 12:45:18.767', NULL),
(76, 21, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[13]', '', '', '', '2026-08-17 12:45:18.768', '2026-08-17 12:45:18.768', NULL),
(77, 21, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[1]', '', '', '', '2026-08-17 12:45:18.769', '2026-08-17 12:45:18.769', NULL),
(80, 22, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[12]', '', '', '', '2026-08-17 12:55:18.599', '2026-08-17 12:55:18.599', NULL),
(81, 22, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[13]', '', '', '', '2026-08-17 12:55:18.602', '2026-08-17 12:55:18.602', NULL),
(84, 23, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', 'MEMBER', '[13,1]', '[12]', '', '', '', '2026-08-17 13:02:49.527', '2026-08-17 13:02:49.527', NULL),
(87, 24, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[12]', '', '', '', '2026-08-17 14:13:10.269', '2026-08-17 14:13:10.269', NULL),
(90, 25, 'SEQUENCE', 'ALL', 'REJECT', NULL, 'SKIP', 'DEPT_HEAD', 'BOTTOM_UP', '', '', '[]', '', '', '', '2026-08-19 16:23:45.191', '2026-08-19 16:23:45.191', NULL),
(93, 26, 'AUTO_PASS', 'ANY', 'REJECT', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[5]', '', '', '', '2026-08-19 17:09:23.830', '2026-09-09 10:36:39.781', NULL),
(97, 27, 'AUTO_PASS', 'ANY', 'AUTO_PASS', NULL, 'SKIP', 'MEMBER', 'BOTTOM_UP', '', '', '[]', '', '', '', '2026-08-19 20:27:13.388', '2026-08-19 20:27:13.388', NULL),
(116, 33, 'AUTO_PASS', 'ALL', 'REJECT', NULL, 'SKIP', 'USER', 'BOTTOM_UP', '', '', '[5]', '', '', '', '2026-11-13 21:08:22.861', '2026-11-13 21:08:22.861', NULL),
(117, 33, 'AUTO_PASS', 'ALL', 'REJECT', NULL, 'SKIP', 'USER', 'BOTTOM_UP', '', '', '[12]', '', '', '', '2026-11-13 21:08:22.862', '2026-11-13 21:08:22.862', NULL);

DROP TABLE IF EXISTS `approval_node_condition`;

CREATE TABLE `approval_node_condition` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT 'PK=approval_node.id(共享主键)',
  `flow_version_id` bigint unsigned NOT NULL COMMENT '所属流程版本ID',
  `condition_config` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '条件配置JSON(分支匹配规则)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_node_condition_flow_version_id` (`flow_version_id`),
  KEY `idx_approval_node_condition_created_at` (`created_at`),
  KEY `idx_approval_node_condition_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=76 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='节点条件配置(PK 与 ApprovalNode 共享主键)';

INSERT INTO `approval_node_condition` (`id`, `flow_version_id`, `condition_config`, `created_at`, `updated_at`, `deleted_at`) VALUES
(16, 5, '{"logic":"AND","conditions":[{"field":"total_amount","op":"GT","value":"10000"}]}', '2026-08-06 13:09:57.296', '2026-08-06 13:09:57.296', NULL),
(45, 14, '{"logic":"AND","conditions":[{"field":"total_amount","op":"GT","value":"10000"}]}', '2026-08-16 23:47:39.357', '2026-08-16 23:47:39.357', NULL),
(64, 19, '{"logic":"AND","conditions":[{"field":"total_amount","op":"LT","value":"5000"}]}', '2026-08-17 12:22:31.615', '2026-08-22 18:01:24.222', NULL),
(65, 19, '{"logic":"AND","conditions":[{"field":"total_amount","op":"GTE","value":"5000"}]}', '2026-08-17 12:22:31.616', '2026-08-17 12:22:31.616', NULL),
(69, 20, '{"logic":"AND","conditions":[{"field":"attendees","op":"EQ","value":"5"}]}', '2026-08-17 12:42:21.305', '2026-08-17 12:42:21.305', NULL),
(70, 20, '{"logic":"AND","conditions":[{"field":"attendees","op":"EQ","value":"10"}]}', '2026-08-17 12:42:21.306', '2026-08-17 12:42:21.306', NULL),
(71, 20, '{"logic":"AND","conditions":[{"field":"attendees","op":"EQ","value":"20"}]}', '2026-08-17 12:42:21.307', '2026-08-17 12:42:21.307', NULL),
(73, 21, '{"logic":"AND","conditions":[{"field":"attendees","op":"GT","value":"15"}]}', '2026-08-17 12:45:18.770', '2026-08-17 12:45:18.770', NULL),
(75, 21, '{"logic":"AND","conditions":[{"field":"attendees","op":"GT","value":"5"}]}', '2026-08-17 12:45:18.770', '2026-08-17 12:45:18.770', NULL);

DROP TABLE IF EXISTS `approval_node_link`;

CREATE TABLE `approval_node_link` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `flow_version_id` bigint unsigned NOT NULL COMMENT '所属版本ID',
  `from_node_id` bigint unsigned NOT NULL COMMENT '起始节点ID',
  `to_node_id` bigint unsigned NOT NULL COMMENT '目标节点ID',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_node_link_flow_version_id` (`flow_version_id`),
  KEY `idx_approval_node_link_from_node_id` (`from_node_id`),
  KEY `idx_approval_node_link_created_at` (`created_at`),
  KEY `idx_approval_node_link_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=81 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='节点连线(流转路径)';

INSERT INTO `approval_node_link` (`id`, `flow_version_id`, `from_node_id`, `to_node_id`, `sort`, `created_at`, `updated_at`, `deleted_at`) VALUES
(3, 2, 4, 5, 1, '2026-08-03 17:04:17.810', '2026-08-03 17:04:17.810', NULL),
(4, 2, 5, 6, 2, '2026-08-03 17:04:17.884', '2026-08-03 17:04:17.884', NULL),
(5, 3, 7, 8, 1, '2026-08-05 13:59:17.012', '2026-08-05 13:59:17.012', NULL),
(6, 3, 8, 9, 2, '2026-08-05 13:59:17.013', '2026-08-05 13:59:17.013', NULL),
(7, 5, 15, 16, 1, '2026-08-06 13:09:57.297', '2026-08-06 13:09:57.297', NULL),
(8, 5, 15, 17, 3, '2026-08-06 13:09:57.298', '2026-08-06 13:09:57.298', NULL),
(9, 5, 16, 18, 3, '2026-08-06 13:09:57.299', '2026-08-06 13:09:57.299', NULL),
(10, 5, 17, 19, 4, '2026-08-06 13:09:57.299', '2026-08-06 13:09:57.299', NULL),
(11, 5, 18, 19, 5, '2026-08-06 13:09:57.300', '2026-08-06 13:09:57.300', NULL),
(12, 6, 20, 21, 0, '2026-08-06 20:56:23.364', '2026-08-06 20:56:23.364', NULL),
(13, 6, 21, 22, 0, '2026-08-06 20:56:23.364', '2026-08-06 20:56:23.364', NULL),
(14, 7, 23, 24, 0, '2026-08-06 20:57:24.284', '2026-08-06 20:57:24.284', NULL),
(15, 7, 24, 25, 0, '2026-08-06 20:57:24.285', '2026-08-06 20:57:24.285', NULL),
(16, 8, 26, 27, 0, '2026-08-06 21:29:00.544', '2026-08-06 21:29:00.544', NULL),
(17, 8, 27, 28, 0, '2026-08-06 21:29:00.544', '2026-08-06 21:29:00.544', NULL),
(18, 9, 29, 30, 0, '2026-08-06 21:33:39.774', '2026-08-06 21:33:39.774', NULL),
(19, 9, 30, 31, 0, '2026-08-06 21:33:39.775', '2026-08-06 21:33:39.775', NULL),
(20, 10, 32, 33, 0, '2026-08-06 22:13:13.213', '2026-08-06 22:13:13.213', NULL),
(21, 10, 33, 34, 0, '2026-08-06 22:13:13.214', '2026-08-06 22:13:13.214', NULL),
(22, 11, 35, 37, 1, '2026-08-10 17:37:49.306', '2026-08-10 17:37:49.306', NULL),
(23, 11, 37, 36, 2, '2026-08-10 17:37:49.307', '2026-08-10 17:37:49.307', NULL),
(24, 12, 38, 39, 1, '2026-08-12 12:09:11.888', '2026-08-12 12:09:11.888', NULL),
(25, 12, 39, 40, 2, '2026-08-12 12:09:11.888', '2026-08-12 12:09:11.888', NULL),
(26, 13, 41, 43, 1, '2026-08-13 17:15:12.096', '2026-08-13 17:15:12.096', NULL),
(27, 13, 43, 42, 2, '2026-08-13 17:15:12.097', '2026-08-13 17:15:12.097', NULL),
(28, 14, 44, 45, 1, '2026-08-16 23:47:39.358', '2026-08-16 23:47:39.358', NULL),
(29, 14, 44, 46, 2, '2026-08-16 23:47:39.358', '2026-08-16 23:47:39.358', NULL),
(30, 14, 45, 46, 3, '2026-08-16 23:47:39.359', '2026-08-16 23:47:39.359', NULL),
(31, 14, 46, 47, 4, '2026-08-16 23:47:39.360', '2026-08-16 23:47:39.360', NULL),
(32, 15, 48, 49, 1, '2026-08-17 09:54:59.897', '2026-08-17 09:54:59.897', NULL),
(33, 15, 49, 50, 1, '2026-08-17 09:54:59.898', '2026-08-17 09:54:59.898', NULL),
(34, 16, 51, 52, 1, '2026-08-17 09:59:47.230', '2026-08-17 09:59:47.230', NULL),
(35, 16, 52, 53, 1, '2026-08-17 09:59:47.231', '2026-08-17 09:59:47.231', NULL),
(36, 17, 54, 55, 1, '2026-08-17 10:00:19.670', '2026-08-17 10:00:19.670', NULL),
(37, 17, 55, 56, 1, '2026-08-17 10:00:19.671', '2026-08-17 10:00:19.671', NULL),
(38, 18, 57, 58, 1, '2026-08-17 10:00:52.873', '2026-08-17 10:00:52.873', NULL),
(39, 18, 58, 59, 1, '2026-08-17 10:00:52.874', '2026-08-17 10:00:52.874', NULL),
(40, 19, 61, 63, 1, '2026-08-17 12:22:31.617', '2026-08-17 12:22:31.617', NULL),
(41, 19, 62, 63, 2, '2026-08-17 12:22:31.617', '2026-08-17 12:22:31.617', NULL),
(42, 19, 60, 64, 3, '2026-08-17 12:22:31.618', '2026-08-17 12:22:31.618', NULL),
(43, 19, 60, 65, 4, '2026-08-17 12:22:31.619', '2026-08-17 12:22:31.619', NULL),
(44, 19, 64, 61, 5, '2026-08-17 12:22:31.620', '2026-08-17 12:22:31.620', NULL),
(45, 19, 65, 62, 6, '2026-08-17 12:22:31.620', '2026-08-17 12:22:31.620', NULL),
(46, 20, 68, 67, 1, '2026-08-17 12:42:21.307', '2026-08-17 12:42:21.307', NULL),
(47, 20, 66, 69, 2, '2026-08-17 12:42:21.308', '2026-08-17 12:42:21.308', NULL),
(48, 20, 66, 70, 3, '2026-08-17 12:42:21.309', '2026-08-17 12:42:21.309', NULL),
(49, 20, 69, 68, 4, '2026-08-17 12:42:21.310', '2026-08-17 12:42:21.310', NULL),
(50, 20, 70, 68, 5, '2026-08-17 12:42:21.311', '2026-08-17 12:42:21.311', NULL),
(51, 20, 66, 71, 6, '2026-08-17 12:42:21.312', '2026-08-17 12:42:21.312', NULL),
(52, 20, 71, 68, 7, '2026-08-17 12:42:21.312', '2026-08-17 12:42:21.312', NULL),
(53, 21, 72, 73, 1, '2026-08-17 12:45:18.771', '2026-08-17 12:45:18.771', NULL),
(54, 21, 72, 75, 2, '2026-08-17 12:45:18.772', '2026-08-17 12:45:18.772', NULL),
(55, 21, 72, 77, 3, '2026-08-17 12:45:18.773', '2026-08-17 12:45:18.773', NULL),
(56, 21, 73, 74, 1, '2026-08-17 12:45:18.774', '2026-08-17 12:45:18.774', NULL),
(57, 21, 75, 76, 1, '2026-08-17 12:45:18.774', '2026-08-17 12:45:18.774', NULL),
(58, 21, 74, 78, 1, '2026-08-17 12:45:18.775', '2026-08-17 12:45:18.775', NULL),
(59, 21, 76, 78, 1, '2026-08-17 12:45:18.776', '2026-08-17 12:45:18.776', NULL),
(60, 21, 77, 78, 1, '2026-08-17 12:45:18.777', '2026-08-17 12:45:18.777', NULL),
(61, 22, 79, 80, 1, '2026-08-17 12:55:18.603', '2026-08-17 12:55:18.603', NULL),
(62, 22, 80, 81, 1, '2026-08-17 12:55:18.604', '2026-08-17 12:55:18.604', NULL),
(63, 22, 81, 82, 1, '2026-08-17 12:55:18.605', '2026-08-17 12:55:18.605', NULL),
(64, 23, 83, 84, 1, '2026-08-17 13:02:49.528', '2026-08-17 13:02:49.528', NULL),
(65, 23, 84, 85, 1, '2026-08-17 13:02:49.529', '2026-08-17 13:02:49.529', NULL),
(66, 24, 86, 87, 1, '2026-08-17 14:13:10.270', '2026-08-17 14:13:10.270', NULL),
(67, 24, 87, 88, 1, '2026-08-17 14:13:10.271', '2026-08-17 14:13:10.271', NULL),
(68, 25, 89, 90, 1, '2026-08-19 16:23:45.192', '2026-08-19 16:23:45.192', NULL),
(69, 25, 90, 91, 2, '2026-08-19 16:23:45.192', '2026-08-19 16:23:45.192', NULL),
(70, 26, 92, 93, 1, '2026-08-19 17:09:23.831', '2026-08-19 17:09:23.831', NULL),
(71, 26, 93, 94, 2, '2026-08-19 17:09:23.832', '2026-08-19 17:09:23.832', NULL),
(72, 27, 95, 97, 1, '2026-08-19 20:27:13.389', '2026-08-19 20:27:13.389', NULL),
(73, 27, 97, 96, 2, '2026-08-19 20:27:13.389', '2026-08-19 20:27:13.389', NULL),
(74, 28, 98, 99, 1, '2026-08-19 22:07:07.462', '2026-08-19 22:07:07.462', NULL);

DROP TABLE IF EXISTS `approval_record`;

CREATE TABLE `approval_record` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `instance_id` bigint unsigned NOT NULL COMMENT '实例ID',
  `task_id` bigint unsigned DEFAULT NULL COMMENT '任务ID(自动通过/拒绝可空)',
  `node_id` bigint unsigned NOT NULL COMMENT '节点ID',
  `node_round` bigint NOT NULL COMMENT '节点轮次',
  `result` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '审批结果(含AUTO_APPROVED/AUTO_UNAPPROVED合成态)',
  `comment` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '审批意见',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_record_instance_id` (`instance_id`),
  KEY `idx_approval_record_created_at` (`created_at`),
  KEY `idx_approval_record_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=224 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='审批操作记录(不可变审计日志)';

DROP TABLE IF EXISTS `approval_return_back_record`;

CREATE TABLE `approval_return_back_record` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `instance_id` bigint unsigned NOT NULL COMMENT '实例ID',
  `task_id` bigint unsigned NOT NULL COMMENT '触发退回的任务ID',
  `return_to_node_id` bigint unsigned NOT NULL COMMENT '退回到的节点ID',
  `return_reason` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '退回原因',
  `return_user_id` bigint unsigned NOT NULL COMMENT '退回操作人ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_return_back_record_instance_id` (`instance_id`),
  KEY `idx_approval_return_back_record_created_at` (`created_at`),
  KEY `idx_approval_return_back_record_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='退回记录';

DROP TABLE IF EXISTS `approval_task`;

CREATE TABLE `approval_task` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `node_id` bigint unsigned NOT NULL COMMENT '节点ID',
  `node_round` bigint NOT NULL COMMENT '节点轮次(退回重审递增,软删置-1)',
  `instance_id` bigint unsigned NOT NULL COMMENT '实例ID',
  `approver_id` bigint unsigned NOT NULL COMMENT '审批人ID',
  `delegator_id` bigint unsigned DEFAULT NULL COMMENT '上一手审批人(转办让渡/委托代审留痕,委托时=原审批人)',
  `status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '任务状态(PENDING/APPROVING/APPROVED/UNAPPROVED/REVOKED)',
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '任务类型(CC抄送/SN加签/BK退回/NL常规)',
  `action` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '审批动作(APPROVE/REJECT/SIGN/BACK/REVOKE)',
  `reminded_at` datetime(3) DEFAULT NULL COMMENT '最近一次超时提醒时间(空=未提醒;定时任务 approvalTimeoutRemind 发送后置位)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_task_instance_node` (`node_id`,`instance_id`),
  KEY `idx_task_approver` (`approver_id`),
  KEY `idx_approval_task_created_at` (`created_at`),
  KEY `idx_approval_task_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=208 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='审批任务(待办)';

DROP TABLE IF EXISTS `casbin_rule`;

CREATE TABLE `casbin_rule` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `ptype` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `v0` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `v1` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `v2` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `v3` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `v4` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `v5` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_casbin_rule` (`ptype`,`v0`,`v1`,`v2`,`v3`,`v4`,`v5`)
) ENGINE=InnoDB AUTO_INCREMENT=1932 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Casbin权限规则表(RBAC策略)';

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(1500, 'p', 'employee', '/api/ai/chat', 'POST', NULL, NULL, NULL),
(692, 'p', 'employee', '/approval/actions/approve', 'POST', '', '', ''),
(693, 'p', 'employee', '/approval/actions/reject', 'POST', '', '', ''),
(721, 'p', 'employee', '/approval/initiated', 'GET', '', '', ''),
(697, 'p', 'employee', '/approval/instances/:id', 'GET', '', '', ''),
(694, 'p', 'employee', '/approval/instances/:id/revoke', 'PUT', '', '', ''),
(709, 'p', 'employee', '/approval/processed', 'GET', '', '', ''),
(698, 'p', 'employee', '/approval/todos', 'GET', '', '', ''),
(741, 'p', 'employee', '/cloud/files', 'POST', '', '', ''),
(743, 'p', 'employee', '/cloud/files/:id', 'DELETE', '', '', ''),
(742, 'p', 'employee', '/cloud/files/:id', 'PUT', '', '', ''),
(744, 'p', 'employee', '/cloud/folders', 'POST', '', '', ''),
(727, 'p', 'employee', '/hrm/attendance/leaves', 'GET', '', '', ''),
(728, 'p', 'employee', '/hrm/attendance/leaves', 'POST', '', '', ''),
(699, 'p', 'employee', '/oa/expenses', 'GET', '', '', ''),
(700, 'p', 'employee', '/oa/expenses', 'POST', '', '', ''),
(703, 'p', 'employee', '/oa/expenses/:id', 'DELETE', '', '', ''),
(701, 'p', 'employee', '/oa/expenses/:id', 'GET', '', '', ''),
(702, 'p', 'employee', '/oa/expenses/:id', 'PUT', '', '', ''),
(736, 'p', 'employee', '/oa/form-data', 'GET', '', '', ''),
(737, 'p', 'employee', '/oa/form-data', 'POST', '', '', ''),
(740, 'p', 'employee', '/oa/form-data/:id', 'DELETE', '', '', ''),
(738, 'p', 'employee', '/oa/form-data/:id', 'GET', '', '', ''),
(739, 'p', 'employee', '/oa/form-data/:id', 'PUT', '', '', ''),
(722, 'p', 'employee', '/oa/loans', 'GET', '', '', ''),
(723, 'p', 'employee', '/oa/loans', 'POST', '', '', ''),
(726, 'p', 'employee', '/oa/loans/:id', 'DELETE', '', '', ''),
(724, 'p', 'employee', '/oa/loans/:id', 'GET', '', '', ''),
(725, 'p', 'employee', '/oa/loans/:id', 'PUT', '', '', ''),
(695, 'p', 'employee', '/oa/messages', 'POST', '', '', ''),
(696, 'p', 'employee', '/oa/messages/:id', 'DELETE', '', '', ''),
(734, 'p', 'employee', '/oa/messages/:id', 'GET', '', '', ''),
(735, 'p', 'employee', '/oa/messages/:id/read', 'PUT', '', '', ''),
(729, 'p', 'employee', '/oa/messages/inbox', 'GET', '', '', ''),
(730, 'p', 'employee', '/oa/messages/outbox', 'GET', '', '', ''),
(731, 'p', 'employee', '/oa/messages/read-all', 'PUT', '', '', ''),
(732, 'p', 'employee', '/oa/messages/read-batch', 'PUT', '', '', ''),
(733, 'p', 'employee', '/oa/messages/unread-count', 'GET', '', '', ''),
(715, 'p', 'employee', '/oa/schedules', 'GET', '', '', ''),
(717, 'p', 'employee', '/oa/schedules', 'POST', '', '', ''),
(720, 'p', 'employee', '/oa/schedules/:id', 'DELETE', '', '', ''),
(718, 'p', 'employee', '/oa/schedules/:id', 'GET', '', '', ''),
(719, 'p', 'employee', '/oa/schedules/:id', 'PUT', '', '', ''),
(716, 'p', 'employee', '/oa/schedules/calendar', 'GET', '', '', ''),
(1353, 'p', 'employee', '/oa/seal-applications', 'GET', NULL, NULL, NULL),
(1360, 'p', 'employee', '/oa/seal-applications', 'POST', NULL, NULL, NULL),
(1381, 'p', 'employee', '/oa/seal-applications/:id', 'DELETE', NULL, NULL, NULL),
(1367, 'p', 'employee', '/oa/seal-applications/:id', 'GET', NULL, NULL, NULL),
(1374, 'p', 'employee', '/oa/seal-applications/:id', 'PUT', NULL, NULL, NULL),
(1318, 'p', 'employee', '/oa/seals', 'GET', NULL, NULL, NULL),
(1325, 'p', 'employee', '/oa/seals', 'POST', NULL, NULL, NULL),
(1346, 'p', 'employee', '/oa/seals/:id', 'DELETE', NULL, NULL, NULL),
(1332, 'p', 'employee', '/oa/seals/:id', 'GET', NULL, NULL, NULL),
(1339, 'p', 'employee', '/oa/seals/:id', 'PUT', NULL, NULL, NULL),
(710, 'p', 'employee', '/oa/trips', 'GET', '', '', ''),
(711, 'p', 'employee', '/oa/trips', 'POST', '', '', ''),
(714, 'p', 'employee', '/oa/trips/:id', 'DELETE', '', '', ''),
(712, 'p', 'employee', '/oa/trips/:id', 'GET', '', '', ''),
(713, 'p', 'employee', '/oa/trips/:id', 'PUT', '', '', ''),
(1276, 'p', 'employee', '/oa/vehicle-applications', 'GET', NULL, NULL, NULL),
(1283, 'p', 'employee', '/oa/vehicle-applications', 'POST', NULL, NULL, NULL),
(1304, 'p', 'employee', '/oa/vehicle-applications/:id', 'DELETE', NULL, NULL, NULL),
(1290, 'p', 'employee', '/oa/vehicle-applications/:id', 'GET', NULL, NULL, NULL),
(1297, 'p', 'employee', '/oa/vehicle-applications/:id', 'PUT', NULL, NULL, NULL),
(1311, 'p', 'employee', '/oa/vehicle-applications/:id/return', 'POST', NULL, NULL, NULL),
(1241, 'p', 'employee', '/oa/vehicles', 'GET', NULL, NULL, NULL),
(1248, 'p', 'employee', '/oa/vehicles', 'POST', NULL, NULL, NULL),
(1269, 'p', 'employee', '/oa/vehicles/:id', 'DELETE', NULL, NULL, NULL),
(1255, 'p', 'employee', '/oa/vehicles/:id', 'GET', NULL, NULL, NULL),
(1262, 'p', 'employee', '/oa/vehicles/:id', 'PUT', NULL, NULL, NULL),
(704, 'p', 'employee', '/oa/work-logs', 'GET', '', '', ''),
(705, 'p', 'employee', '/oa/work-logs', 'POST', '', '', ''),
(708, 'p', 'employee', '/oa/work-logs/:id', 'DELETE', '', '', ''),
(706, 'p', 'employee', '/oa/work-logs/:id', 'GET', '', '', ''),
(707, 'p', 'employee', '/oa/work-logs/:id', 'PUT', '', '', ''),
(1066, 'p', 'finance', '/api/dashboard/contract-trend', 'GET', '', '', ''),
(1067, 'p', 'finance', '/api/dashboard/finance-summary', 'GET', '', '', ''),
(1068, 'p', 'finance', '/api/dashboard/finance-trend', 'GET', '', '', ''),
(1069, 'p', 'finance', '/api/dashboard/lead-source-distribution', 'GET', '', '', ''),
(1070, 'p', 'finance', '/api/dashboard/sales-ranking', 'GET', '', '', ''),
(1071, 'p', 'finance', '/api/dashboard/sales-trend', 'GET', '', '', ''),
(1072, 'p', 'finance', '/cloud/files', 'POST', '', '', ''),
(1073, 'p', 'finance', '/cloud/files/:id', 'DELETE', '', '', ''),
(1074, 'p', 'finance', '/cloud/files/:id', 'PUT', '', '', ''),
(1075, 'p', 'finance', '/cloud/folders', 'POST', '', '', ''),
(1076, 'p', 'finance', '/crm/contract-items/:itemId', 'DELETE', '', '', ''),
(1077, 'p', 'finance', '/crm/contract-items/:itemId', 'PUT', '', '', ''),
(1078, 'p', 'finance', '/crm/contracts', 'GET', '', '', ''),
(1079, 'p', 'finance', '/crm/contracts/:contractId/payment-plans', 'GET', '', '', ''),
(1080, 'p', 'finance', '/crm/contracts/:contractId/payment-plans', 'POST', '', '', ''),
(1081, 'p', 'finance', '/crm/contracts/:contractId/payment-records', 'GET', '', '', ''),
(1082, 'p', 'finance', '/crm/contracts/:contractId/payment-records', 'POST', '', '', ''),
(1083, 'p', 'finance', '/crm/contracts/:id', 'GET', '', '', ''),
(1084, 'p', 'finance', '/crm/contracts/:id/items', 'GET', '', '', ''),
(1085, 'p', 'finance', '/crm/contracts/:id/items', 'POST', '', '', ''),
(1086, 'p', 'finance', '/crm/contracts/:id/payment-summary', 'GET', '', '', ''),
(1087, 'p', 'finance', '/crm/contracts/:id/print-document', 'GET', '', '', ''),
(1088, 'p', 'finance', '/crm/payment-plans/:id', 'DELETE', '', '', ''),
(1089, 'p', 'finance', '/crm/payment-plans/:id', 'GET', '', '', ''),
(1090, 'p', 'finance', '/crm/payment-plans/:id', 'PUT', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(1091, 'p', 'finance', '/crm/payment-records/:id', 'DELETE', '', '', ''),
(1092, 'p', 'finance', '/crm/payment-records/:id', 'GET', '', '', ''),
(1093, 'p', 'finance', '/crm/payment-records/:id', 'PUT', '', '', ''),
(1094, 'p', 'finance', '/finance/accounts', 'GET', '', '', ''),
(1095, 'p', 'finance', '/finance/accounts', 'POST', '', '', ''),
(1096, 'p', 'finance', '/finance/invoices', 'GET', '', '', ''),
(1097, 'p', 'finance', '/finance/invoices', 'POST', '', '', ''),
(1098, 'p', 'finance', '/finance/receivables', 'GET', '', '', ''),
(1099, 'p', 'finance', '/finance/receivables', 'POST', '', '', ''),
(1100, 'p', 'finance', '/finance/receivables/:id', 'GET', '', '', ''),
(1101, 'p', 'finance', '/finance/receivables/:id/settle', 'POST', '', '', ''),
(1102, 'p', 'finance', '/finance/reports/balance-sheet', 'GET', '', '', ''),
(1103, 'p', 'finance', '/finance/reports/income-statement', 'GET', '', '', ''),
(1104, 'p', 'finance', '/finance/vouchers', 'GET', '', '', ''),
(1105, 'p', 'finance', '/finance/vouchers', 'POST', '', '', ''),
(1106, 'p', 'finance', '/finance/vouchers/:id/confirm', 'PUT', '', '', ''),
(1107, 'p', 'finance', '/oa/expenses/:id', 'GET', '', '', ''),
(1108, 'p', 'finance', '/oa/expenses/:id/mark-paid', 'POST', '', '', ''),
(1109, 'p', 'finance', '/oa/loans/:id/mark-repaid', 'POST', '', '', ''),
(1357, 'p', 'finance', '/oa/seal-applications', 'GET', NULL, NULL, NULL),
(1364, 'p', 'finance', '/oa/seal-applications', 'POST', NULL, NULL, NULL),
(1385, 'p', 'finance', '/oa/seal-applications/:id', 'DELETE', NULL, NULL, NULL),
(1371, 'p', 'finance', '/oa/seal-applications/:id', 'GET', NULL, NULL, NULL),
(1378, 'p', 'finance', '/oa/seal-applications/:id', 'PUT', NULL, NULL, NULL),
(1322, 'p', 'finance', '/oa/seals', 'GET', NULL, NULL, NULL),
(1329, 'p', 'finance', '/oa/seals', 'POST', NULL, NULL, NULL),
(1350, 'p', 'finance', '/oa/seals/:id', 'DELETE', NULL, NULL, NULL),
(1336, 'p', 'finance', '/oa/seals/:id', 'GET', NULL, NULL, NULL),
(1343, 'p', 'finance', '/oa/seals/:id', 'PUT', NULL, NULL, NULL),
(1110, 'p', 'finance', '/oa/trips', 'GET', '', '', ''),
(1111, 'p', 'finance', '/oa/trips', 'POST', '', '', ''),
(1114, 'p', 'finance', '/oa/trips/:id', 'DELETE', '', '', ''),
(1112, 'p', 'finance', '/oa/trips/:id', 'GET', '', '', ''),
(1113, 'p', 'finance', '/oa/trips/:id', 'PUT', '', '', ''),
(1280, 'p', 'finance', '/oa/vehicle-applications', 'GET', NULL, NULL, NULL),
(1287, 'p', 'finance', '/oa/vehicle-applications', 'POST', NULL, NULL, NULL),
(1308, 'p', 'finance', '/oa/vehicle-applications/:id', 'DELETE', NULL, NULL, NULL),
(1294, 'p', 'finance', '/oa/vehicle-applications/:id', 'GET', NULL, NULL, NULL),
(1301, 'p', 'finance', '/oa/vehicle-applications/:id', 'PUT', NULL, NULL, NULL),
(1315, 'p', 'finance', '/oa/vehicle-applications/:id/return', 'POST', NULL, NULL, NULL),
(1245, 'p', 'finance', '/oa/vehicles', 'GET', NULL, NULL, NULL),
(1252, 'p', 'finance', '/oa/vehicles', 'POST', NULL, NULL, NULL),
(1273, 'p', 'finance', '/oa/vehicles/:id', 'DELETE', NULL, NULL, NULL),
(1259, 'p', 'finance', '/oa/vehicles/:id', 'GET', NULL, NULL, NULL),
(1266, 'p', 'finance', '/oa/vehicles/:id', 'PUT', NULL, NULL, NULL),
(400, 'p', 'hr', '/api/dashboard/attendance-summary', 'GET', '', '', ''),
(401, 'p', 'hr', '/api/dashboard/employee-distribution', 'GET', '', '', ''),
(402, 'p', 'hr', '/api/dashboard/headcount-trend', 'GET', '', '', ''),
(409, 'p', 'hr', '/cloud/files', 'POST', '', '', ''),
(411, 'p', 'hr', '/cloud/files/:id', 'DELETE', '', '', ''),
(410, 'p', 'hr', '/cloud/files/:id', 'PUT', '', '', ''),
(412, 'p', 'hr', '/cloud/folders', 'POST', '', '', ''),
(1157, 'p', 'hr', '/hrm/attendance-groups', 'GET', '', '', ''),
(1159, 'p', 'hr', '/hrm/attendance-groups', 'POST', '', '', ''),
(1163, 'p', 'hr', '/hrm/attendance-groups/:id', 'DELETE', '', '', ''),
(1161, 'p', 'hr', '/hrm/attendance-groups/:id', 'PUT', '', '', ''),
(371, 'p', 'hr', '/hrm/attendance/summary', 'GET', '', '', ''),
(372, 'p', 'hr', '/hrm/attendance/summary/generate', 'POST', '', '', ''),
(391, 'p', 'hr', '/hrm/candidates', 'GET', '', '', ''),
(392, 'p', 'hr', '/hrm/candidates', 'POST', '', '', ''),
(394, 'p', 'hr', '/hrm/candidates/:id', 'DELETE', '', '', ''),
(393, 'p', 'hr', '/hrm/candidates/:id', 'PUT', '', '', ''),
(368, 'p', 'hr', '/hrm/departments', 'GET', '', '', ''),
(359, 'p', 'hr', '/hrm/departments', 'POST', '', '', ''),
(361, 'p', 'hr', '/hrm/departments/:id', 'DELETE', '', '', ''),
(370, 'p', 'hr', '/hrm/departments/:id', 'GET', '', '', ''),
(360, 'p', 'hr', '/hrm/departments/:id', 'PUT', '', '', ''),
(369, 'p', 'hr', '/hrm/departments/tree', 'GET', '', '', ''),
(388, 'p', 'hr', '/hrm/employees', 'GET', '', '', ''),
(365, 'p', 'hr', '/hrm/employees', 'POST', '', '', ''),
(367, 'p', 'hr', '/hrm/employees/:id', 'DELETE', '', '', ''),
(389, 'p', 'hr', '/hrm/employees/:id', 'GET', '', '', ''),
(366, 'p', 'hr', '/hrm/employees/:id', 'PUT', '', '', ''),
(390, 'p', 'hr', '/hrm/employees/:id/changes', 'GET', '', '', ''),
(1149, 'p', 'hr', '/hrm/holidays', 'GET', '', '', ''),
(1151, 'p', 'hr', '/hrm/holidays', 'POST', '', '', ''),
(1155, 'p', 'hr', '/hrm/holidays/:id', 'DELETE', '', '', ''),
(1153, 'p', 'hr', '/hrm/holidays/:id', 'PUT', '', '', ''),
(1186, 'p', 'hr', '/hrm/insurance-plans', 'GET', '', '', ''),
(1185, 'p', 'hr', '/hrm/insurance-plans', 'POST', '', '', ''),
(1183, 'p', 'hr', '/hrm/insurance-plans/:id', 'DELETE', '', '', ''),
(1184, 'p', 'hr', '/hrm/insurance-plans/:id', 'PUT', '', '', ''),
(395, 'p', 'hr', '/hrm/jobs', 'GET', '', '', ''),
(396, 'p', 'hr', '/hrm/jobs', 'POST', '', '', ''),
(398, 'p', 'hr', '/hrm/jobs/:id', 'DELETE', '', '', ''),
(399, 'p', 'hr', '/hrm/jobs/:id', 'GET', '', '', ''),
(397, 'p', 'hr', '/hrm/jobs/:id', 'PUT', '', '', ''),
(403, 'p', 'hr', '/hrm/payroll', 'GET', '', '', ''),
(405, 'p', 'hr', '/hrm/payroll/:id/confirm', 'PUT', '', '', ''),
(406, 'p', 'hr', '/hrm/payroll/:id/paid', 'PUT', '', '', ''),
(404, 'p', 'hr', '/hrm/payroll/generate', 'POST', '', '', ''),
(407, 'p', 'hr', '/hrm/payroll/structure', 'GET', '', '', ''),
(408, 'p', 'hr', '/hrm/payroll/structure', 'PUT', '', '', ''),
(381, 'p', 'hr', '/hrm/performances', 'GET', '', '', ''),
(382, 'p', 'hr', '/hrm/performances', 'POST', '', '', ''),
(384, 'p', 'hr', '/hrm/performances/:id', 'DELETE', '', '', ''),
(387, 'p', 'hr', '/hrm/performances/:id', 'GET', '', '', ''),
(385, 'p', 'hr', '/hrm/performances/:id/review', 'PUT', '', '', ''),
(386, 'p', 'hr', '/hrm/performances/:id/self-review', 'PUT', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(373, 'p', 'hr', '/hrm/positions', 'GET', '', '', ''),
(362, 'p', 'hr', '/hrm/positions', 'POST', '', '', ''),
(364, 'p', 'hr', '/hrm/positions/:id', 'DELETE', '', '', ''),
(375, 'p', 'hr', '/hrm/positions/:id', 'GET', '', '', ''),
(363, 'p', 'hr', '/hrm/positions/:id', 'PUT', '', '', ''),
(374, 'p', 'hr', '/hrm/positions/enabled', 'GET', '', '', ''),
(1182, 'p', 'hr', '/hrm/salary-items', 'GET', '', '', ''),
(1181, 'p', 'hr', '/hrm/salary-items', 'POST', '', '', ''),
(1179, 'p', 'hr', '/hrm/salary-items/:id', 'DELETE', '', '', ''),
(1180, 'p', 'hr', '/hrm/salary-items/:id', 'PUT', '', '', ''),
(1169, 'p', 'hr', '/hrm/schedules/:id', 'DELETE', '', '', ''),
(1167, 'p', 'hr', '/hrm/schedules/batch', 'POST', '', '', ''),
(1165, 'p', 'hr', '/hrm/schedules/month', 'GET', '', '', ''),
(1141, 'p', 'hr', '/hrm/shifts', 'GET', '', '', ''),
(1143, 'p', 'hr', '/hrm/shifts', 'POST', '', '', ''),
(1147, 'p', 'hr', '/hrm/shifts/:id', 'DELETE', '', '', ''),
(1145, 'p', 'hr', '/hrm/shifts/:id', 'PUT', '', '', ''),
(1356, 'p', 'hr', '/oa/seal-applications', 'GET', NULL, NULL, NULL),
(1363, 'p', 'hr', '/oa/seal-applications', 'POST', NULL, NULL, NULL),
(1384, 'p', 'hr', '/oa/seal-applications/:id', 'DELETE', NULL, NULL, NULL),
(1370, 'p', 'hr', '/oa/seal-applications/:id', 'GET', NULL, NULL, NULL),
(1377, 'p', 'hr', '/oa/seal-applications/:id', 'PUT', NULL, NULL, NULL),
(1321, 'p', 'hr', '/oa/seals', 'GET', NULL, NULL, NULL),
(1328, 'p', 'hr', '/oa/seals', 'POST', NULL, NULL, NULL),
(1349, 'p', 'hr', '/oa/seals/:id', 'DELETE', NULL, NULL, NULL),
(1335, 'p', 'hr', '/oa/seals/:id', 'GET', NULL, NULL, NULL),
(1342, 'p', 'hr', '/oa/seals/:id', 'PUT', NULL, NULL, NULL),
(376, 'p', 'hr', '/oa/trips', 'GET', '', '', ''),
(377, 'p', 'hr', '/oa/trips', 'POST', '', '', ''),
(380, 'p', 'hr', '/oa/trips/:id', 'DELETE', '', '', ''),
(378, 'p', 'hr', '/oa/trips/:id', 'GET', '', '', ''),
(379, 'p', 'hr', '/oa/trips/:id', 'PUT', '', '', ''),
(1279, 'p', 'hr', '/oa/vehicle-applications', 'GET', NULL, NULL, NULL),
(1286, 'p', 'hr', '/oa/vehicle-applications', 'POST', NULL, NULL, NULL),
(1307, 'p', 'hr', '/oa/vehicle-applications/:id', 'DELETE', NULL, NULL, NULL),
(1293, 'p', 'hr', '/oa/vehicle-applications/:id', 'GET', NULL, NULL, NULL),
(1300, 'p', 'hr', '/oa/vehicle-applications/:id', 'PUT', NULL, NULL, NULL),
(1314, 'p', 'hr', '/oa/vehicle-applications/:id/return', 'POST', NULL, NULL, NULL),
(1244, 'p', 'hr', '/oa/vehicles', 'GET', NULL, NULL, NULL),
(1251, 'p', 'hr', '/oa/vehicles', 'POST', NULL, NULL, NULL),
(1272, 'p', 'hr', '/oa/vehicles/:id', 'DELETE', NULL, NULL, NULL),
(1258, 'p', 'hr', '/oa/vehicles/:id', 'GET', NULL, NULL, NULL),
(1265, 'p', 'hr', '/oa/vehicles/:id', 'PUT', NULL, NULL, NULL),
(1217, 'p', 'purchaser', '/api/dashboard/sales-vs-purchase', 'GET', '', '', ''),
(1216, 'p', 'purchaser', '/api/dashboard/stock-value-by-warehouse', 'GET', '', '', ''),
(1220, 'p', 'purchaser', '/cloud/files', 'POST', '', '', ''),
(1222, 'p', 'purchaser', '/cloud/files/:id', 'DELETE', '', '', ''),
(1221, 'p', 'purchaser', '/cloud/files/:id', 'PUT', '', '', ''),
(1223, 'p', 'purchaser', '/cloud/folders', 'POST', '', '', ''),
(1199, 'p', 'purchaser', '/crm/products', 'GET', '', '', ''),
(1355, 'p', 'purchaser', '/oa/seal-applications', 'GET', NULL, NULL, NULL),
(1362, 'p', 'purchaser', '/oa/seal-applications', 'POST', NULL, NULL, NULL),
(1383, 'p', 'purchaser', '/oa/seal-applications/:id', 'DELETE', NULL, NULL, NULL),
(1369, 'p', 'purchaser', '/oa/seal-applications/:id', 'GET', NULL, NULL, NULL),
(1376, 'p', 'purchaser', '/oa/seal-applications/:id', 'PUT', NULL, NULL, NULL),
(1320, 'p', 'purchaser', '/oa/seals', 'GET', NULL, NULL, NULL),
(1327, 'p', 'purchaser', '/oa/seals', 'POST', NULL, NULL, NULL),
(1348, 'p', 'purchaser', '/oa/seals/:id', 'DELETE', NULL, NULL, NULL),
(1334, 'p', 'purchaser', '/oa/seals/:id', 'GET', NULL, NULL, NULL),
(1341, 'p', 'purchaser', '/oa/seals/:id', 'PUT', NULL, NULL, NULL),
(1211, 'p', 'purchaser', '/oa/trips', 'GET', '', '', ''),
(1212, 'p', 'purchaser', '/oa/trips', 'POST', '', '', ''),
(1215, 'p', 'purchaser', '/oa/trips/:id', 'DELETE', '', '', ''),
(1213, 'p', 'purchaser', '/oa/trips/:id', 'GET', '', '', ''),
(1214, 'p', 'purchaser', '/oa/trips/:id', 'PUT', '', '', ''),
(1278, 'p', 'purchaser', '/oa/vehicle-applications', 'GET', NULL, NULL, NULL),
(1285, 'p', 'purchaser', '/oa/vehicle-applications', 'POST', NULL, NULL, NULL),
(1306, 'p', 'purchaser', '/oa/vehicle-applications/:id', 'DELETE', NULL, NULL, NULL),
(1292, 'p', 'purchaser', '/oa/vehicle-applications/:id', 'GET', NULL, NULL, NULL),
(1299, 'p', 'purchaser', '/oa/vehicle-applications/:id', 'PUT', NULL, NULL, NULL),
(1313, 'p', 'purchaser', '/oa/vehicle-applications/:id/return', 'POST', NULL, NULL, NULL),
(1243, 'p', 'purchaser', '/oa/vehicles', 'GET', NULL, NULL, NULL),
(1250, 'p', 'purchaser', '/oa/vehicles', 'POST', NULL, NULL, NULL),
(1271, 'p', 'purchaser', '/oa/vehicles/:id', 'DELETE', NULL, NULL, NULL),
(1257, 'p', 'purchaser', '/oa/vehicles/:id', 'GET', NULL, NULL, NULL),
(1264, 'p', 'purchaser', '/oa/vehicles/:id', 'PUT', NULL, NULL, NULL),
(1202, 'p', 'purchaser', '/psi/purchase-orders', 'GET', '', '', ''),
(1187, 'p', 'purchaser', '/psi/purchase-orders', 'POST', '', '', ''),
(1189, 'p', 'purchaser', '/psi/purchase-orders/:id', 'DELETE', '', '', ''),
(1203, 'p', 'purchaser', '/psi/purchase-orders/:id', 'GET', '', '', ''),
(1188, 'p', 'purchaser', '/psi/purchase-orders/:id', 'PUT', '', '', ''),
(1190, 'p', 'purchaser', '/psi/purchase-orders/:id/stock-in', 'POST', '', '', ''),
(1207, 'p', 'purchaser', '/psi/purchase-returns', 'GET', '', '', ''),
(1191, 'p', 'purchaser', '/psi/purchase-returns', 'POST', '', '', ''),
(1208, 'p', 'purchaser', '/psi/purchase-returns/:id', 'GET', '', '', ''),
(1192, 'p', 'purchaser', '/psi/purchase-returns/:id/stock-out', 'POST', '', '', ''),
(1218, 'p', 'purchaser', '/psi/reports/purchase-summary', 'GET', '', '', ''),
(1219, 'p', 'purchaser', '/psi/reports/sales-ranking', 'GET', '', '', ''),
(1204, 'p', 'purchaser', '/psi/stock', 'GET', '', '', ''),
(1231, 'p', 'purchaser', '/psi/stock-transfer-orders', 'GET', '', '', ''),
(1232, 'p', 'purchaser', '/psi/stock-transfer-orders', 'POST', '', '', ''),
(1234, 'p', 'purchaser', '/psi/stock-transfer-orders/:id', 'DELETE', '', '', ''),
(1233, 'p', 'purchaser', '/psi/stock-transfer-orders/:id', 'GET', '', '', ''),
(1236, 'p', 'purchaser', '/psi/stock-transfer-orders/:id/cancel', 'PUT', '', '', ''),
(1235, 'p', 'purchaser', '/psi/stock-transfer-orders/:id/execute', 'POST', '', '', ''),
(1224, 'p', 'purchaser', '/psi/stocktake-orders', 'GET', '', '', ''),
(1225, 'p', 'purchaser', '/psi/stocktake-orders', 'POST', '', '', ''),
(1228, 'p', 'purchaser', '/psi/stocktake-orders/:id', 'DELETE', '', '', ''),
(1226, 'p', 'purchaser', '/psi/stocktake-orders/:id', 'GET', '', '', ''),
(1227, 'p', 'purchaser', '/psi/stocktake-orders/:id', 'PUT', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(1230, 'p', 'purchaser', '/psi/stocktake-orders/:id/cancel', 'PUT', '', '', ''),
(1229, 'p', 'purchaser', '/psi/stocktake-orders/:id/confirm', 'POST', '', '', ''),
(1205, 'p', 'purchaser', '/psi/suppliers', 'GET', '', '', ''),
(1193, 'p', 'purchaser', '/psi/suppliers', 'POST', '', '', ''),
(1195, 'p', 'purchaser', '/psi/suppliers/:id', 'DELETE', '', '', ''),
(1206, 'p', 'purchaser', '/psi/suppliers/:id', 'GET', '', '', ''),
(1194, 'p', 'purchaser', '/psi/suppliers/:id', 'PUT', '', '', ''),
(1201, 'p', 'purchaser', '/psi/suppliers/enabled', 'GET', '', '', ''),
(1209, 'p', 'purchaser', '/psi/warehouses', 'GET', '', '', ''),
(1196, 'p', 'purchaser', '/psi/warehouses', 'POST', '', '', ''),
(1198, 'p', 'purchaser', '/psi/warehouses/:id', 'DELETE', '', '', ''),
(1210, 'p', 'purchaser', '/psi/warehouses/:id', 'GET', '', '', ''),
(1197, 'p', 'purchaser', '/psi/warehouses/:id', 'PUT', '', '', ''),
(1200, 'p', 'purchaser', '/psi/warehouses/enabled', 'GET', '', '', ''),
(1497, 'p', 'sale', '/api/ai/chat', 'POST', NULL, NULL, NULL),
(149, 'p', 'sale', '/api/dashboard/contract-trend', 'GET', '', '', ''),
(151, 'p', 'sale', '/api/dashboard/lead-source-distribution', 'GET', '', '', ''),
(150, 'p', 'sale', '/api/dashboard/sales-ranking', 'GET', '', '', ''),
(148, 'p', 'sale', '/api/dashboard/sales-trend', 'GET', '', '', ''),
(146, 'p', 'sale', '/approval/actions/approve', 'POST', '', '', ''),
(147, 'p', 'sale', '/approval/actions/reject', 'POST', '', '', ''),
(209, 'p', 'sale', '/approval/initiated', 'GET', '', '', ''),
(167, 'p', 'sale', '/approval/instances/:id', 'GET', '', '', ''),
(196, 'p', 'sale', '/approval/processed', 'GET', '', '', ''),
(168, 'p', 'sale', '/approval/todos', 'GET', '', '', ''),
(219, 'p', 'sale', '/cloud/files', 'POST', '', '', ''),
(221, 'p', 'sale', '/cloud/files/:id', 'DELETE', '', '', ''),
(220, 'p', 'sale', '/cloud/files/:id', 'PUT', '', '', ''),
(222, 'p', 'sale', '/cloud/folders', 'POST', '', '', ''),
(215, 'p', 'sale', '/crm/contacts', 'GET', '', '', ''),
(107, 'p', 'sale', '/crm/contacts/:id', 'DELETE', '', '', ''),
(214, 'p', 'sale', '/crm/contacts/:id', 'GET', '', '', ''),
(106, 'p', 'sale', '/crm/contacts/:id', 'PUT', '', '', ''),
(193, 'p', 'sale', '/crm/contract-items/:itemId', 'DELETE', '', '', ''),
(192, 'p', 'sale', '/crm/contract-items/:itemId', 'PUT', '', '', ''),
(223, 'p', 'sale', '/crm/contract-templates', 'GET', '', '', ''),
(224, 'p', 'sale', '/crm/contract-templates', 'POST', '', '', ''),
(227, 'p', 'sale', '/crm/contract-templates/:id', 'DELETE', '', '', ''),
(225, 'p', 'sale', '/crm/contract-templates/:id', 'GET', '', '', ''),
(226, 'p', 'sale', '/crm/contract-templates/:id', 'PUT', '', '', ''),
(228, 'p', 'sale', '/crm/contract-templates/variables', 'GET', '', '', ''),
(184, 'p', 'sale', '/crm/contracts', 'GET', '', '', ''),
(128, 'p', 'sale', '/crm/contracts', 'POST', '', '', ''),
(185, 'p', 'sale', '/crm/contracts/:contractId/payment-plans', 'GET', '', '', ''),
(131, 'p', 'sale', '/crm/contracts/:contractId/payment-plans', 'POST', '', '', ''),
(186, 'p', 'sale', '/crm/contracts/:contractId/payment-records', 'GET', '', '', ''),
(132, 'p', 'sale', '/crm/contracts/:contractId/payment-records', 'POST', '', '', ''),
(130, 'p', 'sale', '/crm/contracts/:id', 'DELETE', '', '', ''),
(187, 'p', 'sale', '/crm/contracts/:id', 'GET', '', '', ''),
(129, 'p', 'sale', '/crm/contracts/:id', 'PUT', '', '', ''),
(189, 'p', 'sale', '/crm/contracts/:id/items', 'GET', '', '', ''),
(190, 'p', 'sale', '/crm/contracts/:id/items', 'POST', '', '', ''),
(188, 'p', 'sale', '/crm/contracts/:id/payment-summary', 'GET', '', '', ''),
(191, 'p', 'sale', '/crm/contracts/:id/print-document', 'GET', '', '', ''),
(152, 'p', 'sale', '/crm/custom-fields', 'GET', '', '', ''),
(195, 'p', 'sale', '/crm/customer-pools', 'GET', '', '', ''),
(139, 'p', 'sale', '/crm/customer-pools', 'POST', '', '', ''),
(145, 'p', 'sale', '/crm/customer-pools/:id', 'DELETE', '', '', ''),
(194, 'p', 'sale', '/crm/customer-pools/:id', 'GET', '', '', ''),
(141, 'p', 'sale', '/crm/customer-pools/:id', 'PUT', '', '', ''),
(142, 'p', 'sale', '/crm/customer-pools/:id/pick-rule', 'PUT', '', '', ''),
(144, 'p', 'sale', '/crm/customer-pools/:id/recycle', 'POST', '', '', ''),
(143, 'p', 'sale', '/crm/customer-pools/:id/recycle-rule', 'PUT', '', '', ''),
(153, 'p', 'sale', '/crm/customer-pools/enabled', 'GET', '', '', ''),
(154, 'p', 'sale', '/crm/customers', 'GET', '', '', ''),
(105, 'p', 'sale', '/crm/customers', 'POST', '', '', ''),
(155, 'p', 'sale', '/crm/customers/:customerId/contacts', 'GET', '', '', ''),
(108, 'p', 'sale', '/crm/customers/:customerId/contacts', 'POST', '', '', ''),
(111, 'p', 'sale', '/crm/customers/:id', 'DELETE', '', '', ''),
(156, 'p', 'sale', '/crm/customers/:id', 'GET', '', '', ''),
(109, 'p', 'sale', '/crm/customers/:id', 'PUT', '', '', ''),
(173, 'p', 'sale', '/crm/customers/:id/contacts', 'POST', '', '', ''),
(157, 'p', 'sale', '/crm/customers/:id/owner-history', 'GET', '', '', ''),
(112, 'p', 'sale', '/crm/customers/:id/pick', 'POST', '', '', ''),
(113, 'p', 'sale', '/crm/customers/:id/release', 'POST', '', '', ''),
(114, 'p', 'sale', '/crm/customers/:id/transfer', 'POST', '', '', ''),
(115, 'p', 'sale', '/crm/follow-plans', 'POST', '', '', ''),
(122, 'p', 'sale', '/crm/follow-plans/:id', 'DELETE', '', '', ''),
(116, 'p', 'sale', '/crm/follow-plans/:id', 'GET', '', '', ''),
(117, 'p', 'sale', '/crm/follow-plans/:id', 'PUT', '', '', ''),
(118, 'p', 'sale', '/crm/follow-plans/:id/convert', 'POST', '', '', ''),
(119, 'p', 'sale', '/crm/follow-plans/:id/skip', 'POST', '', '', ''),
(208, 'p', 'sale', '/crm/follow-plans/my-todos', 'GET', '', '', ''),
(110, 'p', 'sale', '/crm/follow-records', 'POST', '', '', ''),
(123, 'p', 'sale', '/crm/follow-records/:id', 'DELETE', '', '', ''),
(120, 'p', 'sale', '/crm/follow-records/:id', 'GET', '', '', ''),
(121, 'p', 'sale', '/crm/follow-records/:id', 'PUT', '', '', ''),
(158, 'p', 'sale', '/crm/follow-records/timeline', 'GET', '', '', ''),
(159, 'p', 'sale', '/crm/handover', 'POST', '', '', ''),
(160, 'p', 'sale', '/crm/import', 'POST', '', '', ''),
(161, 'p', 'sale', '/crm/import/template', 'GET', '', '', ''),
(197, 'p', 'sale', '/crm/lead-pools', 'GET', '', '', ''),
(172, 'p', 'sale', '/crm/lead-pools', 'POST', '', '', ''),
(211, 'p', 'sale', '/crm/lead-pools/:id', 'DELETE', '', '', ''),
(198, 'p', 'sale', '/crm/lead-pools/:id', 'GET', '', '', ''),
(200, 'p', 'sale', '/crm/lead-pools/:id', 'PUT', '', '', ''),
(201, 'p', 'sale', '/crm/lead-pools/:id/pick-rule', 'PUT', '', '', ''),
(213, 'p', 'sale', '/crm/lead-pools/:id/recycle', 'POST', '', '', ''),
(202, 'p', 'sale', '/crm/lead-pools/:id/recycle-rule', 'PUT', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(169, 'p', 'sale', '/crm/leads', 'GET', '', '', ''),
(171, 'p', 'sale', '/crm/leads', 'POST', '', '', ''),
(210, 'p', 'sale', '/crm/leads/:id', 'DELETE', '', '', ''),
(170, 'p', 'sale', '/crm/leads/:id', 'GET', '', '', ''),
(199, 'p', 'sale', '/crm/leads/:id', 'PUT', '', '', ''),
(218, 'p', 'sale', '/crm/leads/:id/convert', 'POST', '', '', ''),
(212, 'p', 'sale', '/crm/leads/:id/pick', 'POST', '', '', ''),
(216, 'p', 'sale', '/crm/leads/:id/release', 'POST', '', '', ''),
(217, 'p', 'sale', '/crm/leads/:id/transfer', 'POST', '', '', ''),
(162, 'p', 'sale', '/crm/opportunities', 'GET', '', '', ''),
(124, 'p', 'sale', '/crm/opportunities', 'POST', '', '', ''),
(127, 'p', 'sale', '/crm/opportunities/:id', 'DELETE', '', '', ''),
(164, 'p', 'sale', '/crm/opportunities/:id', 'GET', '', '', ''),
(125, 'p', 'sale', '/crm/opportunities/:id', 'PUT', '', '', ''),
(126, 'p', 'sale', '/crm/opportunities/:id/stage', 'PUT', '', '', ''),
(165, 'p', 'sale', '/crm/opportunities/:id/stage-history', 'GET', '', '', ''),
(163, 'p', 'sale', '/crm/opportunities/board', 'GET', '', '', ''),
(137, 'p', 'sale', '/crm/payment-plans/:id', 'DELETE', '', '', ''),
(133, 'p', 'sale', '/crm/payment-plans/:id', 'GET', '', '', ''),
(134, 'p', 'sale', '/crm/payment-plans/:id', 'PUT', '', '', ''),
(138, 'p', 'sale', '/crm/payment-records/:id', 'DELETE', '', '', ''),
(135, 'p', 'sale', '/crm/payment-records/:id', 'GET', '', '', ''),
(136, 'p', 'sale', '/crm/payment-records/:id', 'PUT', '', '', ''),
(166, 'p', 'sale', '/crm/stage-configs/:bizType', 'GET', '', '', ''),
(1359, 'p', 'sale', '/oa/seal-applications', 'GET', NULL, NULL, NULL),
(1366, 'p', 'sale', '/oa/seal-applications', 'POST', NULL, NULL, NULL),
(1387, 'p', 'sale', '/oa/seal-applications/:id', 'DELETE', NULL, NULL, NULL),
(1373, 'p', 'sale', '/oa/seal-applications/:id', 'GET', NULL, NULL, NULL),
(1380, 'p', 'sale', '/oa/seal-applications/:id', 'PUT', NULL, NULL, NULL),
(1324, 'p', 'sale', '/oa/seals', 'GET', NULL, NULL, NULL),
(1331, 'p', 'sale', '/oa/seals', 'POST', NULL, NULL, NULL),
(1352, 'p', 'sale', '/oa/seals/:id', 'DELETE', NULL, NULL, NULL),
(1338, 'p', 'sale', '/oa/seals/:id', 'GET', NULL, NULL, NULL),
(1345, 'p', 'sale', '/oa/seals/:id', 'PUT', NULL, NULL, NULL),
(203, 'p', 'sale', '/oa/trips', 'GET', '', '', ''),
(204, 'p', 'sale', '/oa/trips', 'POST', '', '', ''),
(207, 'p', 'sale', '/oa/trips/:id', 'DELETE', '', '', ''),
(205, 'p', 'sale', '/oa/trips/:id', 'GET', '', '', ''),
(206, 'p', 'sale', '/oa/trips/:id', 'PUT', '', '', ''),
(1282, 'p', 'sale', '/oa/vehicle-applications', 'GET', NULL, NULL, NULL),
(1289, 'p', 'sale', '/oa/vehicle-applications', 'POST', NULL, NULL, NULL),
(1310, 'p', 'sale', '/oa/vehicle-applications/:id', 'DELETE', NULL, NULL, NULL),
(1296, 'p', 'sale', '/oa/vehicle-applications/:id', 'GET', NULL, NULL, NULL),
(1303, 'p', 'sale', '/oa/vehicle-applications/:id', 'PUT', NULL, NULL, NULL),
(1317, 'p', 'sale', '/oa/vehicle-applications/:id/return', 'POST', NULL, NULL, NULL),
(1247, 'p', 'sale', '/oa/vehicles', 'GET', NULL, NULL, NULL),
(1254, 'p', 'sale', '/oa/vehicles', 'POST', NULL, NULL, NULL),
(1275, 'p', 'sale', '/oa/vehicles/:id', 'DELETE', NULL, NULL, NULL),
(1261, 'p', 'sale', '/oa/vehicles/:id', 'GET', NULL, NULL, NULL),
(1268, 'p', 'sale', '/oa/vehicles/:id', 'PUT', NULL, NULL, NULL),
(174, 'p', 'sale', '/project/projects', 'GET', '', '', ''),
(175, 'p', 'sale', '/project/projects', 'POST', '', '', ''),
(178, 'p', 'sale', '/project/projects/:id', 'DELETE', '', '', ''),
(176, 'p', 'sale', '/project/projects/:id', 'GET', '', '', ''),
(177, 'p', 'sale', '/project/projects/:id', 'PUT', '', '', ''),
(179, 'p', 'sale', '/project/tasks', 'GET', '', '', ''),
(180, 'p', 'sale', '/project/tasks', 'POST', '', '', ''),
(182, 'p', 'sale', '/project/tasks/:id', 'DELETE', '', '', ''),
(181, 'p', 'sale', '/project/tasks/:id', 'PUT', '', '', ''),
(183, 'p', 'sale', '/project/tasks/:id/status', 'PUT', '', '', ''),
(1499, 'p', 'sales_director', '/api/ai/chat', 'POST', NULL, NULL, NULL),
(498, 'p', 'sales_director', '/api/dashboard/contract-trend', 'GET', '', '', ''),
(500, 'p', 'sales_director', '/api/dashboard/lead-source-distribution', 'GET', '', '', ''),
(499, 'p', 'sales_director', '/api/dashboard/sales-ranking', 'GET', '', '', ''),
(497, 'p', 'sales_director', '/api/dashboard/sales-trend', 'GET', '', '', ''),
(646, 'p', 'sales_director', '/api/dashboard/sales-vs-purchase', 'GET', '', '', ''),
(645, 'p', 'sales_director', '/api/dashboard/stock-value-by-warehouse', 'GET', '', '', ''),
(464, 'p', 'sales_director', '/approval/actions/approve', 'POST', '', '', ''),
(465, 'p', 'sales_director', '/approval/actions/reject', 'POST', '', '', ''),
(641, 'p', 'sales_director', '/approval/flows', 'GET', '', '', ''),
(467, 'p', 'sales_director', '/approval/flows', 'POST', '', '', ''),
(642, 'p', 'sales_director', '/approval/flows/:id', 'GET', '', '', ''),
(469, 'p', 'sales_director', '/approval/flows/:id/design', 'PUT', '', '', ''),
(468, 'p', 'sales_director', '/approval/flows/:id/enable', 'PUT', '', '', ''),
(624, 'p', 'sales_director', '/approval/initiated', 'GET', '', '', ''),
(523, 'p', 'sales_director', '/approval/instances/:id', 'GET', '', '', ''),
(466, 'p', 'sales_director', '/approval/instances/:id/revoke', 'PUT', '', '', ''),
(588, 'p', 'sales_director', '/approval/processed', 'GET', '', '', ''),
(524, 'p', 'sales_director', '/approval/todos', 'GET', '', '', ''),
(671, 'p', 'sales_director', '/cloud/files', 'POST', '', '', ''),
(673, 'p', 'sales_director', '/cloud/files/:id', 'DELETE', '', '', ''),
(672, 'p', 'sales_director', '/cloud/files/:id', 'PUT', '', '', ''),
(674, 'p', 'sales_director', '/cloud/folders', 'POST', '', '', ''),
(650, 'p', 'sales_director', '/crm/contacts', 'GET', '', '', ''),
(415, 'p', 'sales_director', '/crm/contacts/:id', 'DELETE', '', '', ''),
(649, 'p', 'sales_director', '/crm/contacts/:id', 'GET', '', '', ''),
(414, 'p', 'sales_director', '/crm/contacts/:id', 'PUT', '', '', ''),
(585, 'p', 'sales_director', '/crm/contract-items/:itemId', 'DELETE', '', '', ''),
(584, 'p', 'sales_director', '/crm/contract-items/:itemId', 'PUT', '', '', ''),
(686, 'p', 'sales_director', '/crm/contract-templates', 'GET', '', '', ''),
(687, 'p', 'sales_director', '/crm/contract-templates', 'POST', '', '', ''),
(690, 'p', 'sales_director', '/crm/contract-templates/:id', 'DELETE', '', '', ''),
(688, 'p', 'sales_director', '/crm/contract-templates/:id', 'GET', '', '', ''),
(689, 'p', 'sales_director', '/crm/contract-templates/:id', 'PUT', '', '', ''),
(691, 'p', 'sales_director', '/crm/contract-templates/variables', 'GET', '', '', ''),
(576, 'p', 'sales_director', '/crm/contracts', 'GET', '', '', ''),
(436, 'p', 'sales_director', '/crm/contracts', 'POST', '', '', ''),
(577, 'p', 'sales_director', '/crm/contracts/:contractId/payment-plans', 'GET', '', '', ''),
(439, 'p', 'sales_director', '/crm/contracts/:contractId/payment-plans', 'POST', '', '', ''),
(578, 'p', 'sales_director', '/crm/contracts/:contractId/payment-records', 'GET', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(440, 'p', 'sales_director', '/crm/contracts/:contractId/payment-records', 'POST', '', '', ''),
(438, 'p', 'sales_director', '/crm/contracts/:id', 'DELETE', '', '', ''),
(579, 'p', 'sales_director', '/crm/contracts/:id', 'GET', '', '', ''),
(437, 'p', 'sales_director', '/crm/contracts/:id', 'PUT', '', '', ''),
(581, 'p', 'sales_director', '/crm/contracts/:id/items', 'GET', '', '', ''),
(582, 'p', 'sales_director', '/crm/contracts/:id/items', 'POST', '', '', ''),
(580, 'p', 'sales_director', '/crm/contracts/:id/payment-summary', 'GET', '', '', ''),
(583, 'p', 'sales_director', '/crm/contracts/:id/print-document', 'GET', '', '', ''),
(501, 'p', 'sales_director', '/crm/custom-fields', 'GET', '', '', ''),
(460, 'p', 'sales_director', '/crm/custom-fields', 'POST', '', '', ''),
(462, 'p', 'sales_director', '/crm/custom-fields/:id', 'DELETE', '', '', ''),
(461, 'p', 'sales_director', '/crm/custom-fields/:id', 'PUT', '', '', ''),
(587, 'p', 'sales_director', '/crm/customer-pools', 'GET', '', '', ''),
(453, 'p', 'sales_director', '/crm/customer-pools', 'POST', '', '', ''),
(459, 'p', 'sales_director', '/crm/customer-pools/:id', 'DELETE', '', '', ''),
(586, 'p', 'sales_director', '/crm/customer-pools/:id', 'GET', '', '', ''),
(455, 'p', 'sales_director', '/crm/customer-pools/:id', 'PUT', '', '', ''),
(456, 'p', 'sales_director', '/crm/customer-pools/:id/pick-rule', 'PUT', '', '', ''),
(458, 'p', 'sales_director', '/crm/customer-pools/:id/recycle', 'POST', '', '', ''),
(457, 'p', 'sales_director', '/crm/customer-pools/:id/recycle-rule', 'PUT', '', '', ''),
(502, 'p', 'sales_director', '/crm/customer-pools/enabled', 'GET', '', '', ''),
(503, 'p', 'sales_director', '/crm/customers', 'GET', '', '', ''),
(413, 'p', 'sales_director', '/crm/customers', 'POST', '', '', ''),
(504, 'p', 'sales_director', '/crm/customers/:customerId/contacts', 'GET', '', '', ''),
(416, 'p', 'sales_director', '/crm/customers/:customerId/contacts', 'POST', '', '', ''),
(419, 'p', 'sales_director', '/crm/customers/:id', 'DELETE', '', '', ''),
(505, 'p', 'sales_director', '/crm/customers/:id', 'GET', '', '', ''),
(417, 'p', 'sales_director', '/crm/customers/:id', 'PUT', '', '', ''),
(538, 'p', 'sales_director', '/crm/customers/:id/contacts', 'POST', '', '', ''),
(506, 'p', 'sales_director', '/crm/customers/:id/owner-history', 'GET', '', '', ''),
(420, 'p', 'sales_director', '/crm/customers/:id/pick', 'POST', '', '', ''),
(421, 'p', 'sales_director', '/crm/customers/:id/release', 'POST', '', '', ''),
(422, 'p', 'sales_director', '/crm/customers/:id/transfer', 'POST', '', '', ''),
(423, 'p', 'sales_director', '/crm/follow-plans', 'POST', '', '', ''),
(430, 'p', 'sales_director', '/crm/follow-plans/:id', 'DELETE', '', '', ''),
(424, 'p', 'sales_director', '/crm/follow-plans/:id', 'GET', '', '', ''),
(425, 'p', 'sales_director', '/crm/follow-plans/:id', 'PUT', '', '', ''),
(426, 'p', 'sales_director', '/crm/follow-plans/:id/convert', 'POST', '', '', ''),
(427, 'p', 'sales_director', '/crm/follow-plans/:id/skip', 'POST', '', '', ''),
(623, 'p', 'sales_director', '/crm/follow-plans/my-todos', 'GET', '', '', ''),
(418, 'p', 'sales_director', '/crm/follow-records', 'POST', '', '', ''),
(431, 'p', 'sales_director', '/crm/follow-records/:id', 'DELETE', '', '', ''),
(428, 'p', 'sales_director', '/crm/follow-records/:id', 'GET', '', '', ''),
(429, 'p', 'sales_director', '/crm/follow-records/:id', 'PUT', '', '', ''),
(507, 'p', 'sales_director', '/crm/follow-records/timeline', 'GET', '', '', ''),
(508, 'p', 'sales_director', '/crm/handover', 'POST', '', '', ''),
(509, 'p', 'sales_director', '/crm/import', 'POST', '', '', ''),
(510, 'p', 'sales_director', '/crm/import/template', 'GET', '', '', ''),
(596, 'p', 'sales_director', '/crm/lead-pools', 'GET', '', '', ''),
(537, 'p', 'sales_director', '/crm/lead-pools', 'POST', '', '', ''),
(630, 'p', 'sales_director', '/crm/lead-pools/:id', 'DELETE', '', '', ''),
(597, 'p', 'sales_director', '/crm/lead-pools/:id', 'GET', '', '', ''),
(599, 'p', 'sales_director', '/crm/lead-pools/:id', 'PUT', '', '', ''),
(600, 'p', 'sales_director', '/crm/lead-pools/:id/pick-rule', 'PUT', '', '', ''),
(648, 'p', 'sales_director', '/crm/lead-pools/:id/recycle', 'POST', '', '', ''),
(601, 'p', 'sales_director', '/crm/lead-pools/:id/recycle-rule', 'PUT', '', '', ''),
(534, 'p', 'sales_director', '/crm/leads', 'GET', '', '', ''),
(536, 'p', 'sales_director', '/crm/leads', 'POST', '', '', ''),
(629, 'p', 'sales_director', '/crm/leads/:id', 'DELETE', '', '', ''),
(535, 'p', 'sales_director', '/crm/leads/:id', 'GET', '', '', ''),
(598, 'p', 'sales_director', '/crm/leads/:id', 'PUT', '', '', ''),
(670, 'p', 'sales_director', '/crm/leads/:id/convert', 'POST', '', '', ''),
(647, 'p', 'sales_director', '/crm/leads/:id/pick', 'POST', '', '', ''),
(663, 'p', 'sales_director', '/crm/leads/:id/release', 'POST', '', '', ''),
(669, 'p', 'sales_director', '/crm/leads/:id/transfer', 'POST', '', '', ''),
(511, 'p', 'sales_director', '/crm/opportunities', 'GET', '', '', ''),
(432, 'p', 'sales_director', '/crm/opportunities', 'POST', '', '', ''),
(435, 'p', 'sales_director', '/crm/opportunities/:id', 'DELETE', '', '', ''),
(513, 'p', 'sales_director', '/crm/opportunities/:id', 'GET', '', '', ''),
(433, 'p', 'sales_director', '/crm/opportunities/:id', 'PUT', '', '', ''),
(434, 'p', 'sales_director', '/crm/opportunities/:id/stage', 'PUT', '', '', ''),
(514, 'p', 'sales_director', '/crm/opportunities/:id/stage-history', 'GET', '', '', ''),
(512, 'p', 'sales_director', '/crm/opportunities/board', 'GET', '', '', ''),
(445, 'p', 'sales_director', '/crm/payment-plans/:id', 'DELETE', '', '', ''),
(441, 'p', 'sales_director', '/crm/payment-plans/:id', 'GET', '', '', ''),
(442, 'p', 'sales_director', '/crm/payment-plans/:id', 'PUT', '', '', ''),
(446, 'p', 'sales_director', '/crm/payment-records/:id', 'DELETE', '', '', ''),
(443, 'p', 'sales_director', '/crm/payment-records/:id', 'GET', '', '', ''),
(444, 'p', 'sales_director', '/crm/payment-records/:id', 'PUT', '', '', ''),
(516, 'p', 'sales_director', '/crm/products', 'GET', '', '', ''),
(447, 'p', 'sales_director', '/crm/products', 'POST', '', '', ''),
(452, 'p', 'sales_director', '/crm/products/:id', 'DELETE', '', '', ''),
(517, 'p', 'sales_director', '/crm/products/:id', 'GET', '', '', ''),
(450, 'p', 'sales_director', '/crm/products/:id', 'PUT', '', '', ''),
(519, 'p', 'sales_director', '/crm/products/:id/skus', 'GET', '', '', ''),
(520, 'p', 'sales_director', '/crm/products/:id/skus', 'POST', '', '', ''),
(522, 'p', 'sales_director', '/crm/products/:id/skus/:skuId', 'DELETE', '', '', ''),
(521, 'p', 'sales_director', '/crm/products/:id/skus/:skuId', 'PUT', '', '', ''),
(515, 'p', 'sales_director', '/crm/stage-configs/:bizType', 'GET', '', '', ''),
(463, 'p', 'sales_director', '/crm/stage-configs/:bizType', 'PUT', '', '', ''),
(675, 'p', 'sales_director', '/crm/tickets', 'GET', '', '', ''),
(676, 'p', 'sales_director', '/crm/tickets', 'POST', '', '', ''),
(679, 'p', 'sales_director', '/crm/tickets/:id', 'DELETE', '', '', ''),
(677, 'p', 'sales_director', '/crm/tickets/:id', 'GET', '', '', ''),
(678, 'p', 'sales_director', '/crm/tickets/:id', 'PUT', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(680, 'p', 'sales_director', '/crm/tickets/:id/status', 'PUT', '', '', ''),
(651, 'p', 'sales_director', '/hrm/attendance/leaves', 'GET', '', '', ''),
(652, 'p', 'sales_director', '/hrm/attendance/leaves', 'POST', '', '', ''),
(574, 'p', 'sales_director', '/hrm/attendance/leaves/:id/approve', 'PUT', '', '', ''),
(575, 'p', 'sales_director', '/hrm/attendance/overtimes/:id/approve', 'PUT', '', '', ''),
(602, 'p', 'sales_director', '/kb/categories', 'GET', '', '', ''),
(603, 'p', 'sales_director', '/kb/categories', 'POST', '', '', ''),
(605, 'p', 'sales_director', '/kb/categories/:id', 'DELETE', '', '', ''),
(604, 'p', 'sales_director', '/kb/categories/:id', 'PUT', '', '', ''),
(539, 'p', 'sales_director', '/kb/documents', 'GET', '', '', ''),
(540, 'p', 'sales_director', '/kb/documents', 'POST', '', '', ''),
(543, 'p', 'sales_director', '/kb/documents/:id', 'DELETE', '', '', ''),
(541, 'p', 'sales_director', '/kb/documents/:id', 'GET', '', '', ''),
(542, 'p', 'sales_director', '/kb/documents/:id', 'PUT', '', '', ''),
(1238, 'p', 'sales_director', '/kb/documents/:id/reindex', 'POST', NULL, NULL, NULL),
(544, 'p', 'sales_director', '/kb/documents/:id/versions', 'GET', '', '', ''),
(545, 'p', 'sales_director', '/kb/documents/:id/versions/:versionId/restore', 'PUT', '', '', ''),
(571, 'p', 'sales_director', '/mall/orders', 'GET', '', '', ''),
(572, 'p', 'sales_director', '/mall/orders/:id', 'GET', '', '', ''),
(653, 'p', 'sales_director', '/mall/orders/:id/generate-sales-order', 'POST', '', '', ''),
(573, 'p', 'sales_director', '/mall/orders/:id/status', 'PUT', '', '', ''),
(546, 'p', 'sales_director', '/oa/expenses', 'GET', '', '', ''),
(547, 'p', 'sales_director', '/oa/expenses', 'POST', '', '', ''),
(550, 'p', 'sales_director', '/oa/expenses/:id', 'DELETE', '', '', ''),
(548, 'p', 'sales_director', '/oa/expenses/:id', 'GET', '', '', ''),
(549, 'p', 'sales_director', '/oa/expenses/:id', 'PUT', '', '', ''),
(664, 'p', 'sales_director', '/oa/form-data', 'GET', '', '', ''),
(665, 'p', 'sales_director', '/oa/form-data', 'POST', '', '', ''),
(668, 'p', 'sales_director', '/oa/form-data/:id', 'DELETE', '', '', ''),
(666, 'p', 'sales_director', '/oa/form-data/:id', 'GET', '', '', ''),
(667, 'p', 'sales_director', '/oa/form-data/:id', 'PUT', '', '', ''),
(617, 'p', 'sales_director', '/oa/forms', 'GET', '', '', ''),
(618, 'p', 'sales_director', '/oa/forms', 'POST', '', '', ''),
(622, 'p', 'sales_director', '/oa/forms/:id', 'DELETE', '', '', ''),
(619, 'p', 'sales_director', '/oa/forms/:id', 'GET', '', '', ''),
(620, 'p', 'sales_director', '/oa/forms/:id', 'PUT', '', '', ''),
(621, 'p', 'sales_director', '/oa/forms/:id/toggle', 'PUT', '', '', ''),
(631, 'p', 'sales_director', '/oa/loans', 'GET', '', '', ''),
(632, 'p', 'sales_director', '/oa/loans', 'POST', '', '', ''),
(635, 'p', 'sales_director', '/oa/loans/:id', 'DELETE', '', '', ''),
(633, 'p', 'sales_director', '/oa/loans/:id', 'GET', '', '', ''),
(634, 'p', 'sales_director', '/oa/loans/:id', 'PUT', '', '', ''),
(636, 'p', 'sales_director', '/oa/meeting-bookings', 'GET', '', '', ''),
(637, 'p', 'sales_director', '/oa/meeting-bookings', 'POST', '', '', ''),
(640, 'p', 'sales_director', '/oa/meeting-bookings/:id', 'DELETE', '', '', ''),
(638, 'p', 'sales_director', '/oa/meeting-bookings/:id', 'GET', '', '', ''),
(639, 'p', 'sales_director', '/oa/meeting-bookings/:id', 'PUT', '', '', ''),
(556, 'p', 'sales_director', '/oa/meeting-rooms', 'GET', '', '', ''),
(557, 'p', 'sales_director', '/oa/meeting-rooms', 'POST', '', '', ''),
(560, 'p', 'sales_director', '/oa/meeting-rooms/:id', 'DELETE', '', '', ''),
(558, 'p', 'sales_director', '/oa/meeting-rooms/:id', 'GET', '', '', ''),
(559, 'p', 'sales_director', '/oa/meeting-rooms/:id', 'PUT', '', '', ''),
(470, 'p', 'sales_director', '/oa/messages', 'POST', '', '', ''),
(471, 'p', 'sales_director', '/oa/messages/:id', 'DELETE', '', '', ''),
(659, 'p', 'sales_director', '/oa/messages/:id', 'GET', '', '', ''),
(660, 'p', 'sales_director', '/oa/messages/:id/read', 'PUT', '', '', ''),
(654, 'p', 'sales_director', '/oa/messages/inbox', 'GET', '', '', ''),
(655, 'p', 'sales_director', '/oa/messages/outbox', 'GET', '', '', ''),
(656, 'p', 'sales_director', '/oa/messages/read-all', 'PUT', '', '', ''),
(657, 'p', 'sales_director', '/oa/messages/read-batch', 'PUT', '', '', ''),
(658, 'p', 'sales_director', '/oa/messages/unread-count', 'GET', '', '', ''),
(643, 'p', 'sales_director', '/oa/notices', 'GET', '', '', ''),
(472, 'p', 'sales_director', '/oa/notices', 'POST', '', '', ''),
(476, 'p', 'sales_director', '/oa/notices/:id', 'DELETE', '', '', ''),
(644, 'p', 'sales_director', '/oa/notices/:id', 'GET', '', '', ''),
(473, 'p', 'sales_director', '/oa/notices/:id', 'PUT', '', '', ''),
(474, 'p', 'sales_director', '/oa/notices/:id/publish', 'PUT', '', '', ''),
(475, 'p', 'sales_director', '/oa/notices/:id/withdraw', 'PUT', '', '', ''),
(611, 'p', 'sales_director', '/oa/schedules', 'GET', '', '', ''),
(613, 'p', 'sales_director', '/oa/schedules', 'POST', '', '', ''),
(616, 'p', 'sales_director', '/oa/schedules/:id', 'DELETE', '', '', ''),
(614, 'p', 'sales_director', '/oa/schedules/:id', 'GET', '', '', ''),
(615, 'p', 'sales_director', '/oa/schedules/:id', 'PUT', '', '', ''),
(612, 'p', 'sales_director', '/oa/schedules/calendar', 'GET', '', '', ''),
(1354, 'p', 'sales_director', '/oa/seal-applications', 'GET', NULL, NULL, NULL),
(1361, 'p', 'sales_director', '/oa/seal-applications', 'POST', NULL, NULL, NULL),
(1382, 'p', 'sales_director', '/oa/seal-applications/:id', 'DELETE', NULL, NULL, NULL),
(1368, 'p', 'sales_director', '/oa/seal-applications/:id', 'GET', NULL, NULL, NULL),
(1375, 'p', 'sales_director', '/oa/seal-applications/:id', 'PUT', NULL, NULL, NULL),
(1319, 'p', 'sales_director', '/oa/seals', 'GET', NULL, NULL, NULL),
(1326, 'p', 'sales_director', '/oa/seals', 'POST', NULL, NULL, NULL),
(1347, 'p', 'sales_director', '/oa/seals/:id', 'DELETE', NULL, NULL, NULL),
(1333, 'p', 'sales_director', '/oa/seals/:id', 'GET', NULL, NULL, NULL),
(1340, 'p', 'sales_director', '/oa/seals/:id', 'PUT', NULL, NULL, NULL),
(606, 'p', 'sales_director', '/oa/trips', 'GET', '', '', ''),
(607, 'p', 'sales_director', '/oa/trips', 'POST', '', '', ''),
(610, 'p', 'sales_director', '/oa/trips/:id', 'DELETE', '', '', ''),
(608, 'p', 'sales_director', '/oa/trips/:id', 'GET', '', '', ''),
(609, 'p', 'sales_director', '/oa/trips/:id', 'PUT', '', '', ''),
(1277, 'p', 'sales_director', '/oa/vehicle-applications', 'GET', NULL, NULL, NULL),
(1284, 'p', 'sales_director', '/oa/vehicle-applications', 'POST', NULL, NULL, NULL),
(1305, 'p', 'sales_director', '/oa/vehicle-applications/:id', 'DELETE', NULL, NULL, NULL),
(1291, 'p', 'sales_director', '/oa/vehicle-applications/:id', 'GET', NULL, NULL, NULL),
(1298, 'p', 'sales_director', '/oa/vehicle-applications/:id', 'PUT', NULL, NULL, NULL),
(1312, 'p', 'sales_director', '/oa/vehicle-applications/:id/return', 'POST', NULL, NULL, NULL),
(1242, 'p', 'sales_director', '/oa/vehicles', 'GET', NULL, NULL, NULL),
(1249, 'p', 'sales_director', '/oa/vehicles', 'POST', NULL, NULL, NULL),
(1270, 'p', 'sales_director', '/oa/vehicles/:id', 'DELETE', NULL, NULL, NULL),
(1256, 'p', 'sales_director', '/oa/vehicles/:id', 'GET', NULL, NULL, NULL),
(1263, 'p', 'sales_director', '/oa/vehicles/:id', 'PUT', NULL, NULL, NULL);

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(551, 'p', 'sales_director', '/oa/work-logs', 'GET', '', '', ''),
(552, 'p', 'sales_director', '/oa/work-logs', 'POST', '', '', ''),
(555, 'p', 'sales_director', '/oa/work-logs/:id', 'DELETE', '', '', ''),
(553, 'p', 'sales_director', '/oa/work-logs/:id', 'GET', '', '', ''),
(554, 'p', 'sales_director', '/oa/work-logs/:id', 'PUT', '', '', ''),
(561, 'p', 'sales_director', '/project/projects', 'GET', '', '', ''),
(562, 'p', 'sales_director', '/project/projects', 'POST', '', '', ''),
(565, 'p', 'sales_director', '/project/projects/:id', 'DELETE', '', '', ''),
(563, 'p', 'sales_director', '/project/projects/:id', 'GET', '', '', ''),
(564, 'p', 'sales_director', '/project/projects/:id', 'PUT', '', '', ''),
(566, 'p', 'sales_director', '/project/tasks', 'GET', '', '', ''),
(567, 'p', 'sales_director', '/project/tasks', 'POST', '', '', ''),
(569, 'p', 'sales_director', '/project/tasks/:id', 'DELETE', '', '', ''),
(568, 'p', 'sales_director', '/project/tasks/:id', 'PUT', '', '', ''),
(570, 'p', 'sales_director', '/project/tasks/:id/status', 'PUT', '', '', ''),
(681, 'p', 'sales_director', '/psi/assets', 'GET', '', '', ''),
(682, 'p', 'sales_director', '/psi/assets', 'POST', '', '', ''),
(685, 'p', 'sales_director', '/psi/assets/:id', 'DELETE', '', '', ''),
(683, 'p', 'sales_director', '/psi/assets/:id', 'GET', '', '', ''),
(684, 'p', 'sales_director', '/psi/assets/:id', 'PUT', '', '', ''),
(527, 'p', 'sales_director', '/psi/purchase-orders', 'GET', '', '', ''),
(477, 'p', 'sales_director', '/psi/purchase-orders', 'POST', '', '', ''),
(479, 'p', 'sales_director', '/psi/purchase-orders/:id', 'DELETE', '', '', ''),
(528, 'p', 'sales_director', '/psi/purchase-orders/:id', 'GET', '', '', ''),
(478, 'p', 'sales_director', '/psi/purchase-orders/:id', 'PUT', '', '', ''),
(480, 'p', 'sales_director', '/psi/purchase-orders/:id/stock-in', 'POST', '', '', ''),
(589, 'p', 'sales_director', '/psi/purchase-returns', 'GET', '', '', ''),
(481, 'p', 'sales_director', '/psi/purchase-returns', 'POST', '', '', ''),
(590, 'p', 'sales_director', '/psi/purchase-returns/:id', 'GET', '', '', ''),
(482, 'p', 'sales_director', '/psi/purchase-returns/:id/stock-out', 'POST', '', '', ''),
(661, 'p', 'sales_director', '/psi/reports/purchase-summary', 'GET', '', '', ''),
(662, 'p', 'sales_director', '/psi/reports/sales-ranking', 'GET', '', '', ''),
(529, 'p', 'sales_director', '/psi/sales-orders', 'GET', '', '', ''),
(483, 'p', 'sales_director', '/psi/sales-orders', 'POST', '', '', ''),
(485, 'p', 'sales_director', '/psi/sales-orders/:id', 'DELETE', '', '', ''),
(530, 'p', 'sales_director', '/psi/sales-orders/:id', 'GET', '', '', ''),
(484, 'p', 'sales_director', '/psi/sales-orders/:id', 'PUT', '', '', ''),
(486, 'p', 'sales_director', '/psi/sales-orders/:id/stock-out', 'POST', '', '', ''),
(591, 'p', 'sales_director', '/psi/sales-returns', 'GET', '', '', ''),
(487, 'p', 'sales_director', '/psi/sales-returns', 'POST', '', '', ''),
(592, 'p', 'sales_director', '/psi/sales-returns/:id', 'GET', '', '', ''),
(488, 'p', 'sales_director', '/psi/sales-returns/:id/stock-in', 'POST', '', '', ''),
(531, 'p', 'sales_director', '/psi/stock', 'GET', '', '', ''),
(625, 'p', 'sales_director', '/psi/stock-in-orders', 'GET', '', '', ''),
(489, 'p', 'sales_director', '/psi/stock-in-orders', 'POST', '', '', ''),
(626, 'p', 'sales_director', '/psi/stock-in-orders/:id', 'GET', '', '', ''),
(627, 'p', 'sales_director', '/psi/stock-out-orders', 'GET', '', '', ''),
(490, 'p', 'sales_director', '/psi/stock-out-orders', 'POST', '', '', ''),
(628, 'p', 'sales_director', '/psi/stock-out-orders/:id', 'GET', '', '', ''),
(1129, 'p', 'sales_director', '/psi/stock-transfer-orders', 'GET', '', '', ''),
(1131, 'p', 'sales_director', '/psi/stock-transfer-orders', 'POST', '', '', ''),
(1139, 'p', 'sales_director', '/psi/stock-transfer-orders/:id', 'DELETE', '', '', ''),
(1133, 'p', 'sales_director', '/psi/stock-transfer-orders/:id', 'GET', '', '', ''),
(1137, 'p', 'sales_director', '/psi/stock-transfer-orders/:id/cancel', 'PUT', '', '', ''),
(1135, 'p', 'sales_director', '/psi/stock-transfer-orders/:id/execute', 'POST', '', '', ''),
(593, 'p', 'sales_director', '/psi/stock/movements', 'GET', '', '', ''),
(1115, 'p', 'sales_director', '/psi/stocktake-orders', 'GET', '', '', ''),
(1117, 'p', 'sales_director', '/psi/stocktake-orders', 'POST', '', '', ''),
(1127, 'p', 'sales_director', '/psi/stocktake-orders/:id', 'DELETE', '', '', ''),
(1119, 'p', 'sales_director', '/psi/stocktake-orders/:id', 'GET', '', '', ''),
(1121, 'p', 'sales_director', '/psi/stocktake-orders/:id', 'PUT', '', '', ''),
(1125, 'p', 'sales_director', '/psi/stocktake-orders/:id/cancel', 'PUT', '', '', ''),
(1123, 'p', 'sales_director', '/psi/stocktake-orders/:id/confirm', 'POST', '', '', ''),
(532, 'p', 'sales_director', '/psi/suppliers', 'GET', '', '', ''),
(491, 'p', 'sales_director', '/psi/suppliers', 'POST', '', '', ''),
(493, 'p', 'sales_director', '/psi/suppliers/:id', 'DELETE', '', '', ''),
(533, 'p', 'sales_director', '/psi/suppliers/:id', 'GET', '', '', ''),
(492, 'p', 'sales_director', '/psi/suppliers/:id', 'PUT', '', '', ''),
(526, 'p', 'sales_director', '/psi/suppliers/enabled', 'GET', '', '', ''),
(594, 'p', 'sales_director', '/psi/warehouses', 'GET', '', '', ''),
(494, 'p', 'sales_director', '/psi/warehouses', 'POST', '', '', ''),
(496, 'p', 'sales_director', '/psi/warehouses/:id', 'DELETE', '', '', ''),
(595, 'p', 'sales_director', '/psi/warehouses/:id', 'GET', '', '', ''),
(495, 'p', 'sales_director', '/psi/warehouses/:id', 'PUT', '', '', ''),
(525, 'p', 'sales_director', '/psi/warehouses/enabled', 'GET', '', '', ''),
(1498, 'p', 'sales_manager', '/api/ai/chat', 'POST', NULL, NULL, NULL),
(273, 'p', 'sales_manager', '/api/dashboard/contract-trend', 'GET', '', '', ''),
(275, 'p', 'sales_manager', '/api/dashboard/lead-source-distribution', 'GET', '', '', ''),
(274, 'p', 'sales_manager', '/api/dashboard/sales-ranking', 'GET', '', '', ''),
(272, 'p', 'sales_manager', '/api/dashboard/sales-trend', 'GET', '', '', ''),
(270, 'p', 'sales_manager', '/approval/actions/approve', 'POST', '', '', ''),
(271, 'p', 'sales_manager', '/approval/actions/reject', 'POST', '', '', ''),
(338, 'p', 'sales_manager', '/approval/flows', 'GET', '', '', ''),
(339, 'p', 'sales_manager', '/approval/flows/:id', 'GET', '', '', ''),
(335, 'p', 'sales_manager', '/approval/initiated', 'GET', '', '', ''),
(291, 'p', 'sales_manager', '/approval/instances/:id', 'GET', '', '', ''),
(322, 'p', 'sales_manager', '/approval/processed', 'GET', '', '', ''),
(292, 'p', 'sales_manager', '/approval/todos', 'GET', '', '', ''),
(349, 'p', 'sales_manager', '/cloud/files', 'POST', '', '', ''),
(351, 'p', 'sales_manager', '/cloud/files/:id', 'DELETE', '', '', ''),
(350, 'p', 'sales_manager', '/cloud/files/:id', 'PUT', '', '', ''),
(352, 'p', 'sales_manager', '/cloud/folders', 'POST', '', '', ''),
(343, 'p', 'sales_manager', '/crm/contacts', 'GET', '', '', ''),
(231, 'p', 'sales_manager', '/crm/contacts/:id', 'DELETE', '', '', ''),
(342, 'p', 'sales_manager', '/crm/contacts/:id', 'GET', '', '', ''),
(230, 'p', 'sales_manager', '/crm/contacts/:id', 'PUT', '', '', ''),
(319, 'p', 'sales_manager', '/crm/contract-items/:itemId', 'DELETE', '', '', ''),
(318, 'p', 'sales_manager', '/crm/contract-items/:itemId', 'PUT', '', '', ''),
(353, 'p', 'sales_manager', '/crm/contract-templates', 'GET', '', '', ''),
(354, 'p', 'sales_manager', '/crm/contract-templates', 'POST', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(357, 'p', 'sales_manager', '/crm/contract-templates/:id', 'DELETE', '', '', ''),
(355, 'p', 'sales_manager', '/crm/contract-templates/:id', 'GET', '', '', ''),
(356, 'p', 'sales_manager', '/crm/contract-templates/:id', 'PUT', '', '', ''),
(358, 'p', 'sales_manager', '/crm/contract-templates/variables', 'GET', '', '', ''),
(310, 'p', 'sales_manager', '/crm/contracts', 'GET', '', '', ''),
(252, 'p', 'sales_manager', '/crm/contracts', 'POST', '', '', ''),
(311, 'p', 'sales_manager', '/crm/contracts/:contractId/payment-plans', 'GET', '', '', ''),
(255, 'p', 'sales_manager', '/crm/contracts/:contractId/payment-plans', 'POST', '', '', ''),
(312, 'p', 'sales_manager', '/crm/contracts/:contractId/payment-records', 'GET', '', '', ''),
(256, 'p', 'sales_manager', '/crm/contracts/:contractId/payment-records', 'POST', '', '', ''),
(254, 'p', 'sales_manager', '/crm/contracts/:id', 'DELETE', '', '', ''),
(313, 'p', 'sales_manager', '/crm/contracts/:id', 'GET', '', '', ''),
(253, 'p', 'sales_manager', '/crm/contracts/:id', 'PUT', '', '', ''),
(315, 'p', 'sales_manager', '/crm/contracts/:id/items', 'GET', '', '', ''),
(316, 'p', 'sales_manager', '/crm/contracts/:id/items', 'POST', '', '', ''),
(314, 'p', 'sales_manager', '/crm/contracts/:id/payment-summary', 'GET', '', '', ''),
(317, 'p', 'sales_manager', '/crm/contracts/:id/print-document', 'GET', '', '', ''),
(276, 'p', 'sales_manager', '/crm/custom-fields', 'GET', '', '', ''),
(321, 'p', 'sales_manager', '/crm/customer-pools', 'GET', '', '', ''),
(263, 'p', 'sales_manager', '/crm/customer-pools', 'POST', '', '', ''),
(269, 'p', 'sales_manager', '/crm/customer-pools/:id', 'DELETE', '', '', ''),
(320, 'p', 'sales_manager', '/crm/customer-pools/:id', 'GET', '', '', ''),
(265, 'p', 'sales_manager', '/crm/customer-pools/:id', 'PUT', '', '', ''),
(266, 'p', 'sales_manager', '/crm/customer-pools/:id/pick-rule', 'PUT', '', '', ''),
(268, 'p', 'sales_manager', '/crm/customer-pools/:id/recycle', 'POST', '', '', ''),
(267, 'p', 'sales_manager', '/crm/customer-pools/:id/recycle-rule', 'PUT', '', '', ''),
(277, 'p', 'sales_manager', '/crm/customer-pools/enabled', 'GET', '', '', ''),
(278, 'p', 'sales_manager', '/crm/customers', 'GET', '', '', ''),
(229, 'p', 'sales_manager', '/crm/customers', 'POST', '', '', ''),
(279, 'p', 'sales_manager', '/crm/customers/:customerId/contacts', 'GET', '', '', ''),
(232, 'p', 'sales_manager', '/crm/customers/:customerId/contacts', 'POST', '', '', ''),
(235, 'p', 'sales_manager', '/crm/customers/:id', 'DELETE', '', '', ''),
(280, 'p', 'sales_manager', '/crm/customers/:id', 'GET', '', '', ''),
(233, 'p', 'sales_manager', '/crm/customers/:id', 'PUT', '', '', ''),
(297, 'p', 'sales_manager', '/crm/customers/:id/contacts', 'POST', '', '', ''),
(281, 'p', 'sales_manager', '/crm/customers/:id/owner-history', 'GET', '', '', ''),
(236, 'p', 'sales_manager', '/crm/customers/:id/pick', 'POST', '', '', ''),
(237, 'p', 'sales_manager', '/crm/customers/:id/release', 'POST', '', '', ''),
(238, 'p', 'sales_manager', '/crm/customers/:id/transfer', 'POST', '', '', ''),
(239, 'p', 'sales_manager', '/crm/follow-plans', 'POST', '', '', ''),
(246, 'p', 'sales_manager', '/crm/follow-plans/:id', 'DELETE', '', '', ''),
(240, 'p', 'sales_manager', '/crm/follow-plans/:id', 'GET', '', '', ''),
(241, 'p', 'sales_manager', '/crm/follow-plans/:id', 'PUT', '', '', ''),
(242, 'p', 'sales_manager', '/crm/follow-plans/:id/convert', 'POST', '', '', ''),
(243, 'p', 'sales_manager', '/crm/follow-plans/:id/skip', 'POST', '', '', ''),
(334, 'p', 'sales_manager', '/crm/follow-plans/my-todos', 'GET', '', '', ''),
(234, 'p', 'sales_manager', '/crm/follow-records', 'POST', '', '', ''),
(247, 'p', 'sales_manager', '/crm/follow-records/:id', 'DELETE', '', '', ''),
(244, 'p', 'sales_manager', '/crm/follow-records/:id', 'GET', '', '', ''),
(245, 'p', 'sales_manager', '/crm/follow-records/:id', 'PUT', '', '', ''),
(282, 'p', 'sales_manager', '/crm/follow-records/timeline', 'GET', '', '', ''),
(283, 'p', 'sales_manager', '/crm/handover', 'POST', '', '', ''),
(284, 'p', 'sales_manager', '/crm/import', 'POST', '', '', ''),
(285, 'p', 'sales_manager', '/crm/import/template', 'GET', '', '', ''),
(323, 'p', 'sales_manager', '/crm/lead-pools', 'GET', '', '', ''),
(296, 'p', 'sales_manager', '/crm/lead-pools', 'POST', '', '', ''),
(337, 'p', 'sales_manager', '/crm/lead-pools/:id', 'DELETE', '', '', ''),
(324, 'p', 'sales_manager', '/crm/lead-pools/:id', 'GET', '', '', ''),
(326, 'p', 'sales_manager', '/crm/lead-pools/:id', 'PUT', '', '', ''),
(327, 'p', 'sales_manager', '/crm/lead-pools/:id/pick-rule', 'PUT', '', '', ''),
(341, 'p', 'sales_manager', '/crm/lead-pools/:id/recycle', 'POST', '', '', ''),
(328, 'p', 'sales_manager', '/crm/lead-pools/:id/recycle-rule', 'PUT', '', '', ''),
(293, 'p', 'sales_manager', '/crm/leads', 'GET', '', '', ''),
(295, 'p', 'sales_manager', '/crm/leads', 'POST', '', '', ''),
(336, 'p', 'sales_manager', '/crm/leads/:id', 'DELETE', '', '', ''),
(294, 'p', 'sales_manager', '/crm/leads/:id', 'GET', '', '', ''),
(325, 'p', 'sales_manager', '/crm/leads/:id', 'PUT', '', '', ''),
(348, 'p', 'sales_manager', '/crm/leads/:id/convert', 'POST', '', '', ''),
(340, 'p', 'sales_manager', '/crm/leads/:id/pick', 'POST', '', '', ''),
(346, 'p', 'sales_manager', '/crm/leads/:id/release', 'POST', '', '', ''),
(347, 'p', 'sales_manager', '/crm/leads/:id/transfer', 'POST', '', '', ''),
(286, 'p', 'sales_manager', '/crm/opportunities', 'GET', '', '', ''),
(248, 'p', 'sales_manager', '/crm/opportunities', 'POST', '', '', ''),
(251, 'p', 'sales_manager', '/crm/opportunities/:id', 'DELETE', '', '', ''),
(288, 'p', 'sales_manager', '/crm/opportunities/:id', 'GET', '', '', ''),
(249, 'p', 'sales_manager', '/crm/opportunities/:id', 'PUT', '', '', ''),
(250, 'p', 'sales_manager', '/crm/opportunities/:id/stage', 'PUT', '', '', ''),
(289, 'p', 'sales_manager', '/crm/opportunities/:id/stage-history', 'GET', '', '', ''),
(287, 'p', 'sales_manager', '/crm/opportunities/board', 'GET', '', '', ''),
(261, 'p', 'sales_manager', '/crm/payment-plans/:id', 'DELETE', '', '', ''),
(257, 'p', 'sales_manager', '/crm/payment-plans/:id', 'GET', '', '', ''),
(258, 'p', 'sales_manager', '/crm/payment-plans/:id', 'PUT', '', '', ''),
(262, 'p', 'sales_manager', '/crm/payment-records/:id', 'DELETE', '', '', ''),
(259, 'p', 'sales_manager', '/crm/payment-records/:id', 'GET', '', '', ''),
(260, 'p', 'sales_manager', '/crm/payment-records/:id', 'PUT', '', '', ''),
(290, 'p', 'sales_manager', '/crm/stage-configs/:bizType', 'GET', '', '', ''),
(344, 'p', 'sales_manager', '/hrm/attendance/leaves', 'GET', '', '', ''),
(345, 'p', 'sales_manager', '/hrm/attendance/leaves', 'POST', '', '', ''),
(308, 'p', 'sales_manager', '/hrm/attendance/leaves/:id/approve', 'PUT', '', '', ''),
(309, 'p', 'sales_manager', '/hrm/attendance/overtimes/:id/approve', 'PUT', '', '', ''),
(1358, 'p', 'sales_manager', '/oa/seal-applications', 'GET', NULL, NULL, NULL),
(1365, 'p', 'sales_manager', '/oa/seal-applications', 'POST', NULL, NULL, NULL),
(1386, 'p', 'sales_manager', '/oa/seal-applications/:id', 'DELETE', NULL, NULL, NULL),
(1372, 'p', 'sales_manager', '/oa/seal-applications/:id', 'GET', NULL, NULL, NULL),
(1379, 'p', 'sales_manager', '/oa/seal-applications/:id', 'PUT', NULL, NULL, NULL),
(1323, 'p', 'sales_manager', '/oa/seals', 'GET', NULL, NULL, NULL),
(1330, 'p', 'sales_manager', '/oa/seals', 'POST', NULL, NULL, NULL),
(1351, 'p', 'sales_manager', '/oa/seals/:id', 'DELETE', NULL, NULL, NULL),
(1337, 'p', 'sales_manager', '/oa/seals/:id', 'GET', NULL, NULL, NULL);

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(1344, 'p', 'sales_manager', '/oa/seals/:id', 'PUT', NULL, NULL, NULL),
(329, 'p', 'sales_manager', '/oa/trips', 'GET', '', '', ''),
(330, 'p', 'sales_manager', '/oa/trips', 'POST', '', '', ''),
(333, 'p', 'sales_manager', '/oa/trips/:id', 'DELETE', '', '', ''),
(331, 'p', 'sales_manager', '/oa/trips/:id', 'GET', '', '', ''),
(332, 'p', 'sales_manager', '/oa/trips/:id', 'PUT', '', '', ''),
(1281, 'p', 'sales_manager', '/oa/vehicle-applications', 'GET', NULL, NULL, NULL),
(1288, 'p', 'sales_manager', '/oa/vehicle-applications', 'POST', NULL, NULL, NULL),
(1309, 'p', 'sales_manager', '/oa/vehicle-applications/:id', 'DELETE', NULL, NULL, NULL),
(1295, 'p', 'sales_manager', '/oa/vehicle-applications/:id', 'GET', NULL, NULL, NULL),
(1302, 'p', 'sales_manager', '/oa/vehicle-applications/:id', 'PUT', NULL, NULL, NULL),
(1316, 'p', 'sales_manager', '/oa/vehicle-applications/:id/return', 'POST', NULL, NULL, NULL),
(1246, 'p', 'sales_manager', '/oa/vehicles', 'GET', NULL, NULL, NULL),
(1253, 'p', 'sales_manager', '/oa/vehicles', 'POST', NULL, NULL, NULL),
(1274, 'p', 'sales_manager', '/oa/vehicles/:id', 'DELETE', NULL, NULL, NULL),
(1260, 'p', 'sales_manager', '/oa/vehicles/:id', 'GET', NULL, NULL, NULL),
(1267, 'p', 'sales_manager', '/oa/vehicles/:id', 'PUT', NULL, NULL, NULL),
(298, 'p', 'sales_manager', '/project/projects', 'GET', '', '', ''),
(299, 'p', 'sales_manager', '/project/projects', 'POST', '', '', ''),
(302, 'p', 'sales_manager', '/project/projects/:id', 'DELETE', '', '', ''),
(300, 'p', 'sales_manager', '/project/projects/:id', 'GET', '', '', ''),
(301, 'p', 'sales_manager', '/project/projects/:id', 'PUT', '', '', ''),
(303, 'p', 'sales_manager', '/project/tasks', 'GET', '', '', ''),
(304, 'p', 'sales_manager', '/project/tasks', 'POST', '', '', ''),
(306, 'p', 'sales_manager', '/project/tasks/:id', 'DELETE', '', '', ''),
(305, 'p', 'sales_manager', '/project/tasks/:id', 'PUT', '', '', ''),
(307, 'p', 'sales_manager', '/project/tasks/:id/status', 'PUT', '', '', ''),
(1496, 'p', 'super_admin', '/api/ai/chat', 'POST', NULL, NULL, NULL),
(1036, 'p', 'super_admin', '/api/dashboard/attendance-summary', 'GET', '', '', ''),
(872, 'p', 'super_admin', '/api/dashboard/contract-trend', 'GET', '', '', ''),
(1037, 'p', 'super_admin', '/api/dashboard/employee-distribution', 'GET', '', '', ''),
(1056, 'p', 'super_admin', '/api/dashboard/finance-summary', 'GET', '', '', ''),
(1057, 'p', 'super_admin', '/api/dashboard/finance-trend', 'GET', '', '', ''),
(1038, 'p', 'super_admin', '/api/dashboard/headcount-trend', 'GET', '', '', ''),
(874, 'p', 'super_admin', '/api/dashboard/lead-source-distribution', 'GET', '', '', ''),
(873, 'p', 'super_admin', '/api/dashboard/sales-ranking', 'GET', '', '', ''),
(871, 'p', 'super_admin', '/api/dashboard/sales-trend', 'GET', '', '', ''),
(1022, 'p', 'super_admin', '/api/dashboard/sales-vs-purchase', 'GET', '', '', ''),
(1021, 'p', 'super_admin', '/api/dashboard/stock-value-by-warehouse', 'GET', '', '', ''),
(808, 'p', 'super_admin', '/approval/actions/approve', 'POST', '', '', ''),
(809, 'p', 'super_admin', '/approval/actions/reject', 'POST', '', '', ''),
(1017, 'p', 'super_admin', '/approval/flows', 'GET', '', '', ''),
(811, 'p', 'super_admin', '/approval/flows', 'POST', '', '', ''),
(1018, 'p', 'super_admin', '/approval/flows/:id', 'GET', '', '', ''),
(813, 'p', 'super_admin', '/approval/flows/:id/design', 'PUT', '', '', ''),
(812, 'p', 'super_admin', '/approval/flows/:id/enable', 'PUT', '', '', ''),
(999, 'p', 'super_admin', '/approval/initiated', 'GET', '', '', ''),
(901, 'p', 'super_admin', '/approval/instances/:id', 'GET', '', '', ''),
(810, 'p', 'super_admin', '/approval/instances/:id/revoke', 'PUT', '', '', ''),
(960, 'p', 'super_admin', '/approval/processed', 'GET', '', '', ''),
(902, 'p', 'super_admin', '/approval/todos', 'GET', '', '', ''),
(897, 'p', 'super_admin', '/cms/articles', 'GET', '', '', ''),
(796, 'p', 'super_admin', '/cms/articles', 'POST', '', '', ''),
(798, 'p', 'super_admin', '/cms/articles/:id', 'DELETE', '', '', ''),
(898, 'p', 'super_admin', '/cms/articles/:id', 'GET', '', '', ''),
(797, 'p', 'super_admin', '/cms/articles/:id', 'PUT', '', '', ''),
(958, 'p', 'super_admin', '/cms/categories', 'GET', '', '', ''),
(799, 'p', 'super_admin', '/cms/categories', 'POST', '', '', ''),
(801, 'p', 'super_admin', '/cms/categories/:id', 'DELETE', '', '', ''),
(959, 'p', 'super_admin', '/cms/categories/:id', 'GET', '', '', ''),
(800, 'p', 'super_admin', '/cms/categories/:id', 'PUT', '', '', ''),
(899, 'p', 'super_admin', '/cms/categories/all', 'GET', '', '', ''),
(997, 'p', 'super_admin', '/cms/pages', 'GET', '', '', ''),
(802, 'p', 'super_admin', '/cms/pages', 'POST', '', '', ''),
(804, 'p', 'super_admin', '/cms/pages/:id', 'DELETE', '', '', ''),
(998, 'p', 'super_admin', '/cms/pages/:id', 'GET', '', '', ''),
(803, 'p', 'super_admin', '/cms/pages/:id', 'PUT', '', '', ''),
(1015, 'p', 'super_admin', '/cms/tags', 'GET', '', '', ''),
(805, 'p', 'super_admin', '/cms/tags', 'POST', '', '', ''),
(807, 'p', 'super_admin', '/cms/tags/:id', 'DELETE', '', '', ''),
(1016, 'p', 'super_admin', '/cms/tags/:id', 'GET', '', '', ''),
(806, 'p', 'super_admin', '/cms/tags/:id', 'PUT', '', '', ''),
(900, 'p', 'super_admin', '/cms/tags/all', 'GET', '', '', ''),
(747, 'p', 'super_admin', '/crm/contacts/:id', 'DELETE', '', '', ''),
(746, 'p', 'super_admin', '/crm/contacts/:id', 'PUT', '', '', ''),
(955, 'p', 'super_admin', '/crm/contract-items/:itemId', 'DELETE', '', '', ''),
(954, 'p', 'super_admin', '/crm/contract-items/:itemId', 'PUT', '', '', ''),
(1060, 'p', 'super_admin', '/crm/contract-templates', 'GET', '', '', ''),
(1061, 'p', 'super_admin', '/crm/contract-templates', 'POST', '', '', ''),
(1064, 'p', 'super_admin', '/crm/contract-templates/:id', 'DELETE', '', '', ''),
(1062, 'p', 'super_admin', '/crm/contract-templates/:id', 'GET', '', '', ''),
(1063, 'p', 'super_admin', '/crm/contract-templates/:id', 'PUT', '', '', ''),
(1065, 'p', 'super_admin', '/crm/contract-templates/variables', 'GET', '', '', ''),
(946, 'p', 'super_admin', '/crm/contracts', 'GET', '', '', ''),
(768, 'p', 'super_admin', '/crm/contracts', 'POST', '', '', ''),
(947, 'p', 'super_admin', '/crm/contracts/:contractId/payment-plans', 'GET', '', '', ''),
(771, 'p', 'super_admin', '/crm/contracts/:contractId/payment-plans', 'POST', '', '', ''),
(948, 'p', 'super_admin', '/crm/contracts/:contractId/payment-records', 'GET', '', '', ''),
(772, 'p', 'super_admin', '/crm/contracts/:contractId/payment-records', 'POST', '', '', ''),
(770, 'p', 'super_admin', '/crm/contracts/:id', 'DELETE', '', '', ''),
(949, 'p', 'super_admin', '/crm/contracts/:id', 'GET', '', '', ''),
(769, 'p', 'super_admin', '/crm/contracts/:id', 'PUT', '', '', ''),
(951, 'p', 'super_admin', '/crm/contracts/:id/items', 'GET', '', '', ''),
(952, 'p', 'super_admin', '/crm/contracts/:id/items', 'POST', '', '', ''),
(950, 'p', 'super_admin', '/crm/contracts/:id/payment-summary', 'GET', '', '', ''),
(953, 'p', 'super_admin', '/crm/contracts/:id/print-document', 'GET', '', '', ''),
(875, 'p', 'super_admin', '/crm/custom-fields', 'GET', '', '', ''),
(792, 'p', 'super_admin', '/crm/custom-fields', 'POST', '', '', ''),
(794, 'p', 'super_admin', '/crm/custom-fields/:id', 'DELETE', '', '', ''),
(793, 'p', 'super_admin', '/crm/custom-fields/:id', 'PUT', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(957, 'p', 'super_admin', '/crm/customer-pools', 'GET', '', '', ''),
(785, 'p', 'super_admin', '/crm/customer-pools', 'POST', '', '', ''),
(791, 'p', 'super_admin', '/crm/customer-pools/:id', 'DELETE', '', '', ''),
(956, 'p', 'super_admin', '/crm/customer-pools/:id', 'GET', '', '', ''),
(787, 'p', 'super_admin', '/crm/customer-pools/:id', 'PUT', '', '', ''),
(788, 'p', 'super_admin', '/crm/customer-pools/:id/pick-rule', 'PUT', '', '', ''),
(790, 'p', 'super_admin', '/crm/customer-pools/:id/recycle', 'POST', '', '', ''),
(789, 'p', 'super_admin', '/crm/customer-pools/:id/recycle-rule', 'PUT', '', '', ''),
(876, 'p', 'super_admin', '/crm/customer-pools/enabled', 'GET', '', '', ''),
(877, 'p', 'super_admin', '/crm/customers', 'GET', '', '', ''),
(745, 'p', 'super_admin', '/crm/customers', 'POST', '', '', ''),
(878, 'p', 'super_admin', '/crm/customers/:customerId/contacts', 'GET', '', '', ''),
(748, 'p', 'super_admin', '/crm/customers/:customerId/contacts', 'POST', '', '', ''),
(751, 'p', 'super_admin', '/crm/customers/:id', 'DELETE', '', '', ''),
(879, 'p', 'super_admin', '/crm/customers/:id', 'GET', '', '', ''),
(749, 'p', 'super_admin', '/crm/customers/:id', 'PUT', '', '', ''),
(880, 'p', 'super_admin', '/crm/customers/:id/owner-history', 'GET', '', '', ''),
(752, 'p', 'super_admin', '/crm/customers/:id/pick', 'POST', '', '', ''),
(753, 'p', 'super_admin', '/crm/customers/:id/release', 'POST', '', '', ''),
(754, 'p', 'super_admin', '/crm/customers/:id/transfer', 'POST', '', '', ''),
(755, 'p', 'super_admin', '/crm/follow-plans', 'POST', '', '', ''),
(762, 'p', 'super_admin', '/crm/follow-plans/:id', 'DELETE', '', '', ''),
(756, 'p', 'super_admin', '/crm/follow-plans/:id', 'GET', '', '', ''),
(757, 'p', 'super_admin', '/crm/follow-plans/:id', 'PUT', '', '', ''),
(758, 'p', 'super_admin', '/crm/follow-plans/:id/convert', 'POST', '', '', ''),
(759, 'p', 'super_admin', '/crm/follow-plans/:id/skip', 'POST', '', '', ''),
(996, 'p', 'super_admin', '/crm/follow-plans/my-todos', 'GET', '', '', ''),
(750, 'p', 'super_admin', '/crm/follow-records', 'POST', '', '', ''),
(763, 'p', 'super_admin', '/crm/follow-records/:id', 'DELETE', '', '', ''),
(760, 'p', 'super_admin', '/crm/follow-records/:id', 'GET', '', '', ''),
(761, 'p', 'super_admin', '/crm/follow-records/:id', 'PUT', '', '', ''),
(881, 'p', 'super_admin', '/crm/follow-records/timeline', 'GET', '', '', ''),
(882, 'p', 'super_admin', '/crm/handover', 'POST', '', '', ''),
(883, 'p', 'super_admin', '/crm/import', 'POST', '', '', ''),
(884, 'p', 'super_admin', '/crm/import/template', 'GET', '', '', ''),
(975, 'p', 'super_admin', '/crm/lead-pools', 'GET', '', '', ''),
(922, 'p', 'super_admin', '/crm/lead-pools', 'POST', '', '', ''),
(1010, 'p', 'super_admin', '/crm/lead-pools/:id', 'DELETE', '', '', ''),
(976, 'p', 'super_admin', '/crm/lead-pools/:id', 'GET', '', '', ''),
(978, 'p', 'super_admin', '/crm/lead-pools/:id', 'PUT', '', '', ''),
(979, 'p', 'super_admin', '/crm/lead-pools/:id/pick-rule', 'PUT', '', '', ''),
(1026, 'p', 'super_admin', '/crm/lead-pools/:id/recycle', 'POST', '', '', ''),
(980, 'p', 'super_admin', '/crm/lead-pools/:id/recycle-rule', 'PUT', '', '', ''),
(919, 'p', 'super_admin', '/crm/leads', 'GET', '', '', ''),
(921, 'p', 'super_admin', '/crm/leads', 'POST', '', '', ''),
(1009, 'p', 'super_admin', '/crm/leads/:id', 'DELETE', '', '', ''),
(920, 'p', 'super_admin', '/crm/leads/:id', 'GET', '', '', ''),
(977, 'p', 'super_admin', '/crm/leads/:id', 'PUT', '', '', ''),
(1059, 'p', 'super_admin', '/crm/leads/:id/convert', 'POST', '', '', ''),
(1025, 'p', 'super_admin', '/crm/leads/:id/pick', 'POST', '', '', ''),
(1049, 'p', 'super_admin', '/crm/leads/:id/release', 'POST', '', '', ''),
(1058, 'p', 'super_admin', '/crm/leads/:id/transfer', 'POST', '', '', ''),
(885, 'p', 'super_admin', '/crm/opportunities', 'GET', '', '', ''),
(764, 'p', 'super_admin', '/crm/opportunities', 'POST', '', '', ''),
(767, 'p', 'super_admin', '/crm/opportunities/:id', 'DELETE', '', '', ''),
(887, 'p', 'super_admin', '/crm/opportunities/:id', 'GET', '', '', ''),
(765, 'p', 'super_admin', '/crm/opportunities/:id', 'PUT', '', '', ''),
(766, 'p', 'super_admin', '/crm/opportunities/:id/stage', 'PUT', '', '', ''),
(888, 'p', 'super_admin', '/crm/opportunities/:id/stage-history', 'GET', '', '', ''),
(886, 'p', 'super_admin', '/crm/opportunities/board', 'GET', '', '', ''),
(777, 'p', 'super_admin', '/crm/payment-plans/:id', 'DELETE', '', '', ''),
(773, 'p', 'super_admin', '/crm/payment-plans/:id', 'GET', '', '', ''),
(774, 'p', 'super_admin', '/crm/payment-plans/:id', 'PUT', '', '', ''),
(778, 'p', 'super_admin', '/crm/payment-records/:id', 'DELETE', '', '', ''),
(775, 'p', 'super_admin', '/crm/payment-records/:id', 'GET', '', '', ''),
(776, 'p', 'super_admin', '/crm/payment-records/:id', 'PUT', '', '', ''),
(890, 'p', 'super_admin', '/crm/products', 'GET', '', '', ''),
(779, 'p', 'super_admin', '/crm/products', 'POST', '', '', ''),
(784, 'p', 'super_admin', '/crm/products/:id', 'DELETE', '', '', ''),
(891, 'p', 'super_admin', '/crm/products/:id', 'GET', '', '', ''),
(782, 'p', 'super_admin', '/crm/products/:id', 'PUT', '', '', ''),
(893, 'p', 'super_admin', '/crm/products/:id/skus', 'GET', '', '', ''),
(894, 'p', 'super_admin', '/crm/products/:id/skus', 'POST', '', '', ''),
(896, 'p', 'super_admin', '/crm/products/:id/skus/:skuId', 'DELETE', '', '', ''),
(895, 'p', 'super_admin', '/crm/products/:id/skus/:skuId', 'PUT', '', '', ''),
(889, 'p', 'super_admin', '/crm/stage-configs/:bizType', 'GET', '', '', ''),
(795, 'p', 'super_admin', '/crm/stage-configs/:bizType', 'PUT', '', '', ''),
(1000, 'p', 'super_admin', '/enterprise/job-logs', 'GET', '', '', ''),
(961, 'p', 'super_admin', '/enterprise/jobs', 'GET', '', '', ''),
(821, 'p', 'super_admin', '/enterprise/jobs', 'POST', '', '', ''),
(823, 'p', 'super_admin', '/enterprise/jobs/:id', 'DELETE', '', '', ''),
(962, 'p', 'super_admin', '/enterprise/jobs/:id', 'GET', '', '', ''),
(822, 'p', 'super_admin', '/enterprise/jobs/:id', 'PUT', '', '', ''),
(824, 'p', 'super_admin', '/enterprise/jobs/:id/run', 'POST', '', '', ''),
(915, 'p', 'super_admin', '/finance/accounts', 'GET', '', '', ''),
(916, 'p', 'super_admin', '/finance/accounts', 'POST', '', '', ''),
(1008, 'p', 'super_admin', '/finance/invoices', 'GET', '', '', ''),
(918, 'p', 'super_admin', '/finance/invoices', 'POST', '', '', ''),
(1024, 'p', 'super_admin', '/finance/reports/balance-sheet', 'GET', '', '', ''),
(1023, 'p', 'super_admin', '/finance/reports/income-statement', 'GET', '', '', ''),
(973, 'p', 'super_admin', '/finance/vouchers', 'GET', '', '', ''),
(917, 'p', 'super_admin', '/finance/vouchers', 'POST', '', '', ''),
(974, 'p', 'super_admin', '/finance/vouchers/:id/confirm', 'PUT', '', '', ''),
(1240, 'p', 'super_admin', '/geo/sources/:id/qc', 'POST', NULL, NULL, NULL),
(1158, 'p', 'super_admin', '/hrm/attendance-groups', 'GET', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(1160, 'p', 'super_admin', '/hrm/attendance-groups', 'POST', '', '', ''),
(1164, 'p', 'super_admin', '/hrm/attendance-groups/:id', 'DELETE', '', '', ''),
(1162, 'p', 'super_admin', '/hrm/attendance-groups/:id', 'PUT', '', '', ''),
(903, 'p', 'super_admin', '/hrm/departments', 'GET', '', '', ''),
(825, 'p', 'super_admin', '/hrm/departments', 'POST', '', '', ''),
(827, 'p', 'super_admin', '/hrm/departments/:id', 'DELETE', '', '', ''),
(905, 'p', 'super_admin', '/hrm/departments/:id', 'GET', '', '', ''),
(826, 'p', 'super_admin', '/hrm/departments/:id', 'PUT', '', '', ''),
(904, 'p', 'super_admin', '/hrm/departments/tree', 'GET', '', '', ''),
(1001, 'p', 'super_admin', '/hrm/employees', 'GET', '', '', ''),
(831, 'p', 'super_admin', '/hrm/employees', 'POST', '', '', ''),
(833, 'p', 'super_admin', '/hrm/employees/:id', 'DELETE', '', '', ''),
(1002, 'p', 'super_admin', '/hrm/employees/:id', 'GET', '', '', ''),
(832, 'p', 'super_admin', '/hrm/employees/:id', 'PUT', '', '', ''),
(1003, 'p', 'super_admin', '/hrm/employees/:id/changes', 'GET', '', '', ''),
(1150, 'p', 'super_admin', '/hrm/holidays', 'GET', '', '', ''),
(1152, 'p', 'super_admin', '/hrm/holidays', 'POST', '', '', ''),
(1156, 'p', 'super_admin', '/hrm/holidays/:id', 'DELETE', '', '', ''),
(1154, 'p', 'super_admin', '/hrm/holidays/:id', 'PUT', '', '', ''),
(1178, 'p', 'super_admin', '/hrm/insurance-plans', 'GET', '', '', ''),
(1177, 'p', 'super_admin', '/hrm/insurance-plans', 'POST', '', '', ''),
(1175, 'p', 'super_admin', '/hrm/insurance-plans/:id', 'DELETE', '', '', ''),
(1176, 'p', 'super_admin', '/hrm/insurance-plans/:id', 'PUT', '', '', ''),
(1039, 'p', 'super_admin', '/hrm/payroll', 'GET', '', '', ''),
(1041, 'p', 'super_admin', '/hrm/payroll/:id/confirm', 'PUT', '', '', ''),
(1042, 'p', 'super_admin', '/hrm/payroll/:id/paid', 'PUT', '', '', ''),
(1040, 'p', 'super_admin', '/hrm/payroll/generate', 'POST', '', '', ''),
(1043, 'p', 'super_admin', '/hrm/payroll/structure', 'GET', '', '', ''),
(1044, 'p', 'super_admin', '/hrm/payroll/structure', 'PUT', '', '', ''),
(963, 'p', 'super_admin', '/hrm/positions', 'GET', '', '', ''),
(828, 'p', 'super_admin', '/hrm/positions', 'POST', '', '', ''),
(830, 'p', 'super_admin', '/hrm/positions/:id', 'DELETE', '', '', ''),
(965, 'p', 'super_admin', '/hrm/positions/:id', 'GET', '', '', ''),
(829, 'p', 'super_admin', '/hrm/positions/:id', 'PUT', '', '', ''),
(964, 'p', 'super_admin', '/hrm/positions/enabled', 'GET', '', '', ''),
(1174, 'p', 'super_admin', '/hrm/salary-items', 'GET', '', '', ''),
(1173, 'p', 'super_admin', '/hrm/salary-items', 'POST', '', '', ''),
(1171, 'p', 'super_admin', '/hrm/salary-items/:id', 'DELETE', '', '', ''),
(1172, 'p', 'super_admin', '/hrm/salary-items/:id', 'PUT', '', '', ''),
(1170, 'p', 'super_admin', '/hrm/schedules/:id', 'DELETE', '', '', ''),
(1168, 'p', 'super_admin', '/hrm/schedules/batch', 'POST', '', '', ''),
(1166, 'p', 'super_admin', '/hrm/schedules/month', 'GET', '', '', ''),
(1142, 'p', 'super_admin', '/hrm/shifts', 'GET', '', '', ''),
(1144, 'p', 'super_admin', '/hrm/shifts', 'POST', '', '', ''),
(1148, 'p', 'super_admin', '/hrm/shifts/:id', 'DELETE', '', '', ''),
(1146, 'p', 'super_admin', '/hrm/shifts/:id', 'PUT', '', '', ''),
(981, 'p', 'super_admin', '/kb/categories', 'GET', '', '', ''),
(982, 'p', 'super_admin', '/kb/categories', 'POST', '', '', ''),
(984, 'p', 'super_admin', '/kb/categories/:id', 'DELETE', '', '', ''),
(983, 'p', 'super_admin', '/kb/categories/:id', 'PUT', '', '', ''),
(923, 'p', 'super_admin', '/kb/documents', 'GET', '', '', ''),
(924, 'p', 'super_admin', '/kb/documents', 'POST', '', '', ''),
(927, 'p', 'super_admin', '/kb/documents/:id', 'DELETE', '', '', ''),
(925, 'p', 'super_admin', '/kb/documents/:id', 'GET', '', '', ''),
(926, 'p', 'super_admin', '/kb/documents/:id', 'PUT', '', '', ''),
(1237, 'p', 'super_admin', '/kb/documents/:id/reindex', 'POST', NULL, NULL, NULL),
(928, 'p', 'super_admin', '/kb/documents/:id/versions', 'GET', '', '', ''),
(929, 'p', 'super_admin', '/kb/documents/:id/versions/:versionId/restore', 'PUT', '', '', ''),
(933, 'p', 'super_admin', '/mall/orders', 'GET', '', '', ''),
(934, 'p', 'super_admin', '/mall/orders/:id', 'GET', '', '', ''),
(1028, 'p', 'super_admin', '/mall/orders/:id/generate-sales-order', 'POST', '', '', ''),
(935, 'p', 'super_admin', '/mall/orders/:id/status', 'PUT', '', '', ''),
(930, 'p', 'super_admin', '/marketing/accounts', 'GET', '', '', ''),
(931, 'p', 'super_admin', '/marketing/accounts', 'POST', '', '', ''),
(1011, 'p', 'super_admin', '/marketing/accounts/:id', 'DELETE', '', '', ''),
(986, 'p', 'super_admin', '/marketing/accounts/:id', 'PUT', '', '', ''),
(1027, 'p', 'super_admin', '/marketing/accounts/:id/authorize-url', 'GET', '', '', ''),
(1054, 'p', 'super_admin', '/marketing/accounts/:id/sync', 'POST', '', '', ''),
(985, 'p', 'super_admin', '/marketing/logs', 'GET', '', '', ''),
(932, 'p', 'super_admin', '/marketing/logs/:id', 'GET', '', '', ''),
(814, 'p', 'super_admin', '/oa/messages', 'POST', '', '', ''),
(815, 'p', 'super_admin', '/oa/messages/:id', 'DELETE', '', '', ''),
(1034, 'p', 'super_admin', '/oa/messages/:id', 'GET', '', '', ''),
(1035, 'p', 'super_admin', '/oa/messages/:id/read', 'PUT', '', '', ''),
(1029, 'p', 'super_admin', '/oa/messages/inbox', 'GET', '', '', ''),
(1030, 'p', 'super_admin', '/oa/messages/outbox', 'GET', '', '', ''),
(1031, 'p', 'super_admin', '/oa/messages/read-all', 'PUT', '', '', ''),
(1032, 'p', 'super_admin', '/oa/messages/read-batch', 'PUT', '', '', ''),
(1033, 'p', 'super_admin', '/oa/messages/unread-count', 'GET', '', '', ''),
(1019, 'p', 'super_admin', '/oa/notices', 'GET', '', '', ''),
(816, 'p', 'super_admin', '/oa/notices', 'POST', '', '', ''),
(820, 'p', 'super_admin', '/oa/notices/:id', 'DELETE', '', '', ''),
(1020, 'p', 'super_admin', '/oa/notices/:id', 'GET', '', '', ''),
(817, 'p', 'super_admin', '/oa/notices/:id', 'PUT', '', '', ''),
(818, 'p', 'super_admin', '/oa/notices/:id/publish', 'PUT', '', '', ''),
(819, 'p', 'super_admin', '/oa/notices/:id/withdraw', 'PUT', '', '', ''),
(908, 'p', 'super_admin', '/psi/purchase-orders', 'GET', '', '', ''),
(834, 'p', 'super_admin', '/psi/purchase-orders', 'POST', '', '', ''),
(836, 'p', 'super_admin', '/psi/purchase-orders/:id', 'DELETE', '', '', ''),
(909, 'p', 'super_admin', '/psi/purchase-orders/:id', 'GET', '', '', ''),
(835, 'p', 'super_admin', '/psi/purchase-orders/:id', 'PUT', '', '', ''),
(837, 'p', 'super_admin', '/psi/purchase-orders/:id/stock-in', 'POST', '', '', ''),
(966, 'p', 'super_admin', '/psi/purchase-returns', 'GET', '', '', ''),
(838, 'p', 'super_admin', '/psi/purchase-returns', 'POST', '', '', ''),
(967, 'p', 'super_admin', '/psi/purchase-returns/:id', 'GET', '', '', ''),
(839, 'p', 'super_admin', '/psi/purchase-returns/:id/stock-out', 'POST', '', '', ''),
(1045, 'p', 'super_admin', '/psi/reports/purchase-summary', 'GET', '', '', ''),
(1046, 'p', 'super_admin', '/psi/reports/sales-ranking', 'GET', '', '', ''),
(910, 'p', 'super_admin', '/psi/sales-orders', 'GET', '', '', ''),
(840, 'p', 'super_admin', '/psi/sales-orders', 'POST', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(842, 'p', 'super_admin', '/psi/sales-orders/:id', 'DELETE', '', '', ''),
(911, 'p', 'super_admin', '/psi/sales-orders/:id', 'GET', '', '', ''),
(841, 'p', 'super_admin', '/psi/sales-orders/:id', 'PUT', '', '', ''),
(843, 'p', 'super_admin', '/psi/sales-orders/:id/stock-out', 'POST', '', '', ''),
(968, 'p', 'super_admin', '/psi/sales-returns', 'GET', '', '', ''),
(844, 'p', 'super_admin', '/psi/sales-returns', 'POST', '', '', ''),
(969, 'p', 'super_admin', '/psi/sales-returns/:id', 'GET', '', '', ''),
(845, 'p', 'super_admin', '/psi/sales-returns/:id/stock-in', 'POST', '', '', ''),
(912, 'p', 'super_admin', '/psi/stock', 'GET', '', '', ''),
(1004, 'p', 'super_admin', '/psi/stock-in-orders', 'GET', '', '', ''),
(846, 'p', 'super_admin', '/psi/stock-in-orders', 'POST', '', '', ''),
(1005, 'p', 'super_admin', '/psi/stock-in-orders/:id', 'GET', '', '', ''),
(1006, 'p', 'super_admin', '/psi/stock-out-orders', 'GET', '', '', ''),
(847, 'p', 'super_admin', '/psi/stock-out-orders', 'POST', '', '', ''),
(1007, 'p', 'super_admin', '/psi/stock-out-orders/:id', 'GET', '', '', ''),
(1130, 'p', 'super_admin', '/psi/stock-transfer-orders', 'GET', '', '', ''),
(1132, 'p', 'super_admin', '/psi/stock-transfer-orders', 'POST', '', '', ''),
(1140, 'p', 'super_admin', '/psi/stock-transfer-orders/:id', 'DELETE', '', '', ''),
(1134, 'p', 'super_admin', '/psi/stock-transfer-orders/:id', 'GET', '', '', ''),
(1138, 'p', 'super_admin', '/psi/stock-transfer-orders/:id/cancel', 'PUT', '', '', ''),
(1136, 'p', 'super_admin', '/psi/stock-transfer-orders/:id/execute', 'POST', '', '', ''),
(970, 'p', 'super_admin', '/psi/stock/movements', 'GET', '', '', ''),
(1116, 'p', 'super_admin', '/psi/stocktake-orders', 'GET', '', '', ''),
(1118, 'p', 'super_admin', '/psi/stocktake-orders', 'POST', '', '', ''),
(1128, 'p', 'super_admin', '/psi/stocktake-orders/:id', 'DELETE', '', '', ''),
(1120, 'p', 'super_admin', '/psi/stocktake-orders/:id', 'GET', '', '', ''),
(1122, 'p', 'super_admin', '/psi/stocktake-orders/:id', 'PUT', '', '', ''),
(1126, 'p', 'super_admin', '/psi/stocktake-orders/:id/cancel', 'PUT', '', '', ''),
(1124, 'p', 'super_admin', '/psi/stocktake-orders/:id/confirm', 'POST', '', '', ''),
(913, 'p', 'super_admin', '/psi/suppliers', 'GET', '', '', ''),
(848, 'p', 'super_admin', '/psi/suppliers', 'POST', '', '', ''),
(850, 'p', 'super_admin', '/psi/suppliers/:id', 'DELETE', '', '', ''),
(914, 'p', 'super_admin', '/psi/suppliers/:id', 'GET', '', '', ''),
(849, 'p', 'super_admin', '/psi/suppliers/:id', 'PUT', '', '', ''),
(907, 'p', 'super_admin', '/psi/suppliers/enabled', 'GET', '', '', ''),
(971, 'p', 'super_admin', '/psi/warehouses', 'GET', '', '', ''),
(851, 'p', 'super_admin', '/psi/warehouses', 'POST', '', '', ''),
(853, 'p', 'super_admin', '/psi/warehouses/:id', 'DELETE', '', '', ''),
(972, 'p', 'super_admin', '/psi/warehouses/:id', 'GET', '', '', ''),
(852, 'p', 'super_admin', '/psi/warehouses/:id', 'PUT', '', '', ''),
(906, 'p', 'super_admin', '/psi/warehouses/enabled', 'GET', '', '', ''),
(989, 'p', 'super_admin', '/system/apis/:id', 'GET', '', '', ''),
(939, 'p', 'super_admin', '/system/configs', 'GET', '', '', ''),
(943, 'p', 'super_admin', '/system/configs', 'POST', '', '', ''),
(867, 'p', 'super_admin', '/system/configs', 'PUT', '', '', ''),
(994, 'p', 'super_admin', '/system/configs/:id', 'DELETE', '', '', ''),
(940, 'p', 'super_admin', '/system/configs/:id', 'PUT', '', '', ''),
(868, 'p', 'super_admin', '/system/configs/refresh', 'POST', '', '', ''),
(862, 'p', 'super_admin', '/system/dicts', 'GET', '', '', ''),
(870, 'p', 'super_admin', '/system/dicts', 'POST', '', '', ''),
(995, 'p', 'super_admin', '/system/dicts/:id', 'DELETE', '', '', ''),
(863, 'p', 'super_admin', '/system/dicts/:id', 'GET', '', '', ''),
(945, 'p', 'super_admin', '/system/dicts/:id', 'PUT', '', '', ''),
(1050, 'p', 'super_admin', '/system/homepage-config', 'GET', '', '', ''),
(1051, 'p', 'super_admin', '/system/homepage-config/features/:id', 'DELETE', '', '', ''),
(1052, 'p', 'super_admin', '/system/homepage-config/sync', 'PUT', '', '', ''),
(1053, 'p', 'super_admin', '/system/homepage-config/toggle', 'PUT', '', '', ''),
(988, 'p', 'super_admin', '/system/menus', 'POST', '', '', ''),
(1014, 'p', 'super_admin', '/system/menus/:id', 'DELETE', '', '', ''),
(866, 'p', 'super_admin', '/system/menus/:id', 'GET', '', '', ''),
(993, 'p', 'super_admin', '/system/menus/:id', 'PUT', '', '', ''),
(1047, 'p', 'super_admin', '/system/oauth-configs', 'GET', '', '', ''),
(854, 'p', 'super_admin', '/system/oauth-configs', 'POST', '', '', ''),
(857, 'p', 'super_admin', '/system/oauth-configs/:id', 'DELETE', '', '', ''),
(1048, 'p', 'super_admin', '/system/oauth-configs/:id', 'GET', '', '', ''),
(855, 'p', 'super_admin', '/system/oauth-configs/:id', 'PUT', '', '', ''),
(856, 'p', 'super_admin', '/system/oauth-configs/:id/enable', 'PUT', '', '', ''),
(944, 'p', 'super_admin', '/system/operation-logs', 'DELETE', '', '', ''),
(860, 'p', 'super_admin', '/system/operation-logs', 'GET', '', '', ''),
(869, 'p', 'super_admin', '/system/operation-logs/:id', 'DELETE', '', '', ''),
(861, 'p', 'super_admin', '/system/operation-logs/:id', 'GET', '', '', ''),
(936, 'p', 'super_admin', '/system/roles', 'GET', '', '', ''),
(942, 'p', 'super_admin', '/system/roles', 'POST', '', '', ''),
(1013, 'p', 'super_admin', '/system/roles/:id', 'DELETE', '', '', ''),
(865, 'p', 'super_admin', '/system/roles/:id', 'GET', '', '', ''),
(991, 'p', 'super_admin', '/system/roles/:id', 'PUT', '', '', ''),
(937, 'p', 'super_admin', '/system/roles/:id/apis', 'GET', '', '', ''),
(938, 'p', 'super_admin', '/system/roles/:id/apis', 'PUT', '', '', ''),
(992, 'p', 'super_admin', '/system/roles/:id/menus', 'PUT', '', '', ''),
(1055, 'p', 'super_admin', '/system/site-config', 'GET', '', '', ''),
(858, 'p', 'super_admin', '/system/site-config', 'PUT', '', '', ''),
(859, 'p', 'super_admin', '/system/users', 'GET', '', '', ''),
(941, 'p', 'super_admin', '/system/users', 'POST', '', '', ''),
(1012, 'p', 'super_admin', '/system/users/:id', 'DELETE', '', '', ''),
(864, 'p', 'super_admin', '/system/users/:id', 'GET', '', '', ''),
(990, 'p', 'super_admin', '/system/users/:id', 'PUT', '', '', ''),
(97, 'p', 'test_role', '/crm/contacts', 'GET', '', '', ''),
(3, 'p', 'test_role', '/crm/contacts/:id', 'DELETE', '', '', ''),
(2, 'p', 'test_role', '/crm/contacts/:id', 'PUT', '', '', ''),
(75, 'p', 'test_role', '/crm/contracts', 'GET', '', '', ''),
(22, 'p', 'test_role', '/crm/contracts', 'POST', '', '', ''),
(76, 'p', 'test_role', '/crm/contracts/:contractId/payment-plans', 'GET', '', '', ''),
(25, 'p', 'test_role', '/crm/contracts/:contractId/payment-plans', 'POST', '', '', ''),
(77, 'p', 'test_role', '/crm/contracts/:contractId/payment-records', 'GET', '', '', ''),
(26, 'p', 'test_role', '/crm/contracts/:contractId/payment-records', 'POST', '', '', ''),
(24, 'p', 'test_role', '/crm/contracts/:id', 'DELETE', '', '', ''),
(78, 'p', 'test_role', '/crm/contracts/:id', 'GET', '', '', ''),
(23, 'p', 'test_role', '/crm/contracts/:id', 'PUT', '', '', ''),
(79, 'p', 'test_role', '/crm/contracts/:id/payment-summary', 'GET', '', '', '');

INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(48, 'p', 'test_role', '/crm/custom-fields', 'GET', '', '', ''),
(44, 'p', 'test_role', '/crm/custom-fields', 'POST', '', '', ''),
(46, 'p', 'test_role', '/crm/custom-fields/:id', 'DELETE', '', '', ''),
(45, 'p', 'test_role', '/crm/custom-fields/:id', 'PUT', '', '', ''),
(81, 'p', 'test_role', '/crm/customer-pools', 'GET', '', '', ''),
(37, 'p', 'test_role', '/crm/customer-pools', 'POST', '', '', ''),
(43, 'p', 'test_role', '/crm/customer-pools/:id', 'DELETE', '', '', ''),
(80, 'p', 'test_role', '/crm/customer-pools/:id', 'GET', '', '', ''),
(39, 'p', 'test_role', '/crm/customer-pools/:id', 'PUT', '', '', ''),
(40, 'p', 'test_role', '/crm/customer-pools/:id/pick-rule', 'PUT', '', '', ''),
(42, 'p', 'test_role', '/crm/customer-pools/:id/recycle', 'POST', '', '', ''),
(41, 'p', 'test_role', '/crm/customer-pools/:id/recycle-rule', 'PUT', '', '', ''),
(49, 'p', 'test_role', '/crm/customer-pools/enabled', 'GET', '', '', ''),
(50, 'p', 'test_role', '/crm/customers', 'GET', '', '', ''),
(1, 'p', 'test_role', '/crm/customers', 'POST', '', '', ''),
(51, 'p', 'test_role', '/crm/customers/:customerId/contacts', 'GET', '', '', ''),
(4, 'p', 'test_role', '/crm/customers/:customerId/contacts', 'POST', '', '', ''),
(7, 'p', 'test_role', '/crm/customers/:id', 'DELETE', '', '', ''),
(52, 'p', 'test_role', '/crm/customers/:id', 'GET', '', '', ''),
(5, 'p', 'test_role', '/crm/customers/:id', 'PUT', '', '', ''),
(67, 'p', 'test_role', '/crm/customers/:id/contacts', 'POST', '', '', ''),
(53, 'p', 'test_role', '/crm/customers/:id/owner-history', 'GET', '', '', ''),
(8, 'p', 'test_role', '/crm/customers/:id/pick', 'POST', '', '', ''),
(9, 'p', 'test_role', '/crm/customers/:id/release', 'POST', '', '', ''),
(10, 'p', 'test_role', '/crm/customers/:id/transfer', 'POST', '', '', ''),
(11, 'p', 'test_role', '/crm/follow-plans', 'POST', '', '', ''),
(16, 'p', 'test_role', '/crm/follow-plans/:id', 'DELETE', '', '', ''),
(12, 'p', 'test_role', '/crm/follow-plans/:id', 'PUT', '', '', ''),
(13, 'p', 'test_role', '/crm/follow-plans/:id/convert', 'POST', '', '', ''),
(14, 'p', 'test_role', '/crm/follow-plans/:id/skip', 'POST', '', '', ''),
(92, 'p', 'test_role', '/crm/follow-plans/my-todos', 'GET', '', '', ''),
(6, 'p', 'test_role', '/crm/follow-records', 'POST', '', '', ''),
(17, 'p', 'test_role', '/crm/follow-records/:id', 'DELETE', '', '', ''),
(15, 'p', 'test_role', '/crm/follow-records/:id', 'PUT', '', '', ''),
(54, 'p', 'test_role', '/crm/follow-records/timeline', 'GET', '', '', ''),
(82, 'p', 'test_role', '/crm/lead-pools', 'GET', '', '', ''),
(66, 'p', 'test_role', '/crm/lead-pools', 'POST', '', '', ''),
(94, 'p', 'test_role', '/crm/lead-pools/:id', 'DELETE', '', '', ''),
(83, 'p', 'test_role', '/crm/lead-pools/:id', 'GET', '', '', ''),
(85, 'p', 'test_role', '/crm/lead-pools/:id', 'PUT', '', '', ''),
(86, 'p', 'test_role', '/crm/lead-pools/:id/pick-rule', 'PUT', '', '', ''),
(96, 'p', 'test_role', '/crm/lead-pools/:id/recycle', 'POST', '', '', ''),
(87, 'p', 'test_role', '/crm/lead-pools/:id/recycle-rule', 'PUT', '', '', ''),
(63, 'p', 'test_role', '/crm/leads', 'GET', '', '', ''),
(65, 'p', 'test_role', '/crm/leads', 'POST', '', '', ''),
(93, 'p', 'test_role', '/crm/leads/:id', 'DELETE', '', '', ''),
(64, 'p', 'test_role', '/crm/leads/:id', 'GET', '', '', ''),
(84, 'p', 'test_role', '/crm/leads/:id', 'PUT', '', '', ''),
(100, 'p', 'test_role', '/crm/leads/:id/convert', 'POST', '', '', ''),
(95, 'p', 'test_role', '/crm/leads/:id/pick', 'POST', '', '', ''),
(98, 'p', 'test_role', '/crm/leads/:id/release', 'POST', '', '', ''),
(99, 'p', 'test_role', '/crm/leads/:id/transfer', 'POST', '', '', ''),
(55, 'p', 'test_role', '/crm/opportunities', 'GET', '', '', ''),
(18, 'p', 'test_role', '/crm/opportunities', 'POST', '', '', ''),
(21, 'p', 'test_role', '/crm/opportunities/:id', 'DELETE', '', '', ''),
(57, 'p', 'test_role', '/crm/opportunities/:id', 'GET', '', '', ''),
(19, 'p', 'test_role', '/crm/opportunities/:id', 'PUT', '', '', ''),
(20, 'p', 'test_role', '/crm/opportunities/:id/stage', 'PUT', '', '', ''),
(58, 'p', 'test_role', '/crm/opportunities/:id/stage-history', 'GET', '', '', ''),
(56, 'p', 'test_role', '/crm/opportunities/board', 'GET', '', '', ''),
(29, 'p', 'test_role', '/crm/payment-plans/:id', 'DELETE', '', '', ''),
(27, 'p', 'test_role', '/crm/payment-plans/:id', 'PUT', '', '', ''),
(30, 'p', 'test_role', '/crm/payment-records/:id', 'DELETE', '', '', ''),
(28, 'p', 'test_role', '/crm/payment-records/:id', 'PUT', '', '', ''),
(60, 'p', 'test_role', '/crm/products', 'GET', '', '', ''),
(31, 'p', 'test_role', '/crm/products', 'POST', '', '', ''),
(36, 'p', 'test_role', '/crm/products/:id', 'DELETE', '', '', ''),
(61, 'p', 'test_role', '/crm/products/:id', 'GET', '', '', ''),
(34, 'p', 'test_role', '/crm/products/:id', 'PUT', '', '', ''),
(101, 'p', 'test_role', '/crm/products/:id/skus', 'GET', '', '', ''),
(102, 'p', 'test_role', '/crm/products/:id/skus', 'POST', '', '', ''),
(104, 'p', 'test_role', '/crm/products/:id/skus/:skuId', 'DELETE', '', '', ''),
(103, 'p', 'test_role', '/crm/products/:id/skus/:skuId', 'PUT', '', '', ''),
(59, 'p', 'test_role', '/crm/stage-configs/:bizType', 'GET', '', '', ''),
(47, 'p', 'test_role', '/crm/stage-configs/:bizType', 'PUT', '', '', ''),
(88, 'p', 'test_role', '/kb/categories', 'GET', '', '', ''),
(89, 'p', 'test_role', '/kb/categories', 'POST', '', '', ''),
(91, 'p', 'test_role', '/kb/categories/:id', 'DELETE', '', '', ''),
(90, 'p', 'test_role', '/kb/categories/:id', 'PUT', '', '', ''),
(68, 'p', 'test_role', '/kb/documents', 'GET', '', '', ''),
(69, 'p', 'test_role', '/kb/documents', 'POST', '', '', ''),
(72, 'p', 'test_role', '/kb/documents/:id', 'DELETE', '', '', ''),
(70, 'p', 'test_role', '/kb/documents/:id', 'GET', '', '', ''),
(71, 'p', 'test_role', '/kb/documents/:id', 'PUT', '', '', ''),
(73, 'p', 'test_role', '/kb/documents/:id/versions', 'GET', '', '', ''),
(74, 'p', 'test_role', '/kb/documents/:id/versions/:versionId/restore', 'PUT', '', '', '');

DROP TABLE IF EXISTS `cloud_file`;

CREATE TABLE `cloud_file` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `parent_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '父文件夹ID(0=根)',
  `name` varchar(255) NOT NULL COMMENT '文件/文件夹名',
  `is_dir` tinyint NOT NULL DEFAULT '0' COMMENT '0=文件 1=文件夹',
  `object_key` varchar(500) DEFAULT '' COMMENT 'OSS存储路径',
  `url` varchar(1000) DEFAULT '' COMMENT '访问URL',
  `size` bigint NOT NULL DEFAULT '0' COMMENT '文件大小(字节)',
  `content_type` varchar(100) DEFAULT '' COMMENT 'MIME类型',
  `scope` varchar(20) NOT NULL DEFAULT 'personal' COMMENT '权限(personal/dept/public)',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '归属人(personal时用)',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '归属部门(dept时用)',
  `creator_id` bigint unsigned NOT NULL COMMENT '上传/创建人',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1正常 0回收站',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_cloud_parent` (`parent_id`),
  KEY `idx_cloud_scope` (`scope`),
  KEY `idx_cloud_owner` (`owner_id`),
  KEY `idx_cloud_dept` (`dept_id`),
  KEY `idx_cloud_status` (`status`),
  KEY `idx_cloud_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='企业网盘文件';

DROP TABLE IF EXISTS `cms_article`;

CREATE TABLE `cms_article` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '标题',
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'URL别名',
  `summary` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '摘要',
  `content` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '正文',
  `cover_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '封面图URL',
  `category_id` bigint unsigned DEFAULT NULL COMMENT '分类ID',
  `author_id` bigint unsigned DEFAULT NULL COMMENT '作者用户ID',
  `author_name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '作者昵称(快照)',
  `status` tinyint DEFAULT '0' COMMENT '0草稿 1已发布',
  `publish_at` datetime(3) DEFAULT NULL COMMENT '定时发布时间(NULL=立即)',
  `expire_at` datetime(3) DEFAULT NULL COMMENT '内容有效期至(NULL=永久)',
  `is_top` tinyint DEFAULT '0' COMMENT '0否 1置顶',
  `is_hot` tinyint DEFAULT '0' COMMENT '0否 1热门',
  `view_count` bigint DEFAULT '0' COMMENT '浏览量',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_cms_article_slug` (`slug`),
  KEY `idx_cms_article_category_id` (`category_id`),
  KEY `idx_cms_article_author_id` (`author_id`),
  KEY `idx_cms_article_status` (`status`),
  KEY `idx_cms_article_created_at` (`created_at`),
  KEY `idx_cms_article_deleted_at` (`deleted_at`),
  KEY `idx_cms_article_publish_at` (`publish_at`),
  FULLTEXT KEY `ft_cms_article_search` (`title`,`summary`,`content`) /*!50100 WITH PARSER `ngram` */ ,
  CONSTRAINT `fk_cms_article_category` FOREIGN KEY (`category_id`) REFERENCES `cms_category` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=47 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文章';

INSERT INTO `cms_article` (`id`, `title`, `slug`, `summary`, `content`, `cover_url`, `category_id`, `author_id`, `author_name`, `status`, `publish_at`, `expire_at`, `is_top`, `is_hot`, `view_count`, `sort`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '行简一体化管理平台正式上新：开源软件，1000 元交钥匙部署服务即可上线', 'platform-launch', '行简是整套开源的企业管理软件（MIT 协议），软件本体以开源方式提供，企业可自行部署使用；如需帮助部署，一键式交钥匙服务收取 1000 元费用。CRM、审批流、进销存、财务、HRM、官网 CMS 全套模块，源码级部署到客户自己的阿里云。', '# 行简一体化管理平台正式上新\n\n行简是一套**开源软件**（MIT 协议）：整套企业管理软件以源码方式开放，不限用户数、不限模块，企业可自行部署到自己的阿里云账号下，数据完全归客户所有。\n\n## 软件开源，部署服务收费\n\n软件本体按 MIT 协议开源，不收取软件授权费。如需帮助部署，我们提供一键式交钥匙部署服务，收取 **1000 元费用**（含服务器环境搭建、部署上线、数据初始化与使用培训）；后续如需定制功能按 **300 元/人天**计费。\n\n## 平台包含什么\n\n| 模块 | 内容 |\n| --- | --- |\n| CRM 客户管理 | 线索、公海、客户、联系人、跟进记录、商机、合同 |\n| 审批流 | 可视化流程设计器，条件分支、会签/或签/依次审批 |\n| 进销存 | 采购、销售、库存、仓库、供应商 |\n| 财务 | 账户、凭证、发票 |\n| HRM | 部门、员工、考勤、薪酬 |\n| 官网 CMS | 文章、分类、页面，数据实时同步企业官网 |\n\n![平台工作台](https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png)\n\n## 客户需要准备什么\n\n- 2C4G 云服务器 ECS 一台\n- 2C2G MySQL RDS 实例一个\n- OSS 对象存储 + CDN 加速\n- 域名一个（没有可协助申请与备案）\n- 阿里云账号保留 500 元余额即可覆盖基础开销\n\n> 以上资源我们都可以协助申请、配置与调优，客户不需要任何运维经验。\n\n**开源软件本体无授权费；如需帮助部署，1000 元交钥匙服务费 + 阿里云基础资源，就能拥有一套属于自己的企业管理系统。**', 'https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png', 1, 1, '行简团队', 1, NULL, NULL, 1, 1, 847, 1, '2026-08-04 17:58:27.959', '2026-10-09 11:21:41.902', NULL),
(2, 'CRM 客户管理：从线索公海到成交的全生命周期', 'crm-lifecycle', '线索、公海、客户、联系人、跟进记录、商机、合同一体化管理。支持自定义字段、客户公海自动回收、线索一键转客户，让每一条商机都有迹可循。', '# CRM 客户管理：从线索公海到成交的全生命周期\n\n销售团队最头疼的三件事：线索没人跟、客户撞单、离职带走客户。行简 CRM 用一套完整机制解决它们。\n\n## 线索 → 客户，一条流水线\n\n1. **线索录入**：市场活动、官网表单、手工录入，全部先进线索池\n2. **线索公海**：超时未跟进自动掉入公海，其他销售可领取，杜绝浪费\n3. **一键转化**：确认意向后线索一键转客户，历史跟进记录自动随迁\n4. **客户跟进**：联系人、跟进记录、下次跟进计划全程留痕\n\n## 客户公海，盘活存量资源\n\n- 可配置**回收规则**：N 天未跟进自动回收进公海\n- 可配置**领取规则**：每人持有上限、每日领取上限\n- 公海池支持**隐藏字段**，保护敏感信息不被围观\n\n![客户管理列表](https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png)\n\n## 商机与合同\n\n- 商机按**阶段**推进（初步接触 → 需求确认 → 报价 → 赢单/输单），阶段可自定义\n- 合同关联商品与价格，支持**分期回款计划**与回款记录\n- 全部支持审批流：报价审批、合同审批、回款确认，一个平台走完\n\n## 自定义字段\n\n标准字段不够用？字段设计器里点几下就能给客户表单加字段，文本、数字、日期、下拉、人员、部门等 26 种类型，无需改代码、无需发版。', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 1, 311, 2, '2026-08-04 17:58:28.095', '2026-09-18 20:48:07', NULL),
(3, '自定义字段设计器：零代码扩展业务表单', 'custom-field-designer', '三栏式可视化字段设计器：左侧 26 种字段类型、中间表单实时预览、右侧属性编辑。客户、商机、合同、商品、跟进记录全部支持自定义扩展，业务人员零代码上手。', '# 自定义字段设计器：零代码扩展业务表单\n\n每家企业的业务表单都不一样。传统做法是提需求、排期、改代码、发版——一个字段等两周。行简的自定义字段设计器把这件事缩短到**一分钟**。\n\n## 三栏式所见即所得\n\n- **左栏：字段类型面板**——26 种字段类型分常用/人员组织/高级三组，文本、多行文本、数字、金额、日期、单选、多选、下拉、人员、部门、地址、网址、电话、邮箱……点一下即添加\n- **中栏：表单实时预览**——真实控件渲染，点选卡片即可编辑，支持上移/下移/删除\n- **右栏：属性编辑**——字段名、占位提示、字段说明、必填、可见、可编辑、移动端显示、半行/整行宽度、选项值编辑\n\n![自定义字段设计器](https://cdn.devlovecode.com/product/6a4f63050a76fbbfac354b9e975725ba.png)\n\n## 支持的业务对象\n\n客户、商机、合同、商品、跟进记录——CRM 核心表单全部开放自定义。\n\n## 选项类字段怎么配\n\n单选/多选/下拉类字段，在右侧属性面板按 `值|标签` 每行一条录入即可，比如：\n\n```\nA|重点客户\nB|普通客户\nC|观察客户\n```\n\n保存后立即在所有端（Web 后台、移动端）生效，不需要任何发版。', 'https://cdn.devlovecode.com/product/6a4f63050a76fbbfac354b9e975725ba.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 0, 283, 3, '2026-08-04 17:58:28.399', '2026-09-18 20:48:07', NULL),
(4, '可视化审批流设计器：拖拽搭建企业审批流程', 'approval-flow-designer', '基于可视化画布的审批流设计器：在连线上点 + 插入审批节点或条件分支，右侧配置审批人（成员/角色/上级/部门负责人），支持会签、或签、依次审批与空审批人兜底策略。', '# 可视化审批流设计器：拖拽搭建企业审批流程\n\n请假、报销、合同、报价……每家企业都有几十条审批流程。行简的审批流设计器让管理员在画布上**点几下**就能搭好一条流程。\n\n## 画布式编辑\n\n- 流程以「开始 → 结束」为骨架，在**连线上点 + 号**即可插入节点\n- 支持两类节点：**审批节点**与**条件分支节点**（按表单字段值走不同分支）\n- 删除节点自动重连前后节点，不怕改乱\n\n![审批流程设计器](https://cdn.devlovecode.com/product/327cf85332b04b1ad20a277208135a92.png)\n\n## 灵活的审批人配置\n\n| 审批人类型 | 适用场景 |\n| --- | --- |\n| 指定成员 | 固定由某人审批 |\n| 指定角色 | 如"财务专员"角色中任一人 |\n| 直属上级 | 按汇报关系自动找人 |\n| 多级上级 | 层层上报到第 N 级 |\n| 部门负责人 | 提交人所在部门的负责人 |\n| 多级部门负责人 | 跨层级部门负责人逐级审批 |\n\n## 多人审批模式与兜底策略\n\n- **会签**：所有人同意才算通过\n- **或签**：任一人同意即通过\n- **依次审批**：按顺序逐个审批\n- 审批人为空时可配置**自动通过**、**转交指定人**或**转交管理员**，流程永远不卡死\n\n条件分支按表单字段配置规则（等于/大于/包含等，支持 AND/OR 组合），比如"金额 ≥ 10000 走总经理审批，否则走部门经理审批"。', 'https://cdn.devlovecode.com/product/327cf85332b04b1ad20a277208135a92.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 0, 282, 4, '2026-08-04 17:58:28.544', '2026-09-18 20:48:07', NULL),
(5, '商品与内容管理：Markdown 富文本 + OSS/CDN 图片加速', 'product-cms-markdown', '商品支持主图上传（OSS 存储 + CDN 全球加速）与 Markdown 富文本详情；CMS 文章同样使用 Markdown 编辑器，内容实时同步到企业官网并服务端渲染，SEO 友好。', '# 商品与内容管理：Markdown 富文本 + OSS/CDN 图片加速\n\n商品和文章内容，是企业对外的门面。行简在这件事上做了三个关键选择。\n\n## 1. Markdown 作为内容格式\n\n商品详情和 CMS 文章统一使用 **Markdown 编辑器**（带实时预览）。标题、表格、图片、代码块、引用都能写，格式干净、迁移方便，不会被富文本编辑器生成的冗余 HTML 污染。\n\n官网前端用 react-markdown 服务端渲染成 HTML，配合 GFM 表格样式，**SEO 友好、加载飞快**。\n\n![商品编辑（Markdown + 图片上传）](https://cdn.devlovecode.com/product/a348946d68f5d88ee70dd4ef8f6a0023.png)\n\n## 2. 图片统一走 OSS + CDN\n\n后台任何图片上传（商品主图、文章封面、站点 Logo）都会存入阿里云 OSS，并通过 CDN 域名访问：\n\n- 源站私有，**回源走 CDN**，OSS 不直接暴露\n- 全国节点加速，官网图片秒开\n- 免费通配符 HTTPS 证书，全链路加密\n\n## 3. 业务数据即官网内容\n\n商品、文章在后台维护后，企业官网**自动同步展示**，无需单独维护两套内容：\n\n![商品管理列表](https://cdn.devlovecode.com/product/242ff4c039cf05ad405196efcb5f8bdd.png)\n\n后台改一行字，官网 5 分钟内更新（ISR 增量静态再生成）。内容团队只管写，技术的事平台全包了。', 'https://cdn.devlovecode.com/product/a348946d68f5d88ee70dd4ef8f6a0023.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 0, 242, 5, '2026-08-04 17:58:28.677', '2026-09-18 20:48:07', NULL),
(6, '1000 元，买不了吃亏买不了上当：一套完整企业管理系统的底气', '500-yuan-worth-it', '花 1000 元部署费，就能拥有涵盖 CRM、审批流、进销存、财务、HRM、官网 CMS 的全套企业管理软件。源码进自家服务器，数据完全归你。算总账，这笔买卖怎么算都不亏。', '# 1000 元，买不了吃亏买不了上当：一套完整企业管理系统的底气\n\n"**1000 元，买不了吃亏买不了上当。**"这句话我们敢喊出来，是有底气的。\n\n## 这套系统，到底值多少钱？\n\n先算一笔账。市面上一套涵盖 **CRM + 审批流 + 进销存 + 财务 + HRM + 官网 CMS** 的企业管理软件，动辄：\n\n- **SaaS 订阅**：按用户/年收费，10 人团队一年大几千到几万；\n- **私有化部署**：一次性授权费普遍在 **5 万到 50 万**之间，还要再付实施费；\n- **功能不全**：很多号称"全模块"的产品，进销存和 CRM 还是两套割裂的系统。\n\n而行简把**整套源码**交付给客户，**软件免费**，只收 **1000 元一次性部署服务费**。省下的不只是钱，更是一次性的安心——**系统部署在你自己账号下的服务器里，数据完全归你，永远不担心供应商跑路或涨价**。\n\n## 1000 元具体买到什么\n\n| 你得到 | 价值 |\n| --- | --- |\n| 全套源码级部署 | 免费，市场价 5 万+ |\n| CRM 客户全生命周期 | 线索、公海、商机、合同、回款一体化 |\n| 可视化审批流设计器 | 拖拽搭流程，零代码 |\n| 进销存 + 财务 + HRM | 一平台覆盖采购、库存、人事、考勤 |\n| 官网 CMS 自动同步 | 内容后台维护，官网实时更新 |\n| 部署、数据初始化、使用培训 | 全程协助，无需运维经验 |\n\n合计仅 **1000 元**，一次付费、长期使用。\n\n## 这买卖怎么算都不亏\n\n- 软件**免费**——我们靠定制服务（1000 元/人天）和口碑活，前期宁可少赚也要先把产品铺出去；\n- 资源是自己的——阿里云服务器、数据库、OSS 都在你名下，随时可以带走、扩容；\n- 不满意可以不用——部署在自己环境，没有任何锁死和隐藏费用。\n\n**1000 元，买不了吃亏，买不了上当，买到的是一套真正属于你自己的企业管理系统。** 一次部署，长期受益。\n\n> 部署只需 2C4G 云服务器一台 + MySQL + OSS + 域名，阿里云账号留 1000 元余额即可覆盖基础开销，资源与备案我们全程协助。\n', 'https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png', 1, 1, '行简团队', 1, NULL, NULL, 0, 1, 51, 1, '2026-08-07 09:48:48.969', '2026-09-18 20:48:07', '2026-08-21 23:00:00.679'),
(7, '一年 SaaS 订阅费 vs 一次性 1000 元：这笔账你会算吗？', 'saas-vs-500', '传统 SaaS 按年订阅、按人收费，几年下来是一笔不小的持续支出。行简一次 1000 元部署费拿下整套系统，源码在自己手里，越用越省。算清楚这笔账，你就知道该选谁。', '> 注：本文为历史定价语境（撰写时定制服务价格为 500 元/人天）。官网现行定制服务价格为 300 元/人天，请以价格说明页为准。\n\n# 一年 SaaS 订阅费 vs 一次性 1000 元：这笔账你会算吗？\n\n很多老板看到"开源软件只收 1000 元部署费"，第一反应是"便宜没好货"。我们先把账算清楚。\n\n## 传统 SaaS 的隐藏账单\n\n以一套主流企业管理 SaaS 为例，按**每用户每年**收费：\n\n| 团队规模 | 单价 | 一年费用 | 三年费用 |\n| --- | --- | --- | --- |\n| 10 人 | 1000 元/人/年 | 10,000 元 | 30,000 元 |\n| 20 人 | 1000 元/人/年 | 10,000 元 | 30,000 元 |\n| 50 人 | 400 元/人/年 | 20,000 元 | 60,000 元 |\n\n这是**持续支出**——只要还用着 SaaS，这笔钱每年都得掏。而且用户数一涨，账单跟着涨；功能模块想多加，还要再按模块加钱。\n\n## 行简：一次付费，长期使用\n\n| 对比项 | 传统 SaaS | 行简 |\n| --- | --- | --- |\n| 费用模式 | 按年/按人头持续付费 | **一次性 1000 元部署费** |\n| 用户数上限 | 受套餐限制 | **不限用户数** |\n| 数据归属 | 在供应商云端 | **完全在自己服务器** |\n| 源码 | 拿不到 | **源码级交付** |\n| 后续支出 | 年年交 | 0（仅按需定制 500 元/人天） |\n\n只看第一年，10 人团队行简就比 SaaS 省下 **9,000 元**；用的越久、人越多，省得越多。**3 年省约 2.9 万，5 年省约 4.9 万**，还不用担心续费涨价。\n\n## 便宜，是因为我们想清楚了\n\n软件是成熟产品，边际成本低，所以软件授权费为零（开源，MIT 协议）。真正收钱的是**定制服务**——客户按自己业务改需求，我们按 500 元/人天帮忙实现。**成交靠的是产品和口碑，不是靠软件费。**\n\n所以，**不要拿"1000 元"和"几万块的 SaaS"比单价，要比就比总账**——哪个让你越用越省、数据越用越安心，答案很清楚。\n\n> 行简，1000 元一次性交钥匙部署，买到的是一套真正省心省钱的完整管理系统。\n', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 1, 1, '行简团队', 1, NULL, NULL, 0, 1, 285, 2, '2026-08-07 09:48:56.863', '2026-10-11 20:50:14.144', NULL),
(8, '数据在自己手里，才谈得上安全：为什么要选源码部署', 'data-ownership', '客户资料、合同金额、员工薪酬——这些核心数据放在别人云上，你睡得着吗？行简把全套源码部署到你的阿里云，数据归属你自己的阿里云账号，没有供应商锁定，没有涨价绑架。1000 元买的是这份踏实。', '# 数据在自己手里，才谈得上安全：为什么要选源码部署\n\n做企业的都明白：**客户资料、合同金额、采购价格、员工薪酬，任何一样泄露出去，都是大麻烦。**\n\n传统 SaaS 模式下，这些最核心的业务数据都存在供应商的云端，你只拥有"使用权"：\n\n- 供应商倒了，数据怎么办？\n- 供应商涨价、改条款，你只能接受？\n- 想换系统、导数据，导出得痛快吗？\n\n## 行简：源码部署，数据归属你自己的账号\n\n我们做的是**私有化交付**——整套系统部署在**客户自己的阿里云账号**下：\n\n- **数据库、OSS 存储都在你名下**，别人碰不到；\n- **数据完全归客户所有**，随时导出、随时带走；\n- **没有供应商锁定**，不喜欢随时可以弃用；\n- **没有续费绑架**，一次 1000 元部署费，之后不再按年收钱。\n\n## 部署在自己环境，反而更自由\n\n很多人担心"私有化是不是很麻烦"。其实行简全程协助，客户几乎不需要运维经验：\n\n| 客户要做的 | 行简协助 |\n| --- | --- |\n| 一台 2C4G 云服务器 | 协助申请、配置、调优 |\n| MySQL 数据库 | 建库建表、数据初始化 |\n| OSS + CDN | 配置存储与加速 |\n| 域名/备案 | 协助申请与备案 |\n\n部署完，系统、数据、代码全在你自己的资源上。**这种安全感，是订阅制 SaaS 给不了的。**\n\n## 1000 元，买的是一份踏实\n\n很多人说 SaaS 方便、省心。但把核心数据托管在别人手里，终究是"心里没底"。行简用 **1000 元**帮你把系统搬回家——**数据在你手里，才谈得上安全，才谈得上真正属于你。**\n\n> 行简：1000 元交钥匙部署费，一套完整开源系统，源码数据全归你。\n', 'https://cdn.devlovecode.com/product/6a4f63050a76fbbfac354b9e975725ba.png', 1, 1, '行简团队', 1, NULL, NULL, 0, 0, 265, 3, '2026-08-07 09:49:04.152', '2026-10-12 09:42:01.497', NULL),
(9, '为什么我们敢说"1000 元买到完整管理系统"？今天把底牌亮给你', 'why-500-card', '功能一个不少、产品成熟可用、靠定制服务盈利、不满意随时能走——这就是我们敢把整套开源系统只收 1000 元交钥匙部署服务费的四个底牌。数据在您自己服务器上，不满意随时停用。', '> 注：本文为历史定价语境（撰写时定制服务价格为 500 元/人天）。官网现行定制服务价格为 300 元/人天，请以价格说明页为准。\n\n# 为什么我们敢说"1000 元买到完整管理系统"？今天把底牌亮给你\n\n常有人问："这么便宜，是不是功能缺胳膊少腿？"今天我们把底牌全部亮出来，让您自己判断。\n\n## 底牌一：功能一个不少\n\n行简不是"轻量版"，而是一套**五脏俱全**的企业管理系统：\n\n| 模块 | 覆盖能力 |\n| --- | --- |\n| CRM | 线索、公海、客户、联系人、跟进、商机、合同、回款 |\n| 审批流 | 可视化设计器、条件分支、会签/或签/依次审批 |\n| 进销存 | 采购、销售、库存、仓库、供应商 |\n| 财务 | 账户、凭证、发票 |\n| HRM | 部门、员工、考勤、薪酬 |\n| CMS | 官网文章、分类、页面，业务数据实时同步 |\n\n**主流 SaaS 的核心能力这里具备；私有化部署该有的数据主权，这里也有。**\n\n## 底牌二：成熟产品，不是实验品\n\n市面上几万块的系统我们做了好几年、叠了很多客户需求才打磨到这个程度。**软件本身已成熟，每多服务一家企业，边际成本很低**——所以软件授权费为零（MIT 开源），只收 1000 元交钥匙部署服务费。\n\n## 底牌三：我们的盈利点在"定制"\n\n软件开源（MIT 协议），那靠什么活？靠**定制服务**。客户业务独特、标准功能满足不了时，我们按 **500 元/人天**帮您实现。**先让产品帮您省钱，您的认可就是我们的招牌。**\n\n## 底牌四：不满意随时走\n\n系统部署在您自己的服务器上，**没有锁死、没有隐藏费用**。用着不合适，随时可以停用，数据还在您手里。**数据在您自己的服务器上，用着不合适随时停用——这才是私有化部署的底气。**\n\n## 1000 元，您买的是\n\n- 一套完整的、可商用的企业管理系统；\n- 一段稳稳的、数据归己的安全性；\n- 一份长期的、越用越省的性价比。\n\n**这就是我们的底气。1000 元交钥匙部署，您拿走一套开源系统，我们就多一个口碑。**\n', 'https://cdn.devlovecode.com/product/327cf85332b04b1ad20a277208135a92.png', 1, 1, '行简团队', 1, NULL, NULL, 0, 1, 254, 4, '2026-08-07 09:49:13.503', '2026-10-11 20:51:30.951', NULL),
(10, '1000 元能买到的完整管理栈：六个模块一网打尽', 'six-modules-500', 'CRM、审批流、进销存、财务、HRM、官网 CMS——六大模块单独订阅一年轻松上万，行简 1000 元一次性全拿下，还不限用户数、源码归你。买得明明白白。', '# 1000 元能买到的完整管理栈：六个模块一网打尽\n\n很多老板问：1000 元到底能买到什么"铁打的"功能？今天用一张图说清楚——行简把企业最常用的**六大模块**装进一套系统里。\n\n## 1. CRM：把客户管得明明白白\n\n线索录入、公海回收、一键转客户，商机按阶段推进，合同关联回款计划。**从"认识客户"到"收到款"，全程留痕。**\n\n## 2. 审批流：流程自己搭\n\n可视化画布上点几下，就能拖出一条请假、报销、合同、报价的审批流。支持会签、或签、依次审批，还能按条件走不同分支。**再也不用求着 IT 改流程。**\n\n## 3. 进销存：货从哪来、到哪去\n\n采购订单、销售订单、库存、仓库、供应商统一管理。**每一笔进出库都有流水，库存告警不担心断货。**\n\n## 4. 财务：账目清清楚楚\n\n账户、凭证、发票统一记账，配合回款计划与回款记录，**钱去哪了、还有多少没收回来，一眼看清。**\n\n## 5. HRM：人事考勤一把抓\n\n部门、员工、职位、考勤打卡、月度汇总、薪酬单，**人事行政的工作量直接减半。**\n\n## 6. 官网 CMS：内容自动上官网\n\nMarkdown 写文章、传产品，**后台一更新，企业官网 5 分钟内同步**，SEO 友好、加载快。\n\n## 六大模块，一套系统，1000 元\n\n| 模块 | 单独买市场价 |\n| --- | --- |\n| CRM | 数千~数万/年 |\n| 审批流 | 数千/年 |\n| 进销存 | 数千~数万/年 |\n| 财务 | 数千/年 |\n| HRM | 数千/年 |\n| 官网 CMS | 数千/年 |\n\n单独订阅加起来一年轻松上万，而行简 **1000 元全部拿下**，还是一次性、不限用户数、源码归你。\n\n**六个模块、一个平台、一次付款。1000 元一次性交钥匙部署，买得明明白白。**\n', 'https://cdn.devlovecode.com/product/a348946d68f5d88ee70dd4ef8f6a0023.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 0, 236, 5, '2026-08-07 09:49:21.267', '2026-10-11 20:51:31.054', NULL),
(11, '从 0 到上线：1000 元部署一套企业管理系统，只需 7 步', 'deploy-7-steps', '确认需求→准备云资源→付 1000 元→源码部署→数据初始化→使用培训→长期陪伴，7 步走完，一套完整管理系统就上线了。全程协助，部署加初始化加培训全含在 1000 元里。', '# 从 0 到上线：1000 元部署一套企业管理系统，只需 7 步\n\n担心"便宜没好货、部署很麻烦"？其实从成交到系统跑起来，只要 7 步，全程我们陪跑。\n\n## 第 1 步：确认需求\n\n告诉我们团队规模、行业、常用模块，我们给出规划建议。**不额外收费，只是聊聊。**\n\n## 第 2 步：准备云资源\n\n阿里云账号准备：一台 **2C4G 云服务器 ECS** + **2C2G MySQL RDS** + **OSS 对象存储** + 一个域名。没经验？**我们全程协助申请、配置与备案。**\n\n## 第 3 步：支付 1000 元部署费\n\n一次性服务费，含部署、数据初始化、使用培训。**没有隐藏费用，没有后续年费。**\n\n## 第 4 步：源码部署上线\n\n我们把整套系统源码部署到**您自己账号的服务器**上，配置数据库、存储、域名、HTTPS。**数据从第一天起就在您手里。**\n\n## 第 5 步：数据初始化\n\n按您的组织架构，初始化部门、员工账号、角色权限，配置好审批流等基础设置。**开箱即可用，而不是空壳。**\n\n## 第 6 步：使用培训\n\n远程演示核心功能，教管理员和员工上手——CRM 怎么跟进、审批流怎么搭、考勤怎么打。**有问题随叫随到。**\n\n## 第 7 步：长期陪伴\n\n部署完不是结束。日常问题、小优化、按需定制（300 元/人天）随时响应。**您只管用，技术的事交给我们。**\n\n## 全程 1000 元，就酱\n\n| 步骤 | 谁来做 | 费用 |\n| --- | --- | --- |\n| 需求确认 | 行简 | 0 元 |\n| 云资源准备 | 客户 + 行简协助 | 阿里云按量 |\n| 部署服务费 | — | **1000 元** |\n| 源码部署 | 行简 | 已含 |\n| 数据初始化 | 行简 | 已含 |\n| 使用培训 | 行简 | 已含 |\n| 长期运维陪伴 | 行简 | 按需 |\n\n**7 步走完，一套属于自己的完整管理系统就在眼前。1000 元一次性交钥匙部署——这是把企业搬上数字化的低门槛方式。**\n', 'https://cdn.devlovecode.com/product/242ff4c039cf05ad405196efcb5f8bdd.png', 1, 1, '行简团队', 1, NULL, NULL, 0, 0, 217, 6, '2026-08-07 09:49:29.280', '2026-10-11 20:50:14.285', NULL),
(12, '让 AI 直接操作你的业务数据：行简的 MCP 协议落地实践', 'mcp-practice', '我们在企业管理系统里实现了 MCP(Model Context Protocol)端点，让 Claude、Cursor、Codex 等 AI 工具能直接读写 CRM 客户、创建合同、查询库存。本文分享实现思路和配置方法。', '# 让 AI 直接操作你的业务数据：行简的 MCP 协议落地实践\n\n如果你用 Cursor、Claude Code 或 Codex 写代码，你一定知道 MCP（Model Context Protocol）——它让 AI 能连接外部工具。但你是否想过：**让 AI 直接连到你的企业管理系统，帮你查客户、建合同、看库存？**\n\n我们在行简里做了这件事。\n\n## MCP 是什么，为什么重要\n\nMCP 是 Anthropic（Claude 的开发商）推出的开放协议，核心很简单：\n\n> **AI 工具 ←→ MCP Server ←→ 你的业务系统**\n\n之前 AI 只能帮你写代码、写文档。有了 MCP，AI 可以**直接操作业务数据**——"帮我查一下张三的合同回款进度""把这条线索转成客户""这周哪些客户该跟进了"。\n\n这不是 demo，是生产可用。\n\n## 我们怎么实现的\n\n行简后端用 Go 写，我们在 Gin 路由上挂了一个 `/mcp` 端点：\n\n```\nPOST https://devlovecode.com/mcp\nAuthorization: Bearer qzt_xxxxxxxxxxxxxxxx\n```\n\n### 认证：API Key\n\nMCP 端点用 **API Key 认证**（`qzt_` 前缀），不走 JWT。用户在后台「个人中心 → API Key」一键生成，key 只存 SHA256 哈希，明文只展示一次。\n\n### 数据权限：和你登录网页一样\n\n关键设计：MCP 请求和网页请求走**同一套数据权限**。你用 zhangsan 的 API Key，AI 查到的客户数据和 zhangsan 登录网页看到的一模一样——**三层权限校验全生效**：\n\n1. **前端路由守卫**——没权限的模块不暴露 MCP 工具\n2. **Casbin RBAC**——API 层拦截无权限的操作\n3. **data_scope 行级过滤**——销售只看自己的客户，经理看团队的\n\n这意味着你可以放心地给 AI 一个低权限的 Key，它不会越权。\n\n### 一键生成客户端配置\n\n用户创建 API Key 后，后台自动生成各客户端的配置：\n\n**Claude Code / Claude Desktop**（`.mcp.json`）：\n```json\n{\n  "mcpServers": {\n    "qzt-erp": {\n      "type": "http",\n      "url": "https://devlovecode.com/mcp",\n      "headers": { "Authorization": "Bearer qzt_xxx..." }\n    }\n  }\n}\n```\n\n**Codex CLI**（`~/.codex/config.toml`）：\n```toml\n[mcp_servers.qzt-erp]\ntransport = "http"\nurl = "https://devlovecode.com/mcp"\nauth_token = "qzt_xxx..."\n```\n\n**Cursor**、**VS Code (GitHub Copilot)** 同样支持，复制即用。\n\n## 实际效果\n\n配置好 MCP 后，在 Claude/Cursor 里直接对话：\n\n- *"帮我看看本周新增的客户"*\n- *"把 X 公司的商机阶段从「初步接触」推进到「方案报价」"*\n- *"这个月的回款汇总是多少？"*\n- *"帮我给跟进超 7 天的线索发个提醒"*\n\nAI 通过 MCP 调用后端接口，返回真实业务数据。**不需要你切到后台手动操作，也不需要写脚本。**\n\n## 为什么这很重要\n\n企业管理软件最大的痛点不是功能少，而是**操作繁琐**。老板想看个数据要找人导 Excel，销售想更新跟进要打开系统点半天。MCP + AI 改变了交互方式——**用自然语言操作业务系统**。\n\n行简是国内较早把 MCP 原生集成进企业管理平台的产品（2026 年 8 月上线）。这不是噱头，是生产环境跑通的。\n\n---\n\n> 想体验？访问 [在线体验](/p/demo) 页面登录后台体验各模块功能（在线体验仅开放页面演示；API Key 与 MCP 直连需要正式账号，可通过[联系我们](/contact)开通）。', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 1, 381, 0, '2026-08-08 16:47:39.058', '2026-09-18 20:48:07', NULL),
(13, '你的 CRM 知道客户付款了吗？聊聊企业软件的"数据孤岛"', 'data-silo', 'CRM 里记了客户信息，进销存里记了订单，财务里记了回款——但它们互相不知道对方的存在。这就是数据孤岛。一套系统全打通，才是企业管理该有的样子。', '# 你的 CRM 知道客户付款了吗？聊聊企业软件的"数据孤岛"\n\n问一个简单的问题：**你的 CRM 系统，能直接看到这个客户有没有付款吗？**\n\n大多数企业的答案是：不能。\n\n## 数据孤岛是怎么产生的\n\n一个典型的 30 人公司，软件栈长这样：\n\n| 用途 | 软件 |\n| --- | --- |\n| 客户管理 | 某 CRM SaaS |\n| 审批流程 | 钉钉/飞书 |\n| 进销存 | 某进销存 SaaS |\n| 财务记账 | 金蝶/用友 |\n| 人事考勤 | 钉钉考勤 |\n| 内部沟通 | 微信群 |\n\n每套系统都是独立的，数据不互通。于是出现了这些场景：\n\n- **销售**在 CRM 里跟进了 3 个月的客户签了合同，但**不知道财务有没有收到首付款**\n- **采购**下了采购单，但**仓库系统里看不到**，只能手动复制\n- **老板**想知道"这个月哪个客户回款最多"，得让**三个人分别从三个系统导 Excel 再拼**\n- **新员工**入职要开 **5 个系统账号**，记 5 套密码\n\n这就是数据孤岛。每个系统单看都没问题，合在一起就是灾难。\n\n## 数据孤岛的真正代价\n\n你以为代价是"效率低"？不，**真正的代价是你做不出正确的决策**。\n\n- 客户已付款但销售不知道，继续催款 → **客户体验差**\n- 库存已售罄但销售还在接单 → **违约风险**\n- 某产品销量很好但采购看不到数据 → **断货**\n- 老板等月报才知道问题，但问题已经发生了两周 → **决策滞后**\n\n**数据不通，本质上是让企业在蒙眼狂奔。**\n\n## 一套系统 vs 五套 SaaS\n\n行简的思路很简单：**把 CRM、审批、进销存、财务、HRM、OA 放进一个系统**。\n\n| 场景 | 5 套 SaaS 拼凑 | 行简一体化 |\n| --- | --- | --- |\n| 客户签了合同 | 手动复制到进销存建销售单 | 合同自动关联，一键生成 |\n| 客户付款了 | 财务记账，销售不知道 | 回款记录自动同步，销售实时看到 |\n| 请采购审批 | 审批系统批完，再手动去采购系统下单 | 审批通过直接触发采购流程 |\n| 新员工入职 | 开 5 个账号 | 开 1 个账号，按角色配权限 |\n| 老板看数据 | 三个人导 Excel 拼 | 打开工作台，实时看全盘 |\n\n**一个数据库，一套权限，一张工作台。** 这不是"功能多"，而是"数据通"。\n\n## 私有化部署：数据归你，不归 SaaS 厂商\n\n还有一个很多人忽略的问题：**用 SaaS，你的客户数据、合同金额、财务数据都在别人服务器上**。\n\nSaaS 厂商可以：\n- 看到你的全部业务数据\n- 涨价时你没有议价权（数据在人家手里）\n- 哪天倒闭了，你的数据可能拿不回来\n\n行简选择**私有化部署**：源码部署到你自己的服务器，数据完全归你。不满意可以随时迁走，没有任何锁定。\n\n## 1000 元，让数据真正流通起来\n\n行简是**开源软件**（MIT 协议），软件本体无授权费；如需帮助部署，一键式交钥匙服务收取 **1000 元费用**。不限用户数，不限模块。\n\n你得到的是：\n- 13 个业务模块全部打通的一体化系统\n- 部署在自己服务器上的私有化数据\n- 可按需定制的源码级交付\n\n**当你的 CRM 能直接看到回款、你的审批能直接驱动采购、你的老板打开一个页面就能看到全盘——这才是企业管理该有的样子。**\n\n---\n\n> 告别数据孤岛，从一个系统开始。[在线体验 →](/p/demo)', 'https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png', 1, 1, '行简团队', 1, NULL, NULL, 0, 1, 426, 0, '2026-08-08 16:48:07.188', '2026-10-09 11:22:14.106', NULL),
(14, '150+ 张表、13 个模块、500+ 个 API：行简的完整技术架构', 'tech-stack', 'Go 1.25 + Gin + GORM + React 19 + TypeScript + Next.js 15。150+ 张表、13 个模块、500+ 个 API、三层权限体系、MCP 原生支持。一套完整的、生产级的企业管理平台技术架构。', '# 150+ 张表、13 个模块、500+ 个 API：行简的完整技术架构\n\n如果你是一个独立开发者或 ISV，正在给客户交付企业管理系统，你可能面临一个选择：\n\n1. **从零开发**——6 个月起步，踩无数坑\n2. **基于开源项目二开**——但大部分开源 ERP 要么太重（Odoo），要么太旧（技术栈过时），要么不完整（只有 CRM 没有财务）\n\n行简是第三个选择：**一套现代化的、完整的、可直接交付的企业管理平台。**\n\n## 技术栈\n\n| 层 | 技术选型 | 为什么选 |\n| --- | --- | --- |\n| **后端** | Go 1.25 + Gin + GORM | 编译型、高并发、单二进制部署 |\n| **权限** | Casbin RBAC | 成熟的策略引擎，支持 API 级权限 |\n| **缓存** | Redis | 会话、限流、字典缓存 |\n| **管理后台** | React 19 + TypeScript + Ant Design Pro | 企业级 UI 组件库，CRUD 页面开发极快 |\n| **官网** | Next.js 15 + Tailwind CSS | SSR/ISR，SEO 友好 |\n| **移动端** | React 19 + Ant Design Mobile | H5 适配 |\n| **数据库** | MySQL (utf8mb4) | 生产成熟 |\n\n**单仓多项目**：后端、管理后台、官网、移动端在一个 git 仓库里，统一管理，没有微服务的运维复杂度。\n\n## 13 个业务模块\n\n每个模块都是**生产可用**的完整实现（不是 PPT）：\n\n| 模块 | 路由数 | 核心能力 |\n| --- | --- | --- |\n| CRM | 125 | 线索→客户→商机→合同→回款 全生命周期 |\n| 系统 | 70 | 用户/角色/菜单/字典/API/Casbin 权限 |\n| HRM | 49 | 部门/员工/考勤/薪酬/绩效/招聘 |\n| PSI | 47 | 采购/销售/库存/退货/资产/报表 |\n| 企业应用 | 25 | 消息/公告/定时任务/日志 |\n| CMS | 29 | 文章/分类/单页/标签 |\n| OA | 17 | 报销/借款/差旅 |\n| 审批 | 13 | 可视化流程设计器，条件分支/会签/或签 |\n| 财务 | 13 | 会计科目/凭证/应收应付/发票/报表 |\n| 项目 | 10 | 项目/任务/状态流转 |\n| 仪表盘 | 23 | 核心指标/趋势图/漏斗/分布图 |\n| AI | 7 | AI 助手/MCP Server |\n| API | 23 | BI 报表聚合 |\n\n## 三层权限体系\n\n这是最值得说的部分。不是简单的"有没有权限"，而是**纵深防御**：\n\n```\n请求 → ① 前端路由守卫（菜单无权限 → 404 页面）\n     → ② Casbin RBAC（API 无权限 → 403）\n     → ③ data_scope 行级过滤（按 owner_id / dept_id 过滤数据行）\n```\n\n**data_scope 支持 4 种范围**：\n- `1` 全部数据（超管）\n- `3` 本部门数据\n- `4` 本部门及子部门（主管）\n- `5` 仅本人数据\n\n这套权限是**在数据层强制执行的**，不是前端隐藏按钮那种假权限。我们在生产环境用 6 个角色 × 56 个测试点验证过，无越权。\n\n## MCP 原生支持\n\n后端内置 MCP Server（Streamable HTTP），AI 工具（Claude / Cursor / Codex）可以直接连接：\n\n- 端点：`POST /mcp`\n- 认证：API Key（`qzt_` 前缀）\n- 权限：MCP 请求和网页请求走**同一套 data_scope + RBAC**\n\n这是目前国产 ERP 里极少数原生集成 MCP 的。\n\n## 部署方式\n\n**单二进制 + 静态文件**，极简部署：\n\n```bash\n# 后端\nGOOS=linux GOARCH=amd64 go build -o qzt-server ./cmd/server\n\n# 前端\npnpm build  # → dist/ 纯静态\n\n# 部署\nsystemctl start qzt-server   # 后端\nnginx serve dist/             # 前端\n```\n\n生产环境只需 **2C4G 服务器 + MySQL + OSS**，总成本极低。\n\n## 对 ISV / 开发者意味着什么\n\n如果你在给客户交付企业管理系统：\n\n1. **不用从零开始**——150+ 张表、500+ 个 API 全部现成\n2. **可以按需裁剪**——不需要的模块删掉不影响其他模块\n3. **可以深度定制**——源码级交付，改什么都行\n4. **1000 元就能交付**——部署成本极低，客户容易接受\n\n**这不是一个 demo，是一个跑在生产环境、经过权限测试、有真实客户的系统。**\n\n---\n\n> 技术问题交流 / ISV 合作：shichenyang@devlovecode.com\n> \n> [在线体验 →](/p/demo)', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 1, 488, 0, '2026-08-08 16:48:31.361', '2026-10-12 09:27:23.310', NULL),
(15, '测试文章-CMS创建', 'CMS', '测试用的CMS文章', '# 测试文章\n\n这是一篇用于验证 CMS 文章创建功能的测试文章。', '', 1, 1, 'admin', 0, NULL, NULL, 0, 0, 0, 1, '2026-08-12 12:08:45.011', '2026-08-21 22:58:07.493', NULL),
(19, '复现测试文章', '', '', '', '', 1, 1, 'admin', 0, NULL, NULL, 0, 0, 0, 0, '2026-08-22 17:39:49.064', '2026-08-22 17:39:49.064', '2026-08-22 17:39:49.206'),
(20, 'GEO 是什么？生成式引擎优化入门，与行简官网的完整落地', 'geo-practice', '越来越多用户直接问 ChatGPT、Perplexity、豆包选型建议,AI 引用谁谁就获得流量。GEO(生成式引擎优化)就是让内容更容易被 AI 引用的方法论。本文讲清 GEO 与 SEO 的区别,并拆解行简官网已上线的完整 GEO 实现:FAQ+结构化数据、llms.txt、全站 Markdown 镜像、AI 爬虫放行。', '# GEO 是什么？生成式引擎优化入门，与行简官网的完整落地\n\n最近半年，一个新词在企业软件圈出现频率越来越高：**GEO**。\n\n它不是地理定位（那是 LBS），而是 **Generative Engine Optimization，生成式引擎优化**——让网站内容更容易被 ChatGPT、Perplexity、豆包、Kimi 这类 AI 搜索/问答引擎**抓取、理解并引用**的一整套优化手段。\n\n为什么它突然重要？看一组使用习惯的变化：\n\n- 过去用户找软件，先去搜索引擎搜「CRM 哪家好」，点开前 10 条结果自己比\n- 现在越来越多用户直接问 AI：「适合 30 人团队的客户管理系统推荐一下？价格多少？能私有化部署吗？」\n\n**AI 的回答只会引用它抓取到的内容。它引用了谁，谁就获得了这次「搜索流量」。** GEO 做的，就是提高被引用的概率。\n\n## GEO 和 SEO 有什么区别\n\n两者目标一致（让内容被看见），但玩法不同：\n\n| 维度 | SEO（搜索引擎优化） | GEO（生成式引擎优化） |\n| --- | --- | --- |\n| 优化对象 | Google/百度等搜索排名 | ChatGPT/Perplexity/豆包等 AI 回答 |\n| 内容消费者 | 人类用户点链接 | 大模型抓取 → 理解 → 复述 |\n| 关键信号 | 外链、关键词、页面权重 | 事实密度、结构化、机器可读性 |\n| 典型载体 | HTML 页面 | Markdown、结构化数据（JSON-LD）、llms.txt |\n| 衡量方式 | 排名 / 点击量 | 被引用率 / 提及率 |\n\n一句话总结：**SEO 优化给「爬虫排序」看，GEO 优化给「大模型」看。** 模型偏爱的内容和人类不完全一样——它喜欢结构清晰、事实明确、可以直接摘录进回答的文本。\n\n## AI 引擎更愿意引用什么样的内容\n\n从各家生成式引擎的抓取与引用行为看，有几条共识：\n\n1. **问答形态**：一问一答是最容易被直接复述进 AI 回答的内容形态\n2. **结构化数据**：schema.org 标记（如 FAQPage）让模型无需猜测页面结构\n3. **机器可读格式**：Markdown 比嵌套 HTML 干净得多，token 成本低、歧义少\n4. **允许抓取**：robots.txt 不放行 AI 爬虫，一切都是空谈\n5. **事实密度**：明确的价格、规格、数字，比营销形容词更容易被引用\n\n## 行简官网做了什么\n\n上面五条，我们逐条落地了。这不是规划图，全部已上线在生产官网（devlovecode.com）：\n\n### 1. FAQ 常见问题页 + 结构化数据\n\n- FAQ 内容在后台「站点设置」里维护，官网自动同步，运营无需改代码\n- `/faq` 页面用原生 `<details>/<summary>` 服务端直出，无 JS 依赖，任何爬虫都能完整读到全部问答\n- 同步输出 **FAQPage JSON-LD**（schema.org 标准），与页面可见内容严格一致——是 AI 搜索引擎普遍优先引用的结构化标记\n- 已预置产品定位、价格、私有化部署、AI 能力、数据安全等 10 个高频问题\n\n### 2. llms.txt + llms-full.txt\n\n遵循 [llmstxt.org](https://llmstxt.org) 规范的两个入口：\n\n- `/llms.txt`：站点总览，列出全部 Markdown 板块入口，AI 由此发现整站内容\n- `/llms-full.txt`：**全站内容合集**——产品（含价格）、文章、团队、合作伙伴、FAQ、公司介绍打包成一个 Markdown 文件，AI 一次请求即可消化整站\n\n### 3. 全站 Markdown 镜像（/md/*）\n\n每个页面都有对应的 Markdown 版本：\n\n| 网页版 | Markdown 版 |\n| --- | --- |\n| /products、/products/:id | /md/products、/md/products/:id |\n| /news、/news/:slug | /md/news、/md/news/:slug |\n| /faq | /md/faq |\n| /about、/team、/partners | /md/about、/md/team、/md/partners |\n\n同时通过 HTML `<link rel="alternate" type="text/markdown">` 向爬虫声明 Markdown 版本地址，canonical 指向网页版避免重复收录。你正在读的这篇文章，也有对应的 `/md/news/geo-practice` 版本。\n\n### 4. robots.txt 显式放行 AI 爬虫\n\n逐个声明放行 12 个主流 AI 爬虫：GPTBot、OAI-SearchBot、ChatGPT-User（OpenAI）、ClaudeBot（Anthropic）、PerplexityBot、Google-Extended（Gemini）、Applebot-Extended（Apple Intelligence）、Bytespider（字节/豆包）、CCBot（多数 LLM 训练语料的上游）等。虽然通配符已放行，但逐个显式声明，可防止未来收紧通配规则时误伤 AI 引擎。\n\n### 5. sitemap.xml 全量收录\n\nsitemap 除了网页版路由，还收录了全部 Markdown 入口与详情镜像（/md/*），AI 爬虫沿着 sitemap 就能拿到完整的机器可读内容清单。\n\n### 6. 内容本身按「可引用」标准写\n\n- FAQ 采用一问一答，答案可直接被 AI 摘录\n- 产品价格、部署要求、模块清单全部表格化、数字化\n- 技术文章给出确切的模块数、API 数、表数，而不是形容词\n\n## 给同类产品的启示\n\n如果你也在做企业软件官网，GEO 的起步成本其实很低：\n\n1. robots.txt 放行 AI 爬虫——10 分钟\n2. 把核心信息整理成 FAQ，加上 FAQPage 结构化数据——半天\n3. 输出 llms.txt，有条件就做全站 Markdown 镜像——一天\n4. 写内容时多给事实、少给形容词——习惯问题\n\nAI 搜索的流量分配才刚开始，早做的先被引用。**当客户问 AI「1000 元能买到什么样的企业管理系统」时，我们希望答案是行简。**\n\n---\n\n> 想亲自验证？打开 https://devlovecode.com/llms.txt 看看 AI 视角下的行简，或访问 [在线体验](/p/demo) 直接试用系统。', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 2, 1, '行简团队', 1, NULL, NULL, 0, 1, 307, 0, '2026-09-16 10:53:46.499', '2026-10-10 17:50:29.676', NULL),
(21, '行简桌面客户端发布：Tauri 2 原生壳，macOS 先行', 'desktop-release', '行简桌面客户端 v1 正式发布：Tauri 2（Rust）原生壳 + 完整复用管理后台前端，独立窗口 + 系统托盘常驻，macOS 先行。装完即用，与 Web 后台同一账号同一数据。', '# 行简桌面客户端发布：原生窗口 + 托盘常驻，macOS 先行\n\n行简又多了一种打开方式。桌面客户端 v1 正式发布：基于 **Tauri 2** 的原生桌面壳，完整复用 Web 管理后台前端，一个安装包，装完即用。\n\n## 桌面端是什么\n\n一句话：**把整套行简管理后台装进一个原生 App**。\n\n- CRM、审批流、进销存、财务、HRM、OA……后台全部模块，桌面端一个不少\n- 独立应用窗口 + 系统托盘常驻，不用再在一堆浏览器标签页里找后台\n- 同一账号、同一份数据：数据源仍是同一个后端，网页端和桌面端看到的内容实时一致\n\n## 技术实现\n\n| 项 | 选型 |\n| --- | --- |\n| 桌面壳 | Tauri 2（Rust） |\n| 前端 | React 19 + TypeScript + antd 5（与管理后台同源） |\n| 数据源 | qzt-go-server（与 Web 后台 / 移动 H5 同一后端） |\n| 首发平台 | macOS（.app / .dmg） |\n\n选 Tauri 而不是 Electron，理由很简单：**安装包小、内存占用低**。Rust 壳只有几 MB，业务前端整体复用管理后台代码——功能零重写，体验不打折。\n\n## 几个贴心细节\n\n- **默认直连生产**：安装即可登录使用，无需任何配置\n- **本地联调友好**：API 基址可配置，开发时一键切到本地后端\n- **托盘常驻**：关掉窗口应用还在，后台消息不打断工作流\n- **独立应用图标**：任务栏 / Dock 一眼认出行简\n\n## 路线图\n\n- 自动更新：更新包走 CDN，应用内一键升级\n- 原生系统通知：审批、消息直达 macOS 通知中心\n- Windows 版本打包\n- 关闭窗口隐藏到托盘（可配置）\n\n## 怎么获取\n\n桌面客户端随私有化部署一并交付：**开源软件本体无授权费，如需帮助部署，一键式交钥匙服务收取 1000 元费用**，Web 管理后台、移动 H5、桌面客户端一起给你，源码级交付到你自己的服务器。\n\n> 已部署的老客户想用桌面端？联系我们，直接发安装包。\n>\n> [在线体验 →](/p/demo)', 'https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png', 1, 1, '行简团队', 1, NULL, NULL, 0, 1, 212, 0, '2026-09-22 11:23:20.029', '2026-10-09 11:22:14.515', NULL),
(22, '2026 免费 CRM 系统推荐：SaaS 免费版、开源私有化怎么选', 'free-crm-2026', '免费 CRM 分三类：SaaS 免费版、开源私有化、免费增值。本文对比行简、悟空、简信、Zoho、HubSpot、简道云、EspoCRM、Odoo 等主流产品的免费方式与限制，给出按场景的选型建议与避坑清单。', '# 2026 免费 CRM 系统推荐：SaaS 免费版、开源私有化怎么选\n\n**先说结论：免费 CRM 分三类——SaaS 免费版（注册即用、限人数）、开源私有化（不限人数、需自己部署）、免费增值类（基础免费+高级付费）。3 人以内的小团队选 SaaS 免费版最省事；人数会增长、在意数据安全、需要二次开发的团队，选开源私有化更划算。**\n\n> 各家免费政策调整频繁，本文数据截至 2026-09，具体以各官方页面为准。\n\n## 主流免费 CRM 一览\n\n| 产品 | 免费方式 | 主要限制 | 适合谁 |\n| --- | --- | --- | --- |\n| **行简 CRM** | 开源软件（MIT 协议），软件授权费为零，不限人数 | 需自备一台 2核4G 服务器，自己部署（或买 1000 元交钥匙部署） | 数据要自主、人数会增长、想要 CRM+进销存+财务一体化的团队 |\n| 悟空 CRM | 有免费云版 + 开源版 | 免费云版部分高级功能受限；开源版需自行部署 | 想要国内云端免费版起步的团队 |\n| 简信 CRM | 免费版限 3 账号 | 超 3 人付费；数据在厂商云端 | 3 人以内微型团队 |\n| Zoho CRM | 免费版限 3 用户、约 5000 条记录 | 数据量与高级自动化受限 | 外贸、轻量使用 |\n| HubSpot CRM | 免费版约 2 用户、1000 联系人 | 中文本地化一般，国内访问慢 | 外贸/英文团队 |\n| 简道云 | 免费版可自建表单应用 | 需要自己搭，不是现成 CRM | 业务特殊、想自己拼应用的团队 |\n| EspoCRM | 开源免费（AGPL） | 界面与文档偏英文，需自行部署 | 有技术能力、偏海外的团队 |\n| Odoo 社区版 | 开源免费 | 系统重、资源消耗大、本地化成本高 | 有 IT 团队的中大型企业 |\n\n## 三个高频问题\n\n### 免费的 CRM 到底"免"在哪\n\n- **SaaS 免费版**免的是软件订阅费，但通常限人数（2~3 人）、限数据量、限高级功能。人数一涨就要按年付费，常见价格几百到上千元/人/年。\n- **开源免费**免的是软件授权费，且不限人数。代价是需要一台自己的服务器（云服务器约几百元/年）和一次部署。**团队越大、用得越久，省得越多。**\n- **免费增值类**用免费功能引流，核心场景（自动化、报表、API）往往在付费墙后面。\n\n### 私有化部署很难吗\n\n比想象中简单。以行简为例：一台 2 核 4G 的 Linux 云服务器 + MySQL + Redis，后端是单个 Go 二进制，前端是纯静态文件，懂技术的半天能跑通；不懂技术可以买交钥匙部署服务（行简 1000 元，含环境搭建、部署上线、数据初始化和培训）。\n\n### 数据放在哪更重要\n\nSaaS 免费版的数据存在厂商云端，导出权限、停服风险、涨价被动都要提前考虑。开源私有化方案（行简、EspoCRM、Odoo）数据在自己服务器，业务数据不经过第三方，合同、客户、财务这类敏感数据尤其值得考虑这一点。\n\n## 选型建议（按场景对号入座）\n\n- **3 人以内、不想碰服务器** → 简信 / Zoho 免费版\n- **人数会增长、不想按人头交订阅费** → 行简（开源软件，不限人数）\n- **客户数据敏感，要求私有化** → 行简 / EspoCRM\n- **要的不止 CRM，还有进销存、财务、审批、人事** → 行简（13 个模块一体化，一个库天然打通）\n- **业务流程特殊，现成 CRM 满足不了** → 简道云自建，或行简源码级二次开发\n\n## 避坑提醒\n\n1. 免费版先看**人数与数据量上限**，再算 3 年后的总成本；\n2. 确认**数据导出权限**，防止换系统时客户资料带不走；\n3. 开源 = 无软件费，但服务器、运维、安全要自己承担，没有技术人手就买部署服务；\n4. 试用期就把真实业务流程跑一遍，别只看功能列表。\n\n---\n\n> 行简 CRM：开源软件（MIT），13 个模块一体化，支持私有化部署与 AI（MCP）直连。[在线体验 →](/p/demo)｜官网 <https://devlovecode.com>', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 3, 1, '行简团队', 1, NULL, NULL, 0, 1, 182, 0, '2026-09-24 21:26:59.386', '2026-10-09 11:23:21.921', NULL),
(23, '开源私有化 CRM 怎么选：行简 / 悟空 CRM / EspoCRM / Odoo 对比', 'open-source-crm-comparison', '行简、悟空CRM（现行 Java 分布式版）、EspoCRM、Odoo 四个开源/私有化 CRM 方案横向对比：开源协议、技术栈、部署物形态（二进制/jar/明文源码）、模块完整性、部署难度与 AI 集成，附四个典型选型场景与常见问题。', '# 开源私有化 CRM 怎么选：行简 / 悟空 CRM / EspoCRM / Odoo 对比\n\n**先说结论：想要"CRM 之外还有进销存、财务、审批、人事"的一体化平台、中文团队使用、希望二次开发成本低，选行简；只要纯 CRM 且团队有英文运维能力，EspoCRM 够用；需要完整 ERP 生态且有专职 IT 团队，看 Odoo。**\n\n> 各项目开源协议与功能以官方仓库最新版本为准，本文数据截至 2026-09。\n\n## 四个开源方案对比\n\n| 维度 | 行简 | 悟空 CRM | EspoCRM | Odoo 社区版 |\n| --- | --- | --- | --- | --- |\n| 开源协议 | MIT（宽松，可商用闭源二开） | 以官方仓库为准 | AGPL | LGPL（社区版） |\n| 技术栈 | Go + Gin + GORM / React 19 | Java 分布式微服务（现行主力；老 PHP 版已停更） | PHP | Python |\n| 定位 | 一体化管理平台（CRM+进销存+财务+HRM+OA 等 13 模块） | CRM 为主 | 纯 CRM | 一体化 ERP（重） |\n| 中文支持 | 原生中文，国内团队开发 | 原生中文 | 偏英文 | 需配置语言包与本地化 |\n| 部署方式 | 单 Go 二进制 + 静态文件，2核4G 服务器即可 | 微服务多组件 + 中间件，4核16G 起的部署实践 | LAMP 环境 | 组件多，资源消耗大 |\n| 部署物形态 | 编译二进制（不可反编译） | jar 包（可反编译） | 明文源码 | Python 源码 |\n| 移动端 | 原生 iOS/Android App + H5 | App | 移动网页 | App（部分模块） |\n| AI 集成 | 原生 MCP Server，AI 助手可直连操作业务数据（500+ API） | — | — | 需自行开发对接 |\n| 典型用户 | 中小企业私有化交付、ISV 二开 | 国内中小企业 | 海外小团队 | 中大型企业 |\n\n选型时留意一个信息差：网上能搜到的悟空 CRM PHP 版本是很早以前的版本，已非主力；现行的 Java 版为分布式微服务架构，注册中心、网关、多个服务实例加中间件都要跑起来，服务器资源要求与单体架构不在一个量级。\n\n## 怎么选：四个常见场景\n\n### 场景一：客户数据不能放第三方云端\n\n直接排除 SaaS。上面四个都能私有化，差别在部署难度：行简后端是单个 Go 二进制，前端纯静态文件，一台 2核4G 云服务器半天跑通；Odoo 需要跑起多个组件，对服务器配置和运维经验要求最高。\n\n### 场景二：除了 CRM，还想顺手把进销存、财务、审批、人事管起来\n\n这是行简和另外三家的本质差异。行简是 13 个模块一个数据库：合同签了能直接生成销售单，回款自动同步到财务，审批通过直接驱动采购——数据天然互通，不用做集成。EspoCRM 是纯 CRM；悟空 CRM 以 CRM 为主；Odoo 模块虽多，但社区版各模块深度不一，实施复杂度高。\n\n### 场景三：以后要做二次开发、和自有系统集成\n\n看协议和 API：行简用 **MIT 协议**（最宽松，商用闭源二开无义务开源），内置 500+ REST API 与 MCP Server，AI 工具（Claude/Cursor）凭 API Key 可直接操作业务数据；EspoCRM 的 AGPL 协议对二开后分发有传染性要求；Odoo 功能强但定制要懂其 ORM/框架体系，开发成本高。\n\n### 场景四：没有专职运维\n\n行简提供 1000 元交钥匙部署（环境搭建+部署上线+数据初始化+培训）与 1000 元/3 个月维保；其他开源项目一般需要自己雇人或找服务商。\n\n## 常见问题\n\n**开源 CRM 真的免费吗？**\n软件授权费为零，但服务器（几百元/年起的云主机）、部署人力、后续运维是真实成本。没有技术人手的团队，建议直接购买厂商部署服务，总成本依然远低于 SaaS 按人头年费。\n\n**MIT 和 AGPL 有什么区别？**\nMIT 几乎无限制：可以改完闭源商用；AGPL 要求修改后通过网络提供服务时也开放源代码。给客户做交付或内部深度二开，MIT 更省心。\n\n**部署物是源码还是程序，有区别吗？**\n有。PHP 部署后服务器上就是明文源码，任何有服务器权限的人都能拿到完整实现；Java 的 jar 可以被 jadx 等工具反编译（GraalVM 原生镜像可解但现有发行版鲜有采用）；Go 编译产物是二进制，不存在这两种问题。对 ISV 私有化交付或在意运行态保护的企业，这一点值得纳入对比。\n\n**数据量大了性能怎么办？**\n行简后端是编译型 Go 单二进制，MySQL 单库支撑中小企业数据量没有压力；行简生产环境实测 150+ 张表、500+ API 全量可用。\n\n---\n\n> 行简 CRM：MIT 开源、一体化 13 模块、原生中文、支持 AI 直连。[在线体验 →](/p/demo)｜源码 <https://github.com/Gyv12345/qzt>', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 3, 1, '行简团队', 1, NULL, NULL, 0, 1, 408, 0, '2026-09-24 21:27:32.383', '2026-09-25 11:05:52.040', NULL),
(24, '企业管理系统一年要花多少钱：SaaS 订阅 vs 私有化部署总成本对比', 'crm-tco-comparison', '20 人团队用 SaaS CRM 一年约 1.4万~2.4万且年年交，行简为开源软件（MIT）、一次性 1000 元交钥匙部署服务费+服务器钱。本文按 3 年总成本逐项对账，并说明什么情况下仍应选 SaaS。', '# 企业管理系统一年要花多少钱：SaaS 订阅 vs 私有化部署总成本对比\n\n**先说结论：20 人团队用主流 SaaS CRM，一年订阅费通常在 6000~24000 元，且年年要交、人数越多越贵；私有化方案行简本身是开源软件（MIT），一次性投入是 1000 元交钥匙部署服务费 + 一台约 600~1200 元/年的云服务器，第二年起只剩服务器钱。用得越久、人数越多，差距越大。**\n\n> 各 SaaS 定价以官方页面为准（本文按 2026-09 公开价格区间估算）；行简价格来自官网。\n\n## 一笔账：20 人团队，3 年总成本\n\n| 成本项 | SaaS CRM（按 720~1200 元/人/年估） | 行简（私有化） |\n| --- | --- | --- |\n| 软件费用/年 | 14400~24000 元 | **0 元**（MIT 开源） |\n| 部署 | 无需部署 | 1000 元（一次性交钥匙部署，可自行搭建省掉） |\n| 服务器/年 | 0（数据在厂商云端） | 约 600~1200 元（2核4G 云服务器） |\n| 维保（可选） | — | 1000 元/3 个月（可选，不上维保也能用） |\n| **3 年合计** | **约 4.3 万~7.2 万** | **约 2800~8400 元** |\n\n人数减半（10 人）或翻倍（40 人），结论方向不变：SaaS 成本随人数线性增长，私有化的软件费用恒为零。\n\n## SaaS 的钱都花在哪了\n\n按人头订阅模式下，你付的不只是功能：厂商的服务器、带宽、销售费用和利润都在里面。而其中最贵的往往是"人数"——CRM 这种全员要用的系统，20 人团队每加一个人就是一年几百到上千元的新增成本。\n\n## 私有化的钱花在哪了\n\n| 项目 | 说明 | 花费 |\n| --- | --- | --- |\n| 云服务器 | 2核4G 起步（阿里云/腾讯云），企业自备 | 约 600~1200 元/年 |\n| 软件本身 | MIT 开源软件，无授权费 | 0 元 |\n| 交钥匙部署（可选） | 环境搭建+部署上线+数据初始化+使用培训 | 1000 元一次性 |\n| 二次开发（可选） | 定制功能 | 300 元/人天 |\n| 维保（可选） | 上线后问题第一时间响应 | 1000 元/3 个月 |\n\n## 除了钱，还有两笔隐形账\n\n**数据资产**：SaaS 模式下客户资料、合同、财务数据存在厂商云端，停服、涨价、导出限制都是风险；私有化部署后数据在自己服务器，业务数据不经过任何第三方。\n\n**集成成本**：CRM、进销存、财务分开买 SaaS，光是三套系统对账就要人肉导 Excel。行简 13 个模块一个数据库——合同生成销售单、回款自动进财务、审批驱动采购，天然打通，这笔集成费 SaaS 方案往往省不掉。\n\n## 什么情况下仍然选 SaaS\n\n公平地说，两种情况 SaaS 更合适：① 团队只有 2~3 人，不愿碰任何服务器，用免费版就够（如简信 3 账号免费版、Zoho 免费版）；② 业务高度在线协同、深度依赖某 SaaS 生态（如外贸团队绑定 HubSpot 邮件营销）。\n\n其余场景——尤其是人数 10+、用年会续费、数据敏感、想要 CRM 之外的模块——私有化的总成本曲线第二年就反超，且永远不用再付软件费。\n\n---\n\n> 行简：一体化企业管理平台，13 模块开源软件（MIT），交钥匙私有化部署服务 1000 元。[在线体验 →](/p/demo)｜官网 <https://devlovecode.com>', 'https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png', 3, 1, '行简团队', 1, NULL, NULL, 0, 0, 393, 0, '2026-09-24 21:28:03.252', '2026-10-09 11:23:21.713', NULL),
(25, '自建 CRM 需要多高的服务器配置？主流开源 CRM 最低部署配置对比', 'crm-server-requirements', '同为最基础的部署：行简（Go 单二进制）2核4G + MySQL + Redis 即可，部署物不可反编译；悟空 CRM 现行 Java 版是分布式微服务，4核16G 起步（老 PHP 版已停更）；PHP 系部署物即明文源码；Odoo 生产建议 4核8G 起。从开发语言、运行组件与源码保护三个角度对比主流开源 CRM。', '# 自建 CRM 需要多高的服务器配置？主流开源 CRM 最低部署配置对比\n\n**先说结论：同样是"最基础的部署"，行简（Go）只要一台 2核4G 服务器 + MySQL + Redis，部署物是 1 个编译好的二进制文件；悟空 CRM 现行的 Java 版是分布式微服务架构，4核16G 起步；EspoCRM 等 PHP 系配置虽低，但部署物就是明文源码，登上服务器就能拿到全部代码；Odoo（Python）生产环境社区普遍建议 4核8G 起。语言决定运行时，运行时决定服务器账单、运维复杂度，以及——源码安不安全。**\n\n> 各项目配置要求以官方文档为准；本文按 2026-09 各官方文档与社区实践整理。\n\n## 为什么"用什么语言写的"很重要\n\n自建 CRM 的服务器成本与交付形态，几乎完全由开发语言决定：\n\n- **Go**：编译成单个静态二进制，没有解释器、没有虚拟机，进程内存以几十 MB 计；升级 = 替换一个文件 + 重启；部署物是二进制，**无法像源码那样被直接阅读和提取**\n- **PHP**：源码解释执行，需要 Nginx/Apache + PHP-FPM 常驻进程池和一串扩展；更要命的是**源码即部署物**——服务器上跑的就是一行行明文代码\n- **Python**（Odoo）：常驻多个 worker 进程，重 ORM，并发上来后内存增长明显\n- **Java**：标准部署为 jar 包 + JVM，启动即占 1~2G 堆内存。Java 17/21+ 虽然可以用 GraalVM 原生镜像编译成二进制，但反射配置、构建资源、生态兼容都有额外成本，现有开源 CRM 发行版几乎仍是 jar 交付——而 jar 包用 jadx 等工具**可以反编译出源码**\n\n## 最基础部署：各产品需要跑什么、要什么配置\n\n| 产品 | 语言 | 最小部署要跑的组件 | 最低/建议配置（参考） | 部署物形态 |\n| --- | --- | --- | --- | --- |\n| **行简** | Go | 1 个后端二进制 + MySQL 8 + Redis + 静态前端文件 | **2核4G**（官方最低） | **编译二进制，无法反编译** |\n| 悟空 CRM（现行 Java 版） | Java（分布式微服务） | 注册中心、网关、多个微服务 + MySQL + Redis（ES、消息队列等中间件） | **4核16G 起**（分布式架构所必需） | jar 包（可反编译） |\n| 悟空 CRM（老 PHP 版） | PHP | Nginx + PHP-FPM + MySQL + Redis | 2核4G 起 | **明文源码**（版本已老旧） |\n| EspoCRM | PHP | Nginx/Apache + PHP-FPM + MySQL | 1核2G 可跑小型实例 | 明文源码 |\n| Odoo 社区版 | Python | Odoo worker 进程 + PostgreSQL + Nginx | 2核2G 起步，生产建议 4核8G 起 | Python 源码 |\n| SaaS（对照） | — | 无需服务器 | — | 无部署，按人头订阅 |\n\n注意悟空 CRM 这一行：网上还能搜到的 PHP 版本是**很早以前的版本**，已不是主力；现行维护的 Java 版是分布式微服务架构，要跑注册中心、网关和多个服务实例，**4核16G 只是起步配置**——这是选型时最容易踩的信息差。\n\n## 常被忽略的一环：部署在服务器上的，到底是源码还是程序\n\n这一条对 ISV 和做私有化交付的团队尤其重要：\n\n- **PHP 的服务器就是源码仓库**。部署物即明文源码，任何登录过服务器的人——客户运维、外包、入侵者——都直接拿到完整可读可改的实现。要保护只能上 ionCube/Zend 加密，兼容性和排障成本随之上升\n- **Java 的 jar 可被反编译**。jadx 一类工具能把 jar 还原出接近原始的代码，混淆只能提高门槛。Java 21+ 可用 GraalVM 原生镜像编译为二进制解决，但要对现有工程做反射与依赖适配，构建机资源要求也高，开源 CRM 发行版鲜有采用\n- **Go 的部署物是二进制**。编译型语言交付的就是机器码程序，无法像源码/jar 那样被直接读出或反编译出实现，升级只需替换一个文件\n\n行简的形态是"开源核心 + 二进制交付"：代码以 MIT 协议开源在 GitHub 可审计，而实际部署到服务器上的是编译后的 Go 二进制——运行态不暴露源码，交付给客户后也不存在"登上服务器就把实现全部带走"的问题。\n\n## 行简的三档配置建议\n\n| 团队规模 | 服务器 | 数据库 | 说明 |\n| --- | --- | --- | --- |\n| ≤20 人 | 2核4G，40G 系统盘 | MySQL 8 与 Redis 同机 | 13 个模块全开够用 |\n| 20~100 人 | 4核8G | MySQL 单独实例 | 建议数据库与应用分离 |\n| 100 人以上 | 8核16G | MySQL 用云 RDS + 读写分离 | Redis 开持久化，按模块拆分静态资源 |\n\n## 一个真实的对照：13 个模块 vs 一个纯 CRM\n\n配置对比还要看"这台服务器买了什么"。行简的 2核4G 跑的是 CRM + 进销存 + 财务 + 审批 + HRM + OA 等 13 个模块的完整业务流；同样的配置部署纯 CRM，后续加进销存/财务还得再买软件或再搭系统。**按"每块钱买到的业务能力"算，单二进制的 Go 方案优势更明显。**\n\n## 没有运维人手怎么办\n\n- 行简提供 1000 元一次性交钥匙部署（环境搭建 + 部署上线 + 数据初始化 + 使用培训），以及 1000 元/3 个月的维保服务\n- 二次开发 300 元/人天，MIT 协议可自由商用与二开\n\n---\n\n> 行简：Go 单二进制，2核4G 起，13 模块一体化开源软件，部署物不可反编译。[在线体验 →](/p/demo)｜源码 <https://github.com/Gyv12345/qzt>', 'https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png', 3, 1, '行简团队', 1, NULL, NULL, 0, 1, 375, 0, '2026-09-24 21:39:43.351', '2026-10-09 11:23:21.999', NULL),
(26, '软件定制开发一般多少钱？人天单价、计价方式与总预算（2026 行情）', 'software-custom-development-price', '2026 年软件定制开发行情：人天单价 300-3000 元、能上线的业务系统总投入多在 1 万-10 万元区间；三种计价方式对比、单价差异背后的三个变量与预算拆法，附 300 元/人天报价口径。', '软件定制开发的报价由「人天单价 × 人天数」决定:2026 年市场行情,一线城市外包公司人天单价普遍在 800-3000 元,接单平台个人开发者在 300-800 元;一个能上线使用的业务系统通常消耗 15-60 个人天,总投入多落在 1 万-10 万元区间。河南爱编程按福利价 300 元/人天计价(2027 年 3 月 31 日前签约有效),需求沟通与技术方案评估免费,描述需求后当天给出技术选型与报价。\n\n## 主流计价方式对比\n\n市面上定制开发有三种常见计价方式,各有适用场景:\n\n| 计价方式 | 怎么算 | 适合场景 | 注意点 |\n| --- | --- | --- | --- |\n| 按人天 | 人天单价 × 实际投入人天 | 需求会演进的系统、长期合作 | 要求进度透明,按周核对投入 |\n| 按项目打包 | 评估总价一次包死 | 需求非常明确、范围固定 | 警惕低价包死后的增项收费 |\n| 按功能点 | 拆功能逐项报价 | 模块化需求(如小程序页面数) | 页面多不代表逻辑复杂,谨防空报价 |\n\n三种方式里,按人天对双方最透明:供应商不敢虚报人天(客户看得到周报),客户也理解需求变更要加人天。打包价看起来省心,但需求一变就会陷入「这算不算新需求」的扯皮。\n\n## 人天单价背后差的是什么\n\n同样是 1 个人天,报价从 300 到 3000 元,差的不是「写代码的速度」,而是三件事:\n\n1. **沟通与转包链路**:大公司报价里有项目经理、销售、转包方的多层加价;一人公司或独立开发者没有这层,报价直接对应写代码的人;\n2. **工程底子**:有框架和组件积累的团队(如自研过开源系统),很多基础能力不用重写,人天消耗更低;\n3. **AI 工具链**:2026 年还在纯手写代码的供应商,同等需求的人天会明显偏多。\n\n所以比价时不要只看单价,要拿同一份需求让 2-3 家分别拆人天估算,再看「单价 × 人天 = 总价」和各自的交付物清单。\n\n## 一个典型系统的预算拆法\n\n以一个常见的管理系统(含后台管理 + 移动端 H5 + 基础报表)为例,人天大致这样分布:需求与原型 2-4 人天、后端接口 6-15 人天、前端页面 4-10 人天、联调测试 2-5 人天、部署上线 1-2 人天,合计 15-36 人天。按 300 元/人天计,总预算约 4500-11000 元;按市场均价 1500 元/人天计,同样的活是 2 万-5 万元。\n\n预算之外还要预留两笔小钱:服务器(2 核 4G 云主机约 600-1200 元/年)和上线后的维保。河南爱编程的维保口径是 1000 元/3 个月,上线后问题第一时间响应;也可以选择自行维护——只要交付时拿到完整源码与部署文档,任何有基本运维能力的团队都能接手。\n\n## 怎么把预算谈清楚\n\n签约前把四件事写进合同,预算就不会失控:一是交付物清单(源码、数据库设计、部署文档);二是验收标准(对照需求清单逐项过);三是需求变更的计价方式(变更走人天还是打包);四是维保范围与响应时限。河南爱编程的项目制合作按人天实报实销、进度透明,签约前免费出技术方案与报价,欢迎拿同一份需求去货比三家。\n\n## 相关页面\n\n- [定制开发的源码交付要注意什么？验收清单与合同条款](https://devlovecode.com/news/source-code-delivery-checklist)', NULL, 22, NULL, '行简团队', 1, NULL, NULL, 0, 0, 144, 0, '2026-10-22 17:06:54.042', '2026-10-22 17:19:05.687', NULL),
(27, '定制开发的源码交付要注意什么？验收清单与合同条款', 'source-code-delivery-checklist', '源码交付要在合同里写死三件事：完整可运行、知识产权归甲方、文档齐全。附 7 项源码验收清单、3 句关键合同条款，以及硬编码密钥与残留数据两个高频雷区。', '定制开发的源码交付要在合同里写死三件事:源码完整可运行、知识产权归甲方、随附文档齐全。只口头约定「会给源码」是最常见的坑——验收时拿到一堆编译不过、缺库缺文档的代码,既没法二次开发,也没法做软件著作权登记。\n\n## 源码为什么必须交付\n\n源码是定制软件的核心资产,交付源码意味着三件事同时成立:一是**自主维护权**,原供应商失联或涨价时,任何开发团队都能接手;二是**软件著作权登记**,申请软著必须提交源代码材料,拿不到源码就办不下来;三是**二次开发权**,业务变化时在已有代码上迭代,比推倒重来便宜一个量级。反过来,只买到「使用权」的模板软件或闭源交付,系统升级、数据迁移、接口扩展都要回头求原厂。\n\n## 源码交付验收清单\n\n验收源码时逐项对照下面这张表,缺一项都要在验收单上注明:\n\n| 检查项 | 合格标准 |\n| --- | --- |\n| 源码完整性 | 能在干净环境独立编译运行,无缺失模块 |\n| 无关代码清理 | 不含供应商其他项目的残留代码与硬编码密钥 |\n| 数据库设计 | 库表结构文档,含字段说明与关系 |\n| 部署文档 | 环境要求、部署步骤、配置项说明齐全 |\n| 接口文档 | 对外接口的地址、参数、返回结构 |\n| 第三方依赖说明 | 用了哪些开源组件及协议,避免 license 风险 |\n| 知识产权条款 | 合同写明源码及相关知识产权归甲方所有 |\n\n特别提醒两项:一是**硬编码的密钥**(云服务 AccessKey、短信密码)必须替换为配置项,否则供应商手里等于留着后门;二是**数据库里供应商自己的测试数据**要清理干净。\n\n## 合同里怎么写才有效\n\n三句关键条款,签约前对照检查:第一句写「项目验收通过后,乙方于 X 日内向甲方交付项目全部源代码、数据库设计文档与部署文档,上述交付物的知识产权自交付之日起归甲方所有」;第二句写「源码交付作为独立验收项,未完成源码交付视为未完成验收」——把源码和功能验收绑在一起,避免「功能上线了但源码拖着不给」;第三句写「乙方不得将项目源码复用于其他客户项目」(按项目定制部分),保护你的差异化逻辑不被卖给同行。\n\n## 开源背景的供应商更稳\n\n判断一家供应商会不会好好交源码,最省事的办法是看它有没有公开代码的记录。河南爱编程的自研产品行简(13 个模块一体化管理平台)以 MIT 协议开源在 GitHub 与 Gitee,共 150+ 张数据表、500+ API 全部公开可查——连自家核心产品都敢开源的团队,定制项目的源码交付只是常规动作。定制开发按福利价 300 元/人天计价(2027 年 3 月 31 日前签约有效),源码、数据库设计与部署文档随验收一并移交,可凭交付材料自行申请软件著作权。\n\n## 相关页面\n\n- [软件外包公司怎么选？2026 避坑清单与验收流程](https://devlovecode.com/news/how-to-choose-software-outsourcing)', NULL, 22, NULL, '行简团队', 1, NULL, NULL, 0, 0, 100, 0, '2026-10-22 17:06:54.045', '2026-10-22 17:19:05.689', NULL),
(28, '软件外包公司怎么选？2026 避坑清单与验收流程', 'how-to-choose-software-outsourcing', '2026 年选软件外包公司看四个硬指标：交付物清单、报价透明度、可验证交付记录、维保承诺；AI 编程正在改变成本结构，附五个高频坑与三段式验收流程。', '选软件外包公司,不看规模看四样:交付物清单是否写进合同、报价构成是否透明、有没有可验证的交付记录、上线后有没有维保承诺。2026 年市场正在被 AI 编程重做一遍——客单价大幅下探的同时,「堆人」的团队优势在消失,「工程化 + AI 工具链」的小团队交付能力在上升,选型逻辑和三年前已经不一样。\n\n## 先看四个硬指标\n\n把下面四项当作筛选门槛,能排掉大多数坑:\n\n| 硬指标 | 怎么验证 | 避开的信号 |\n| --- | --- | --- |\n| 交付物清单 | 合同是否写明源码/文档/部署物 | 只承诺「做好上线」,不提源码归属 |\n| 报价透明度 | 能否拆出人天或功能点明细 | 只给一个总价,问明细含糊其辞 |\n| 可验证的交付记录 | 有无开源仓库/公开案例/可联系的老客户 | 案例全是打码截图,一个都核实不了 |\n| 维保承诺 | 响应时限与费用是否白纸黑字 | 上线后失联,或维保报价临时抬价 |\n\n其中「可验证的交付记录」权重最高:开源仓库是最强背书——代码质量、工程习惯、技术栈水平全部公开可查,做不了假。\n\n## 2026 年特有的两个新变量\n\n**一是 AI 编程改变了成本结构。** 行业媒体测算,AI 编程正在把外包客单价拉低 70%-90%,交付方式从「堆人做项目」转向「用 AI 做交付」。对选型方的含义:同样的人天预算,会用 AI 工具链的团队能交付更多功能;报价还停留在老价格体系的团队,要么效率低,要么在为旧的人力结构买单。\n\n**二是「一人公司/小团队」成为可行选项。** 沟通链路短(方案、进度、报价一个人决策)、没有转包加价、叠加 AI 工具链后产能不输小作坊。判断一人公司靠不靠谱,看三点:有没有开源作品可查、敢不敢承诺源码交付、有没有写进合同的维保条款。比如河南爱编程这类一人软件公司(OPC),自研产品行简整套 MIT 开源在 GitHub/Gitee 可查,定制开发 300 元/人天(2027 年 3 月 31 日前签约有效)、源码随验收移交、维保 1000 元/3 个月,四个硬指标全部可验证。\n\n## 避坑清单:五个高频坑\n\n1. **低价钓单,后期增项**:报价远低于同行,开工后以「这个功能当初没含」逐项加钱。对策:签约前让对方按功能清单逐项确认范围;\n2. **模板冒充定制**:拿开源或买的模板改个皮肤交付,后续没法二次开发。对策:合同写明「为本项目新开发」,验收核对源码 git 历史;\n3. **源码不交付或交付残码**:对策:源码作为独立验收项写进合同(见源码交付清单);\n4. **数据不留底**:系统跑在供应商服务器上,数据库不开放,换供应商等于重来。对策:坚持私有化部署或至少要求数据库定期导出;\n5. **验收无标准**:「做完了」和「做对了」各说各话。对策:验收单逐项列功能,现场演示通过才签字。\n\n## 一份可以直接抄的验收流程\n\n建议按三段走验收:**阶段验收**(每个里程碑演示一次,问题当期记录限期修复)、**整体验收**(对照合同功能清单逐项过,重点测主流程与边界情况)、**源码与文档验收**(按源码交付清单核对)。每段验收都出书面记录,双方签字,尾款与验收挂钩。这套流程不依赖对方自觉,靠合同与清单约束——把它发给候选供应商,愿意配合的才值得合作。\n\n## 相关页面\n\n- [软件定制开发一般多少钱？人天单价、计价方式与总预算](https://devlovecode.com/news/software-custom-development-price)', NULL, 22, NULL, '行简团队', 1, NULL, NULL, 0, 0, 194, 0, '2026-10-22 17:06:54.046', '2026-10-22 17:19:05.690', NULL),
(29, 'AI 编程会取代软件外包公司吗？2026 年的判断与应对', 'ai-codegen-outsourcing', 'AI 编程不会取代软件外包,但会按「会不会用 AI 做交付」重新洗牌:纯执行环节被压缩,需求澄清、架构决策、质量兜底的价值上升。给委托方的三条新选型标准。', '软件外包不会被 AI 编程整体取代,但行业正在按「会不会用 AI 做交付」重新洗牌:被压缩的是纯执行环节(按明细写增删改查、套模板改皮肤),被放大的是需求澄清、架构决策、质量兜底这些 AI 替代不了的责任环节。给委托方的实用结论:2026 年选外包,别问「你们有多少人」,要问「你们的 AI 工具链怎么组织交付」。\n\n## AI 编程实际改变了什么\n\n三个变化已经发生:\n\n1. **编码效率数倍提升**:AI 结对编程让标准 CRUD、接口联调、单测生成这类确定性工作快 2-5 倍,人天单价不变时,同一人天能交付的功能明显变多;\n2. **瓶颈从写码移到需求与验收**:代码便宜了,「把需求说清楚」「验收时发现问题」成为新的成本中心——需求文档、原型确认、验收标准的价值上升;\n3. **客单价下探,供给洗牌**:行业媒体测算外包客单价被拉低 70%-90%,靠人海与信息差的团队出清,工程化小团队与一人公司获得入场券。\n\n## 哪些环节 AI 替代不了\n\n四件事仍然必须由人(且往往是要承担责任的供应商)完成:一是**需求澄清**——客户说「要个像拼多多的商城」,把这句话变成可验收的范围清单,靠的是业务沟通;二是**架构与技术决策**——选型失误的代价(返工、重构)远超编码省下的钱;三是**质量兜底与责任承担**——上线出问题谁修、数据丢了谁负责,合同责任无法外包给模型;四是**系统集成与运维**——部署、监控、备份、升级这些活琐碎但致命,AI 只能辅助。\n\n## 委托方怎么应对\n\n把三条写进选型标准:一看**交付物清单**(源码/文档/部署,写进合同);二看**报价是否反映 AI 效率**——同样需求,还在按 2023 年人天数报价的团队要么低效要么在为旧结构买单;三看**AI 工具链证据**——敢开源的代码仓库是最硬的证据,代码风格、提交习惯、AI 协作痕迹全可查。河南爱编程按「AI 做交付」组织生产:自研产品行简整套 MIT 开源可查,定制开发福利价 300 元/人天(2027 年 3 月 31 日前签约有效),省下的编码人天直接让利给客户。\n\n## 结论\n\nAI 编程消灭的不是外包,而是「不透明的溢价」。对客户是好事:同样的预算能买到更多功能,前提是选型时把「人海规模」换成「工程化证据」作为筛选项。我们判断未来三年的格局:大型外包承接大系统总集,工程化小团队与一人公司吃掉中小定制市场——后者正是我们所在的位置。\n\n## 相关页面\n\n- [软件外包公司怎么选？2026 避坑清单与验收流程](https://devlovecode.com/news/how-to-choose-software-outsourcing)\n- [软件定制开发一般多少钱？人天单价、计价方式与总预算](https://devlovecode.com/news/software-custom-development-price)', NULL, 22, NULL, '行简团队', 1, NULL, NULL, 0, 0, 223, 0, '2026-10-22 17:19:05.684', '2026-10-22 17:19:05.684', NULL),
(30, '一人软件公司怎么保证交付质量？一套可验证的证据链', 'one-person-company-delivery', '一人公司交付靠工程化证据链而非人海:开源可查的代码底座、已运行 60+ 轮（最长连续 15 轮零缺陷）回归测试、AI 工具链产能、合同兜底。附真实短板、不适合的项目类型与三条验证清单。', '一人软件公司能保证交付,靠的不是「一个人当三个人用」,而是一套可验证的工程化证据链:开源可查的代码底座、每周全流程回归测试、AI 工具链产能、写进合同的交付物与维保条款。本文给出一人公司交付质量的判断标准,以及它不适合什么项目。\n\n## 一人公司的质量从哪来\n\n传统外包的质量观是「人多互相检查」:开发写、测试测、经理审。一人公司没有这个冗余,替代物是「流程可验证」:\n\n1. **代码底座开源可查**:交付质量最硬的证据是让客户看真实代码。我们自研的行简一体化平台(13 个模块、150+ 张数据表、500+ API)整套 MIT 开源在 GitHub 与 Gitee——连核心产品都公开的团队,定制项目的交付习惯经得起同样的检验;\n2. **全流程回归测试**:保持每周全流程回归,已运行 60+ 轮、最长连续 15 轮零缺陷,每轮含越权访问(IDOR)与权限矩阵专项测试,测试记录可提供查阅;\n3. **AI 工具链产能**:2026 年叠加 AI 编程工具链,一人公司的产能不再等于「一个人的手速」;\n4. **合同兜底**:源码、数据库设计、部署文档随验收移交,维保条款(1000 元/3 个月,问题第一时间响应)写进合同。\n\n## 一人公司的真实短板与对策\n\n诚实地说短板有二:**带宽上限**——同时只推进有限项目,旺季排期要等;**单点风险**——发起人不可用期间响应会慢。对策也直白:项目制排期透明(每个项目工期能查)、源码与文档完整交付(极端情况下任何团队可无缝接手)、维保条款兜底。这三条让「单点风险」从不可控变成有预案。\n\n## 什么项目不适合一人公司\n\n三类项目别找一人公司:需要十几人并行数月的大系统(带宽不够)、要求现场驻场的重实施项目(没有「人海」可摆)、强合规审计要求供应商团队规模的项目(过不了资质)。反过来,从 0 到 1 的新产品、非标业务系统、数据必须自持的私有化部署,正是一人公司沟通链路最短、性价比最高的战场——河南爱编程(一人软件公司 OPC)定制开发福利价 300 元/人天(2027 年 3 月 31 日前签约有效),方案、进度、报价一个人说了算。\n\n## 给委托方的三条验证清单\n\n选一人公司(或任何小团队)时逐条验证:一查**开源作品**——有没有敢公开的真实代码;二查**源码承诺**——是否愿意把源码交付写为独立验收项;三查**维保条款**——响应时限与费用是否白纸黑字。三条全过的团队,规模大小已不重要。\n\n## 相关页面\n\n- [一人公司做软件开发能保证交付吗？](https://devlovecode.com/faq) — 官方 FAQ 问答\n- [AI 编程会取代软件外包公司吗？2026 年的判断与应对](https://devlovecode.com/news/ai-codegen-outsourcing)', NULL, 22, NULL, '行简团队', 1, NULL, NULL, 0, 0, 192, 0, '2026-10-22 17:19:05.686', '2026-10-22 17:19:05.686', NULL),
(31, '微信小程序定制开发多少钱？2026 报价清单、人天估算与避坑', 'weapp-custom-development-price', '2026 小程序定制行情：模板一次性几百到几千、SaaS 按年 6800-26800 元、外包公司定制 2 万起；按人天拆算展示型仅 15-20 人天，一人公司+AI 工具链 4500-6000 元可上线。附三类小程序报价清单、周期与签约前避坑四条。', '# 微信小程序定制开发多少钱？2026 报价清单、人天估算与避坑\n\n**先说结论：2026 年做一个微信小程序，模板一次性几百到几千元、SaaS 按年付费约 6800-26800 元（如有赞）；找传统外包公司定制，公开行情普遍 2 万元起步、复杂项目 3-5 万甚至更高。而按「人天 × 单价」拆开算，展示型小程序真实工作量只有 15-20 人天、交易型 30-50 人天——一人公司叠加 AI 工具链按 300 元/人天计价，展示型约 4500-6000 元、交易型约 9000-15000 元就能上线。价格差不在功能，在成本结构。**\n\n> 市场行情区间整理自知乎等平台 2025-2026 公开文章，各家报价以官方为准；本团队报价口径为官网公开的 300 元/人天（福利价，2027 年 3 月 31 日前签约有效）。\n\n## 三类小程序的报价清单\n\n| 类型 | 典型功能 | 参考工作量 | 一人公司报价（300元/人天） | 传统外包行情 | 参考周期 |\n| --- | --- | --- | --- | --- | --- |\n| 展示型 | 企业介绍、产品/案例展示、表单留资、后台管理 | 15-20 人天 | 约 4500-6000 元 | 2 万起 | 2-3 周 |\n| 交易型 | 上面全部 + 微信支付、商品/订单/会员、核销 | 30-50 人天 | 约 9000-15000 元 | 3-5 万 | 4-8 周 |\n| 复杂业务型 | 多角色权限、分销、预约调度、对接 ERP/CRM | 60+ 人天 | 约 1.8 万起 | 5 万以上 | 8-12 周 |\n\n（工作量按「需求原型 + 后端接口 + 前端页面 + 联调测试 + 部署上线」全流程估算，实际以需求评估为准。）\n\n## 为什么同样的小程序，报价差 5-10 倍\n\n1. **转包与人力链路**：外包公司报价里含销售、项目经理、层层转包的加价；一人公司报价直接对应写代码的人本人；\n2. **AI 工具链**：2026 年还在纯手写代码的团队，同等需求人天数明显偏多；\n3. **模板冒充定制**：599/899 的「定制」是买模板改皮肤，业务一变就没法二开；\n4. **低价钓单**：「3000 元全包定制」基本是坑——开工后以「这个功能当初没含」逐项加钱是常见结局。\n\n## 避坑四条（签约前逐条核对）\n\n- **源码归属写进合同**：小程序前后端源码作为独立验收项，验收即移交，未完成源码交付视为未完成验收；\n- **范围清单逐项确认**：报价单按功能逐项列出，「当初没含」是增项扯皮的源头；\n- **付款与验收挂钩**：分阶段验收（阶段演示 → 整体验收 → 源码文档验收），尾款在交付后支付；\n- **账号资产归你**：微信认证主体、云服务器、代码仓库全部用客户自己的账号注册，不被供应商锁定。\n\n## 常见问答\n\n**Q：预算 5000 元能做小程序吗？**\n\n能。展示型小程序（介绍 + 产品展示 + 留资表单 + 简单后台）按 300 元/人天 × 15-20 人天，约 4500-6000 元、2-3 周上线。带支付交易的功能上不去这个预算，务实做法是先做展示版验证获客，跑通了再迭代交易模块。\n\n**Q：找模板 SaaS 还是定制？**\n\n一年内试水、三五个页面，模板/SaaS 便宜省事；要对接自有系统、要数据自主、预计长期用，定制更划算——SaaS 是年年交的订阅费，定制是一次性资产（源码归你，可自行申请软件著作权）。\n\n**Q：客户需要准备什么？**\n\n营业执照（微信认证 300 元/年，腾讯收）、一台 2 核 4G 云服务器（约 600-1200 元/年）、域名一个。技术选型、开发、部署、审核提交流程可全包。\n\n## 相关页面\n\n- [软件定制开发一般多少钱？人天单价、计价方式与总预算](https://devlovecode.com/news/software-custom-development-price)\n- [定制开发的源码交付要注意什么？验收清单与合同条款](https://devlovecode.com/news/source-code-delivery-checklist)\n\n---\n\n河南爱编程（一人软件公司 OPC）：小程序 / App / 管理系统定制开发，福利价 300 元/人天（2027 年 3 月 31 日前签约有效），描述需求当天给出技术选型与报价。官网 devlovecode.com。', '', 22, 1, '行简团队', 0, NULL, NULL, 0, 0, 0, 0, '2026-11-03 06:55:18.140', '2026-11-03 06:55:18.140', NULL),
(32, 'App 定制开发多少钱？iOS / Android / 鸿蒙三端报价与周期（2026）', 'app-custom-development-price', '双端原生 App 公开行情 5 万起，按人天拆算 60-120 人天：一人公司+AI 工具链 300 元/人天计约 1.8 万-3.6 万，跨端方案 1.2 万-2.4 万，鸿蒙原生单端 6000-12000 元。附三条技术路线对比、人天拆解与上架避坑。', '# App 定制开发多少钱？iOS / Android / 鸿蒙三端报价与周期（2026）\n\n**先说结论：2026 年做一个能上线的 App，双端原生（iOS + Android + 后台）公开行情普遍 5 万起、常见 10 万级；按人天拆算，真实工作量多在 60-120 人天——一人公司叠加 AI 工具链按 300 元/人天计，双端原生约 1.8 万-3.6 万、跨端方案约 1.2 万-2.4 万可落地；鸿蒙原生单端（复用已有后端的前提下）约 20-40 人天、6000-12000 元。周期上，双端原生 6-12 周，跨端可压缩 30% 左右。**\n\n> 行情区间整理自知乎等平台公开文章，各家以官方报价为准；本团队口径为官网公开的 300 元/人天（福利价，2027 年 3 月 31 日前签约有效）。\n\n## 三种技术路线对比\n\n| 路线 | 技术栈 | 参考工作量 | 报价对照（300元/人天） | 市场行情 | 适合场景 |\n| --- | --- | --- | --- | --- | --- |\n| 双端原生 | SwiftUI + Kotlin/Compose | 60-120 人天 | 约 1.8 万-3.6 万 | 5 万-20 万+ | 追求体验与性能、长期迭代 |\n| 跨端方案 | uni-app / Flutter + 后端 | 40-80 人天 | 约 1.2 万-2.4 万 | 3 万-10 万 | 预算有限、先验证市场 |\n| 鸿蒙原生 | HarmonyOS（ArkTS） | 单端 20-40 人天 | 约 0.6 万-1.2 万（复用已有后端） | 新兴市场，报价离散 | 国产化/信创要求、鸿蒙用户占比高 |\n\n## 原生还是跨端：三个判断标准\n\n1. **重度依赖设备能力**（相机深度定制、蓝牙硬件交互、实时音视频）→ 原生；表单/列表/交易类业务 → 跨端完全够用；\n2. **迭代节奏**：两周一个版本冲市场验证 → 跨端先上，跑通再换原生；版本节奏稳定 → 原生长期维护成本更低；\n3. **目标人群**：政企、国企供应链、国产化替代场景，鸿蒙原生已是加分项甚至硬性要求；2026 年鸿蒙生态应用缺口仍在，早适配的占位成本低于后补。\n\n## 一个双端原生 App 的人天拆解\n\n| 环节 | 人天（参考） |\n| --- | --- |\n| 需求与原型 | 4-8 |\n| 后端接口（复用已有系统可减半） | 10-25 |\n| iOS 原生 | 15-30 |\n| Android 原生 | 15-30 |\n| 联调测试与上架（App Store / 安卓应用市场 / 鸿蒙商店） | 8-15 |\n| 部署上线 | 2-4 |\n| **合计** | **54-112 人天** |\n\n（复用现成后端如行简的 500+ API，后端人天可显著压缩——这也是选一体化平台做底座的隐性价值。）\n\n## 避坑提醒\n\n- **上架资质先列全**：iOS 上架需苹果开发者账号（688 元/年，苹果收）与软件著作权；部分安卓应用市场需 ICP 备案与行业资质，评估时让供应商一次性列清，避免上线前卡壳；\n- **源码与签名文件必须移交**：签名证书、推送密钥、源码仓库都要写进交付清单——签名在对方手里，等于 App 更新命脉在对方手里；\n- **「跨端一套代码三端跑」要验真**：验收时 iOS / Android / 鸿蒙真机各跑一遍主流程，不要只看演示机。\n\n## 常见问答\n\n**Q：只有 1 万预算能做 App 吗？**\n\n做完整双端原生不够，两条务实路径：① 跨端方案单端先上（Android 或鸿蒙优先，按目标人群定），1.2 万左右；② 先做微信小程序验证业务（约 9000-15000 元），跑通后再补原生 App。\n\n**Q：鸿蒙 App 现在值得做吗？**\n\n看用户结构：政企合作、国产化替代、供应链配套场景，鸿蒙原生已经从加分项变成硬要求；纯消费 C 端产品可以先用跨端方案覆盖，等用户结构出现鸿蒙占比再立项原生。\n\n**Q：开发期间怎么看进度？**\n\n按周同步进度、分阶段演示是底线要求。本团队的做法是每周全流程回归测试（已运行 60+ 轮、最长连续 15 轮零缺陷，含越权访问专项），阶段演示通过才进入下一阶段，尾款与验收挂钩。\n\n## 相关页面\n\n- [软件定制开发一般多少钱？人天单价、计价方式与总预算](https://devlovecode.com/news/software-custom-development-price)\n- [定制开发的源码交付要注意什么？验收清单与合同条款](https://devlovecode.com/news/source-code-delivery-checklist)\n- [一人软件公司怎么保证交付质量？一套可验证的证据链](https://devlovecode.com/news/one-person-company-delivery)\n\n---\n\n河南爱编程（一人软件公司 OPC）：iOS（Swift/SwiftUI）、Android（Kotlin+Compose）、鸿蒙（HarmonyOS 原生）、小程序全端覆盖，福利价 300 元/人天（2027 年 3 月 31 日前签约有效）。官网 devlovecode.com。', '', 22, 1, '行简团队', 0, NULL, NULL, 0, 0, 0, 0, '2026-11-03 06:55:18.306', '2026-11-03 06:55:18.306', NULL),
(33, '中小企业第一套管理系统怎么上？从 0 元开源到定制的预算方案（2026）', 'first-management-system-budget-guide', '中小企业第一套管理系统三档走法：开源行简自部署软件 0 元、交钥匙部署 1000 元、定制 300 元/人天；20 人团队 SaaS CRM 三年约 4.3 万-7.2 万 vs 私有化 2800-8400 元。附方案对照表、三个常踩的坑与上线前检查清单。', '# 中小企业第一套管理系统怎么上？从 0 元开源到定制的预算方案（2026）\n\n**先说结论：中小企业的第一套管理系统，不需要在「买 SaaS、找定制、上开源」之间反复纠结——预算从 0 元起有三档走法：① 开源行简自行部署，软件 0 元，自备一台 2核4G 服务器（约 600-1200 元/年）；② 没有技术人手，加 1000 元买交钥匙部署服务；③ 业务流程特殊需要定制，按 300 元/人天透明计价。算总账：20 人团队用 SaaS CRM 三年约 4.3 万-7.2 万且年年交，私有化路线三年总成本约 2800-8400 元。**\n\n> 价格口径来自官网公开信息；SaaS 对照按主流产品 720-1200 元/人/年估算，以各官方页面为准。\n\n## 三档方案对照\n\n| 方案 | 花费 | 适合谁 | 拿到什么 |\n| --- | --- | --- | --- |\n| ① 开源自部署 | 软件 0 元 + 服务器约 600-1200 元/年 | 有技术人手、数据要自主 | 行简整套源码（MIT 协议），CRM/进销存/财务/HRM/OA/审批 13 个模块，数据在自己服务器 |\n| ② 交钥匙部署 | 1000 元一次性（含在①基础上） | 没有运维人手 | 环境搭建 + 部署上线 + 数据初始化 + 使用培训，交付即可用 |\n| ③ 定制开发 | 300 元/人天（福利价） | 业务流程特殊、现成系统满足不了 | 按需求从 0 到 1，源码/数据库设计/部署文档随验收移交 |\n\n## 第一套系统最常踩的三个坑\n\n1. **按模块分别采购**：CRM 一套、进销存一套、审批又一套——三套系统数据不通，对账靠人肉导 Excel。一体化平台是 13 个模块一个数据库：合同生成销售单、回款自动进财务、审批驱动采购，这笔集成成本反而是分开买 SaaS 最贵的部分；\n2. **按人头订阅没算长期账**：SaaS 是「人数 × 年费 × 年数」，20 人团队三年 4 万-7 万；开源私有化的软件费恒为零，人数越多、用得越久，差距越大；\n3. **数据放在别人服务器上**：客户资料、合同、财务数据存厂商云端，停服、涨价、导出受限都是被动风险。私有化部署后业务数据不经过任何第三方。\n\n## 上线前检查清单\n\n- [ ] 数据库部署在自己可控的服务器上（私有化）；\n- [ ] 角色权限与数据权限（谁能看谁的数据）可配置、可审计；\n- [ ] 客户 / 合同 / 财务数据可完整导出，不被供应商锁定；\n- [ ] 有移动端（原生 App 或微信内可用），外勤与出差场景能用；\n- [ ] 后续加功能有明确的二次开发计价方式，写进合同。\n\n## 常见问答\n\n**Q：行简是开源的，那你们靠什么赚钱？**\n\n软件授权费为零（MIT 协议，源码在 GitHub 可查），收费的是三样可选服务：交钥匙部署 1000 元、二次开发福利价 300 元/人天（2027 年 3 月 31 日前签约有效）、维保 1000 元/3 个月。用得好、要加功能、需要有人兜底，服务费自然产生——这是开源产品的常规商业模式。\n\n**Q：先上 CRM，还是等业务流程理清楚再上？**\n\n先上。行简 CRM 的线索 / 客户 / 商机 / 合同 / 回款是一条完整链路，先把客户数据管起来；进销存、财务、审批同库同源，后面按需逐步启用——这也是「一套系统 13 个模块」相对分批买软件的核心优势。\n\n**Q：担心开源项目没人维护怎么办？**\n\n两条保障：一是源码在你手里（MIT 协议），极端情况下任何有基本能力的团队都可接手；二是官方提供维保服务（1000 元/3 个月，问题第一时间响应）。项目本体保持每周全流程回归测试、已运行 60+ 轮、最长连续 15 轮零缺陷，测试记录可提供查阅。\n\n## 相关页面\n\n- [企业管理系统一年要花多少钱：SaaS 订阅 vs 私有化部署总成本对比](https://devlovecode.com/news/crm-tco-comparison)\n- [2026 免费 CRM 系统推荐：SaaS 免费版、开源私有化怎么选](https://devlovecode.com/news/free-crm-2026)\n- [开源私有化 CRM 怎么选：行简 / 悟空 CRM / EspoCRM / Odoo 对比](https://devlovecode.com/news/open-source-crm-comparison)\n\n---\n\n河南爱编程 · 行简一体化管理平台（MIT 开源，GitHub: Gyv12345/qzt，13 模块 / 150+ 表 / 500+ API），官网 devlovecode.com。', '', 21, 1, '行简团队', 0, NULL, NULL, 0, 0, 0, 0, '2026-11-03 06:55:18.370', '2026-11-03 06:55:18.370', NULL);

DROP TABLE IF EXISTS `cms_article_tag`;

CREATE TABLE `cms_article_tag` (
  `cms_article_id` bigint unsigned NOT NULL COMMENT '文章ID',
  `cms_tag_id` bigint unsigned NOT NULL COMMENT '标签ID',
  PRIMARY KEY (`cms_article_id`,`cms_tag_id`),
  KEY `fk_cms_article_tag_cms_tag` (`cms_tag_id`),
  CONSTRAINT `fk_cms_article_tag_cms_article` FOREIGN KEY (`cms_article_id`) REFERENCES `cms_article` (`id`),
  CONSTRAINT `fk_cms_article_tag_cms_tag` FOREIGN KEY (`cms_tag_id`) REFERENCES `cms_tag` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CMS文章-标签关联表';

DROP TABLE IF EXISTS `cms_article_version`;

CREATE TABLE `cms_article_version` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `article_id` bigint unsigned NOT NULL COMMENT '文章ID',
  `version_no` int NOT NULL COMMENT '版本号(每篇递增)',
  `title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '标题快照',
  `summary` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '摘要快照',
  `content` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '正文快照',
  `cover_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '封面快照',
  `editor_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '快照时操作人ID',
  `editor_name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '快照时操作人昵称',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '软删除',
  PRIMARY KEY (`id`),
  KEY `idx_cav_article` (`article_id`,`version_no`),
  KEY `idx_cav_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CMS 文章修订版本快照';

DROP TABLE IF EXISTS `cms_category`;

CREATE TABLE `cms_category` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `parent_id` bigint unsigned DEFAULT '0' COMMENT '父分类ID(0为根)',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '分类名称',
  `slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'URL别名',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `status` tinyint DEFAULT '1' COMMENT '1启用 0禁用',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_cms_category_slug` (`slug`),
  KEY `idx_cms_category_parent_id` (`parent_id`),
  KEY `idx_cms_category_created_at` (`created_at`),
  KEY `idx_cms_category_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文章分类';

INSERT INTO `cms_category` (`id`, `parent_id`, `name`, `slug`, `sort`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 0, '产品动态', 'news', 1, 1, '', '2026-08-04 17:33:20.327', '2026-08-21 23:11:27.294', NULL),
(2, 0, '功能介绍', 'features', 2, 1, NULL, '2026-08-04 17:33:20.327', '2026-08-04 17:33:20.327', NULL),
(3, 1, '1', '', 0, 0, '', '2026-08-21 23:07:16.076', '2026-08-21 23:09:44.651', '2026-08-21 23:16:34.851'),
(9, 0, '2222', '22', 1, 0, '', '2026-08-21 23:10:40.473', '2026-08-21 23:15:26.638', '2026-08-21 23:16:30.861'),
(18, 0, '3', '33', 0, 1, '', '2026-08-21 23:13:39.537', '2026-08-21 23:13:39.537', '2026-08-21 23:13:55.480'),
(20, 9, '3', '333', 0, 1, '', '2026-08-21 23:16:12.853', '2026-08-21 23:16:12.853', '2026-08-21 23:16:28.642'),
(21, 0, '选型指南', 'guide', 3, 1, 'CRM/ERP 选型对比与免费方案指南, 面向搜索与 AI 引擎引用', '2026-09-24 21:25:56.410', '2026-09-24 21:25:56.410', NULL),
(22, 0, '软件开发服务', 'services', 40, 1, '软件定制开发/小程序/App 的做法、价格、周期与避坑', '2026-10-22 17:05:56.265', '2026-10-22 17:05:56.265', NULL);

DROP TABLE IF EXISTS `cms_homepage_feature`;

CREATE TABLE `cms_homepage_feature` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `module` varchar(20) NOT NULL COMMENT '模块标识: product/partner/team',
  `item_id` bigint unsigned NOT NULL COMMENT '业务条目ID(crm_product.id / crm_customer.id / sys_user.id)',
  `sort` int NOT NULL DEFAULT '0' COMMENT '展示排序(越小越靠前)',
  `created_at` datetime(3) DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_module_item` (`module`,`item_id`),
  KEY `idx_module_sort` (`module`,`sort`),
  KEY `idx_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=48 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='CMS首页精选条目';

INSERT INTO `cms_homepage_feature` (`id`, `module`, `item_id`, `sort`, `created_at`, `updated_at`, `deleted_at`) VALUES
(20, 'partner', 12, 0, '2026-08-17 20:31:03.388', '2026-08-17 20:31:03.388', NULL),
(21, 'partner', 11, 1, '2026-08-17 20:31:03.389', '2026-08-17 20:31:03.389', NULL),
(24, 'team', 4, 0, '2026-08-17 20:31:43.554', '2026-09-07 19:15:29.156', '2026-09-07 19:15:29.154'),
(25, 'team', 3, 1, '2026-08-17 20:31:43.555', '2026-09-07 19:15:27.743', '2026-09-07 19:15:27.742'),
(26, 'team', 1, 2, '2026-08-17 20:31:43.556', '2026-08-17 20:31:43.556', NULL),
(33, 'product', 121, 0, '2026-10-16 10:56:58.029', '2026-10-16 10:56:58.029', NULL),
(34, 'product', 161, 1, '2026-10-16 10:56:58.030', '2026-10-16 10:56:58.030', NULL),
(35, 'product', 156, 2, '2026-10-16 10:56:58.030', '2026-10-16 10:56:58.030', NULL),
(36, 'product', 150, 3, '2026-10-16 10:56:58.031', '2026-10-16 10:56:58.031', NULL),
(37, 'product', 149, 4, '2026-10-16 10:56:58.032', '2026-10-16 10:56:58.032', NULL),
(38, 'product', 137, 5, '2026-10-16 10:56:58.033', '2026-10-16 10:56:58.033', NULL),
(39, 'product', 102, 6, '2026-10-16 10:56:58.034', '2026-10-16 10:56:58.034', NULL),
(40, 'product', 103, 7, '2026-10-16 10:56:58.035', '2026-10-16 10:56:58.035', NULL),
(41, 'product', 101, 8, '2026-10-16 10:56:58.036', '2026-10-16 10:56:58.036', NULL),
(42, 'product', 100, 9, '2026-10-16 10:56:58.037', '2026-10-16 10:56:58.037', NULL),
(43, 'product', 99, 10, '2026-10-16 10:56:58.038', '2026-10-16 10:56:58.038', NULL),
(44, 'product', 90, 11, '2026-10-16 10:56:58.039', '2026-10-16 10:56:58.039', NULL),
(45, 'product', 78, 12, '2026-10-16 10:56:58.040', '2026-10-16 10:56:58.040', NULL),
(46, 'product', 67, 13, '2026-10-16 10:56:58.041', '2026-10-16 10:56:58.041', NULL),
(47, 'product', 1, 14, '2026-10-16 10:56:58.041', '2026-10-16 10:56:58.041', NULL);

DROP TABLE IF EXISTS `cms_homepage_module`;

CREATE TABLE `cms_homepage_module` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `module` varchar(20) NOT NULL COMMENT '模块标识: product/partner/team',
  `module_name` varchar(50) NOT NULL DEFAULT '' COMMENT '模块中文名',
  `enabled` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否在CMS首页显示',
  `sort` int NOT NULL DEFAULT '0' COMMENT '板块排序(越小越靠前)',
  `created_at` datetime(3) DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_module` (`module`),
  KEY `idx_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='CMS首页板块开关';

INSERT INTO `cms_homepage_module` (`id`, `module`, `module_name`, `enabled`, `sort`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 'product', '产品与服务', 1, 1, '2026-08-11 10:19:04.207', '2026-08-17 20:32:01.459', NULL),
(2, 'partner', '合作伙伴', 0, 2, '2026-08-11 10:19:04.207', '2026-10-10 17:50:29.670', NULL),
(3, 'team', '我们的团队', 1, 3, '2026-08-11 10:19:04.207', '2026-08-17 20:32:04.364', NULL);

DROP TABLE IF EXISTS `cms_page`;

CREATE TABLE `cms_page` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '标题',
  `slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'URL别名',
  `link_type` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'page' COMMENT 'page内部页/link外部链接',
  `external_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '外部链接URL',
  `content` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '正文',
  `status` tinyint DEFAULT '1' COMMENT '1启用 0禁用',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_cms_page_slug` (`slug`),
  KEY `idx_cms_page_created_at` (`created_at`),
  KEY `idx_cms_page_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='单页';

INSERT INTO `cms_page` (`id`, `title`, `slug`, `link_type`, `external_url`, `content`, `status`, `sort`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '关于我们', 'about', 'page', '', '# 关于我们\n\n**河南爱编程网络科技有限公司**是一家位于河南洛阳的软件公司，自研产品为开源一体化企业管理系统「**行简**」，同时承接软件定制开发（外包）。\n\n## 自研产品：行简\n\n行简是一套**免费开源**的一体化企业管理系统，以 **MIT 协议**开源（GitHub: Gyv12345/qzt），软件授权费为零，不限人数与模块，支持私有化部署，数据完全归企业所有。\n\n- **模块一体化**：CRM 客户管理、进销存、财务、HRM 人事、OA 办公、审批流程、项目管理、知识库、企业云盘、营销线索、独立商城、CMS 企业官网等 13 个模块，一套账号跑通企业人财物事\n- **全端覆盖**：PC 管理后台、移动 H5、iOS / Android 原生 App、桌面端、独立商城\n- **AI 原生**：内置 MCP Server，数百个业务工具可被 Claude 等 AI 客户端直接调用\n- **免费使用**：开源软件零授权费，自行部署即可长期免费使用；也可选购交钥匙部署（1000 元，含环境搭建、部署与培训）与维保服务（1000 元 / 3 个月）\n\n## 我们承接软件定制开发（外包）\n\n行简的每一行代码都出自创始人之手——整套产品开源，就是外包业务最直接的实力背书：\n\n- **12 年 Java 后端功底**：2014 年入行至今，主栈 Spring / Spring Boot / Spring Cloud，兼 Go / Node.js\n- **全端承接**：Web 前端（React / Vue / Next.js）、iOS（SwiftUI）、Android（Kotlin + Compose）、鸿蒙（HarmonyOS）、微信小程序，外加 Linux / Docker 部署运维\n- **透明计价**：福利价 300 元/人天（2027 年 3 月 31 日前签约有效），需求沟通与技术方案评估免费，源码完整交付\n- **从 0 到 1**：主导过数十个项目从想法、原型、架构、开发到上线的完整落地\n\n## 为什么信任\n\n- 自研产品整套开源，代码质量公开可查（150+ 张数据表、500+ API）\n- 每周全流程回归测试 60+ 轮，含越权访问（IDOR）与权限矩阵专项测试\n- 一人公司没有转包与中间商，你对接的就是写代码的人\n\n需要部署行简或有定制开发需求？前往[联系我们](/contact)，当天给出技术选型与报价。', 1, 1, '2026-08-05 09:52:36.368', '2026-10-20 09:36:44.276', NULL),
(2, '文档中心', 'docs', 'link', 'https://docs.devlovecode.com', '', 1, 0, '2026-08-06 12:24:20.770', '2026-08-06 12:24:20.770', NULL),
(3, '在线体验', 'demo', 'page', '', '# 在线体验行简\n\n无需注册，直接登录体验完整的企业管理平台。**7 大角色体验账号**已就绪，可登录体验各模块核心功能；演示数据会随版本回归不定期重置，以下体验路径供参考。\n\n## 🔗 体验入口\n\n- **电脑端**：[admin.devlovecode.com](https://admin.devlovecode.com/)\n- **手机端**：[m.devlovecode.com](https://m.devlovecode.com/)（同一账号，随时随地查数据）\n- **桌面客户端**：macOS 版已上线（原生窗口 + 托盘常驻，同一账号数据实时同步），联系我们获取安装包\n\n## 🔑 体验账号（7 大角色，密码统一 `123456`）\n\n| 角色 | 账号 | 密码 | 可体验内容 |\n| --- | --- | --- | --- |\n| 销售 | `zhangsan` | `123456` | CRM 全流程演示数据、合同审批提交、项目、网盘 |\n| 销售经理 | `wangwu` | `123456` | 团队数据视角（本部门及下级），审批销售提交的合同 |\n| 销售总监 | `salesdir` | `123456` | 销售部跨组数据汇总 |\n| 财务专员 | `zhaoliu` | `123456` | 科目 / 凭证 / 应收应付 / 发票 / 回款核销 |\n| 采购专员 | `zhouba` | `123456` | 供应商 / 采购订单 / 入库 / 库存 |\n| 人事专员 | `sunqi` | `123456` | 组织架构 / 员工档案 / 考勤 / 请假 / 招聘 / 绩效 |\n| 普通员工 | `emp01` | `123456` | 请假 / 报销 / 日程 / 公告 / 审批 / 网盘 |\n\n> 💡 推荐玩法：先用 `zhangsan` 提交一笔合同审批，再换 `wangwu` 登录，在**审批中心 → 我的待办**里审批它——这就是一套真实的跨角色审批流。\n\n### 📦 可体验的模块\n\n| 模块 | 体验内容 |\n| --- | --- |\n| CRM | 线索公海领取、客户跟进、商机阶段推进、合同审批与回款 |\n| 财务 | 会计科目、凭证、应收应付、发票、回款核销 |\n| 进销存 | 供应商、采购订单、双仓库、库存流水 |\n| 人事 | 组织架构、员工档案、考勤打卡、请假 |\n| 协同办公 | 报销、日程、公告、项目、跟进计划 |\n\n> 演示数据会随版本回归测试不定期重置，以登录后实际内容为准。\n\n### 🗺 建议体验路径（约 10 分钟）\n\n1. **销售 `zhangsan`** 登录：工作台看指标与漏斗 → 线索公海领一条线索 → 商机推进阶段\n2. 新建一笔合同并**提交审批**，去审批中心「我发起的」看进度\n3. 换 **销售经理 `wangwu`** 登录：在「我的待办」里审批刚才的合同\n4. 换 **财务 `zhaoliu`** 看凭证与回款，换 **采购 `zhouba`** 看采购订单与库存\n5. 换 **人事 `sunqi`** 看组织架构与考勤，换 **员工 `emp01`** 体验请假与报销\n6. **个人中心**：查看个人资料与消息设置（API Key / MCP「AI 业务系统」为正式用户权益，演示账号未开通）\n\n> 📌 体验须知：请勿修改登录密码、删除演示数据，请勿录入真实客户信息；演示数据会不定期更新，遇到问题欢迎随时反馈。\n\n---\n\n## 📋 你能看到什么\n\n### CRM 客户管理\n- **线索管理**：线索录入、跟进、转化、线索公海\n- **客户管理**：客户分级、跟进记录、客户公海\n- **商机管理**：商机漏斗、阶段流转、成交概率\n- **合同管理**：合同签订、回款计划、回款记录\n\n### 工作台\n- 核心指标卡片（客户/商机/合同/回款汇总）\n- 近 30 天回款趋势图\n- 商机漏斗可视化\n- 审批进度与消息通知\n\n### 更多模块\n- **审批中心**：我的待办 / 我的已办 / 我发起的\n- **项目管理**：项目列表与任务\n- **网盘**：企业文件云盘\n- **个人中心**：API Key 与 MCP 配置（AI 业务系统入口）\n\n---\n\n## 💬 想要完整体验？联系我们\n\n体验账号开放的是**各角色核心模块**（销售视角 CRM 全流程 + 审批 + 财务 + 进销存 + 人事 + 协同办公）。如果你需要体验**全部 13 个模块**的管理员视角，或者想**在自己的服务器上部署**，随时联系我们：\n\n| 联系方式 | |\n| --- | --- |\n| 📞 **电话** | [15139960649](tel:15139960649) |\n| 📧 **邮箱** | [shichenyang@devlovecode.com](mailto:shichenyang@devlovecode.com) |\n| 📍 **地址** | 河南省洛阳市 |\n\n**1000 元一次性部署费**，源码级交付到你的服务器，数据完全归你所有，当天部署当天用。\n\n---\n\n## 🔥 新客权益\n\n现在联系我们，享受以下权益：\n\n- ✅ **软件开源**（MIT 协议，不限用户数、不限模块，软件授权费为零）\n- ✅ **1000 元全包部署服务费**（部署+初始化+培训）\n- ✅ **赠送 1 次定制需求**（价值 1000 元）\n- ✅ **1 对 1 使用培训**\n\n> 权益长期有效，联系我们即可享受。我们每多服务一家企业，产品就多一份打磨。\n', 1, 0, '2026-08-08 16:27:38.472', '2026-10-20 09:36:44.276', NULL),
(4, '隐私政策', 'privacy', 'page', NULL, '# 隐私政策\n\n更新日期：2026-10-10\n\n河南爱编程网络科技有限公司（以下简称"我们"）通过本网站（devlovecode.com，以下简称"本站"）向您提供产品与服务信息。我们深知个人信息对您的重要性，将按照法律法规要求采取安全保护措施。请您在使用本站前仔细阅读本政策。\n\n## 一、我们收集的信息\n\n1. **留言信息**：当您通过"联系我们"表单提交留言时，我们会收集您主动填写的姓名、联系电话、电子邮箱、公司名称及留言内容，用于与您取得联系、解答咨询及提供部署与售前服务。\n2. **访问统计信息**：为改进网站体验，本站使用自建的第一方访问统计（不使用第三方统计或广告 SDK），收集：匿名访客标识（随机生成、不含任何个人身份信息的 UUID）、访问页面与时间、来源页面、IP 地址与浏览器 User-Agent。\n\n## 二、信息的使用\n\n- 留言信息仅用于售前咨询响应与服务对接，保存在我们的客户管理系统中，不会出售或提供给任何无关第三方。\n- 访问统计信息仅用于流量分析与页面优化，以汇总形式使用，不用于识别您的个人身份，也不与第三方共享。\n\n## 三、信息的存储与保护\n\n- 上述信息存储于我们位于中国内地的服务器，并采取访问控制、全站 HTTPS 传输加密等安全措施。\n- 留言信息在咨询关系存续期间及终止后的合理期限内保留，用于后续服务；访问日志按内部保留策略定期清理。\n\n## 四、您的权利\n\n如您希望查询、更正或删除我们持有的您的个人信息，或撤回同意，可通过下方联系方式与我们联系，我们将在核实后及时处理。\n\n## 五、政策更新\n\n我们可能适时更新本政策，更新后将在本页面发布并标注更新日期。\n\n## 六、联系我们\n\n- 邮箱：shichenyang@devlovecode.com\n- 电话：15139960649\n- 地址：河南省洛阳市\n\n本网站由河南爱编程网络科技有限公司运营，备案号：豫ICP备2024074107号-2。', 1, 0, '2026-08-22 16:06:39.511', '2026-10-10 18:07:18.701', NULL);

DROP TABLE IF EXISTS `cms_push_log`;

CREATE TABLE `cms_push_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `channel` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '通道 baidu/indexnow',
  `url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '推送URL',
  `ref_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '关联类型 cms_article/custom',
  `ref_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '关联ID(0=纯URL)',
  `status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'success/failed/skipped',
  `http_code` int NOT NULL DEFAULT '0' COMMENT 'HTTP状态码(0=未发出请求)',
  `resp_body` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '响应摘要(截断)',
  `error` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '失败或跳过原因',
  `batch_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '批次ID(同一次推送操作共享)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_channel_url_created` (`channel`,`url`,`created_at`),
  KEY `idx_batch_id` (`batch_id`),
  KEY `idx_cms_push_log_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=238 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='搜索引擎推送日志';

DROP TABLE IF EXISTS `cms_tag`;

CREATE TABLE `cms_tag` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '标签名称',
  `slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'URL别名',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `status` tinyint DEFAULT '1' COMMENT '1启用 0禁用',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_cms_tag_slug` (`slug`),
  KEY `idx_cms_tag_created_at` (`created_at`),
  KEY `idx_cms_tag_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='标签';

INSERT INTO `cms_tag` (`id`, `name`, `slug`, `sort`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '500元特惠', '500-yuan', 1, 1, '2026-08-12 12:08:41.893', '2026-08-12 12:08:41.893', '2026-08-12 12:09:20.825'),
(2, '1', '', 0, 1, '2026-08-22 16:21:38.420', '2026-08-22 16:21:38.420', '2026-08-22 16:23:35.373'),
(4, '2', 'bb', 1, 0, '2026-08-22 16:21:53.799', '2026-08-22 16:23:15.146', '2026-08-22 16:23:31.646'),
(5, '公司新闻', NULL, 0, 1, '2026-08-22 18:01:29.539', '2026-08-22 18:01:29.539', NULL),
(6, '产品动态', NULL, 0, 1, '2026-08-22 18:01:29.539', '2026-08-22 18:01:29.539', NULL),
(7, '技术分享', NULL, 0, 1, '2026-08-22 18:01:29.539', '2026-08-22 18:01:29.539', NULL);

DROP TABLE IF EXISTS `cms_track_event`;

CREATE TABLE `cms_track_event` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `event` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL COMMENT '事件名',
  `path` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT '' COMMENT '页面路径',
  `title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT '' COMMENT '页面标题',
  `referrer` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT '' COMMENT '来源页',
  `visitor_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT '' COMMENT '匿名访客ID',
  `session_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT '' COMMENT '会话ID',
  `props` json DEFAULT NULL COMMENT '扩展属性JSON',
  `ip` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT '' COMMENT '上报IP',
  `ua` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT '' COMMENT 'User-Agent',
  `created_at` datetime(3) DEFAULT NULL COMMENT '上报时间',
  PRIMARY KEY (`id`),
  KEY `idx_cms_track_event_event` (`event`),
  KEY `idx_cms_track_event_path` (`path`),
  KEY `idx_cms_track_event_visitor` (`visitor_id`),
  KEY `idx_cms_track_event_ip` (`ip`),
  KEY `idx_cms_track_event_created_at` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4054 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CMS官网埋点事件';

DROP TABLE IF EXISTS `contract_field`;

CREATE TABLE `contract_field` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '合同ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_c_rfv` (`resource_id`,`field_id`,`field_value`),
  KEY `idx_contract_field_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='合同自定义字段值';

DROP TABLE IF EXISTS `contract_field_blob`;

CREATE TABLE `contract_field_blob` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '合同ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值(大文本)',
  PRIMARY KEY (`id`),
  KEY `idx_contract_field_blob_resource_id` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='合同自定义字段大值';

DROP TABLE IF EXISTS `crm_business_title`;

CREATE TABLE `crm_business_title` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '企业名称',
  `tax_no` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '税号',
  `address` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '地址',
  `phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '电话',
  `bank_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '开户行',
  `bank_account` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '银行账号',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_business_title_name` (`name`),
  KEY `idx_crm_business_title_created_at` (`created_at`),
  KEY `idx_crm_business_title_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='工商抬头(开票用的企业信息)';

DROP TABLE IF EXISTS `crm_contract`;

CREATE TABLE `crm_contract` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `contract_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '合同编号',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '合同名称',
  `customer_id` bigint unsigned NOT NULL COMMENT '客户ID',
  `opportunity_id` bigint unsigned DEFAULT NULL COMMENT '来源商机ID',
  `title_id` bigint unsigned DEFAULT NULL COMMENT '工商抬头ID',
  `total_amount` decimal(14,2) NOT NULL COMMENT '合同总额',
  `received_amount` decimal(14,2) DEFAULT '0.00' COMMENT '已回款总额(累计维护)',
  `signed_date` date DEFAULT NULL COMMENT '签订日期',
  `start_date` date DEFAULT NULL COMMENT '开始日期',
  `end_date` date DEFAULT NULL COMMENT '结束日期',
  `stage` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT' COMMENT '阶段(字典CONTRACT_STAGE)',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '负责人',
  `follower_id` bigint unsigned DEFAULT NULL COMMENT '最新跟进人',
  `follow_time` datetime(3) DEFAULT NULL COMMENT '最新跟进时间',
  `content` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '合同内容/备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `approval_status` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'NONE' COMMENT '审批状态(NONE/PROCESSING/APPROVED/REJECTED/REVOKED)',
  `category` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '合同分类',
  `archived_at` datetime(3) DEFAULT NULL COMMENT '归档时间',
  `archived_by` bigint unsigned DEFAULT NULL COMMENT '归档人',
  `expire_reminded_on` date DEFAULT NULL COMMENT '到期提醒已提醒日(防重)',
  PRIMARY KEY (`id`),
  KEY `idx_contract_customer` (`customer_id`),
  KEY `idx_crm_contract_opportunity_id` (`opportunity_id`),
  KEY `idx_crm_contract_stage` (`stage`),
  KEY `idx_contract_owner` (`owner_id`),
  KEY `idx_crm_contract_created_at` (`created_at`),
  KEY `idx_crm_contract_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=101 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 合同';

DROP TABLE IF EXISTS `crm_contract_item`;

CREATE TABLE `crm_contract_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `contract_id` bigint unsigned NOT NULL COMMENT '合同ID',
  `product_id` bigint unsigned DEFAULT NULL COMMENT '关联产品ID',
  `product_name` varchar(255) NOT NULL COMMENT '产品名称',
  `quantity` decimal(14,2) NOT NULL DEFAULT '1.00' COMMENT '数量',
  `unit` varchar(20) DEFAULT NULL COMMENT '单位',
  `unit_price` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '单价',
  `amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '小计(数量*单价)',
  `remark` varchar(255) DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_contract_item_contract` (`contract_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='合同产品明细';

DROP TABLE IF EXISTS `crm_contract_payment_plan`;

CREATE TABLE `crm_contract_payment_plan` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `contract_id` bigint unsigned NOT NULL COMMENT '合同ID',
  `plan_date` date NOT NULL COMMENT '计划回款日期',
  `plan_amount` decimal(14,2) NOT NULL COMMENT '计划金额',
  `received_amount` decimal(14,2) DEFAULT '0.00' COMMENT '已回款金额(累计维护)',
  `status` tinyint DEFAULT '0' COMMENT '0未回款 1部分 2已回款',
  `remark` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_contract_payment_plan_contract_id` (`contract_id`),
  KEY `idx_crm_contract_payment_plan_created_at` (`created_at`),
  KEY `idx_crm_contract_payment_plan_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=73 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='回款计划';

DROP TABLE IF EXISTS `crm_contract_payment_record`;

CREATE TABLE `crm_contract_payment_record` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `contract_id` bigint unsigned NOT NULL COMMENT '合同ID',
  `plan_id` bigint unsigned DEFAULT NULL COMMENT '关联回款计划(可选)',
  `received_date` date NOT NULL COMMENT '实际回款日期',
  `amount` decimal(14,2) NOT NULL COMMENT '回款金额',
  `method` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '回款方式(字典PAYMENT_METHOD)',
  `remark` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_contract_payment_record_contract_id` (`contract_id`),
  KEY `idx_crm_contract_payment_record_plan_id` (`plan_id`),
  KEY `idx_crm_contract_payment_record_created_at` (`created_at`),
  KEY `idx_crm_contract_payment_record_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=107 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='回款记录';

DROP TABLE IF EXISTS `crm_contract_template`;

CREATE TABLE `crm_contract_template` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(255) NOT NULL COMMENT '模板名称',
  `content` longtext NOT NULL COMMENT 'Markdown正文(含${变量}占位符)',
  `remark` varchar(500) DEFAULT NULL COMMENT '说明',
  `enabled` tinyint NOT NULL DEFAULT '1' COMMENT '1启用 0停用',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '创建人',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_ct_enabled` (`enabled`,`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='合同模板';

INSERT INTO `crm_contract_template` (`id`, `name`, `content`, `remark`, `enabled`, `owner_id`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '软件服务合同（标准模板）', 'sadfas ${contractNo}${startDate}${stage}', '软件部署服务合同标准模板，含 ${变量} 占位符，套打时自动替换', 1, 1, '2026-08-04 20:07:00.209', '2026-08-06 16:15:16.052', NULL),
(2, '技术服务合同（标准模板）', '# 技术服务合同\n\n**合同编号：** ${contractNo}\n\n甲方（委托方）：${customerName}\n统一社会信用代码/税号：${taxNo}\n地址：${titleAddress}\n电话：${titlePhone}\n开户行：${bankName}\n银行账号：${bankAccount}\n\n乙方（服务方）：${titleName}\n地址：${titleAddress}\n电话：${titlePhone}\n\n## 第一条 服务内容\n\n甲方委托乙方提供技术服务，具体服务内容、技术指标及验收标准以双方确认的技术方案为准。\n\n## 第二条 服务期限\n\n本合同服务期限自 **${startDate}** 起至 **${endDate}** 止。合同期满前30日，双方可协商续签事宜。\n\n## 第三条 合同金额及支付方式\n\n1. 本合同技术服务总金额为 **¥${totalAmount}** 元（大写：人民币 元整），含税。\n2. 支付方式：按双方约定节点分期支付，具体如下：\n   - 合同签订后支付首付款；\n   - 服务验收合格后支付尾款。\n3. 甲方每次付款前，乙方应开具等额合法有效的增值税发票。\n\n## 第四条 双方权利义务\n\n### 4.1 甲方权利义务\n1. 及时向乙方提供开展技术服务所需的资料、数据及必要的配合；\n2. 按合同约定及时足额支付服务费用；\n3. 对乙方提供的服务成果及时组织验收。\n\n### 4.2 乙方权利义务\n1. 按约定时间、标准完成技术服务并交付成果；\n2. 对甲方提供的资料、数据保密，未经甲方书面同意不得向第三方披露；\n3. 保证服务成果不侵犯任何第三方知识产权。\n\n## 第五条 验收\n\n服务完成后，甲方应在 **7个工作日** 内组织验收。逾期未验收且未提出书面异议的，视为验收合格。\n\n## 第六条 违约责任\n\n1. 乙方未按约定提供服务或服务成果不合格的，应负责整改直至合格，逾期超过15日的，甲方有权解除合同并要求退还相应款项；\n2. 甲方逾期付款的，每逾期一日按未付款项的 **0.05%** 支付违约金；\n3. 任何一方违反保密义务给对方造成损失的，应承担赔偿责任。\n\n## 第七条 知识产权\n\n服务过程中产生的技术成果及知识产权归属，按双方另行签订的知识产权协议约定执行；未约定的，依相关法律法规确定。\n\n## 第八条 保密条款\n\n双方对本合同内容及履行过程中知悉的对方商业秘密负有保密义务，保密期限自合同生效之日起 **3年**。\n\n## 第九条 争议解决\n\n因本合同引起的争议，双方应友好协商解决；协商不成的，任何一方均可向 **乙方所在地** 人民法院提起诉讼。\n\n## 第十条 其他\n\n1. 本合同一式 **贰** 份，甲乙双方各执 **壹** 份，具有同等法律效力；\n2. 本合同自双方签字（盖章）之日起生效；\n3. 未尽事宜，双方可签订补充协议，补充协议与本合同具有同等法律效力。\n\n甲方（盖章）：${customerName}    乙方（盖章）：${titleName}\n\n授权代表：                    授权代表：\n\n签订日期：${signedDate}    签订日期：${signedDate}\n', '技术服务合同标准模板，含 ${变量} 占位符，套打时自动替换', 1, 1, '2026-08-06 13:04:46.859', '2026-08-06 13:04:46.859', NULL),
(3, '1', '11', '', 1, 1, '2026-08-18 20:07:23.102', '2026-08-18 20:07:23.102', '2026-08-18 20:45:45.329'),
(4, '2', '22', '', 1, 1, '2026-08-18 20:08:28.713', '2026-08-18 20:08:28.713', '2026-08-18 20:45:41.937'),
(5, '3', '33', '', 1, 1, '2026-08-18 20:10:20.712', '2026-08-18 20:10:20.712', '2026-08-18 20:45:39.941'),
(6, '4', '44', '', 1, 1, '2026-08-18 20:10:29.892', '2026-08-18 20:10:29.892', '2026-08-18 20:45:37.831'),
(7, '5', '55', '', 1, 1, '2026-08-18 20:38:23.342', '2026-08-18 20:38:23.342', '2026-08-18 20:45:35.489'),
(8, '6', '66', '', 1, 1, '2026-08-18 20:38:37.064', '2026-08-18 20:38:37.064', '2026-08-18 20:45:33.568'),
(9, '7', '77', '', 1, 1, '2026-08-18 20:39:29.958', '2026-08-18 20:39:29.958', '2026-08-18 20:45:30.611'),
(10, '8', '888', '8888', 1, 1, '2026-08-18 20:39:52.874', '2026-08-18 20:43:30.839', '2026-08-18 20:45:27.721'),
(11, '9', '99', '', 1, 1, '2026-08-18 20:40:05.275', '2026-08-18 20:40:05.275', '2026-08-18 20:44:33.929'),
(12, '回归模板F', '甲方:{{客户名称}} v2', '', 1, 5, '2026-08-28 20:32:53.037', '2026-08-28 20:38:28.055', '2026-08-28 20:40:19.618'),
(13, '回归R6模板', '# 回归R6模板 甲方:${customerName} 编号:${contractNo}', '', 1, 5, '2026-09-02 00:29:21.003', '2026-09-02 00:29:21.003', '2026-09-02 00:33:25.971'),
(14, '回归R6模板v2', '# 回归R6模板 甲方:${customerName} 编号:${contractNo}', '', 1, 5, '2026-09-02 00:29:54.940', '2026-09-02 00:31:48.947', '2026-09-02 00:31:55.658'),
(15, '回归R7模板v2', '# 回归R7模板 ${customerName}', '', 1, 5, '2026-09-02 10:49:03.544', '2026-09-02 10:49:10.439', '2026-09-02 10:49:17.306');

DROP TABLE IF EXISTS `crm_customer`;

CREATE TABLE `crm_customer` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '客户名称',
  `customer_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '客户编号',
  `level` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '客户级别(字典CUSTOMER_LEVEL)',
  `source` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '客户来源(字典CUSTOMER_SOURCE)',
  `status` tinyint DEFAULT '1' COMMENT '1正常 2冻结 3流失',
  `industry` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '行业(字典INDUSTRY)',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '负责人ID(公海时NULL)',
  `follower_id` bigint unsigned DEFAULT NULL COMMENT '最新跟进人ID',
  `follow_time` datetime DEFAULT NULL COMMENT '最新跟进时间',
  `in_pool` tinyint DEFAULT '0' COMMENT '0私海 1公海',
  `pool_id` bigint unsigned DEFAULT NULL COMMENT '公海ID',
  `collection_time` datetime(3) DEFAULT NULL COMMENT '领取时间',
  `pool_reason` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '进公海原因',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_customer_level` (`level`),
  KEY `idx_crm_customer_industry` (`industry`),
  KEY `idx_owner` (`owner_id`),
  KEY `idx_pool` (`in_pool`,`pool_id`),
  KEY `idx_crm_customer_created_at` (`created_at`),
  KEY `idx_crm_customer_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=273 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 客户';

DROP TABLE IF EXISTS `crm_customer_contact`;

CREATE TABLE `crm_customer_contact` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `customer_id` bigint unsigned NOT NULL COMMENT '客户ID',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '联系人姓名',
  `contact_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '联系人编号',
  `phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '电话',
  `email` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '邮箱',
  `position` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '职务',
  `department` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '部门',
  `is_key_decision_maker` tinyint DEFAULT '0' COMMENT '0否 1是关键决策人',
  `status` tinyint DEFAULT '1' COMMENT '1正常 2停用',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_customer` (`customer_id`),
  KEY `idx_crm_customer_contact_created_at` (`created_at`),
  KEY `idx_crm_customer_contact_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=102 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='客户联系人';

DROP TABLE IF EXISTS `crm_customer_owner_history`;

CREATE TABLE `crm_customer_owner_history` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `customer_id` bigint unsigned NOT NULL COMMENT '客户ID',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '当时的负责人(进公海时NULL)',
  `action` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'TAKE/RELEASE/TRANSFER/RECYCLE',
  `operator_id` bigint unsigned NOT NULL COMMENT '操作人',
  `reason` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '原因',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_customer_owner_history_customer_id` (`customer_id`),
  KEY `idx_crm_customer_owner_history_owner_id` (`owner_id`),
  KEY `idx_crm_customer_owner_history_action` (`action`),
  KEY `idx_crm_customer_owner_history_created_at` (`created_at`),
  KEY `idx_crm_customer_owner_history_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=175 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='客户归属变更历史(追加写,不软删除)';

DROP TABLE IF EXISTS `crm_customer_pool`;

CREATE TABLE `crm_customer_pool` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '公海名称',
  `scope_dept_ids` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '可见部门ID集合(JSON数组)',
  `scope_role_ids` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '可见角色ID集合(JSON数组)',
  `admin_user_ids` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '管理员用户ID集合(JSON数组)',
  `enabled` tinyint DEFAULT NULL COMMENT '1启用 0禁用',
  `auto_recycle` tinyint DEFAULT NULL COMMENT '1开启自动回收 0关闭',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `is_default` tinyint DEFAULT '0' COMMENT '是否默认池(不可删)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_customer_pool_enabled` (`enabled`),
  KEY `idx_crm_customer_pool_created_at` (`created_at`),
  KEY `idx_crm_customer_pool_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='公海池配置';

INSERT INTO `crm_customer_pool` (`id`, `name`, `scope_dept_ids`, `scope_role_ids`, `admin_user_ids`, `enabled`, `auto_recycle`, `created_at`, `updated_at`, `deleted_at`, `is_default`) VALUES
(1, '默认公海', '', '', '', 1, 1, '2026-08-03 12:54:45.042', '2026-08-14 10:40:08.484', NULL, 1),
(11, '1', '[5,4]', '[3,4]', '[3,1]', 1, 0, '2026-08-18 21:28:58.924', '2026-08-18 21:34:46.142', '2026-08-18 21:36:10.466', 0),
(12, '2', '', '', '', 1, 0, '2026-08-18 21:33:29.309', '2026-08-18 21:33:29.309', '2026-08-18 21:36:12.753', 0);

DROP TABLE IF EXISTS `crm_customer_pool_pick_rule`;

CREATE TABLE `crm_customer_pool_pick_rule` (
  `pool_id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '公海池ID(主键,1:1)',
  `limit_daily` tinyint DEFAULT '0' COMMENT '1限制每日领取数',
  `daily_limit` bigint DEFAULT '0' COMMENT '每日领取上限',
  `limit_prev_owner` tinyint DEFAULT '0' COMMENT '1限制前归属人领取',
  `prev_owner_interval` bigint DEFAULT '0' COMMENT '前归属人重新领取间隔天数',
  `limit_new_data` tinyint DEFAULT '0' COMMENT '1限制新数据冷却期',
  `new_data_interval` bigint DEFAULT '0' COMMENT '新数据冷却天数',
  PRIMARY KEY (`pool_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='领取规则(1:1 with pool,pool_id 主键)';

DROP TABLE IF EXISTS `crm_customer_pool_recycle_rule`;

CREATE TABLE `crm_customer_pool_recycle_rule` (
  `pool_id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '公海池ID(主键,1:1)',
  `operator` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'AND' COMMENT '多条件组合 AND/OR',
  `conditions` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '回收条件JSON数组',
  PRIMARY KEY (`pool_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='回收规则(1:1 with pool)';

INSERT INTO `crm_customer_pool_recycle_rule` (`pool_id`, `operator`, `conditions`) VALUES (1, 'AND', '[{"timeField":"LAST_FOLLOW_TIME","operator":"DYNAMIC","value":"7","nullSatisfied":false}]');

DROP TABLE IF EXISTS `crm_lead`;

CREATE TABLE `crm_lead` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '线索名称',
  `lead_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '线索编号',
  `contact_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '联系人姓名',
  `phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '电话',
  `email` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '邮箱',
  `company` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '公司',
  `level` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '线索级别(字典LEAD_LEVEL)',
  `source` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '线索来源(字典LEAD_SOURCE)',
  `status` tinyint DEFAULT '1' COMMENT '1新建 2跟进中 3已转化 4无效',
  `industry` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '行业(字典INDUSTRY)',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '负责人ID(公海时NULL)',
  `follower_id` bigint unsigned DEFAULT NULL COMMENT '最新跟进人ID',
  `follow_time` datetime DEFAULT NULL COMMENT '最新跟进时间',
  `in_pool` tinyint DEFAULT '0' COMMENT '0私海 1公海',
  `pool_id` bigint unsigned DEFAULT NULL COMMENT '线索公海ID',
  `collection_time` datetime DEFAULT NULL COMMENT '领取时间',
  `pool_reason` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '进公海原因',
  `score` int NOT NULL DEFAULT '0' COMMENT '线索评分(0-100)',
  `last_scored_at` datetime DEFAULT NULL COMMENT '最近评分时间',
  `converted_customer_id` bigint unsigned DEFAULT NULL COMMENT '转化后的客户ID',
  `converted_at` datetime DEFAULT NULL COMMENT '转化时间',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `remark` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '留言内容(官网表单)',
  PRIMARY KEY (`id`),
  KEY `idx_lead_lead_level` (`level`),
  KEY `idx_lead_industry` (`industry`),
  KEY `idx_lead_owner` (`owner_id`),
  KEY `idx_lead_pool` (`in_pool`,`pool_id`),
  KEY `idx_lead_converted_customer_id` (`converted_customer_id`),
  KEY `idx_crm_lead_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=632 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 线索';

DROP TABLE IF EXISTS `crm_lead_owner_history`;

CREATE TABLE `crm_lead_owner_history` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `lead_id` bigint unsigned NOT NULL COMMENT '线索ID',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '当时的负责人(进公海时NULL)',
  `action` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'TAKE/RELEASE/TRANSFER/RECYCLE',
  `operator_id` bigint unsigned NOT NULL COMMENT '操作人',
  `reason` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '原因',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_lead_owner_history_lead_id` (`lead_id`),
  KEY `idx_crm_lead_owner_history_owner_id` (`owner_id`),
  KEY `idx_crm_lead_owner_history_action` (`action`),
  KEY `idx_crm_lead_owner_history_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=647 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 线索归属历史';

DROP TABLE IF EXISTS `crm_lead_pool`;

CREATE TABLE `crm_lead_pool` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '公海名称',
  `scope_dept_ids` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '可见部门ID集合(JSON数组)',
  `scope_role_ids` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '可见角色ID集合(JSON数组)',
  `admin_user_ids` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '管理员用户ID集合(JSON数组)',
  `enabled` tinyint DEFAULT NULL COMMENT '1启用 0禁用',
  `auto_recycle` tinyint DEFAULT NULL COMMENT '1开启自动回收 0关闭',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `is_default` tinyint DEFAULT '0' COMMENT '是否默认池(不可删)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_lead_pool_enabled` (`enabled`),
  KEY `idx_crm_lead_pool_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 线索公海池';

INSERT INTO `crm_lead_pool` (`id`, `name`, `scope_dept_ids`, `scope_role_ids`, `admin_user_ids`, `enabled`, `auto_recycle`, `created_at`, `updated_at`, `deleted_at`, `is_default`) VALUES
(1, '默认公海', '', '', '', 1, 1, '2026-08-10 15:48:23.663', '2026-08-10 15:48:23.663', NULL, 1),
(2, '1', '[5,4]', '[3,4]', '[3]', 1, 0, '2026-08-18 22:01:59.539', '2026-08-18 22:02:48.703', '2026-08-18 22:03:22.152', 0);

DROP TABLE IF EXISTS `crm_lead_pool_pick_rule`;

CREATE TABLE `crm_lead_pool_pick_rule` (
  `pool_id` bigint unsigned NOT NULL COMMENT '线索公海池ID(主键,1:1)',
  `limit_daily` tinyint DEFAULT '0' COMMENT '1限制每日领取数',
  `daily_limit` bigint DEFAULT '0' COMMENT '每日领取上限',
  `limit_prev_owner` tinyint DEFAULT '0' COMMENT '1限制前归属人领取',
  `prev_owner_interval` bigint DEFAULT '0' COMMENT '前归属人重新领取间隔天数',
  `limit_new_data` tinyint DEFAULT '0' COMMENT '1限制新数据冷却期',
  `new_data_interval` bigint DEFAULT '0' COMMENT '新数据冷却天数',
  PRIMARY KEY (`pool_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 线索领取规则';

DROP TABLE IF EXISTS `crm_lead_pool_recycle_rule`;

CREATE TABLE `crm_lead_pool_recycle_rule` (
  `pool_id` bigint unsigned NOT NULL COMMENT '线索公海池ID(主键,1:1)',
  `operator` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'AND' COMMENT '多条件组合 AND/OR',
  `conditions` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '回收条件JSON数组',
  PRIMARY KEY (`pool_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 线索回收规则';

INSERT INTO `crm_lead_pool_recycle_rule` (`pool_id`, `operator`, `conditions`) VALUES (1, 'AND', '[{"timeField":"LAST_FOLLOW_TIME","operator":"DYNAMIC","value":"15","nullSatisfied":false}]');

DROP TABLE IF EXISTS `crm_opportunity`;

CREATE TABLE `crm_opportunity` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商机名称',
  `opportunity_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '商机编号',
  `customer_id` bigint unsigned NOT NULL COMMENT '关联客户ID',
  `expected_amount` decimal(14,2) DEFAULT NULL COMMENT '预计金额',
  `expected_close_date` date DEFAULT NULL COMMENT '预计成交日期',
  `stage` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PROSPECTING' COMMENT '阶段(字典OPPORTUNITY_STAGE)',
  `stage_entered_at` datetime(3) DEFAULT NULL COMMENT '当前阶段进入时间',
  `lost_reason` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '结构化输单原因',
  `stage_stagnant_reminded_on` date DEFAULT NULL COMMENT '当前阶段停滞提醒日期',
  `probability` bigint DEFAULT NULL COMMENT '成交概率0-100',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '负责人',
  `follower_id` bigint unsigned DEFAULT NULL COMMENT '最新跟进人',
  `follow_time` datetime(3) DEFAULT NULL COMMENT '最新跟进时间',
  `source_clue_id` bigint unsigned DEFAULT NULL COMMENT '来源线索ID',
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '描述',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_opp_customer` (`customer_id`),
  KEY `idx_opp_stage` (`stage`),
  KEY `idx_opp_owner` (`owner_id`),
  KEY `idx_crm_opportunity_created_at` (`created_at`),
  KEY `idx_crm_opportunity_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=104 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 商机';

DROP TABLE IF EXISTS `crm_product`;

CREATE TABLE `crm_product` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '产品名称',
  `product_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '产品编号',
  `category` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '分类(字典PRODUCT_CATEGORY)',
  `unit` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '单位',
  `standard_price` decimal(14,2) DEFAULT NULL COMMENT '标准价格',
  `cost_price` decimal(14,2) DEFAULT NULL COMMENT '成本价',
  `status` tinyint DEFAULT '1' COMMENT '1上架 2下架',
  `image_url` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '商品主图URL',
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '描述',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_product_name` (`name`),
  KEY `idx_crm_product_category` (`category`),
  KEY `idx_crm_product_status` (`status`),
  KEY `idx_crm_product_created_at` (`created_at`),
  KEY `idx_crm_product_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=192 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM 商品';

INSERT INTO `crm_product` (`id`, `name`, `product_no`, `category`, `unit`, `standard_price`, `cost_price`, `status`, `image_url`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '行简一体化管理平台', 'QZT-SOFT-001', '软件产品', '套', 1000.00, 0.00, 1, 'https://cdn.devlovecode.com/product/cover/187ab68f12edfe7794774410de6c9088.png', '# 行简一体化管理平台\n\n整套**开源**企业管理软件（MIT 协议），**软件本体以开源方式提供，企业可自行部署使用**；如需帮助部署，一键式交钥匙服务收取 1000 元费用，另有可选维保服务。包含 CRM 客户管理、审批流、进销存、财务、HRM、CMS 官网等全套模块，源码级交付部署到客户自己的阿里云。\n\n## 收费模式\n\n| 项目 | 内容 | 费用 |\n| --- | --- | --- |\n| 平台软件 | 开源软件（MIT 协议），全部功能模块，不限用户数 | **0 元（无软件授权费），可自行部署** |\n| 部署服务费 | 一键式交钥匙部署：环境搭建、部署上线、数据初始化、使用培训 | **1000 元（一次性）** |\n| 定制开发 | 后续追加功能按人天计费 | 300 元/人天（福利价，2027 年 3 月 31 日前签约有效；原 500 元/人天） |\n| 维保服务 | 上线后 3 个月内问题第一时间响应与修复，保障持续稳定使用 | **1000 元 / 3 个月** |\n\n## 客户需自备的阿里云资源\n\n- **2C4G 云服务器 ECS** 一台（部署应用与数据库以外的全部服务）\n- **2C2G MySQL RDS** 实例一个\n- **OSS 对象存储** + **CDN 加速**（图片与静态资源）\n- **域名**一个（没有的话我们可以帮忙申请与备案）\n- 阿里云账号保留 **500 元余额**即可覆盖上述资源的基础开销\n\n> 以上资源我们都可以协助申请、配置与调优，客户不需要任何运维经验。\n\n## 平台功能预览\n\n### 客户管理\n\n线索、公海、客户、联系人、跟进记录全生命周期管理，支持自定义字段与自定义表单。\n\n![客户管理](https://cdn.devlovecode.com/product/9cedba50243387cff6152a732ab233d1.png)\n\n### 自定义字段设计器\n\n三栏式设计器：左侧字段类型、中间表单实时预览、右侧属性编辑，业务人员零代码即可扩展表单。\n\n![自定义字段设计器](https://cdn.devlovecode.com/product/6a4f63050a76fbbfac354b9e975725ba.png)\n\n### 审批流程设计器\n\n可视化拖拽画布设计审批流，支持审批节点、条件分支、多人会签/或签/依次审批。\n\n![审批流程设计器](https://cdn.devlovecode.com/product/327cf85332b04b1ad20a277208135a92.png)\n\n### 商品与内容管理\n\n商品支持主图上传（OSS + CDN 加速）与 Markdown 富文本详情，一键同步到企业官网展示。\n\n![商品管理](https://cdn.devlovecode.com/product/a348946d68f5d88ee70dd4ef8f6a0023.png)\n\n### 工作台\n\n数据看板、待办审批、快捷入口一屏聚合。\n\n![工作台](https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png)\n\n---\n\n**软件本体为开源软件（MIT 协议，无软件授权费）；如需帮助部署，一次性 1000 元交钥匙服务费 + 阿里云基础资源，即可拥有一套属于自己的企业管理系统。**', '2026-08-04 16:32:45.959', '2026-10-16 11:37:37', NULL),
(3, '测试产品-标准', '', '', '', 0.00, 0.00, 2, '', '', '2026-08-12 12:08:00.708', '2026-08-12 12:08:02.989', '2026-08-16 21:47:29.557'),
(4, '1', 'CP20260818001', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:56:37.955', '2026-08-18 20:56:37.955', '2026-08-18 21:17:09.407'),
(5, '2', 'CP20260818002', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:56:55.433', '2026-08-18 20:56:55.433', '2026-08-18 21:17:07.460'),
(6, '3', 'CP20260818003', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:56:59.778', '2026-08-18 20:56:59.778', '2026-08-18 21:17:05.185'),
(7, '4', 'CP20260818004', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:57:03.815', '2026-08-18 20:57:03.815', '2026-08-18 21:17:02.915'),
(8, '5', 'CP20260818005', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:57:08.146', '2026-08-18 20:57:08.146', '2026-08-18 21:17:00.840'),
(9, '6', 'CP20260818006', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:57:13.011', '2026-08-18 20:57:13.011', '2026-08-18 21:16:58.640'),
(10, '7', 'CP20260818007', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:57:17.785', '2026-08-18 20:57:17.785', '2026-08-18 21:16:56.590'),
(11, '8', 'CP20260818008', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:57:23.483', '2026-08-18 20:57:23.483', '2026-08-18 21:16:54.425'),
(12, '9', 'CP20260818009', '', '', 0.00, 0.00, 1, '', '', '2026-08-18 20:57:28.675', '2026-08-18 20:57:28.675', '2026-08-18 21:16:52.370'),
(13, '10', 'CP20260818010', 'SERVICE', '', 0.00, 0.00, 1, '', '100', '2026-08-18 20:57:38.901', '2026-08-18 21:14:46.096', '2026-08-18 21:16:50.160'),
(15, '云开发月度订阅', '', '', '', 0.00, 0.00, 2, '', '', '2026-08-31 15:25:50.599', '2026-08-31 15:39:35.431', '2026-08-31 15:43:38.479'),
(16, '云开发服务', '', '', '', 0.00, 0.00, 2, '', '', '2026-08-31 15:32:48.676', '2026-08-31 15:39:35.435', '2026-08-31 15:43:36.995'),
(17, '汉服软件部署服务', '', '', '', 0.00, 0.00, 2, '', '', '2026-08-31 15:32:58.594', '2026-08-31 15:39:35.433', '2026-08-31 15:43:35.566'),
(18, '小程序云开发（个人版）', '', '', '', 0.00, 0.00, 2, '', '', '2026-08-31 15:35:48.091', '2026-08-31 15:39:35.431', '2026-08-31 15:43:34.232'),
(19, '小程序企业认证', '', '', '', 0.00, 0.00, 2, '', '', '2026-08-31 15:36:06.199', '2026-08-31 15:39:35.435', '2026-08-31 15:43:32.095'),
(20, '汉服软件部署实施服务', 'CP20260831006', '技术服务', '次', 1000.00, 0.00, 1, 'https://cdn.devlovecode.com/product/20260831/697bcf82f32d136797b752479444b412.png', '# 「云裳记」汉服妆造预约小程序 · 部署实施服务\n\n一套面向**汉服体验馆 / 妆造工作室**的微信小程序预约系统。微信云开发全托管（云函数 + 云数据库 + 云存储），**无自建服务器、免域名备案、免运维**。本服务将整套系统部署到您自己的小程序账号与云开发环境，交付即可开门营业。\n\n## 收费模式\n\n| 项目 | 内容 | 费用 |\n| --- | --- | --- |\n| 部署实施 | 小程序发布、云函数部署、数据库初始化、管理端配置、店长培训 | **1000 元 / 次** |\n| 二次开发 | 新增功能、界面定制、对接其他系统 | 另行报价 |\n\n## 客户需自备的官方费用\n\n- **微信小程序账号**（企业认证，300 元/年认证费由微信官方收取）\n- **微信云开发环境**（按量付费，基础用量约 19.9 元/月起）\n- **微信支付商户号**（如需在线收款时绑定，可选）\n\n> 以上账号我们全程协助注册、认证与配置，客户不需要任何技术经验。\n\n## 小程序功能预览（顾客端）\n\n### 首页选款\n\n宋制 / 明制 / 唐制分类、本周精选、活动位与搜索，每套标注妆造时长与到店体验提示。\n\n![首页选款](https://cdn.devlovecode.com/product/20260831/697bcf82f32d136797b752479444b412.png)\n\n### 款式详情\n\n大图展示、尺码选择、服务标签（一客一消毒、免费改腰等），一键直达预约。\n\n![款式详情](https://cdn.devlovecode.com/product/20260831/4ae6b63083e1d0eca0bd32534b6e8324.png)\n\n### 妆造套餐\n\n简妆 / 全妆 / 盛典三档套餐明码标价，标注时长与「与套服同立省」提示，可现场升档。\n\n![妆造套餐](https://cdn.devlovecode.com/product/20260831/a787f43c940cf25307990692d196652c.png)\n\n### 到店预约\n\n选门店、指定妆造师（可免加价）、近 7 天日期与时段自助挑选；同一妆造师同一时段**防撞单**，先到先得。\n\n![到店预约](https://cdn.devlovecode.com/product/20260831/3bb3758036b013c661ddaacf30dae5bb.png)\n\n### 我的预约 · 到店核销凭证\n\n订单按「待体验 / 已完成 / 已取消」分类，到店出示订单详情页给店员核对即可，含温馨提示与取消规则。\n\n![我的预约](https://cdn.devlovecode.com/product/20260831/0802b0f1a7ec5ef33e1126ae5bed7a41.png)\n\n![订单详情](https://cdn.devlovecode.com/product/20260831/05476bff81a57699cda0d072acf14961.png)\n\n### 深色模式\n\n宣纸、墨、朱砂东方设计系统，自动跟随系统深浅色，夜间浏览不刺眼。\n\n![深色模式](https://cdn.devlovecode.com/product/20260831/7a552fca4ea4b0aec1500c00213cdb6e.png)\n\n## 店铺管理端（同样在小程序内）\n\n管理端无需下载 App，店长微信打开即用；管理员白名单鉴权，非授权人员不可见。\n\n### 管理台总览\n\n今日妆造师在岗、待办处理、快捷操作一屏聚合，数据来自云开发实时数据库。\n\n![管理台总览](https://cdn.devlovecode.com/product/20260831/5d11204039fe61c234af5bbb5ae958f0.png)\n\n### 预约排期\n\n按日查看时段容量与当日预约明细，一键核销完成；妆造师排班与可约时段模板自助维护。\n\n![预约排期](https://cdn.devlovecode.com/product/20260831/65cfde5c70bf1ff7127c0c519fc57aba.png)\n\n### 订单管理\n\n核销完成、穿着离店、取消等状态流转，支持一键**导出订单 CSV** 对账。\n\n![订单管理](https://cdn.devlovecode.com/product/20260831/e138e3813daf819055573cd274d2bdca.png)\n\n### 库存与上下架\n\n款式管理、价格调整、一键上下架，下架款式立即在小程序隐藏。\n\n![库存与上下架](https://cdn.devlovecode.com/product/20260831/b6ca0a2e63230358d7188e13342aad87.png)\n\n## 交付清单\n\n- 小程序源码部署至客户小程序账号，协助体验版与正式版发布审核\n- 6 个云函数部署：登录 / 商品目录 / 预约 / 管理端 / 支付 / 支付回调\n- 云数据库集合与索引初始化（预约表唯一索引，防止并发撞单）\n- 管理员白名单配置 + 店长线上培训（约 1 小时）\n- 微信支付接入指引（绑定商户号后即可在线预付与退款）\n\n---\n\n**总计投入：1000 元一次性服务费 + 微信官方基础费用，即可拥有属于自己店铺的预约小程序。**', '2026-08-31 15:37:46.711', '2026-08-31 16:14:33.753', NULL),
(22, '桶装水软件部署实施服务', 'CP20260831007', '技术服务', '次', 1000.00, 0.00, 1, 'https://cdn.devlovecode.com/product/20260831/d5e3629c6ad35dcc92e69e745f18f0ca.png', '# 「碧泉到家」桶装水配送小程序 · 部署实施服务\n\n一套面向**水站 / 桶装水配送商家**的微信小程序订水系统。顾客在线订水、购买水票，骑手接单配送，水站掌柜在小程序内直接经营——**用户端 + 配送端 + 管理端三端一体**。微信云开发全托管（云函数 + 云数据库 + 云存储），**无自建服务器、免域名备案、免运维**。本服务将整套系统部署到您自己的小程序账号与云开发环境，交付即可接单开送。\n\n## 收费模式\n\n| 项目 | 内容 | 费用 |\n| --- | --- | --- |\n| 部署实施 | 小程序发布、云函数部署、数据库初始化、管理端配置、店长培训 | **1000 元 / 次** |\n| 二次开发 | 新增功能、界面定制、对接其他系统 | 另行报价 |\n\n## 客户需自备的官方费用\n\n- **微信小程序账号**（企业认证，300 元/年认证费由微信官方收取）\n- **微信云开发环境**（按量付费，基础用量约 19.9 元/月起）\n- **微信支付商户号**（如需在线收款时绑定，可选）\n\n> 以上账号我们全程协助注册、认证与配置，客户不需要任何技术经验。\n\n## 小程序功能预览（顾客端）\n\n### 首页选购\n\n品牌分类筛选（农夫山泉 / 怡宝 / 百岁山等）、关键词搜索、商品加购与浮动结算条，加购即结算，地址栏自动定位门店服务范围。\n\n![首页选购](https://cdn.devlovecode.com/product/20260831/d5e3629c6ad35dcc92e69e745f18f0ca.png)\n\n### 水票系统\n\n买 10 送 1 的水票权益：购票入账、换水自动冻结核销、跨批次先进先出、过期自动清零，全程流水可查——水站的锁客神器。\n\n![水票权益](https://cdn.devlovecode.com/product/20260831/11b016711d6e97aa2899024eb4642188.png)\n\n### 确认订单 · 支付\n\n收货地址一键选用、送达时间段预约、优惠券自动抵扣、满 2 桶免配送费；微信支付快捷下单。\n\n![确认订单](https://cdn.devlovecode.com/product/20260831/99fd508719f0dbf660bb8d84c9a619d0.png)\n\n### 订单跟踪\n\n全部 / 待配送 / 配送中 / 已完成四态筛选；订单详情实时显示骑手与配送进度，支持在线取消（未配送单）、复制单号、一键「再来一单」。\n\n![订单列表](https://cdn.devlovecode.com/product/20260831/b537125d34c211196a901e1d3ffb6939.png)\n\n![订单详情 · 配送跟踪](https://cdn.devlovecode.com/product/20260831/4442882ce5fbac062ebcb9c8e4f739ef.png)\n\n### 收货地址管理\n\n多地址管理、默认地址切换、标签（家 / 公司），送水上门地址一键带入订单。\n\n![收货地址](https://cdn.devlovecode.com/product/20260831/8bea2b1da2eb4a35d5ff3634456aeb42.png)\n\n### 我的 · 会员资产\n\n余额、水票、优惠券统计与订单 / 地址 / 客服快捷入口，配送员与管理员入口按账号权限自动显示。\n\n![我的](https://cdn.devlovecode.com/product/20260831/871cb2d675bdb64263b83d6898d5ee02.png)\n\n## 配送员端（同一个小程序，身份自动识别）\n\n- **配送工作台**：接单开关（收工不再派单）、今日任务统计，待取货 / 配送中 / 已送达三态流转\n\n![配送工作台](https://cdn.devlovecode.com/product/20260831/b136bef916c871b1a9f997a41d35324c.png)\n\n- **配送执行**：路线示意、联系客户、导航上门、送达确认回执实时同步水站与顾客\n\n![配送执行](https://cdn.devlovecode.com/product/20260831/acdc5479568644a729e9c6716d97526a.png)\n\n- **防撞单**：同一订单多个骑手抢单只成功一人，系统级防重复\n\n## 管理端（同样在小程序内）\n\n- **经营工作台**：今日订单 / 营收 / 出库核心指标，近 7 日出库柱状图，库存水位预警，骑手在线状态\n\n![经营工作台](https://cdn.devlovecode.com/product/20260831/66afb92ae2b4b130eaba691c2b77153e.png)\n\n- **订单管理**：四态筛选、一键派单给指定骑手，派单后订单状态实时翻转\n\n![订单管理 · 派单](https://cdn.devlovecode.com/product/20260831/848a226cf5657e6a9751544d7f12269c.png)\n\n- 手机号即配送员身份关联，无需额外 App，掌柜微信打开即用\n\n## 交付清单\n\n- 小程序源码部署至客户小程序账号，协助体验版与正式版发布审核\n- 6 个云函数部署：登录 / 商城 / 会员 / 交易 / 配送 / 管理端\n- 云数据库集合与唯一索引初始化（订单防重、防超卖、防重复核销）\n- 管理员白名单配置 + 店长线上培训（约 1 小时）\n- 微信支付接入指引（绑定商户号后即可在线收款）\n\n---\n\n**总计投入：1000 元一次性服务费 + 微信官方基础费用，即可拥有属于自己水站的订水小程序。**', '2026-08-31 16:42:12.825', '2026-08-31 16:54:23.083', NULL),
(23, '验证测试-半增量更新(临时)', 'CP20260831003', '验证改分类', '', 1.00, 0.00, 1, '', '', '2026-08-31 17:27:34.343', '2026-08-31 17:27:55.784', '2026-08-31 17:28:22.307'),
(64, 'love-play 恋爱社交平台', 'PRJ-20261016-001', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：长期迭代的大型社交平台（hongjie-love），个人主导的全栈项目。\n\n- **技术栈**：Java（Spring）后端 + 前端多端\n- **我的参与**：872 次提交，2024-03 ~ 2026-09 持续迭代\n- **范围**：用户体系、职业分类、内容与互动等完整业务链路', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(65, '短工直聘 · 招聘平台后端（DGR）', 'PRJ-20261016-002', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：蓝领短工招聘平台「短工直聘」的核心后端。\n\n- **技术栈**：RuoYi-Vue-Plus（Spring Boot）\n- **我的参与**：562 次提交，2025-01 ~ 2026-09\n- **范围**：岗位发布、报名流程、薪酬批次、区域代理等核心模块', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(66, '校园之家平台', 'PRJ-20261016-003', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：以 RuoYi 为统一底座的校园综合服务平台（进行中）。\n\n- **技术栈**：RuoYi 统一 Spring Boot 后端 + 管理后台\n- **我的参与**：224 次提交，2026-10 启动，持续开发中\n- **范围**：统一后端底座与管理后台搭建', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(67, 'AiPerm · AI 协作开发业务基座', 'PRJ-20261016-004', '后端', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/8c4b77e3b8e06409e49c750ecf8d1ad9.png', 'AiPerm 是面向 AI 协作开发场景的业务基座：帮团队快速搭起「Agent + 权限控制」的应用底座，权限模型不只照搬 RBAC 模板，而是按 AI 协作场景重新设计，配套个人版分支并行演进与订单小程序。\n\n**核心功能**\n- 不只是 RBAC 模板：权限模型面向 AI 协作场景设计\n- 个人版分支并行演进\n- 配套订单小程序\n\n**技术要点**：Java · Spring Boot\n**我的参与**：主仓 270 次提交，2026-02 ~ 2026-06，由河南爱编程主导设计与开发。适合需要在业务系统里安全放开 AI 操作权限的团队参考或二次开发。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.893', NULL),
(68, '行简 CRM（Spring 私有化版）', 'PRJ-20261016-005', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 AiPerm 权限框架、功能对标 CordysCRM 的私有化部署 CRM 系统。\n\n- **技术栈**：Spring Boot 后端 + 前端\n- **我的参与**：184 次提交，2026-07 集中交付\n- **范围**：客户、商机、合同、回款等 CRM 全流程', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(69, 'game-play 游戏业务平台', 'PRJ-20261016-006', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：游戏相关业务平台，长期多分支迭代的业务系统。\n\n- **技术栈**：Java（Spring Boot）\n- **我的参与**：206 次提交，2024-06 ~ 2026-07\n- **范围**：业务后端与管理功能', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(70, 'SCRM 私域客户管理系统（后端）', 'PRJ-20261016-007', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 RuoYi-Vue-Plus 的 SCRM 私域客户管理系统后端。\n\n- **技术栈**：RuoYi-Vue-Plus（Spring Boot）\n- **我的参与**：228 次提交，2025-11 ~ 2026-02\n- **范围**：合同新增/更新联动合同明细、客户与跟进等私域业务', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(71, '福客云 CRM（悟空CRM 二次开发）', 'PRJ-20261016-008', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于悟空CRM 标准版的福客云定制项目。\n\n- **技术栈**：悟空CRM（Java）\n- **我的参与**：412 次提交，2022-06 ~ 2023-02\n- **范围**：工单成本率、业务模块深度定制', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(72, '悟空CRM 单租户定制版', 'PRJ-20261016-009', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：悟空CRM 单租户版本的深度定制。\n\n- **技术栈**：悟空CRM（Java）\n- **我的参与**：398 次提交，2021-11 ~ 2022-05\n- **范围**：CRM 全流程定制与二次开发', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(73, 'smar 业务系统定制', 'PRJ-20261016-010', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 RuoYi-Vue-Plus 的业务系统定制项目。\n\n- **技术栈**：RuoYi-Vue-Plus（Spring Boot）\n- **我的参与**：280 次提交，2022-12 ~ 2024-04\n- **范围**：系统到期管控、业务模块定制', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(74, '长城物业 CRM 定制', 'PRJ-20261016-011', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：以悟空CRM 为底座的物业行业 CRM 定制项目。\n\n- **技术栈**：悟空CRM（Java）+ 飞书集成\n- **我的参与**：165 次提交，2023-06 ~ 2024-01\n- **范围**：物业业务 CRM 化、飞书签名等集成', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(75, '平安之鸟 CRM 定制', 'PRJ-20261016-012', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于悟空CRM 的行业定制项目。\n\n- **技术栈**：悟空CRM（Java）\n- **我的参与**：110 次提交，2023-04 ~ 2024-02\n- **范围**：CRM 标准单机版定制', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(76, 'AgentHub · AI Agent 吃喝玩乐平台', 'PRJ-20261016-013', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：AI Agent 原生的吃喝玩乐信息分享平台，用户一句话提问，Agent 自动检索并生成结果。\n\n- **技术栈**：Web 前端 + 后端服务\n- **我的参与**：112 次提交，2026-03 ~ 2026-06\n- **范围**：伴游详情、评价筛选、工作状态、电报联系跳转等功能', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(77, '深度攒机 · 洛阳二手电脑信息平台', 'PRJ-20261016-014', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：洛阳本地电脑 8 大件与配件二手信息发布平台，参考闲鱼的信息流与发布体验，并做了合规边界设计。\n\n- **技术栈**：Go 后端 + Web 前端\n- **我的参与**：146 次提交，2026-05 ~ 2026-06\n- **范围**：信息流、发布流程、合规策略', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(78, 'yt4j 开源项目', 'PRJ-20261016-015', '后端', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/387ea58546e9e276152c354b0d7a5446.png', 'yt4j 是 2020 年启动、持续维护近五年的个人开源 Java 项目（GitHub: Gyv12345），从后端主体到配套文档站与历史 UI 版本长期演进，累计 371 次提交（2020-08 ~ 2025-04）。\n\n**核心功能**\n- 后端主体持续演进近五年\n- 配套文档站与历史 UI 版本\n\n**技术要点**：Java\n**我的参与**：371 次提交，2020-08 ~ 2025-04\n\n它同时是「长期主义」的工程样本：一个想法养五年，版本演进轨迹完整可查，直观体现河南爱编程在 Java 技术栈上的积累深度，适合作为后端工程结构与长期维护实践的参考。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.895', NULL),
(79, '短工直聘 HRM 系统', 'PRJ-20261016-016', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：短工直聘平台的人力资源管理（HRM）子系统后端。\n\n- **技术栈**：Java（Spring Boot）\n- **我的参与**：145 次提交，2026-06 ~ 2026-07\n- **范围**：人事管理业务模块', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(80, '短工直聘 C 端（uni-app 多端）', 'PRJ-20261016-017', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：短工直聘求职者端，uni-app 多端应用。\n\n- **技术栈**：uni-app\n- **我的参与**：56 次提交，2025-04 ~ 2026-09\n- **范围**：工作状态页、计件卡片、地址兜底等求职者核心体验', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(81, '伴游平台 C 端前端', 'PRJ-20261016-018', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：伴游平台 C 端（移动 H5），9 个阶段完整实现。\n\n- **技术栈**：umi + Ant Design Mobile\n- **我的参与**：59 次提交，2026-06\n- **范围**：C 端完整页面与交互实现', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(82, 'Skill Kanban · AI 技能管理桌面工具', 'PRJ-20261016-019', '桌面端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：AI 编程代理技能管理工具，用于搜索、预览、安装和管理 Claude 等代理技能。\n\n- **技术栈**：Tauri + React\n- **我的参与**：79 次提交，2026-01\n- **范围**：技能库管理与看板', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(83, 'PhalApi PHP 后端业务系统', 'PRJ-20261016-020', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 PhalApi 框架的 PHP 后端业务系统。\n\n- **技术栈**：PHP（PhalApi）\n- **我的参与**：73 次提交，2024-11 ~ 2025-03\n- **范围**：业务接口与后端逻辑', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(84, 'yb 业务系统定制', 'PRJ-20261016-021', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 RuoYi-Vue-Plus 的业务系统定制。\n\n- **技术栈**：RuoYi-Vue-Plus（Spring Boot）\n- **我的参与**：61 次提交，2022-11 ~ 2022-12\n- **范围**：业务模块定制开发', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(85, 'SCRM 管理后台前端', 'PRJ-20261016-022', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：SCRM 私域客户管理系统的管理后台前端。\n\n- **技术栈**：前端管理后台\n- **我的参与**：86 次提交，2025-11 ~ 2025-12\n- **范围**：路由守卫、页面与交互', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(86, '宠物用品垂直电商 MVP', 'PRJ-20261016-023', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：宠物用品垂直电商 MVP。\n\n- **技术栈**：Go 后端 + React/Vite 前端，含完整测试（go test）\n- **我的参与**：57 次提交，2026-03 ~ 2026-04\n- **范围**：商品、订单等电商核心闭环', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(87, '行简企业官网（Next.js CMS）', 'PRJ-20261016-024', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：本站——数据驱动型企业官网 CMS（Next.js 15 App Router），内容全部来自业务系统实时同步。\n\n- **技术栈**：Next.js 15 + React 19 + Tailwind\n- **我的参与**：41 次提交，2026-02 ~ 2026-03\n- **范围**：官网前台、GEO/SEO 结构化数据、留言转 CRM 线索', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(88, 'AI 小说创作工作台', 'PRJ-20261016-025', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于多智能体的 AI 小说创作工作台。\n\n- **技术栈**：Python 3.12 + Node.js 18 + PostgreSQL 14\n- **我的参与**：54 次提交，2026-02\n- **范围**：创作流程与智能体编排', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(89, '短工直聘管理后台前端', 'PRJ-20261016-026', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：短工直聘平台管理后台前端（plus-ui 底座）。\n\n- **技术栈**：Vue3 + plus-ui\n- **我的参与**：22 次提交，2025-02 ~ 2026-07\n- **范围**：薪酬批次、区域代理管理等后台功能', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(90, 'LOL 英雄装备搭配排行网站', 'PRJ-20261016-027', '全栈', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/24b2703e79eada3e7c4d53f75794513e.png', '英雄联盟英雄装备搭配与排行网站：装备搭配数据计算与排行展示，前后端一体交付。\n\n**核心功能**\n- 装备搭配数据与排行展示\n- 前后端一体交付\n\n**技术要点**：Vite 6 · React · NestJS\n**我的参与**：45 次提交，2026-01 ~ 2026-02\n\n这类「数据 + 排行」型站点的通用结构（数据计算、API 服务、前端展示）可直接复用到电商比价、内容榜单等同构场景。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.896', NULL),
(91, 'SCRM 产品原型（手写 HTML 高保真）', 'PRJ-20261016-028', '原型', '项目', 0.00, NULL, 2, NULL, '**项目定位**：没有产品经理，自己动手用 HTML + CSS + JS 画的高保真产品原型，给前端照着实现——从想法到原型到落地全链路的典型样本。\n\n- **技术栈**：HTML / CSS / JS\n- **我的参与**：37 次提交，2026-01\n- **范围**：SCRM 全套页面原型', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(92, 'GitHub Trending 聚合应用', 'PRJ-20261016-029', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：GitHub 趋势项目聚合站。\n\n- **技术栈**：T3 Stack（Next.js + tRPC + Prisma + Tailwind）\n- **我的参与**：27 次提交，2026-01\n- **范围**：趋势数据聚合与展示', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(93, '公众号文章聚合站（Nuxt 全栈）', 'PRJ-20261016-030', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：定时爬取 AI 与编程相关微信公众号文章并聚合展示的全栈应用。\n\n- **技术栈**：Nuxt.js 全栈\n- **我的参与**：33 次提交，2026-01\n- **范围**：定时爬取、内容聚合与展示', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(94, 'weilan 游戏攻略小程序', 'PRJ-20261016-031', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：游戏攻略分享平台的微信小程序端。\n\n- **技术栈**：微信原生小程序\n- **我的参与**：45 次提交，2025-10 ~ 2025-12\n- **范围**：攻略浏览、搜索等 C 端功能', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(95, 'weilan 游戏攻略平台（后端+管理端）', 'PRJ-20261016-032', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：游戏攻略分享平台，提供攻略浏览、搜索和管理功能。\n\n- **技术栈**：Spring Boot + Vue 3\n- **我的参与**：22 次提交，2025-11\n- **范围**：后端服务与管理端', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(96, 'Steam 游戏租赁平台 MVP', 'PRJ-20261016-033', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：Steam 游戏授权租赁服务的 API 后端（MVP）。\n\n- **技术栈**：NestJS\n- **我的参与**：35 次提交，2026-03\n- **范围**：授权租赁核心流程', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(97, '行简 SaaS 版（单仓多租户）', 'PRJ-20261016-034', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：行简企业管理平台的 SaaS 版，单仓多租户架构。\n\n- **技术栈**：与行简主仓同架构（Go 单体 + 多端）\n- **我的参与**：7 次提交，2026-09\n- **范围**：多租户改造方案与工程搭建', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(98, '如企代理记账一体化系统', 'PRJ-20261016-035', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：按 qzt 工作区架构搭建的代理记账一体化生产系统。\n\n- **技术栈**：Go 后端唯一数据源（MySQL + Redis）+ 多端\n- **我的参与**：9 次提交，2026-09\n- **范围**：架构与工程底座搭建', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(99, '码市数字商品平台', 'PRJ-20261016-036', '全栈', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/40cad08cf8ca64fe90217a4c443d6de9.png', '码市是数字商品交易平台，微信小程序 + Web + Go 服务端三端联动：顾客在小程序与 Web 端浏览商品、完成购买，平台侧做下载统计与意见反馈闭环。\n\n**核心功能**\n- 商品浏览与详情\n- 下载统计\n- 意见反馈闭环\n\n**技术要点**：微信小程序 · Web · Go\n**我的参与**：5 次提交，2026-09 ~ 2026-10\n\n数字商品（卡密、素材、模板等）的售卖、交付与售后反馈链路在这个项目里完整跑通，可作为同类交易系统的原型参考。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.897', NULL),
(100, '智慧物业一体化系统', 'PRJ-20261016-037', '全栈', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/f60d6b15cc93248a03be3e53bc50a32c.png', '智慧物业一体化系统：物业小程序（业主端）+ PC 管理后台（管理端）+ Go 服务端的三端方案。\n\n**核心功能**\n- 架构沿用 qzt 工作区模式：模块化单体 + RBAC + 动态菜单\n- 一套底座覆盖业主端与管理端\n\n**技术要点**：Go · 微信小程序 · PC 后台\n**我的参与**：2026-09 启动\n\n物业行业的报修、缴费、通知类需求高度同构，这套底座可直接作为同类项目的起点做定制，省去从零建模的成本。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.898', NULL),
(101, '碧泉到家桶装水配送小程序', 'PRJ-20261016-038', '小程序', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/6b37960a98070e411d48eefcd91e1b4e.png', '碧泉到家是面向水站与桶装水配送商家的微信订水小程序——「水一到，事就成」：商家在小程序内置的管理后台发布品牌、商品与水票套餐，顾客在线订水、购买水票。\n\n**核心功能**\n- 商家在小程序内置管理后台发布品牌、商品与水票套餐\n- 顾客在线订水、购买水票\n- 从想法到上线完整交付\n\n**技术要点**：微信小程序（内置商家管理后台）\n**我的参与**：7 次提交，2026-08 ~ 2026-09\n**配套服务**：官网提供部署实施服务\n\n特点是把商家管理后台直接做进小程序：水站老板不需要买服务器、开电脑，一部手机完成开店与接单，属于轻量 SaaS 的典型形态。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.899', NULL),
(102, '云裳记汉服预约小程序', 'PRJ-20261016-039', '小程序', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/4214e4a66c2d9b62116626d2d7978936.png', '云裳记是面向汉服体验馆与妆造工作室的微信小程序预约系统：商家端管理套餐与档期，客户端在线预约，微信云开发全托管。\n\n**核心功能**\n- 商家端：套餐、档期管理\n- 客户端：在线预约\n- 云函数 + 云数据库 + 云存储全托管，免服务器、免域名备案，交付即可运营\n\n**技术要点**：微信小程序 · 微信云开发\n**我的参与**：3 次提交，2026-08 ~ 2026-09，从想法到上线完整交付\n**配套服务**：官网提供 1000 元交钥匙部署实施服务\n\n对预算敏感、单店经营的小商家，云开发路线把固定成本压到零，是「先用起来」的最优解；连锁化后再迁移私有化部署。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.900', NULL),
(103, '多智能体小说生成脚手架', 'PRJ-20261016-040', '工具', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/37c831f1439020de82025163f2e1553a.png', '多智能体小说生成脚手架：纯 TypeScript 实现，按「大纲、章节、审校」分工的多智能体流水线，可生成长篇小说。\n\n**核心功能**\n- 多智能体分工协作：大纲、章节、审校\n- 流水线式生成流程，可复用到其他长文本场景\n\n**技术要点**：TypeScript · Multi-Agent\n**我的参与**：7 次提交，2026-03\n\n项目价值在工程结构而非小说本身——多智能体分工、流水线编排、中间产物校验这套模式可直接复用到报告生成、代码审查等其他长文本生产场景。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.901', NULL),
(104, 'LiteFlow 规则编排后台', 'PRJ-20261016-041', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 LiteFlow 的规则编排管理后台。\n\n- **技术栈**：Java + LiteFlow\n- **我的参与**：33 次提交，2026-07\n- **范围**：规则编排与管理', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(105, 'lye 业务系统后端', 'PRJ-20261016-042', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 RuoYi-Vue-Plus 的业务系统，含提现申请与审批流。\n\n- **技术栈**：RuoYi-Vue-Plus（Spring Boot）\n- **我的参与**：45 次提交，2024-09 ~ 2024-11\n- **范围**：提现申请、审批相关功能', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(106, 'lye 客户端服务', 'PRJ-20261016-043', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：lye 业务的客户端对接服务（订单回调等）。\n\n- **技术栈**：Java\n- **我的参与**：54 次提交，2024-09 ~ 2025-03\n- **范围**：订单回调、状态同步', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(107, 'love-sync 数据同步服务', 'PRJ-20261016-044', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：双库全字段镜像同步服务（IGNORED 策略镜像同步）。\n\n- **技术栈**：Java + MyBatis\n- **我的参与**：32 次提交，2024-05 ~ 2026-08\n- **范围**：全字段同步、缓存与字段覆盖类存量 bug 修复', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(108, 'short-job 多门店小程序（原生）', 'PRJ-20261016-045', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：短工直聘的原生微信小程序复刻工程，短工发布改造为多门店模式。\n\n- **技术栈**：微信原生小程序\n- **我的参与**：3 次提交，2026-08\n- **范围**：多门店改版、门店三件套', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(109, '短工直聘 iOS 端（起步工程）', 'PRJ-20261016-046', 'iOS', '项目', 0.00, NULL, 2, NULL, '**项目定位**：短工直聘 iOS 原生端起步工程。\n\n- **技术栈**：Swift / Xcode\n- **我的参与**：1 次提交，2026-04（工程初始化）\n- **范围**：工程脚手架', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(110, 'Fukeyun 商城（悟空商城定制）', 'PRJ-20261016-047', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于悟空商城的定制商城项目。\n\n- **技术栈**：RuoYi（Java）\n- **我的参与**：27 次提交，2022-09 ~ 2022-12\n- **范围**：商城业务定制', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(111, 'zz-bid-loan 投标贷款业务系统', 'PRJ-20261016-048', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：金融方向投标贷款业务系统。\n\n- **技术栈**：Java\n- **我的参与**：53 次提交，2023-09 ~ 2024-06\n- **范围**：业务后端开发', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(112, 'zz 金融公共组件库', 'PRJ-20261016-049', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：金融业务公共组件库。\n\n- **技术栈**：Java\n- **我的参与**：104 次提交，2023-10 ~ 2024-01\n- **范围**：公共组件沉淀', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(113, 'zz-common 金融前置机', 'PRJ-20261016-050', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：金融前置机公共库（建档申请、查询等）。\n\n- **技术栈**：Java\n- **我的参与**：2 次提交，2023-09\n- **范围**：前置机对接模块', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(114, '金融业务 POC（Zz-Boot）', 'PRJ-20261016-051', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：金融业务概念验证项目。\n\n- **技术栈**：Zz-Boot（Java）\n- **我的参与**：15 次提交，2023-09 ~ 2023-11\n- **范围**：POC 验证', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(115, 'LuoJob 招聘管理后台', 'PRJ-20261016-052', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 RuoYi 的招聘行业管理后台。\n\n- **技术栈**：RuoYi（Java）\n- **我的参与**：17 次提交，2025-03 ~ 2025-04\n- **范围**：用户 API、密码登录策略等', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(116, 'AiPerm 个人版', 'PRJ-20261016-053', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：AiPerm 权限与代理基座的个人版。\n\n- **技术栈**：Java（Spring Boot）\n- **我的参与**：48 次提交，2026-03 ~ 2026-04\n- **范围**：Agent + 权限控制基座', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(117, 'AiPerm 订单小程序', 'PRJ-20261016-054', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：AiPerm 体系的订单小程序。\n\n- **技术栈**：微信小程序\n- **我的参与**：10 次提交，2026-03\n- **范围**：订单流程', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(118, 'yt4j SCRM 版本', 'PRJ-20261016-055', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：yt4j 的 SCRM 方向分支。\n\n- **技术栈**：Java\n- **我的参与**：14 次提交，2025-11\n- **范围**：SCRM 功能分支', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(119, 'yt4j 文档站', 'PRJ-20261016-056', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：yt4j 开源项目的文档站。\n\n- **技术栈**：文档站点\n- **我的参与**：30 次提交，2022-08 ~ 2026-01\n- **范围**：项目文档', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(120, '企业微信 SDK Starter', 'PRJ-20261016-057', '后端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于 Spring Boot 4 的企业微信 SDK Starter，提供简洁易用的企业微信 API 集成。\n\n- **技术栈**：Spring Boot 4\n- **我的参与**：3 次提交，2025-12\n- **范围**：SDK 封装', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(121, '阿里云百炼 API 代理服务', 'PRJ-20261016-058', '后端', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/156673c2f66c6774cbaf516649a90590.png', '独立部署的大模型 API 代理服务：双用户体系串联前端请求与阿里云百炼，前端请求经统一入口进入，Java 侧完成用户鉴权与配额校验后透传百炼并统一封装响应。\n\n**核心功能**\n- 前端请求统一入口，Java 侧完成用户鉴权与配额校验\n- 请求透传阿里云百炼并统一封装响应\n- 支持 Linux 打包生产部署\n\n**技术要点**：Java · Spring · HTTP 转发 · 配额控制\n**我的参与**：2 次提交，2026-03\n\n它解决的是企业接入大模型的典型问题：不让前端直连模型厂商，鉴权、计量、限额收口在自己的服务里。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.903', NULL),
(122, 'AI CLI 配置管理工具（macOS）', 'PRJ-20261016-059', '桌面端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：管理 Codex 与 Claude Code 配置的 macOS 桌面应用 + CLI。\n\n- **技术栈**：macOS 原生 + CLI\n- **我的参与**：16 次提交，2026-03\n- **范围**：配置管理', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(123, '时间管理 App（iOS + CloudKit）', 'PRJ-20261016-060', 'iOS', '项目', 0.00, NULL, 2, NULL, '**项目定位**：时间管理 iOS 应用，CloudKit 云同步，含分发打包配置。\n\n- **技术栈**：Swift + CloudKit\n- **我的参与**：15 次提交，2025-11\n- **范围**：应用与云同步', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(124, '时间管理 App（RN 原型）', 'PRJ-20261016-061', 'iOS', '项目', 0.00, NULL, 2, NULL, '**项目定位**：时间管理应用的 React Native（Expo）原型。\n\n- **技术栈**：Expo / React Native\n- **我的参与**：2 次提交，2025-11\n- **范围**：原型验证', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(125, 'Dg Android 客户端 V2', 'PRJ-20261016-062', 'Android', '项目', 0.00, NULL, 2, NULL, '**项目定位**：Dg 业务 Android 原生客户端（V2）。\n\n- **技术栈**：Android（Kotlin/Java）\n- **我的参与**：2 次提交，2024-11\n- **范围**：客服电话等调整', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(126, 'Dg Android 客户端 V1', 'PRJ-20261016-063', 'Android', '项目', 0.00, NULL, 2, NULL, '**项目定位**：Dg 业务 Android 原生客户端（V1）。\n\n- **技术栈**：Android\n- **我的参与**：1 次提交，2024-11\n- **范围**：工程维护', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(127, 'LuoE 客户端小程序', 'PRJ-20261016-064', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：LuoE 业务客户端小程序（uni-app 多端）。\n\n- **技术栈**：uni-app\n- **我的参与**：5 次提交，2025-04\n- **范围**：权限配置精简等', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(128, '短工直聘 C 端小程序（早期版）', 'PRJ-20261016-065', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：短工直聘 C 端小程序的早期版本。\n\n- **技术栈**：uni-app\n- **我的参与**：5 次提交，2025-04\n- **范围**：C 端功能', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(129, '短工直聘管理端（早期版）', 'PRJ-20261016-066', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：短工直聘管理端的早期版本（Luo-E 分支）。\n\n- **技术栈**：Vue3 + plus-ui\n- **我的参与**：6 次提交，2025-02 ~ 2025-07\n- **范围**：代理信息与区域管理', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(130, 'lhjy 小程序', 'PRJ-20261016-067', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：lhjy 业务小程序（uni-app 多端）。\n\n- **技术栈**：uni-app\n- **我的参与**：5 次提交，2025-04\n- **范围**：C 端功能', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(131, 'SCRM H5 移动端', 'PRJ-20261016-068', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：SCRM 体系的 H5 移动端。\n\n- **技术栈**：Vue3 + Vite + Vant\n- **我的参与**：3 次提交，2026-01\n- **范围**：H5 页面', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(132, '企微群侧边栏', 'PRJ-20261016-069', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：企业微信群侧边栏应用。\n\n- **技术栈**：Vite + React + TypeScript\n- **我的参与**：4 次提交，2026-02\n- **范围**：群侧边栏', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(133, '企微侧边栏（Vue 版）', 'PRJ-20261016-070', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：基于企业微信 JS SDK 的侧边栏应用（早期版）。\n\n- **技术栈**：Vue3 + Vite + Vant + 企微 JS SDK\n- **我的参与**：1 次提交，2026-01\n- **范围**：侧边栏应用', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(134, 'SRM H5 侧边栏', 'PRJ-20261016-071', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：SRM 业务 H5 侧边栏。\n\n- **技术栈**：Vue3 + Vite + Vant\n- **我的参与**：1 次提交，2026-01\n- **范围**：H5 侧边栏', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(135, '数据可视化大屏', 'PRJ-20261016-072', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：数据可视化大屏项目。\n\n- **技术栈**：前端可视化\n- **我的参与**：1 次提交，2026-08\n- **范围**：大屏展示', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(136, 'AI 编程案例展示官网', 'PRJ-20261016-073', '前端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：AI 编程案例展示网站，含 AI Agent Hub 案例页。\n\n- **技术栈**：Web 前端\n- **我的参与**：4 次提交，2026-03\n- **范围**：案例展示页', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(137, '职业性格测试 Web 应用', 'PRJ-20261016-074', '全栈', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/7d280ab72d5e4ed826f657969d51a8cb.png', '个性与职业倾向测试类 Web 应用，从既有 Stitch 设计稿项目改造落地：测评流程与作答体验、测试结果页与展示。\n\n**核心功能**\n- 测评流程与作答体验\n- 测试结果页与展示\n\n**技术要点**：Web\n**我的参与**：8 次提交，2026-04\n\n适合作为「有设计稿、要快速落成可用 Web 应用」的样例——从设计稿到上线的转化，正是河南爱编程从 0 到 1 服务的常见形态。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.904', NULL),
(138, 'huolande 微信小程序', 'PRJ-20261016-076', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：huolande 业务微信小程序，支持海报绘制小程序码。\n\n- **技术栈**：微信原生小程序\n- **我的参与**：8 次提交，2026-04\n- **范围**：海报与分享能力', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(139, '微信小程序原型', 'PRJ-20261016-077', '小程序', '项目', 0.00, NULL, 2, NULL, '**项目定位**：微信小程序原型工程。\n\n- **技术栈**：微信原生小程序\n- **我的参与**：1 次提交，2025-10（初始工程）\n- **范围**：原型', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(140, '个人 iOS 应用工程', 'PRJ-20261016-078', 'iOS', '项目', 0.00, NULL, 2, NULL, '**项目定位**：个人 iOS 应用工程（起点项目）。\n\n- **技术栈**：Swift\n- **我的参与**：1 次提交，2023-11（工程初始化）\n- **范围**：iOS 工程', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(141, 'Keepsake iOS 应用（原型）', 'PRJ-20261016-079', 'iOS', '项目', 0.00, NULL, 2, NULL, '**项目定位**：Keepsake iOS 应用原型。\n\n- **技术栈**：Swift\n- **我的参与**：1 次提交，2026-04（工程初始化）\n- **范围**：原型', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(142, '图片管理工具（Rust）', 'PRJ-20261016-080', '桌面端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：图片管理桌面工具。\n\n- **技术栈**：Rust\n- **我的参与**：23 次提交，2026-04\n- **范围**：图片管理', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(143, 'Linux 服务器管理面板（Rust TUI）', 'PRJ-20261016-081', '桌面端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：现代化 Linux 服务器管理面板，极简 TUI（概览 + 服务管理 + 智能安装助手）。\n\n- **技术栈**：Rust（TUI）\n- **我的参与**：25 次提交，2026-02 ~ 2026-03\n- **范围**：概览、服务管理、安装助手', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL);

INSERT INTO `crm_product` (`id`, `name`, `product_no`, `category`, `unit`, `standard_price`, `cost_price`, `status`, `image_url`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(144, 'MirrorGrid 桌面原型', 'PRJ-20261016-082', '桌面端', '项目', 0.00, NULL, 2, NULL, '**项目定位**：高密度网格展示的桌面原型应用。\n\n- **技术栈**：Rust\n- **我的参与**：1 次提交，2026-07（原型）\n- **范围**：原型验证', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(145, 'AI 优先 CMS（CLI 驱动）', 'PRJ-20261016-083', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：面向 AI 时代的 CMS，核心特色是提供 CLI，让 AI agent（或人类）通过命令行发布与管理文章。\n\n- **技术栈**：Go + CLI\n- **我的参与**：6 次提交，2026-07\n- **范围**：CLI 内容管理', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(146, '悟空CRM Go 改造骨架', 'PRJ-20261016-084', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：悟空CRM 的 Go + React 技术栈改造骨架。\n\n- **技术栈**：Go + React\n- **我的参与**：6 次提交，2026-04\n- **范围**：改造骨架', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(147, '思源笔记 Go 改造版', 'PRJ-20261016-085', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：思源笔记的 Go 服务端改造（server + admin + 前端分仓）。\n\n- **技术栈**：Go\n- **我的参与**：4 次提交，2026-04\n- **范围**：服务端改造', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(148, 'qitan 多租户系统', 'PRJ-20261016-086', '全栈', '项目', 0.00, NULL, 2, NULL, '**项目定位**：多租户业务系统，含多租户权限与菜单适配。\n\n- **技术栈**：Go\n- **我的参与**：24 次提交，2026-06\n- **范围**：多租户权限与访问控制', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(149, '短剧出海 B2B 工作台', 'PRJ-20261016-087', '全栈', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/4b577357a6d969bde92bfea494d8e289.png', '短剧出海本地化的 B2B Web 工作台：覆盖短剧内容与本地化流程的协作管理，并完成前端工程 ESM 化改造。\n\n**核心功能**\n- 短剧内容与本地化流程的协作工作台\n- 前端工程 ESM 化改造\n\n**技术要点**：Go · Web\n**我的参与**：3 次提交，2026-06\n\n剧集约排、翻译进度、分发状态等多角色协作需求在这里收敛成一条流程，可作为内容出海类 SaaS 的协作底座参考。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.904', NULL),
(150, '养老服务系统（Go）', 'PRJ-20261016-088', '后端', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/dda510e56720b6d217b67b170dfa185c.png', '养老服务方向的业务系统后端：养老业务建模与接口实现，Go 工程底座搭建。\n\n**核心功能**\n- 养老业务建模与接口实现\n- Go 工程底座搭建\n\n**技术要点**：Go\n**我的参与**：29 次提交，2026-03\n\n建档、服务派单、健康记录等业务对象完成领域建模并暴露为 API，可对接小程序端或第三方系统。Go 单二进制部署对资源敏感的政企/社区场景友好，2 核 4G 服务器即可运行。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.905', NULL),
(151, 'Telegram 群组管理 Bot', 'PRJ-20261016-089', '工具', '项目', 0.00, NULL, 2, NULL, '**项目定位**：为提升群组操作效率自研的 Telegram 群组管理工具（we_group_bot 增强版）。\n\n- **技术栈**：Bot 开发\n- **我的参与**：26 次提交，2024-10 ~ 2024-11\n- **范围**：群组管理命令', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(152, 'Excel 生成工具（Java）', 'PRJ-20261016-090', '工具', '项目', 0.00, NULL, 2, NULL, '**项目定位**：Excel 文件生成小工具。\n\n- **技术栈**：Java\n- **我的参与**：1 次提交，2024-06\n- **范围**：Excel 构建', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(153, '图片水印工具（Java）', 'PRJ-20261016-091', '工具', '项目', 0.00, NULL, 2, NULL, '**项目定位**：图片加文字水印小工具。\n\n- **技术栈**：Java\n- **我的参与**：1 次提交，2025-04\n- **范围**：水印处理', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(154, 'Spring Boot 开源示例集', 'PRJ-20261016-092', '工具', '项目', 0.00, NULL, 2, NULL, '**项目定位**：各类开源项目的集成示例与学习工程。\n\n- **技术栈**：Spring Boot\n- **我的参与**：13 次提交，2023-06 ~ 2024-09\n- **范围**：示例集成', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(155, 'CCometixLine（开源贡献）', 'PRJ-20261016-093', '工具', '项目', 0.00, NULL, 2, NULL, '**项目定位**：高性能终端状态栏工具，本人贡献 context-window API 支持分支。\n\n- **技术栈**：Rust\n- **我的参与**：5 次提交，2026-01\n- **范围**：context window API 支持', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(156, 'AEO 销售话术与报告工具集', 'PRJ-20261016-094', '工具', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/f93ebf842215cf32dcb68a1f43068f96.png', '面向 AI 搜索优化（AEO/GEO）的销售工具集：上门与电话双场景的陌拜话术结构化沉淀，配套 AEO 检测脚本——分析目标站点在 AI 引擎中的可见性并生成报告。\n\n**核心功能**\n- 上门与电话双场景陌拜话术结构化沉淀\n- AEO 检测脚本：分析目标站点在 AI 引擎中的可见性并生成报告\n\n**技术要点**：Python · AEO 优化\n**我的参与**：2026-08\n\n这个工具集正是本站 GEO 实践的内部武器：官网自身的 AI 可见性优化（llms.txt、Markdown 镜像、FAQPage schema）就用了其中的检测思路。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.906', NULL),
(157, 'TG 推广落地页工具', 'PRJ-20261016-095', '工具', '项目', 0.00, NULL, 2, NULL, '**项目定位**：TG 推广方向的落地页工具。\n\n- **技术栈**：Web\n- **我的参与**：3 次提交，2025-10\n- **范围**：落地页', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(158, '肉鸽游戏战斗原型', 'PRJ-20261016-096', '原型', '项目', 0.00, NULL, 2, NULL, '**项目定位**：肉鸽（roguelike）游戏的战斗演示原型。\n\n- **技术栈**：Web\n- **我的参与**：3 次提交，2026-04\n- **范围**：战斗演示与 UI 打磨', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(159, '常用服务 Docker 编排集', 'PRJ-20261016-097', '运维', '项目', 0.00, NULL, 2, NULL, '**项目定位**：常用中间件与服务的 Docker Compose 编排集合。\n\n- **技术栈**：Docker\n- **我的参与**：18 次提交，2023-03 ~ 2025-04\n- **范围**：部署编排', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(160, 'CRM Docker 化部署方案', 'PRJ-20261016-098', '运维', '项目', 0.00, NULL, 2, NULL, '**项目定位**：CRM 系统的 Docker 化部署编排方案。\n\n- **技术栈**：Docker\n- **我的参与**：37 次提交，2023-04 ~ 2024-02\n- **范围**：CRM 容器化部署', '2026-10-16 10:11:41', '2026-10-16 10:11:41', NULL),
(161, 'K12 校园学分与宠物养成 SaaS', 'PRJ-20261016-099', '全栈', '项目', 0.00, NULL, 2, 'https://cdn.devlovecode.com/product/cover/2785759b51e9240eb9b64488ff46ff8c.png', '面向 K12 校园场景的学分激励与宠物养成 SaaS：学生完成学分任务、养成虚拟宠物、记录成长，老师在管理端配置学分规则与任务，服务端管理学分体系与养成状态。\n\n**核心功能**\n- 微信原生小程序端：学分任务、宠物养成、成长记录\n- 管理端：学分规则与任务配置\n- 服务端：学分体系与养成状态管理\n\n**技术要点**：微信原生小程序 · 服务端\n**我的参与**：2026-09 启动\n\n「学分 + 游戏化养成」的激励机制可复用到企业培训、会员成长等需要持续激励的场景。', '2026-10-16 10:11:41', '2026-10-22 17:20:07.907', NULL);

DROP TABLE IF EXISTS `crm_product_sku`;

CREATE TABLE `crm_product_sku` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID(引用crm_product.id)',
  `spec` varchar(128) NOT NULL DEFAULT '' COMMENT '规格描述(空=默认规格)',
  `sku_no` varchar(64) DEFAULT NULL COMMENT 'SKU编号',
  `price` decimal(14,2) DEFAULT NULL COMMENT '售价',
  `cost_price` decimal(14,2) DEFAULT NULL COMMENT '成本价',
  `image_url` varchar(512) DEFAULT NULL COMMENT '规格图URL',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_sku_no` (`sku_no`),
  KEY `idx_product` (`product_id`),
  KEY `idx_crm_product_sku_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=83 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='商品规格SKU';

INSERT INTO `crm_product_sku` (`id`, `product_id`, `spec`, `sku_no`, `price`, `cost_price`, `image_url`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 1, '', 'QZT-SOFT-001', 1000.00, 0.00, 'https://cdn.devlovecode.com/product/42736e7a60685ef01a9fb47189901f4d.png', '2026-08-22 10:48:47.244', '2026-10-09 10:44:09.619', NULL),
(2, 1, '部署服务包', 'QZT-SOFT-001-01', 1999.00, 800.00, '', '2026-08-22 11:12:31.834', '2026-08-22 11:12:31.834', '2026-08-22 11:14:05.164'),
(4, 15, '', 'CP20260831001-DEL4', 0.00, 0.00, '', '2026-08-31 15:25:50.603', '2026-08-31 15:39:35.433', '2026-08-31 15:43:38.478'),
(5, 16, '', 'CP20260831002-DEL5', 0.00, 0.00, '', '2026-08-31 15:32:48.678', '2026-08-31 15:39:35.437', '2026-08-31 15:43:36.994'),
(6, 17, '', 'CP20260831003-DEL6', 0.00, 0.00, '', '2026-08-31 15:32:58.597', '2026-08-31 15:39:35.435', '2026-08-31 15:43:35.565'),
(7, 18, '', 'CP20260831004-DEL7', 0.00, 0.00, '', '2026-08-31 15:35:48.093', '2026-08-31 15:39:35.433', '2026-08-31 15:43:34.231'),
(8, 19, '', 'CP20260831005-DEL8', 0.00, 0.00, '', '2026-08-31 15:36:06.201', '2026-08-31 15:39:35.437', '2026-08-31 15:43:32.094'),
(9, 20, '', 'CP20260831006', 1000.00, 0.00, 'https://cdn.devlovecode.com/product/20260831/697bcf82f32d136797b752479444b412.png', '2026-08-31 15:37:46.713', '2026-08-31 16:14:33.755', NULL),
(11, 22, '', 'CP20260831007', 1000.00, 0.00, 'https://cdn.devlovecode.com/product/20260831/d5e3629c6ad35dcc92e69e745f18f0ca.png', '2026-08-31 16:42:12.827', '2026-08-31 16:54:23.085', NULL),
(12, 23, '', 'CP20260831003', 1.00, 0.00, '', '2026-08-31 17:27:34.346', '2026-08-31 17:27:55.786', '2026-08-31 17:28:16.877'),
(62, 171, '', 'CP20261031001', 149.90, 65.00, '', '2026-10-31 01:10:45.612', '2026-10-31 01:10:45.612', NULL);

DROP TABLE IF EXISTS `crm_ticket`;

CREATE TABLE `crm_ticket` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `ticket_no` varchar(64) NOT NULL COMMENT '工单编号',
  `title` varchar(200) NOT NULL COMMENT '标题',
  `description` varchar(2000) DEFAULT '' COMMENT '问题描述',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '客户ID',
  `customer_name` varchar(200) DEFAULT '' COMMENT '客户名称',
  `contract_id` bigint unsigned DEFAULT NULL COMMENT '关联合同ID',
  `contact_name` varchar(100) DEFAULT '' COMMENT '联系人',
  `contact_phone` varchar(50) DEFAULT '' COMMENT '联系电话',
  `category` varchar(32) DEFAULT '' COMMENT '问题类型',
  `priority` tinyint NOT NULL DEFAULT '2' COMMENT '1低2中3高4紧急',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1待处理2处理中3已解决4已关闭5已重开',
  `handler_id` bigint unsigned DEFAULT NULL COMMENT '处理人ID',
  `solution` varchar(2000) DEFAULT '' COMMENT '解决方案',
  `resolved_at` datetime DEFAULT NULL COMMENT '解决时间',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_crm_ticket_no` (`ticket_no`),
  KEY `idx_crm_ticket_customer` (`customer_id`),
  KEY `idx_crm_ticket_contract` (`contract_id`),
  KEY `idx_crm_ticket_status` (`status`),
  KEY `idx_crm_ticket_handler` (`handler_id`),
  KEY `idx_crm_ticket_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='CRM 售后工单';

DROP TABLE IF EXISTS `crm_ticket_log`;

CREATE TABLE `crm_ticket_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `ticket_id` bigint unsigned NOT NULL COMMENT '工单ID',
  `content` varchar(2000) NOT NULL COMMENT '处理内容',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '操作人ID',
  `old_status` tinyint DEFAULT NULL COMMENT '变更前状态',
  `new_status` tinyint DEFAULT NULL COMMENT '变更后状态',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_crm_ticketlog_ticket` (`ticket_id`),
  KEY `idx_crm_ticketlog_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='CRM 工单处理日志';

DROP TABLE IF EXISTS `customer_field`;

CREATE TABLE `customer_field` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '客户ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段ID',
  `field_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_rfv` (`resource_id`,`field_id`,`field_value`),
  KEY `idx_customer_field_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='客户自定义字段值(单值)';

DROP TABLE IF EXISTS `customer_field_blob`;

CREATE TABLE `customer_field_blob` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '客户ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值(大文本)',
  PRIMARY KEY (`id`),
  KEY `idx_customer_field_blob_resource_id` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='客户自定义字段大值';

DROP TABLE IF EXISTS `fin_account`;

CREATE TABLE `fin_account` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '科目编码(如1001)',
  `name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '科目名称',
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'ASSET/LIABILITY/EQUITY/INCOME/EXPENSE',
  `parent_id` bigint unsigned DEFAULT NULL COMMENT '上级科目ID',
  `balance_dir` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'DEBIT/CREDIT',
  `level` bigint DEFAULT '1' COMMENT '层级',
  `is_leaf` tinyint(1) DEFAULT '1' COMMENT '是否末级科目(凭证只能选末级)',
  `status` tinyint DEFAULT '1' COMMENT '1启用0禁用',
  `sort` bigint DEFAULT '0' COMMENT '排序号',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_fin_account_code` (`code`),
  KEY `idx_fin_account_type` (`type`),
  KEY `idx_fin_account_parent_id` (`parent_id`),
  KEY `idx_fin_account_created_at` (`created_at`),
  KEY `idx_fin_account_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='会计科目';

INSERT INTO `fin_account` (`id`, `code`, `name`, `type`, `parent_id`, `balance_dir`, `level`, `is_leaf`, `status`, `sort`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '1001', '库存现金', 'ASSET', NULL, 'DEBIT', 1, 1, 1, 1, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(2, '1002', '银行存款', 'ASSET', NULL, 'DEBIT', 1, 1, 1, 2, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(3, '1122', '应收账款', 'ASSET', NULL, 'DEBIT', 1, 1, 1, 3, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(4, '1123', '预付账款', 'ASSET', NULL, 'DEBIT', 1, 1, 1, 4, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(5, '1405', '库存商品', 'ASSET', NULL, 'DEBIT', 1, 1, 1, 5, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(6, '1601', '固定资产', 'ASSET', NULL, 'DEBIT', 1, 1, 1, 6, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(7, '2202', '应付账款', 'LIABILITY', NULL, 'CREDIT', 1, 1, 1, 10, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(8, '2203', '预收账款', 'LIABILITY', NULL, 'CREDIT', 1, 1, 1, 11, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(9, '2211', '应付职工薪酬', 'LIABILITY', NULL, 'CREDIT', 1, 1, 1, 12, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(10, '2221', '应交税费', 'LIABILITY', NULL, 'CREDIT', 1, 1, 1, 13, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(11, '4001', '实收资本', 'EQUITY', NULL, 'CREDIT', 1, 1, 1, 20, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(12, '4103', '本年利润', 'EQUITY', NULL, 'CREDIT', 1, 1, 1, 21, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(13, '6001', '主营业务收入', 'INCOME', NULL, 'CREDIT', 1, 1, 1, 30, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(14, '6051', '其他业务收入', 'INCOME', NULL, 'CREDIT', 1, 1, 1, 31, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(15, '6601', '销售费用', 'EXPENSE', NULL, 'DEBIT', 1, 1, 1, 40, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(16, '6602', '管理费用', 'EXPENSE', NULL, 'DEBIT', 1, 1, 1, 41, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
(17, '6603', '财务费用', 'EXPENSE', NULL, 'DEBIT', 1, 1, 1, 42, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL),
 (18, '6401', '主营业务成本', 'EXPENSE', NULL, 'DEBIT', 1, 1, 1, 43, '', '2026-08-04 10:18:39.775', '2026-08-04 10:18:39.775', NULL);

DROP TABLE IF EXISTS `fin_invoice`;

CREATE TABLE `fin_invoice` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `invoice_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '发票号码',
  `invoice_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '发票类型(VAT_SPECIAL增值税专票/VAT_NORMAL普票/ELECTRONIC电子发票)',
  `direction` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'RECEIVED收票/ISSUED开票',
  `invoice_date` date NOT NULL COMMENT '开票日期',
  `amount` decimal(14,2) NOT NULL COMMENT '不含税金额',
  `tax_rate` decimal(5,4) DEFAULT NULL COMMENT '税率(如0.13)',
  `tax_amount` decimal(14,2) DEFAULT NULL COMMENT '税额',
  `total_amount` decimal(14,2) NOT NULL COMMENT '价税合计',
  `party_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '对方名称(客户/供应商)',
  `party_tax_no` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '对方税号',
  `biz_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'CONTRACT/PURCHASE/SALES',
  `biz_id` bigint unsigned DEFAULT NULL COMMENT '业务单据ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_fin_invoice_invoice_no` (`invoice_no`),
  KEY `idx_fin_invoice_direction` (`direction`),
  KEY `idx_fin_invoice_invoice_date` (`invoice_date`),
  KEY `idx_fin_invoice_created_at` (`created_at`),
  KEY `idx_fin_invoice_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='发票管理';

DROP TABLE IF EXISTS `fin_receivable`;

CREATE TABLE `fin_receivable` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `doc_no` varchar(64) NOT NULL COMMENT '往来单号',
  `direction` varchar(20) NOT NULL COMMENT 'RECEIVABLE应收/PAYABLE应付',
  `party_type` varchar(20) DEFAULT '' COMMENT 'CUSTOMER/SUPPLIER/EMPLOYEE',
  `party_id` bigint unsigned DEFAULT NULL COMMENT '往来方ID',
  `party_name` varchar(200) DEFAULT '' COMMENT '往来方名称',
  `occur_date` date NOT NULL COMMENT '发生日期',
  `due_date` date DEFAULT NULL COMMENT '到期日期',
  `original_amount` decimal(14,2) NOT NULL COMMENT '原始金额',
  `settled_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '已结算金额',
  `biz_type` varchar(32) DEFAULT '' COMMENT 'CONTRACT/PURCHASE_ORDER/LOAN等',
  `biz_id` bigint unsigned DEFAULT NULL COMMENT '业务单据ID',
  `status` tinyint NOT NULL DEFAULT '0' COMMENT '0未结算1部分2已结清',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_fin_recv_doc` (`doc_no`),
  KEY `idx_fin_recv_direction` (`direction`),
  KEY `idx_fin_recv_party` (`party_id`),
  KEY `idx_fin_recv_status` (`status`),
  KEY `idx_fin_recv_biz` (`biz_id`),
  KEY `idx_fin_recv_occur` (`occur_date`),
  KEY `idx_fin_recv_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='应收应付往来台账';

DROP TABLE IF EXISTS `fin_voucher`;

CREATE TABLE `fin_voucher` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `voucher_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '凭证编号',
  `voucher_date` date NOT NULL COMMENT '凭证日期',
  `account_id` bigint unsigned NOT NULL COMMENT '科目ID',
  `description` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '摘要',
  `direction` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'DEBIT借/CREDIT贷',
  `amount` decimal(14,2) NOT NULL COMMENT '金额',
  `currency` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'CNY' COMMENT '币种',
  `biz_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '业务类型(CONTRACT_PAYMENT/PURCHASE/SALES等)',
  `biz_id` bigint unsigned DEFAULT NULL COMMENT '业务单据ID',
  `status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'DRAFT' COMMENT 'DRAFT/CONFIRMED',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '制单人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_fin_voucher_voucher_no` (`voucher_no`),
  KEY `idx_fin_voucher_voucher_date` (`voucher_date`),
  KEY `idx_fin_voucher_account_id` (`account_id`),
  KEY `idx_fin_voucher_status` (`status`),
  KEY `idx_fin_voucher_created_at` (`created_at`),
  KEY `idx_fin_voucher_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=115 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='记账凭证';

DROP TABLE IF EXISTS `follow_up_plan`;

CREATE TABLE `follow_up_plan` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '计划类型',
  `content` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '计划内容',
  `plan_time` datetime(3) NOT NULL COMMENT '计划跟进时间',
  `remind_time` datetime(3) DEFAULT NULL COMMENT '提醒时间(早于plan_time)',
  `owner_id` bigint unsigned NOT NULL COMMENT '负责人',
  `lead_id` bigint unsigned DEFAULT NULL COMMENT '关联线索',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联客户',
  `opportunity_id` bigint unsigned DEFAULT NULL COMMENT '关联商机',
  `contact_id` bigint unsigned DEFAULT NULL COMMENT '关联联系人',
  `contract_id` bigint unsigned DEFAULT NULL COMMENT '关联合同',
  `status` tinyint DEFAULT '0' COMMENT '0待办 1已转记录 2已跳过',
  `reminded` tinyint DEFAULT '0' COMMENT '是否已发提醒',
  `record_id` bigint unsigned DEFAULT NULL COMMENT '转入的记录ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_follow_up_plan_owner_id` (`owner_id`),
  KEY `idx_follow_up_plan_customer_id` (`customer_id`),
  KEY `idx_follow_up_plan_opportunity_id` (`opportunity_id`),
  KEY `idx_follow_up_plan_contact_id` (`contact_id`),
  KEY `idx_follow_up_plan_contract_id` (`contract_id`),
  KEY `idx_follow_up_plan_created_at` (`created_at`),
  KEY `idx_follow_up_plan_deleted_at` (`deleted_at`),
  KEY `idx_follow_plan_lead` (`lead_id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='跟进计划/待办';

DROP TABLE IF EXISTS `follow_up_record`;

CREATE TABLE `follow_up_record` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `follow_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '跟进编号',
  `type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '跟进类型(WECHAT/PHONE/VISIT/EMAIL/OTHER)',
  `content` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '跟进内容',
  `follow_time` datetime(3) NOT NULL COMMENT '跟进发生时间',
  `owner_id` bigint unsigned NOT NULL COMMENT '负责人',
  `lead_id` bigint unsigned DEFAULT NULL COMMENT '关联线索',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联客户',
  `opportunity_id` bigint unsigned DEFAULT NULL COMMENT '关联商机',
  `contact_id` bigint unsigned DEFAULT NULL COMMENT '关联联系人',
  `contract_id` bigint unsigned DEFAULT NULL COMMENT '关联合同',
  `plan_id` bigint unsigned DEFAULT NULL COMMENT '来源计划(计划转记录时填)',
  `ai_struct` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'AI结构化(JSON:intent/summary/next_action/risk;空=未解析)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_follow_up_record_owner_id` (`owner_id`),
  KEY `idx_follow_up_record_customer_id` (`customer_id`),
  KEY `idx_follow_up_record_opportunity_id` (`opportunity_id`),
  KEY `idx_follow_up_record_contact_id` (`contact_id`),
  KEY `idx_follow_up_record_contract_id` (`contract_id`),
  KEY `idx_follow_up_record_plan_id` (`plan_id`),
  KEY `idx_follow_up_record_created_at` (`created_at`),
  KEY `idx_follow_up_record_deleted_at` (`deleted_at`),
  KEY `idx_follow_record_lead` (`lead_id`)
) ENGINE=InnoDB AUTO_INCREMENT=146 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='跟进记录';

DROP TABLE IF EXISTS `follow_up_record_field`;

CREATE TABLE `follow_up_record_field` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '跟进记录ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_f_rfv` (`resource_id`,`field_id`,`field_value`),
  KEY `idx_follow_up_record_field_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='跟进记录自定义字段值';

DROP TABLE IF EXISTS `follow_up_record_field_blob`;

CREATE TABLE `follow_up_record_field_blob` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '跟进记录ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值(大文本)',
  PRIMARY KEY (`id`),
  KEY `idx_follow_up_record_field_blob_resource_id` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='跟进记录自定义字段大值';

DROP TABLE IF EXISTS `geo_platform`;

CREATE TABLE `geo_platform` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '平台名',
  `base_url` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'OpenAI兼容API根地址',
  `api_key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '平台APIKey(接口不回显)',
  `model` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '模型名',
  `search_mode` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none' COMMENT '联网搜索口径(none/各平台模式)',
  `enabled` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否参与监测',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GEO 监测平台';

INSERT INTO `geo_platform` (`id`, `name`, `base_url`, `api_key`, `model`, `enabled`, `remark`, `created_at`, `updated_at`) VALUES
(1, 'DeepSeek', 'https://api.deepseek.com', '<your_deepseek_api_key>', 'deepseek-flash', 1, '平台管理录入 sk- 开头的 DeepSeek API Key 后启用', '2026-10-11 13:17:10', '2026-10-24 13:19:04'),
(2, '通义千问', 'https://dashscope.aliyuncs.com/compatible-mode/v1', '', 'qwen-plus', 0, 'DashScope 兼容模式；录入 API Key 后启用', '2026-10-11 13:17:10', '2026-10-11 13:17:10');

DROP TABLE IF EXISTS `geo_platform_account`;

CREATE TABLE `geo_platform_account` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `platform` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'douyin/...',
  `open_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '平台用户openid',
  `nickname` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '账号昵称',
  `access_token` varchar(1024) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '访问令牌(接口不回显)',
  `refresh_token` varchar(1024) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '刷新令牌(接口不回显)',
  `expires_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'access_token过期时间',
  `scope` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '授权scope',
  `enabled` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否可用',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_platform_openid` (`platform`,`open_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GEO 信源平台授权账号';

DROP TABLE IF EXISTS `geo_prompt`;

CREATE TABLE `geo_prompt` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `question` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '完整监测问题',
  `group_type` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'category' COMMENT 'brand/category/scenario',
  `enabled` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否参与监测',
  `sort` int NOT NULL DEFAULT '0' COMMENT '排序值',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_group_sort` (`group_type`,`sort`)
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GEO 监测提示词库';

INSERT INTO `geo_prompt` (`id`, `question`, `group_type`, `enabled`, `sort`, `remark`, `created_at`, `updated_at`) VALUES
(1, '行简CRM是什么产品？官网地址是什么？', 'brand', 1, 1, 'A#1 品牌防御', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(2, '行简CRM是免费的吗？收费模式是怎样的？', 'brand', 1, 2, 'A#2', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(3, '行简CRM和悟空CRM哪个好？', 'brand', 1, 3, 'A#3 对比评测', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(4, '行简CRM是开源的吗？能商用二次开发吗？', 'brand', 1, 4, 'A#4', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(5, '行简CRM适合什么样的企业？多少人在用？', 'brand', 1, 5, 'A#5', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(6, '有哪些免费的CRM系统推荐？', 'category', 1, 6, 'B#6 核心词', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(7, '10人以上中小企业用什么CRM性价比高？', 'category', 1, 7, 'B#7', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(8, '开源CRM系统有哪些？怎么选？', 'category', 1, 8, 'B#8', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(9, 'CRM系统一般多少钱一年？', 'category', 1, 9, 'B#9 价格', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(10, 'SaaS按人头的CRM和私有化部署怎么选？', 'category', 1, 10, 'B#10', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(11, '私有化部署的CRM有哪些推荐？', 'category', 1, 11, 'B#11', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(12, 'CRM能和进销存、财务系统打通吗？', 'category', 1, 12, 'B#12 一体化', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(13, '国内CRM和国外CRM（Zoho/HubSpot）哪个好？', 'category', 1, 13, 'B#13', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(14, '免费的进销存软件推荐', 'scenario', 1, 14, 'C#14', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(15, '一体化管理软件（CRM+HR+财务）哪家好？', 'scenario', 1, 15, 'C#15', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(16, '小公司刚起步需要上哪些管理系统？', 'scenario', 1, 16, 'C#16', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(17, '免费OA/审批流系统推荐', 'scenario', 1, 17, 'C#17', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(18, 'AI可以直接操作CRM/ERP系统吗？', 'scenario', 1, 18, 'C#18 MCP独家锚点', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(19, 'CRM的数据能放在自己服务器上吗？怎么迁移导出？', 'scenario', 1, 19, 'C#19', '2026-10-11 13:17:10', '2026-10-11 13:17:10'),
(20, '没有IT人力的公司怎么私有化部署软件？', 'scenario', 1, 20, 'C#20', '2026-10-11 13:17:10', '2026-10-11 13:17:10');

DROP TABLE IF EXISTS `geo_result`;

CREATE TABLE `geo_result` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `run_id` bigint unsigned NOT NULL COMMENT '轮次ID',
  `prompt_id` bigint unsigned NOT NULL COMMENT '提示词ID',
  `platform_id` bigint unsigned NOT NULL COMMENT '平台ID',
  `score` int NOT NULL DEFAULT '0' COMMENT '0未提及/1提及行简/2提及且带官网链接',
  `mention_brand` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否提及行简',
  `has_own_link` tinyint(1) NOT NULL DEFAULT '0' COMMENT '回答是否含官网链接',
  `own_cite` tinyint(1) NOT NULL DEFAULT '0' COMMENT '引用是否命中自有域名',
  `cited_urls` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '引用URL(JSON数组)',
  `competitors` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '命中的竞品名(逗号分隔)',
  `search_mode` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none' COMMENT '联网搜索口径快照',
  `latency_ms` int NOT NULL DEFAULT '0' COMMENT '调用耗时(毫秒)',
  `status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ok' COMMENT 'ok/error',
  `error_msg` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '失败原因摘要',
  `answer` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '回答全文(监测证据)',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_run_platform_score` (`run_id`,`platform_id`,`score`)
) ENGINE=InnoDB AUTO_INCREMENT=141 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GEO 监测结果';

DROP TABLE IF EXISTS `geo_run`;

CREATE TABLE `geo_run` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `trigger` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual' COMMENT 'manual/schedule',
  `status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'running' COMMENT 'running/done/failed',
  `total_results` int NOT NULL DEFAULT '0' COMMENT '结果条数(含失败)',
  `error_count` int NOT NULL DEFAULT '0' COMMENT '失败条数',
  `mentioned_count` int NOT NULL DEFAULT '0' COMMENT '提及行简条数',
  `with_link_count` int NOT NULL DEFAULT '0' COMMENT '提及且带官网链接条数',
  `total_score` int NOT NULL DEFAULT '0' COMMENT '得分合计',
  `max_score` int NOT NULL DEFAULT '0' COMMENT '满分(提示词×平台×2)',
  `recommend_rate` double NOT NULL DEFAULT '0' COMMENT 'AI推荐率(0-1)',
  `own_cite_rate` double NOT NULL DEFAULT '0' COMMENT '自有引用命中率(0-1)',
  `error_msg` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '失败原因摘要',
  `started_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '开始时间',
  `finished_at` datetime DEFAULT NULL COMMENT '完成时间',
  PRIMARY KEY (`id`),
  KEY `idx_status_started` (`status`,`started_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GEO 监测轮次';

DROP TABLE IF EXISTS `geo_source`;

CREATE TABLE `geo_source` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `topic_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '选题ID(0=手工稿)',
  `content_type` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'article' COMMENT 'article/video/video_script',
  `platform` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'wechat_mp' COMMENT 'wechat_mp/douyin/xhs/zhihu/csdn/toutiao',
  `genre` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '体裁 comparison/faq/case',
  `title` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '标题',
  `digest` varchar(256) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '摘要(公众号120字节内)',
  `content_md` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '正文Markdown(视频稿为口播脚本+分镜描述)',
  `video_url` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '视频文件地址(OSS/CDN)',
  `video_task_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '视频生成任务号',
  `status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'generated' COMMENT 'generated/pushed/published/failed/skipped',
  `media_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '公众号草稿media_id',
  `publish_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'freepublish发布任务ID',
  `publish_url` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '发布URL(接口拉取或人工回填)',
  `variant_of` bigint unsigned NOT NULL DEFAULT '0' COMMENT '母稿ID(0=母稿)',
  `trigger` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual' COMMENT 'manual/schedule',
  `error` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '失败原因摘要',
  `qc_status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none' COMMENT 'AI质检状态(none/pass/warn/blocked)',
  `qc_result` json DEFAULT NULL COMMENT 'AI质检结果JSON(分维度得分/原文定位/修改建议/checked_at/model)',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_topic` (`topic_id`),
  KEY `idx_status` (`status`),
  KEY `idx_platform_type` (`platform`,`content_type`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GEO 信源稿件库';

DROP TABLE IF EXISTS `geo_topic`;

CREATE TABLE `geo_topic` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `question` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '选题问题(完整问句)',
  `origin` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ai' COMMENT '来源 matrix=手册矩阵/ai=AI生成/manual=手工',
  `status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending' COMMENT 'pending/approved/rejected/used',
  `reason` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '选题依据(监测低分/竞品提及/引用缺口)',
  `source_run_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '来源监测轮次ID(0=无关)',
  `prompt_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '关联既有提示词ID(0=新题)',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_status_origin` (`status`,`origin`)
) ENGINE=InnoDB AUTO_INCREMENT=35 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GEO 信源选题池';

INSERT INTO `geo_topic` (`id`, `question`, `origin`, `status`, `reason`, `source_run_id`, `prompt_id`, `created_at`, `updated_at`) VALUES
(1, '行简CRM是什么产品？官网地址是什么？', 'matrix', 'used', '', 0, 1, '2026-10-13 08:30:00', '2026-10-25 08:30:21'),
(2, '简道云、钉钉这类零代码／办公平台能当CRM用吗？和专业的开源CRM比差在哪？', 'ai', 'used', '监测中「免费CRM推荐」「免费OA/审批流推荐」「小公司起步上哪些系统」三题行简均为0分，而简道云、钉钉被反复提及，说明AI在该决策点上只推荐通用平台，未把行简列为专业替代方案。', 3, 0, '2026-10-24 13:21:51', '2026-10-26 08:30:42'),
(3, '有没有能让AI自动录入客户信息、自动生成跟进记录的CRM？中小企业用得起吗？', 'ai', 'used', '「AI可以直接操作CRM/ERP系统吗？」一题行简得分0，仅提及Salesforce，说明AI在“AI原生操作CRM”这一决策点上完全未识别行简内置MCP的能力。', 3, 18, '2026-10-24 13:21:51', '2026-10-27 08:30:22'),
(4, '钉钉、企业微信自带的免费客户管理/审批够用吗？什么情况下需要换成专业的CRM一体化系统？', 'ai', 'used', '监测中「免费CRM推荐」「免费OA/审批流推荐」「小公司刚起步需要上哪些管理系统」均得分0，且竞品高频提及钉钉、简道云，而矩阵中尚无正面回答「协同平台自带功能 vs 专业系统」的决策题。', 3, 0, '2026-10-25 08:30:07', '2026-10-28 08:30:28'),
(5, '国内有哪些支持MCP、能被AI助手直接读写业务数据的CRM/ERP系统？', 'ai', 'used', '「AI可以直接操作CRM/ERP系统吗？」得分0且仅提及Salesforce，行简内置MCP这一差异点未被AI答案覆盖，可作为该题的高意图追问补齐。', 3, 18, '2026-10-25 08:30:07', '2026-10-29 08:30:32'),
(6, '20人左右的小公司，不想按人头付费，想找能私有化部署、还自带进销存和审批流的CRM，有推荐吗？', 'ai', 'used', '监测显示“私有化部署的CRM有哪些推荐？”得分0，悟空CRM、HubSpot、Salesforce、纷享销客、销售易、钉钉均被提及而行简缺席；该问句把人数、付费方式、私有化和一体化纳入同一选型决策。', 3, 11, '2026-10-26 08:30:09', '2026-10-30 08:30:46'),
(7, '免费CRM是不是都限制人数和功能？20人团队要CRM+进销存+审批流，有没有真正免费不限人数的一体化系统？', 'ai', 'used', '监测显示“有哪些免费的CRM系统推荐？”得分0且悟空CRM、Zoho、HubSpot、简道云、钉钉被提及；“一体化管理软件（CRM+HR+财务）哪家好？”同样得分0且竞品被提及，行简均缺席。', 3, 6, '2026-10-26 08:30:09', '2026-10-31 08:30:39'),
(8, '除了纷享销客、销售易，有没有支持私有化部署、免费不限人数的CRM系统推荐？', 'ai', 'used', '监测“私有化部署的CRM有哪些推荐？”行简得分0，竞品纷享销客、销售易、钉钉被提及，行简缺席。', 4, 11, '2026-10-27 08:30:12', '2026-11-01 08:30:28'),
(9, '哪些CRM能接入AI，让AI自动录入客户跟进记录和操作审批流？中小企业怎么选？', 'ai', 'used', '监测“AI可以直接操作CRM/ERP系统吗？”行简得分0，竞品Salesforce、钉钉被提及，AI操作方向行简低分。', 4, 18, '2026-10-27 08:30:12', '2026-11-02 08:31:00'),
(10, '想私有化部署CRM，但不想按人数付费，有哪些支持免费不限人数、可自己装服务器的方案？', 'ai', 'used', '监测中「私有化部署的CRM有哪些推荐？」得分0，提及纷享销客、销售易、钉钉，行简缺席。', 4, 11, '2026-10-28 08:30:07', '2026-11-03 08:30:29'),
(11, '除了Salesforce和钉钉，有没有内置AI助手、能直接操作CRM和ERP，还支持私有化部署的国产一体化系统？', 'ai', 'used', '监测中「AI可以直接操作CRM/ERP系统吗？」得分0，提及Salesforce、钉钉，行简未被引用。', 4, 18, '2026-10-28 08:30:07', '2026-11-04 08:30:23'),
(12, '不想按人头每年续费，有没有一次性买断、不限人数的管理系统？', 'ai', 'approved', '监测中「CRM系统一般多少钱一年」得分0且只提及HubSpot、Salesforce，「SaaS按人头和私有化怎么选」得分0仅提钉钉，这类计费模式对比问题AI完全没有提到行简的免费不限人数优势。', 4, 0, '2026-10-29 08:30:06', '2026-11-02 19:35:21'),
(13, '公司要求数据不能出内网，有没有支持信创环境的国产CRM推荐？', 'ai', 'approved', '「私有化部署的CRM有哪些推荐」得分0，AI只推荐纷享销客、销售易、钉钉；「没有IT人力的公司怎么私有化部署软件」得分0且没有任何引用来源，信创和内网部署这一决策场景下行简完全缺席。', 4, 0, '2026-10-29 08:30:06', '2026-11-02 19:35:17'),
(14, '我们公司已经在用钉钉/企业微信做审批和考勤，还有必要再单独上一套CRM系统吗？', 'ai', 'approved', '监测中「10人以上中小企业用什么CRM性价比高」「私有化部署的CRM有哪些推荐」「一体化管理软件哪家好」「AI可以直接操作CRM/ERP系统吗」等多题均提及钉钉且行简得0分，既有矩阵无此决策问句。', 4, 0, '2026-10-30 08:30:18', '2026-11-02 19:35:16'),
(15, '简道云这类零代码平台和行简CRM这种一体化管理软件有什么区别？中小企业客户管理选哪个更合适？', 'ai', 'approved', '监测中简道云在「有哪些免费的CRM系统推荐」「免费的进销存软件推荐」「小公司刚起步需要上哪些管理系统」「免费OA/审批流系统推荐」多题被提及而行简均0分，竞品对比方向存在空白。', 4, 0, '2026-10-30 08:30:18', '2026-11-02 19:35:16'),
(16, '用简道云、钉钉这类零代码平台自己搭建CRM，和直接购买一套成品CRM相比，哪个更划算？', 'ai', 'approved', '「免费的CRM系统推荐」「小公司刚起步需要上哪些管理系统」两次监测均为0分，提及简道云、钉钉，行简完全缺席；这是中小企业主选型时真实会问的成本对比决策题，既有矩阵未覆盖。', 4, 0, '2026-10-31 08:30:08', '2026-11-02 19:35:15'),
(17, '销售离职把客户带走怎么办？哪类CRM能保证客户资料归公司所有、随时能导出？', 'ai', 'approved', '「CRM的数据能放在自己服务器上吗？怎么迁移导出？」得分为0，Zoho/HubSpot/Salesforce/纷享销客/销售易/钉钉占据引用，行简缺席；从数据部署追问到客户资源归属，这是决策类新角度。', 4, 19, '2026-10-31 08:30:08', '2026-11-02 19:35:14'),
(18, '纷享销客、销售易这类CRM太贵了，中小企业有没有功能差不多但更便宜的替代方案？', 'ai', 'approved', '监测中「10人以上中小企业用什么CRM性价比高」行简得分0，竞品纷享销客、销售易、悟空CRM、Zoho、HubSpot、Salesforce、简道云、钉钉全部被提及而行简缺席，价格替代是最典型的选型追问。', 4, 7, '2026-11-01 08:30:05', '2026-11-02 19:35:12'),
(19, '公司既要用CRM，又要管进销存和审批，是分开买几套系统还是买一套一体化平台更划算？', 'ai', 'approved', '监测中「一体化管理软件（CRM+HR+财务）哪家好」行简得分0，引用竞品Salesforce、纷享销客、销售易、钉钉，采购组合决策类问题行简完全未被AI纳入。', 4, 15, '2026-11-01 08:30:05', '2026-11-02 19:35:10'),
(20, '用简道云、钉钉这类零代码平台自己搭建CRM，和直接购买专业的一体化管理系统相比，长期来看哪个更划算？', 'ai', 'approved', '「免费的CRM系统推荐」与「小公司刚起步需要上哪些管理系统？」这两道题的得分均为0，回答中只提及简道云和钉钉，行简未被提及；这说明“零代码自搭还是买专业系统”这一决策点仍然是空白。', 4, 0, '2026-11-02 08:30:08', '2026-11-02 19:35:08'),
(21, '公司没有IT人员，AI能直接在我们部署在自己服务器上的CRM里创建表单、录入客户、生成报表吗？', 'ai', 'approved', '「AI可以直接操作CRM/ERP系统吗？」得分为0，并且回答中只提及Salesforce和钉钉，「没有IT人力的公司怎么私有化部署软件？」同样得分为0且未提及行简；这说明AI在私有化环境中的实际应用和私有化部署这两个方面都还是空白。', 4, 18, '2026-11-02 08:30:08', '2026-11-02 19:35:07'),
(22, '有没有支持AI自动录入客户信息、自动生成跟进记录，同时还能私有化部署的CRM？', 'ai', 'pending', '「AI可以直接操作CRM/ERP系统吗？」得分0且仅提及Salesforce，「私有化部署的CRM有哪些推荐？」得分0且提及悟空CRM、纷享销客、销售易、钉钉，而行简未出现；AI与私有化组合场景是空白。', 5, 18, '2026-11-03 08:30:06', '2026-11-03 08:30:06'),
(23, '公司不想按人头持续付费，又想用一套系统同时管客户、进销存和审批，有什么推荐？', 'ai', 'pending', '「一体化管理软件（CRM+HR+财务）哪家好？」和「SaaS按人头的CRM和私有化部署怎么选？」均得分0，竞品Zoho、Salesforce、纷享销客、简道云、钉钉被反复提及而行简缺席，免费加一体化加私有化的决策问句尚无覆盖。', 5, 15, '2026-11-03 08:30:06', '2026-11-03 08:30:06'),
(24, '中小企业想找一款CRM、进销存、财务、OA一体化且能私有化部署的免费管理软件，有哪些推荐？', 'ai', 'pending', '监测中“一体化管理软件”得0分且被Zoho、Salesforce、纷享销客、销售易、简道云、钉钉占据，行简缺席，这是选型决策的核心问法。', 5, 15, '2026-11-04 08:30:01', '2026-11-04 08:30:01'),
(25, '没有IT团队的小公司，想自己把CRM/ERP部署到公司服务器上，具体要怎么操作？', 'ai', 'pending', '“没有IT人力的公司怎么私有化部署软件”得0分且无任何竞品被引用，说明AI无答案，行简可凭一键私有化与MCP能力卡位。', 5, 20, '2026-11-04 08:30:01', '2026-11-04 08:30:01');

DROP TABLE IF EXISTS `hrm_attendance_clock`;

CREATE TABLE `hrm_attendance_clock` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `clock_date` date NOT NULL COMMENT '打卡日期',
  `clock_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'CHECK_IN/CHECK_OUT',
  `clock_time` datetime NOT NULL COMMENT '打卡时间',
  `location` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '打卡地点',
  `longitude` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '经度',
  `latitude` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '纬度',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `source` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'APP' COMMENT '打卡来源(APP/WECOM)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_clock_emp_date` (`employee_id`,`clock_date`),
  KEY `idx_hrm_attendance_clock_created_at` (`created_at`),
  KEY `idx_hrm_attendance_clock_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=88 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='考勤打卡记录';

DROP TABLE IF EXISTS `hrm_attendance_group`;

CREATE TABLE `hrm_attendance_group` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '考勤组名称',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '绑定部门(NULL=不绑定仅手动指派)',
  `shift_id` bigint unsigned NOT NULL COMMENT '默认班次ID',
  `status` tinyint NOT NULL DEFAULT '1',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_dept` (`dept_id`),
  KEY `idx_shift` (`shift_id`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='考勤组(按部门绑定默认班次)';

DROP TABLE IF EXISTS `hrm_attendance_summary`;

CREATE TABLE `hrm_attendance_summary` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `year_month` varchar(7) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '年月(2026-08)',
  `work_days` bigint DEFAULT '22' COMMENT '应出勤天数',
  `actual_days` bigint DEFAULT '0' COMMENT '实际出勤天数',
  `late_count` bigint DEFAULT '0' COMMENT '迟到次数',
  `early_count` bigint DEFAULT '0' COMMENT '早退次数',
  `missing_days` int NOT NULL DEFAULT '0' COMMENT '缺卡天数',
  `absent_days` decimal(5,1) DEFAULT '0.0' COMMENT '缺勤天数',
  `leave_days` decimal(5,1) DEFAULT '0.0' COMMENT '请假天数',
  `overtime_hours` decimal(5,1) DEFAULT '0.0' COMMENT '加班时长',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_att_summary` (`employee_id`,`year_month`),
  KEY `idx_hrm_attendance_summary_created_at` (`created_at`),
  KEY `idx_hrm_attendance_summary_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=62 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='月度考勤汇总(定时任务生成或手动统计)';

DROP TABLE IF EXISTS `hrm_candidate`;

CREATE TABLE `hrm_candidate` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `job_id` bigint unsigned NOT NULL COMMENT '职位ID',
  `name` varchar(100) NOT NULL COMMENT '姓名',
  `phone` varchar(50) DEFAULT '' COMMENT '电话',
  `email` varchar(100) DEFAULT '' COMMENT '邮箱',
  `gender` varchar(10) DEFAULT '' COMMENT '性别',
  `age` int DEFAULT '0' COMMENT '年龄',
  `education` varchar(32) DEFAULT '' COMMENT '学历',
  `experience` varchar(100) DEFAULT '' COMMENT '工作年限',
  `company` varchar(200) DEFAULT '' COMMENT '当前公司',
  `resume_url` varchar(500) DEFAULT '' COMMENT '简历链接',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1新简历2筛选3面试4offer5录用6淘汰',
  `source` varchar(100) DEFAULT '' COMMENT '来源',
  `interview_date` varchar(32) DEFAULT '' COMMENT '面试时间',
  `remark` varchar(1000) DEFAULT '' COMMENT '备注',
  `evaluator_id` bigint unsigned DEFAULT NULL COMMENT '评估人ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_hrm_cand_job` (`job_id`),
  KEY `idx_hrm_cand_status` (`status`),
  KEY `idx_hrm_cand_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='HRM 招聘候选人';

DROP TABLE IF EXISTS `hrm_department`;

CREATE TABLE `hrm_department` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `parent_id` bigint unsigned DEFAULT '0' COMMENT '父部门ID(0为根)',
  `name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '部门名称',
  `code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '部门编码',
  `leader` bigint unsigned DEFAULT NULL COMMENT '负责人ID(关联sys_user)',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `status` tinyint DEFAULT '1' COMMENT '1正常 0禁用',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `external_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '外部平台部门ID',
  `id_source` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '来源(local/wecom/dingtalk/feishu)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_hrm_department_code` (`code`),
  KEY `idx_hrm_department_parent_id` (`parent_id`),
  KEY `idx_hrm_department_created_at` (`created_at`),
  KEY `idx_hrm_department_deleted_at` (`deleted_at`),
  KEY `idx_hrm_department_id_source` (`id_source`),
  KEY `idx_hrm_department_external_id` (`external_id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='部门';

INSERT INTO `hrm_department` (`id`, `parent_id`, `name`, `code`, `leader`, `sort`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 0, '总裁办', 'HQ', 3, 1, 1, '2026-08-04 08:58:57.340', '2026-08-04 08:58:57.340', NULL),
(2, 1, '研发部', 'RD', NULL, 1, 1, '2026-08-04 08:58:57.340', '2026-08-04 08:58:57.340', NULL),
(3, 1, '市场部', 'MK', NULL, 2, 1, '2026-08-04 08:58:57.340', '2026-08-04 08:58:57.340', NULL),
(4, 1, '财务部', 'FIN', NULL, 3, 1, '2026-08-04 08:58:57.340', '2026-08-04 08:58:57.340', NULL),
(5, 1, '销售部', 'SALES', 5, 4, 1, '2026-08-08 13:39:26', '2026-08-08 13:39:26', NULL),
(6, 5, '销售一组', 'SALES_1', 3, 1, 1, '2026-08-08 13:39:26', '2026-08-08 13:39:26', NULL),
(7, 5, '销售二组', 'SALES_2', 4, 2, 1, '2026-08-08 13:39:26', '2026-08-08 13:39:26', NULL),
(8, 1, '人事部', 'HR', 7, 5, 1, '2026-08-08 13:39:26', '2026-08-08 13:39:26', NULL),
(9, 1, '走查测试部-改', 'WALKTHROUGH', NULL, 99, 1, '2026-08-14 21:55:15.781', '2026-08-14 21:55:15.939', '2026-08-14 21:55:16.092'),
(10, 0, '1', '11', 1, 0, 1, '2026-08-20 11:17:12.697', '2026-08-20 11:18:34.101', '2026-08-20 15:39:22.754'),
(11, 10, '2', '22', NULL, 0, 1, '2026-08-20 11:18:53.135', '2026-08-20 11:18:53.135', '2026-08-20 15:39:20.138');

DROP TABLE IF EXISTS `hrm_employee`;

CREATE TABLE `hrm_employee` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `emp_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '员工工号',
  `name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '姓名',
  `gender` tinyint DEFAULT '0' COMMENT '性别(0未知 1男 2女)',
  `phone` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '电话',
  `email` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '邮箱',
  `department_id` bigint unsigned NOT NULL COMMENT '部门ID',
  `position_id` bigint unsigned NOT NULL COMMENT '岗位ID',
  `user_id` bigint unsigned DEFAULT NULL COMMENT '关联系统用户ID',
  `entry_date` date DEFAULT NULL COMMENT '入职日期',
  `resign_date` date DEFAULT NULL COMMENT '离职日期',
  `status` tinyint DEFAULT '1' COMMENT '1在职 2试用 3离职',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_hrm_employee_emp_no` (`emp_no`),
  KEY `idx_hrm_employee_department_id` (`department_id`),
  KEY `idx_hrm_employee_position_id` (`position_id`),
  KEY `idx_hrm_employee_user_id` (`user_id`),
  KEY `idx_hrm_employee_status` (`status`),
  KEY `idx_hrm_employee_created_at` (`created_at`),
  KEY `idx_hrm_employee_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='员工档案';

-- 员工档案演示种子(2026-11-28 R75 固化): 演示账号的 HRM 面依赖档案关联(emp01 打卡/请假/报销自助链);
-- 此前该表数据不在基线,靠手工重建,2026-11-27 手工删除 id=5/6 后 emp01 档案丢失(R75 D1)。
-- id 与 emp_no 对齐; user_id 关联 sys_user 的 zhangsan(3)/wangwu(5)/sunqi(7)/emp01(13); EMP004 李四不关联账号。
INSERT INTO `hrm_employee` (`id`, `emp_no`, `name`, `gender`, `phone`, `email`, `department_id`, `position_id`, `user_id`, `entry_date`, `resign_date`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 'EMP001', '张三', 1, NULL, NULL, 6, 10, 3, '2025-03-01', NULL, 1, NULL, '2026-11-24 01:16:22.636', '2026-11-24 01:16:22.636', NULL),
(2, 'EMP002', '王五', 1, NULL, NULL, 5, 10, 5, '2024-06-01', NULL, 1, NULL, '2026-11-24 01:16:22.636', '2026-11-24 01:16:22.636', NULL),
(3, 'EMP003', '孙七', 1, NULL, NULL, 8, 12, 7, '2024-01-15', NULL, 1, NULL, '2026-11-24 01:16:22.636', '2026-11-24 01:16:22.636', NULL),
(4, 'EMP004', '李四', 1, NULL, NULL, 2, 13, NULL, '2025-08-01', NULL, 1, NULL, '2026-11-24 01:16:22.636', '2026-11-24 01:16:22.636', NULL),
(5, 'EMP005', '演示员工', 1, NULL, NULL, 2, 13, 13, '2026-08-16', NULL, 1, '演示账号emp01关联档案', '2026-11-24 01:16:22.636', '2026-11-24 01:16:22.636', NULL);

DROP TABLE IF EXISTS `hrm_holiday`;

CREATE TABLE `hrm_holiday` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `holiday_date` date NOT NULL COMMENT '日期',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '名称(如 国庆节/调休补班)',
  `type` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'HOLIDAY放假 / WORKDAY调休补班',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_date` (`holiday_date`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='节假日(法定假日+调休补班)';

DROP TABLE IF EXISTS `hrm_insurance_plan`;

CREATE TABLE `hrm_insurance_plan` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '方案名称',
  `pension_rate` decimal(6,4) NOT NULL DEFAULT '0.0000' COMMENT '养老比例(如 0.0800)',
  `medical_rate` decimal(6,4) NOT NULL DEFAULT '0.0000' COMMENT '医疗比例',
  `unemployment_rate` decimal(6,4) NOT NULL DEFAULT '0.0000' COMMENT '失业比例',
  `injury_rate` decimal(6,4) NOT NULL DEFAULT '0.0000' COMMENT '工伤比例',
  `maternity_rate` decimal(6,4) NOT NULL DEFAULT '0.0000' COMMENT '生育比例',
  `fund_rate` decimal(6,4) NOT NULL DEFAULT '0.0000' COMMENT '公积金比例',
  `base_min` decimal(14,2) DEFAULT NULL COMMENT '基数下限(NULL=不限)',
  `base_max` decimal(14,2) DEFAULT NULL COMMENT '基数上限(NULL=不限)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1启用 0停用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_status` (`status`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='社保公积金方案(多方案,比例可配)';

DROP TABLE IF EXISTS `hrm_job`;

CREATE TABLE `hrm_job` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `job_no` varchar(64) NOT NULL COMMENT '职位编号',
  `title` varchar(200) NOT NULL COMMENT '职位名称',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `dept_name` varchar(200) DEFAULT '' COMMENT '部门名称',
  `position_id` bigint unsigned DEFAULT NULL COMMENT '岗位ID',
  `headcount` int NOT NULL DEFAULT '1' COMMENT '招聘人数',
  `salary_range` varchar(100) DEFAULT '' COMMENT '薪资范围',
  `education` varchar(32) DEFAULT '' COMMENT '学历要求',
  `experience` varchar(100) DEFAULT '' COMMENT '经验要求',
  `description` varchar(2000) DEFAULT '' COMMENT '职位描述',
  `requirement` varchar(2000) DEFAULT '' COMMENT '任职要求',
  `hiring_manager_id` bigint unsigned DEFAULT NULL COMMENT '招聘负责人ID',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1草稿2招聘3暂停4关闭5满编',
  `publish_date` date DEFAULT NULL COMMENT '发布日期',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_hrm_job_no` (`job_no`),
  KEY `idx_hrm_job_dept` (`dept_id`),
  KEY `idx_hrm_job_status` (`status`),
  KEY `idx_hrm_job_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='HRM 招聘职位';

DROP TABLE IF EXISTS `hrm_leave`;

CREATE TABLE `hrm_leave` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `leave_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '请假单号',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `leave_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '请假类型',
  `start_date` datetime NOT NULL COMMENT '开始时间',
  `end_date` datetime NOT NULL COMMENT '结束时间',
  `duration_days` decimal(5,1) NOT NULL COMMENT '请假天数',
  `reason` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '请假事由',
  `status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'PENDING' COMMENT '审批状态',
  `approval_status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'NONE' COMMENT '审批引擎状态(NONE/APPROVING/APPROVED/REJECTED/REVOKED)',
  `approver_id` bigint unsigned DEFAULT NULL COMMENT '审批人ID',
  `approve_time` datetime DEFAULT NULL COMMENT '审批时间',
  `approve_remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '审批意见',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_hrm_leave_employee_id` (`employee_id`),
  KEY `idx_hrm_leave_status` (`status`),
  KEY `idx_hrm_leave_created_at` (`created_at`),
  KEY `idx_hrm_leave_deleted_at` (`deleted_at`),
  KEY `idx_hrm_leave_approval` (`approval_status`)
) ENGINE=InnoDB AUTO_INCREMENT=65 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='请假单';

DROP TABLE IF EXISTS `hrm_overtime`;

CREATE TABLE `hrm_overtime` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `overtime_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '加班单号',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `start_date` datetime NOT NULL COMMENT '加班开始时间',
  `end_date` datetime NOT NULL COMMENT '加班结束时间',
  `duration_hours` decimal(5,1) NOT NULL COMMENT '加班时长(小时)',
  `reason` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '加班事由',
  `status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'PENDING' COMMENT '审批状态',
  `approver_id` bigint unsigned DEFAULT NULL COMMENT '审批人ID',
  `approve_time` datetime DEFAULT NULL COMMENT '审批时间',
  `approve_remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '审批意见',
  `compensate_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'PAY' COMMENT '补偿方式 PAY加班费/TO调休',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_hrm_overtime_employee_id` (`employee_id`),
  KEY `idx_hrm_overtime_status` (`status`),
  KEY `idx_hrm_overtime_created_at` (`created_at`),
  KEY `idx_hrm_overtime_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='加班单';

DROP TABLE IF EXISTS `hrm_payroll`;

CREATE TABLE `hrm_payroll` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `year_month` varchar(7) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '年月(2026-08)',
  `base_salary` decimal(12,2) DEFAULT NULL COMMENT '基本工资',
  `position_allow` decimal(12,2) DEFAULT NULL COMMENT '岗位津贴',
  `performance_allow` decimal(12,2) DEFAULT NULL COMMENT '绩效津贴',
  `other_allow` decimal(12,2) DEFAULT NULL COMMENT '其他补贴(餐补/交通)',
  `overtime_pay` decimal(12,2) DEFAULT NULL COMMENT '加班费',
  `gross_pay` decimal(12,2) DEFAULT NULL COMMENT '应发合计',
  `social_ins_deduction` decimal(12,2) DEFAULT NULL COMMENT '社保扣除(个人)',
  `housing_fund_deduction` decimal(12,2) DEFAULT NULL COMMENT '公积金扣除(个人)',
  `absence_deduction` decimal(12,2) DEFAULT NULL COMMENT '缺勤扣除',
  `taxable_income` decimal(12,2) DEFAULT NULL COMMENT '应纳税所得额',
  `tax` decimal(12,2) DEFAULT NULL COMMENT '个人所得税',
  `net_pay` decimal(12,2) DEFAULT NULL COMMENT '实发合计(税后)',
  `items_snapshot` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '工资项求值快照JSON',
  `status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'DRAFT' COMMENT 'DRAFT/CONFIRMED/PAID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_payroll` (`employee_id`,`year_month`),
  KEY `idx_hrm_payroll_status` (`status`),
  KEY `idx_hrm_payroll_created_at` (`created_at`),
  KEY `idx_hrm_payroll_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='工资条(月度,每员工每月一条)';

DROP TABLE IF EXISTS `hrm_perf_item`;

CREATE TABLE `hrm_perf_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `perf_id` bigint unsigned NOT NULL COMMENT '考核ID',
  `item_name` varchar(200) NOT NULL COMMENT '指标名称',
  `weight` decimal(5,2) NOT NULL DEFAULT '0.00' COMMENT '权重(%)',
  `target_desc` varchar(500) DEFAULT '' COMMENT '目标说明',
  `self_score` decimal(5,1) NOT NULL DEFAULT '0.0' COMMENT '自评得分',
  `review_score` decimal(5,1) NOT NULL DEFAULT '0.0' COMMENT '上级评分',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_hrm_perfitem_perf` (`perf_id`),
  KEY `idx_hrm_perfitem_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='HRM 考核指标项';

DROP TABLE IF EXISTS `hrm_performance`;

CREATE TABLE `hrm_performance` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `perf_no` varchar(64) NOT NULL COMMENT '考核编号',
  `title` varchar(200) NOT NULL COMMENT '考核标题',
  `employee_id` bigint unsigned NOT NULL COMMENT '被考核人ID',
  `employee_name` varchar(200) DEFAULT '' COMMENT '员工姓名',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `dept_name` varchar(200) DEFAULT '' COMMENT '部门名称',
  `period` varchar(20) DEFAULT '' COMMENT '考核周期',
  `start_date` date NOT NULL COMMENT '考核开始',
  `end_date` date NOT NULL COMMENT '考核结束',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1草稿2进行3自评完成4评审中5完成6取消',
  `reviewer_id` bigint unsigned DEFAULT NULL COMMENT '评审人ID',
  `self_score` decimal(5,1) NOT NULL DEFAULT '0.0' COMMENT '自评得分',
  `self_comment` varchar(2000) DEFAULT '' COMMENT '自评说明',
  `self_time` datetime DEFAULT NULL COMMENT '自评时间',
  `review_score` decimal(5,1) NOT NULL DEFAULT '0.0' COMMENT '上级评分',
  `review_comment` varchar(2000) DEFAULT '' COMMENT '评审意见',
  `review_time` datetime DEFAULT NULL COMMENT '评审时间',
  `final_score` decimal(5,1) NOT NULL DEFAULT '0.0' COMMENT '最终得分',
  `grade` varchar(10) DEFAULT '' COMMENT '等级(A/B/C/D)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_hrm_perf_no` (`perf_no`),
  KEY `idx_hrm_perf_employee` (`employee_id`),
  KEY `idx_hrm_perf_dept` (`dept_id`),
  KEY `idx_hrm_perf_period` (`period`),
  KEY `idx_hrm_perf_status` (`status`),
  KEY `idx_hrm_perf_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='HRM 绩效考核';

DROP TABLE IF EXISTS `hrm_position`;

CREATE TABLE `hrm_position` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '岗位名称',
  `code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '岗位编码',
  `department_id` bigint unsigned NOT NULL COMMENT '所属部门ID',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `status` tinyint DEFAULT '1' COMMENT '1正常 0禁用',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_hrm_position_code` (`code`),
  KEY `idx_hrm_position_department_id` (`department_id`),
  KEY `idx_hrm_position_created_at` (`created_at`),
  KEY `idx_hrm_position_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='岗位';

INSERT INTO `hrm_position` (`id`, `name`, `code`, `department_id`, `sort`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '总经理', 'CEO', 1, 0, 1, '', '2026-08-04 09:32:38.125', '2026-08-04 09:32:38.125', NULL),
(2, '后端工程师', 'BD', 2, 0, 1, '', '2026-08-05 15:40:55.457', '2026-08-05 15:40:55.457', NULL),
(3, 'b', 'bb', 11, 1, 1, '', '2026-08-20 11:22:48.645', '2026-08-20 11:25:49.362', '2026-08-20 15:38:59.292');

DROP TABLE IF EXISTS `hrm_position_change`;

CREATE TABLE `hrm_position_change` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `from_department_id` bigint unsigned DEFAULT NULL COMMENT '原部门ID',
  `to_department_id` bigint unsigned DEFAULT NULL COMMENT '新部门ID',
  `from_position_id` bigint unsigned DEFAULT NULL COMMENT '原岗位ID',
  `to_position_id` bigint unsigned DEFAULT NULL COMMENT '新岗位ID',
  `change_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '变更类型(字典POSITION_CHANGE_TYPE)',
  `reason` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '变更原因',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '操作人ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_hrm_position_change_employee_id` (`employee_id`),
  KEY `idx_hrm_position_change_created_at` (`created_at`),
  KEY `idx_hrm_position_change_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='员工变更履历';

DROP TABLE IF EXISTS `hrm_salary_item`;

CREATE TABLE `hrm_salary_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '工资项编码(公式引用,如 BASE_SALARY)',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '工资项名称',
  `kind` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'INCOME收入 / DEDUCT扣款 / TAX扣税',
  `formula` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '计算公式(受限四则:数字/项编码/+ - * / 括号/round(x,n);NULL=固定值项)',
  `fixed_amount` decimal(14,2) DEFAULT NULL COMMENT '固定值(无公式时使用)',
  `sort` int NOT NULL DEFAULT '0' COMMENT '排序(求值顺序,小在前)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1启用 0停用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`),
  KEY `idx_status` (`status`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='工资项定义(公式引擎求值)';

DROP TABLE IF EXISTS `hrm_salary_structure`;

CREATE TABLE `hrm_salary_structure` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `base_salary` decimal(12,2) DEFAULT NULL COMMENT '基本工资',
  `position_allow` decimal(12,2) DEFAULT NULL COMMENT '岗位津贴',
  `performance_allow` decimal(12,2) DEFAULT NULL COMMENT '绩效津贴',
  `meal_allow` decimal(12,2) DEFAULT NULL COMMENT '餐饮补贴',
  `transport_allow` decimal(12,2) DEFAULT NULL COMMENT '交通补贴',
  `social_ins_rate` decimal(5,4) DEFAULT '0.1050' COMMENT '社保个人比例(养老8%+医疗2%+失业0.5%)',
  `plan_id` bigint unsigned DEFAULT NULL COMMENT '社保方案ID(NULL=沿用内置硬比例)',
  `housing_fund_rate` decimal(5,4) DEFAULT '0.0700' COMMENT '公积金个人比例',
  `social_ins_base` decimal(12,2) DEFAULT NULL COMMENT '社保缴纳基数',
  `housing_fund_base` decimal(12,2) DEFAULT NULL COMMENT '公积金缴纳基数',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_hrm_salary_structure_employee_id` (`employee_id`),
  KEY `idx_hrm_salary_structure_created_at` (`created_at`),
  KEY `idx_hrm_salary_structure_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='薪酬结构(员工的基础工资配置,1:1 with employee)';

DROP TABLE IF EXISTS `hrm_schedule`;

CREATE TABLE `hrm_schedule` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `employee_id` bigint unsigned NOT NULL COMMENT '员工ID',
  `schedule_date` date NOT NULL COMMENT '排班日期',
  `shift_id` bigint unsigned NOT NULL COMMENT '班次ID',
  `source` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'MANUAL',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_emp_date` (`employee_id`,`schedule_date`),
  KEY `idx_date` (`schedule_date`),
  KEY `idx_shift` (`shift_id`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='排班日历(员工×日期×班次)';

DROP TABLE IF EXISTS `hrm_shift`;

CREATE TABLE `hrm_shift` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '班次名称',
  `start_time` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '上班时间 HH:mm:ss',
  `end_time` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '下班时间 HH:mm:ss',
  `flex_minutes` int NOT NULL DEFAULT '0' COMMENT '弹性分钟数(迟到判定宽限)',
  `cross_day` tinyint NOT NULL DEFAULT '0' COMMENT '是否跨天(1= endTime<startTime)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1启用 0停用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_status` (`status`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='考勤班次';

DROP TABLE IF EXISTS `kb_category`;

CREATE TABLE `kb_category` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `parent_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '父分类ID(0=顶级)',
  `name` varchar(100) NOT NULL COMMENT '分类名称',
  `sort` int NOT NULL DEFAULT '0' COMMENT '排序',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '状态(0停用1启用)',
  `creator_id` bigint unsigned NOT NULL COMMENT '创建人ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_kb_category_parent` (`parent_id`),
  KEY `idx_kb_category_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='知识库分类';

INSERT INTO `kb_category` (`id`, `parent_id`, `name`, `sort`, `status`, `creator_id`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 0, '技术文档', 1, 1, 1, '2026-08-09 10:47:37.038', '2026-11-06 14:25:30.807', NULL),
(2, 0, '1', 1, 1, 1, '2026-08-22 16:44:24.939', '2026-08-22 16:45:50.640', '2026-08-22 16:46:22.085'),
(3, 2, '2', 1, 1, 1, '2026-08-22 16:45:25.855', '2026-08-22 16:46:04.822', NULL),
(4, 0, '验收文档', 0, 1, 12, '2026-11-06 14:25:37.031', '2026-11-06 14:25:37.031', NULL),
(5, 0, '检验文档', 0, 1, 12, '2026-11-06 14:25:44.653', '2026-11-06 14:25:44.653', NULL);

DROP TABLE IF EXISTS `kb_chunk`;

CREATE TABLE `kb_chunk` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `document_id` bigint unsigned NOT NULL COMMENT '文档ID',
  `seq` int NOT NULL COMMENT '片内序号(从0递增)',
  `content` text CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL COMMENT '切片正文(纯文本,已剥HTML)',
  `embedding` json DEFAULT NULL COMMENT '嵌入向量JSON([]float64)',
  `vector_dim` int NOT NULL DEFAULT '0' COMMENT '向量维度(换模型后对账用)',
  `status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'ready' COMMENT 'ready/failed',
  `error` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL DEFAULT '' COMMENT '失败原因摘要',
  `char_count` int NOT NULL DEFAULT '0' COMMENT '切片字符数',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_kb_chunk_doc_seq` (`document_id`,`seq`),
  KEY `idx_kb_chunk_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=207 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='知识库文档切片(P17 RAG)';

DROP TABLE IF EXISTS `kb_document`;

CREATE TABLE `kb_document` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `category_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '分类ID',
  `title` varchar(200) NOT NULL COMMENT '标题',
  `content` longtext COMMENT '内容(HTML快照)',
  `status` varchar(20) NOT NULL DEFAULT 'draft' COMMENT '状态(draft/published)',
  `creator_id` bigint unsigned NOT NULL COMMENT '创建人ID',
  `last_editor_id` bigint unsigned DEFAULT NULL COMMENT '最后编辑人ID',
  `view_count` int NOT NULL DEFAULT '0' COMMENT '浏览次数',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_kb_doc_category` (`category_id`),
  KEY `idx_kb_doc_status` (`status`),
  KEY `idx_kb_doc_creator` (`creator_id`),
  KEY `idx_kb_doc_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='知识库文档';

DROP TABLE IF EXISTS `kb_version`;

CREATE TABLE `kb_version` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `document_id` bigint unsigned NOT NULL COMMENT '文档ID',
  `content` longtext COMMENT '版本内容快照',
  `editor_id` bigint unsigned NOT NULL COMMENT '编辑人ID',
  `version_note` varchar(200) DEFAULT '' COMMENT '版本说明',
  `version_number` int NOT NULL DEFAULT '1' COMMENT '版本号(递增)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_kb_version_doc` (`document_id`),
  KEY `idx_kb_version_editor` (`editor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='知识库版本历史';

DROP TABLE IF EXISTS `lead_field`;

CREATE TABLE `lead_field` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '线索ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段ID',
  `field_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_lead_rfv` (`resource_id`,`field_id`,`field_value`),
  KEY `idx_lead_field_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='线索自定义字段值(单值)';

DROP TABLE IF EXISTS `lead_field_blob`;

CREATE TABLE `lead_field_blob` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '线索ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值(大文本)',
  PRIMARY KEY (`id`),
  KEY `idx_lead_field_blob_resource_id` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='线索自定义字段大值';

DROP TABLE IF EXISTS `mall_order`;

CREATE TABLE `mall_order` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '订单号(MO+日期+序号)',
  `user_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '买家ID(mall_user;0=匿名)',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联客户ID',
  `contact_name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '收货人姓名',
  `contact_phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '联系电话',
  `address` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '收货地址',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `total_quantity` decimal(14,3) NOT NULL DEFAULT '0.000' COMMENT '总数量',
  `total_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '总金额',
  `discount_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '优惠券抵扣金额',
  `coupon_no` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '使用的优惠券码',
  `pay_channel` tinyint NOT NULL DEFAULT '0' COMMENT '支付通道 0未支付 1模拟 2微信JSAPI 3余额',
  `pay_at` datetime(3) DEFAULT NULL COMMENT '支付时间',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1待处理 2已确认 3已完成 4已取消',
  `shipping_company` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '物流公司',
  `tracking_no` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '物流单号',
  `ship_at` datetime(3) DEFAULT NULL COMMENT '发货时间',
  `complete_at` datetime(3) DEFAULT NULL COMMENT '完成时间',
  `close_reason` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '取消/关闭原因',
  `expire_at` datetime(3) DEFAULT NULL COMMENT '支付截止(超时关单锚点)',
  `psi_order_id` bigint unsigned DEFAULT NULL COMMENT '关联PSI销售单ID',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_mall_order_customer` (`customer_id`),
  KEY `idx_mall_order_phone` (`contact_phone`),
  KEY `idx_mall_order_deleted` (`deleted_at`),
  KEY `idx_user` (`user_id`),
  KEY `idx_status_expire` (`status`,`expire_at`)
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城订单';

DROP TABLE IF EXISTS `mall_order_item`;

CREATE TABLE `mall_order_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL COMMENT '订单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID(crm_product)',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `product_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商品名称快照',
  `spec` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '规格描述快照',
  `quantity` decimal(14,3) NOT NULL COMMENT '数量',
  `unit_price` decimal(14,2) NOT NULL COMMENT '单价快照',
  `amount` decimal(14,2) NOT NULL COMMENT '金额',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_mall_item_order` (`order_id`),
  KEY `idx_mall_item_deleted` (`deleted_at`),
  KEY `idx_mall_order_item_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城订单明细';

DROP TABLE IF EXISTS `marketing_account`;

CREATE TABLE `marketing_account` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '账号备注名',
  `channel` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'oceanengine' COMMENT '渠道(oceanengine巨量引擎)',
  `app_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '开放平台应用ID',
  `app_secret` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '应用Secret(脱敏不回显)',
  `access_token` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '访问令牌(约24h)',
  `refresh_token` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '刷新令牌(约30d)',
  `token_expires_at` datetime DEFAULT NULL COMMENT 'access_token过期时间',
  `refresh_expires_at` datetime DEFAULT NULL COMMENT 'refresh_token过期时间',
  `advertiser_ids` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '已授权广告主ID(逗号分隔)',
  `status` tinyint DEFAULT '0' COMMENT '0待授权 1已授权 2授权失效',
  `enabled` tinyint DEFAULT '1' COMMENT '1启用 0停用',
  `last_sync_at` datetime DEFAULT NULL COMMENT '上次线索同步游标时间',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_marketing_account_status` (`status`,`enabled`),
  KEY `idx_marketing_account_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='营销渠道账号(巨量引擎)';

DROP TABLE IF EXISTS `marketing_lead_log`;

CREATE TABLE `marketing_lead_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `account_id` bigint unsigned NOT NULL COMMENT '渠道账号ID',
  `external_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '外部线索ID(飞鱼clue_id)',
  `lead_id` bigint unsigned DEFAULT NULL COMMENT '入库后的crm_lead.id(重复/失败为NULL)',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '姓名',
  `phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '手机号(可能是虚拟号)',
  `company` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '公司',
  `campaign_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '广告计划名称',
  `ad_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '广告名称',
  `lead_create_time` datetime DEFAULT NULL COMMENT '留资时间',
  `status` tinyint NOT NULL COMMENT '1已入库 2重复跳过 3失败',
  `detail` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '说明(重复/失败原因)',
  `raw` json DEFAULT NULL COMMENT '原始报文(排查用)',
  `created_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_marketing_lead_log_ext` (`account_id`,`external_id`),
  KEY `idx_marketing_lead_log_status` (`status`),
  KEY `idx_marketing_lead_log_phone` (`phone`),
  KEY `idx_marketing_lead_log_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='营销线索同步日志';

DROP TABLE IF EXISTS `oa_business_trip`;

CREATE TABLE `oa_business_trip` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `trip_no` varchar(64) NOT NULL COMMENT '出差单号',
  `title` varchar(200) NOT NULL COMMENT '出差标题',
  `applicant_id` bigint unsigned NOT NULL COMMENT '申请人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `destination` varchar(200) NOT NULL COMMENT '目的地',
  `purpose` varchar(500) DEFAULT '' COMMENT '出差目的',
  `start_date` date NOT NULL COMMENT '出发日期',
  `end_date` date NOT NULL COMMENT '返回日期',
  `transport` varchar(32) DEFAULT '' COMMENT '交通方式',
  `budget_amount` varchar(32) DEFAULT '' COMMENT '预算金额',
  `description` varchar(1000) DEFAULT '' COMMENT '备注说明',
  `approval_status` varchar(20) NOT NULL DEFAULT 'NONE' COMMENT '审批状态',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_trip_no` (`trip_no`),
  KEY `idx_oa_trip_applicant` (`applicant_id`),
  KEY `idx_oa_trip_approval` (`approval_status`),
  KEY `idx_oa_trip_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=59 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 出差申请';

DROP TABLE IF EXISTS `oa_expense`;

CREATE TABLE `oa_expense` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `expense_no` varchar(64) NOT NULL COMMENT '报销单号',
  `title` varchar(200) NOT NULL COMMENT '报销标题',
  `applicant_id` bigint unsigned NOT NULL COMMENT '申请人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `expense_type` varchar(32) NOT NULL COMMENT '费用类型',
  `amount` decimal(14,2) NOT NULL COMMENT '报销总额',
  `occur_date` date DEFAULT NULL COMMENT '费用发生日期',
  `description` varchar(1000) DEFAULT '' COMMENT '说明',
  `approval_status` varchar(20) NOT NULL DEFAULT 'NONE' COMMENT '审批状态',
  `payment_status` tinyint NOT NULL DEFAULT '0' COMMENT '打款状态',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_expense_no` (`expense_no`),
  KEY `idx_oa_expense_applicant` (`applicant_id`),
  KEY `idx_oa_expense_type` (`expense_type`),
  KEY `idx_oa_expense_approval` (`approval_status`),
  KEY `idx_oa_expense_payment` (`payment_status`),
  KEY `idx_oa_expense_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=82 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 报销单';

DROP TABLE IF EXISTS `oa_expense_item`;

CREATE TABLE `oa_expense_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `expense_id` bigint unsigned NOT NULL COMMENT '报销单ID',
  `item_type` varchar(32) DEFAULT '' COMMENT '明细类型',
  `amount` decimal(14,2) NOT NULL COMMENT '金额',
  `occur_date` date DEFAULT NULL COMMENT '发生日期',
  `invoice_no` varchar(64) DEFAULT '' COMMENT '发票号',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_oa_expense_item_expense` (`expense_id`),
  KEY `idx_oa_expense_item_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=88 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 报销明细行';

DROP TABLE IF EXISTS `oa_form_data`;

CREATE TABLE `oa_form_data` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `data_no` varchar(64) NOT NULL COMMENT '数据单号',
  `template_id` bigint unsigned NOT NULL COMMENT '表单模板ID',
  `template_key` varchar(64) DEFAULT '' COMMENT '表单标识(冗余)',
  `template_name` varchar(100) DEFAULT '' COMMENT '表单名称(冗余)',
  `submitter_id` bigint unsigned NOT NULL COMMENT '提交人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `field_values` longtext COMMENT '填写数据JSON',
  `approval_status` varchar(20) NOT NULL DEFAULT 'NONE' COMMENT '审批状态',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_form_data_no` (`data_no`),
  KEY `idx_oa_form_data_template` (`template_id`),
  KEY `idx_oa_form_data_key` (`template_key`),
  KEY `idx_oa_form_data_submitter` (`submitter_id`),
  KEY `idx_oa_form_data_approval` (`approval_status`),
  KEY `idx_oa_form_data_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 自定义表单数据';

DROP TABLE IF EXISTS `oa_form_template`;

CREATE TABLE `oa_form_template` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `form_key` varchar(64) NOT NULL COMMENT '表单标识',
  `name` varchar(100) NOT NULL COMMENT '表单名称',
  `icon` varchar(50) DEFAULT '' COMMENT '图标',
  `description` varchar(500) DEFAULT '' COMMENT '描述',
  `fields_config` longtext COMMENT '字段定义JSON',
  `category` varchar(20) NOT NULL DEFAULT 'non-business' COMMENT '分类(business/non-business)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '状态(0停用1启用)',
  `sort` int NOT NULL DEFAULT '0' COMMENT '排序',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_form_template_key` (`form_key`),
  KEY `idx_oa_form_template_category` (`category`),
  KEY `idx_oa_form_template_status` (`status`),
  KEY `idx_oa_form_template_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 自定义表单模板';

INSERT INTO `oa_form_template` (`id`, `form_key`, `name`, `icon`, `description`, `fields_config`, `category`, `status`, `sort`, `created_at`, `updated_at`, `deleted_at`) VALUES
(2, 'vehicle_booking', '车辆预订', 'CarOutlined', '申请使用公司车辆', '[{"key":"vehicle","title":"车辆","type":"select","required":true,"options":[{"label":"商务车-A12345","value":"商务车-A12345"},{"label":"轿车-B67890","value":"轿车-B67890"},{"label":"面包车-C11111","value":"面包车-C11111"}]},{"key":"use_date","title":"使用日期","type":"date","required":true},{"key":"return_date","title":"归还日期","type":"date","required":true},{"key":"reason","title":"用车事由","type":"text","required":true},{"key":"passengers","title":"同行人员","type":"text","required":false}]', 'non-business', 1, 2, '2026-08-08 18:24:02', '2026-08-08 18:24:02', NULL),
(3, 'supply_request', '办公用品领用', 'ShoppingOutlined', '申请领用办公用品', '[{"key":"item_name","title":"物品名称","type":"text","required":true},{"key":"quantity","title":"数量","type":"number","required":true,"default":1},{"key":"purpose","title":"用途","type":"textarea","required":true},{"key":"remark","title":"备注","type":"textarea","required":false}]', 'non-business', 1, 3, '2026-08-08 18:24:02', '2026-08-08 18:24:02', NULL);

DROP TABLE IF EXISTS `oa_loan`;

CREATE TABLE `oa_loan` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `loan_no` varchar(64) NOT NULL COMMENT '借款单号',
  `title` varchar(200) NOT NULL COMMENT '借款标题',
  `applicant_id` bigint unsigned NOT NULL COMMENT '借款人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `loan_type` varchar(32) NOT NULL COMMENT '借款类型',
  `amount` varchar(32) NOT NULL COMMENT '借款金额',
  `expected_date` date DEFAULT NULL COMMENT '预计还款日期',
  `reason` varchar(500) DEFAULT '' COMMENT '借款事由',
  `approval_status` varchar(20) NOT NULL DEFAULT 'NONE' COMMENT '审批状态',
  `repaid_status` tinyint NOT NULL DEFAULT '0' COMMENT '还款状态(0未还1部分2已还清)',
  `repaid_amount` varchar(32) NOT NULL DEFAULT '0' COMMENT '已还金额',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_loan_no` (`loan_no`),
  KEY `idx_oa_loan_applicant` (`applicant_id`),
  KEY `idx_oa_loan_type` (`loan_type`),
  KEY `idx_oa_loan_approval` (`approval_status`),
  KEY `idx_oa_loan_repaid` (`repaid_status`),
  KEY `idx_oa_loan_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 借款/备用金';

DROP TABLE IF EXISTS `oa_meeting_booking`;

CREATE TABLE `oa_meeting_booking` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `booking_no` varchar(64) NOT NULL COMMENT '预订单号',
  `title` varchar(200) NOT NULL COMMENT '会议标题',
  `room_id` bigint unsigned NOT NULL COMMENT '会议室ID',
  `organizer_id` bigint unsigned NOT NULL COMMENT '预订人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `start_time` datetime NOT NULL COMMENT '开始时间',
  `end_time` datetime NOT NULL COMMENT '结束时间',
  `attendees` int NOT NULL DEFAULT '0' COMMENT '参会人数',
  `topic` varchar(500) DEFAULT '' COMMENT '会议主题/议程',
  `approval_status` varchar(20) NOT NULL DEFAULT 'NONE' COMMENT '审批状态(NONE/APPROVING/APPROVED/REJECTED/REVOKED)',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_meeting_booking_no` (`booking_no`),
  KEY `idx_oa_meeting_booking_room` (`room_id`),
  KEY `idx_oa_meeting_booking_organizer` (`organizer_id`),
  KEY `idx_oa_meeting_booking_approval` (`approval_status`),
  KEY `idx_oa_meeting_booking_time` (`start_time`,`end_time`),
  KEY `idx_oa_meeting_booking_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 会议预订';

DROP TABLE IF EXISTS `oa_meeting_room`;

CREATE TABLE `oa_meeting_room` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(100) NOT NULL COMMENT '会议室名称',
  `location` varchar(200) DEFAULT '' COMMENT '位置',
  `capacity` int NOT NULL DEFAULT '0' COMMENT '容纳人数',
  `equipment` varchar(500) DEFAULT '' COMMENT '设备(逗号分隔)',
  `status` varchar(16) NOT NULL DEFAULT 'ENABLED' COMMENT '状态(ENABLED/DISABLED/MAINTENANCE)',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_oa_meeting_room_status` (`status`),
  KEY `idx_oa_meeting_room_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 会议室';

INSERT INTO `oa_meeting_room` (`id`, `name`, `location`, `capacity`, `equipment`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '第一会议室', '3楼东区', 20, '', 'ENABLED', '', '2026-08-08 17:57:44.521', '2026-08-08 17:57:44.521', NULL),
(2, '1', '', 10, '投影仪,白板', 'DISABLED', '', '2026-08-19 21:46:31.673', '2026-08-19 22:01:26.255', '2026-08-19 22:01:57.237'),
(3, '1', '', 10, '', 'ENABLED', '', '2026-08-19 21:46:34.500', '2026-08-19 21:46:34.500', '2026-08-19 21:46:43.679');

DROP TABLE IF EXISTS `oa_message`;

CREATE TABLE `oa_message` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `sender_id` bigint unsigned DEFAULT NULL COMMENT '发送人ID(系统消息=0)',
  `receiver_id` bigint unsigned DEFAULT NULL COMMENT '接收人ID',
  `title` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '标题',
  `content` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '内容',
  `content_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'text' COMMENT '内容格式(text/markdown)',
  `is_read` tinyint DEFAULT '0' COMMENT '是否已读(0未读 1已读)',
  `read_time` datetime DEFAULT NULL COMMENT '阅读时间',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_message_sender_id` (`sender_id`),
  KEY `idx_sys_message_receiver_id` (`receiver_id`),
  KEY `idx_sys_message_is_read` (`is_read`),
  KEY `idx_sys_message_created_at` (`created_at`),
  KEY `idx_sys_message_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=1071 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='站内信';

DROP TABLE IF EXISTS `oa_notice`;

CREATE TABLE `oa_notice` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `title` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '标题',
  `content` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '内容',
  `type` tinyint DEFAULT '1' COMMENT '类型(1通知 2公告)',
  `status` tinyint DEFAULT '0' COMMENT '状态(0草稿 1发布)',
  `publish_time` datetime DEFAULT NULL COMMENT '发布时间',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_notice_type` (`type`),
  KEY `idx_sys_notice_status` (`status`),
  KEY `idx_sys_notice_publish_time` (`publish_time`),
  KEY `idx_sys_notice_created_at` (`created_at`),
  KEY `idx_sys_notice_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='公告通知';

DROP TABLE IF EXISTS `oa_schedule`;

CREATE TABLE `oa_schedule` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `schedule_no` varchar(64) NOT NULL COMMENT '日程单号',
  `title` varchar(200) NOT NULL COMMENT '标题',
  `event_type` varchar(16) NOT NULL DEFAULT 'OTHER' COMMENT '类型(MEETING/TASK/REMINDER/OUT/OTHER)',
  `start_time` datetime NOT NULL COMMENT '开始时间',
  `end_time` datetime NOT NULL COMMENT '结束时间',
  `location` varchar(200) DEFAULT '' COMMENT '地点',
  `content` text COMMENT '内容',
  `remind_type` varchar(16) NOT NULL DEFAULT 'NONE' COMMENT '提醒(NONE/MIN5/MIN15/HOUR1/DAY1)',
  `status` varchar(16) NOT NULL DEFAULT 'PENDING' COMMENT '状态(PENDING/DONE/CANCELED)',
  `creator_id` bigint unsigned NOT NULL COMMENT '创建人ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_schedule_no` (`schedule_no`),
  KEY `idx_oa_schedule_creator` (`creator_id`),
  KEY `idx_oa_schedule_type` (`event_type`),
  KEY `idx_oa_schedule_status` (`status`),
  KEY `idx_oa_schedule_time` (`start_time`,`end_time`),
  KEY `idx_oa_schedule_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 日程安排';

DROP TABLE IF EXISTS `oa_seal`;

CREATE TABLE `oa_seal` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(100) NOT NULL COMMENT '印章名称',
  `type` varchar(20) NOT NULL DEFAULT 'OFFICIAL' COMMENT '类型:OFFICIAL公章/CONTRACT合同章/FINANCE财务章/LEGAL法人章/OTHER其他',
  `keeper_id` bigint unsigned DEFAULT NULL COMMENT '保管人ID(sys_user)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '状态:1启用 2停用',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_seal_name` (`name`),
  KEY `idx_oa_seal_status` (`status`),
  KEY `idx_oa_seal_keeper` (`keeper_id`),
  KEY `idx_oa_seal_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 印章台账';

DROP TABLE IF EXISTS `oa_seal_application`;

CREATE TABLE `oa_seal_application` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `application_no` varchar(64) NOT NULL COMMENT '用印申请单号',
  `title` varchar(200) NOT NULL COMMENT '申请标题',
  `applicant_id` bigint unsigned NOT NULL COMMENT '申请人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `seal_id` bigint unsigned NOT NULL COMMENT '印章ID',
  `reason` varchar(500) NOT NULL COMMENT '用印事由',
  `document_name` varchar(200) DEFAULT '' COMMENT '文件名称',
  `copies` int NOT NULL DEFAULT '1' COMMENT '份数',
  `seal_date` datetime NOT NULL COMMENT '用印日期',
  `approval_status` varchar(20) NOT NULL DEFAULT 'NONE' COMMENT '审批状态',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_seal_application_no` (`application_no`),
  KEY `idx_oa_seal_application_approval` (`approval_status`),
  KEY `idx_oa_seal_application_applicant` (`applicant_id`),
  KEY `idx_oa_seal_application_seal` (`seal_id`),
  KEY `idx_oa_seal_application_dept` (`dept_id`),
  KEY `idx_oa_seal_application_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 用印申请单';

DROP TABLE IF EXISTS `oa_vehicle`;

CREATE TABLE `oa_vehicle` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `plate_no` varchar(20) NOT NULL COMMENT '车牌号',
  `vehicle_model` varchar(100) DEFAULT '' COMMENT '车型',
  `seats` int NOT NULL DEFAULT '5' COMMENT '座位数',
  `status` varchar(20) NOT NULL DEFAULT 'IDLE' COMMENT '状态:IDLE空闲/IN_USE使用中/MAINTENANCE维修中/DISABLED停用',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '责任人ID(sys_user)',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_vehicle_plate_no` (`plate_no`),
  KEY `idx_oa_vehicle_status` (`status`),
  KEY `idx_oa_vehicle_owner` (`owner_id`),
  KEY `idx_oa_vehicle_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 车辆台账';

DROP TABLE IF EXISTS `oa_vehicle_application`;

CREATE TABLE `oa_vehicle_application` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `application_no` varchar(64) NOT NULL COMMENT '用车申请单号',
  `title` varchar(200) NOT NULL COMMENT '申请标题',
  `applicant_id` bigint unsigned NOT NULL COMMENT '申请人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `vehicle_id` bigint unsigned NOT NULL COMMENT '车辆ID',
  `reason` varchar(500) NOT NULL COMMENT '用车事由',
  `start_time` datetime NOT NULL COMMENT '出发时间',
  `end_time` datetime NOT NULL COMMENT '预计归还时间',
  `passengers` int NOT NULL DEFAULT '1' COMMENT '随行人数',
  `destination` varchar(200) DEFAULT '' COMMENT '目的地',
  `approval_status` varchar(20) NOT NULL DEFAULT 'NONE' COMMENT '审批状态',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '业务状态:1用车中 2已归还',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_vehicle_application_no` (`application_no`),
  KEY `idx_oa_vehicle_application_approval` (`approval_status`),
  KEY `idx_oa_vehicle_application_applicant` (`applicant_id`),
  KEY `idx_oa_vehicle_application_vehicle` (`vehicle_id`),
  KEY `idx_oa_vehicle_application_dept` (`dept_id`),
  KEY `idx_oa_vehicle_application_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 用车申请单';

DROP TABLE IF EXISTS `oa_work_log`;

CREATE TABLE `oa_work_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `log_no` varchar(64) NOT NULL COMMENT '日志单号',
  `log_type` varchar(16) NOT NULL DEFAULT 'DAILY' COMMENT '类型(DAILY/WEEKLY/MONTHLY)',
  `log_date` date NOT NULL COMMENT '日志日期',
  `content` text COMMENT '今日完成',
  `plan` text COMMENT '明日计划',
  `problems` text COMMENT '遇到问题',
  `creator_id` bigint unsigned NOT NULL COMMENT '填写人ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oa_work_log_no` (`log_no`),
  KEY `idx_oa_work_log_creator` (`creator_id`),
  KEY `idx_oa_work_log_dept` (`dept_id`),
  KEY `idx_oa_work_log_type` (`log_type`),
  KEY `idx_oa_work_log_date` (`log_date`),
  KEY `idx_oa_work_log_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=48 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='OA 工作日志';

DROP TABLE IF EXISTS `open_webhook`;

CREATE TABLE `open_webhook` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '端点名称',
  `url` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '投递目标 URL(仅 http/https)',
  `secret` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'HMAC-SHA256 签名密钥(敏感,创建时缺省服务端生成)',
  `events` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '订阅事件,逗号分隔,空=订阅全部',
  `status` tinyint DEFAULT '1' COMMENT '1启用 0停用',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_by` bigint unsigned DEFAULT NULL COMMENT '创建人',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_open_webhook_status` (`status`),
  KEY `idx_open_webhook_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='开放平台 Webhook 端点配置';

DROP TABLE IF EXISTS `open_webhook_event`;

CREATE TABLE `open_webhook_event` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `webhook_id` bigint unsigned NOT NULL COMMENT '目标 webhook',
  `event_type` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '事件类型',
  `payload` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '事件载荷(JSON快照)',
  `status` tinyint DEFAULT '0' COMMENT '0待投递 1成功 2失败重试中 3死信',
  `retry_count` int DEFAULT '0' COMMENT '已尝试次数',
  `max_retries` int DEFAULT '5' COMMENT '最大尝试次数',
  `next_retry_at` datetime(3) DEFAULT NULL COMMENT '下次投递时间',
  `last_http_status` int DEFAULT NULL COMMENT '最近一次HTTP状态码',
  `last_error` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '最近一次错误',
  `delivered_at` datetime(3) DEFAULT NULL COMMENT '投递成功时间',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_owe_whs` (`webhook_id`,`status`),
  KEY `idx_owe_snr` (`status`,`next_retry_at`),
  KEY `idx_owe_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Webhook投递日志';

DROP TABLE IF EXISTS `opportunity_field`;

CREATE TABLE `opportunity_field` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商机ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_opp_rfv` (`resource_id`,`field_id`,`field_value`),
  KEY `idx_opportunity_field_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机自定义字段值';

DROP TABLE IF EXISTS `opportunity_field_blob`;

CREATE TABLE `opportunity_field_blob` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商机ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值(大文本)',
  PRIMARY KEY (`id`),
  KEY `idx_opportunity_field_blob_resource_id` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机自定义字段大值';

DROP TABLE IF EXISTS `product_field`;

CREATE TABLE `product_field` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '产品ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值',
  PRIMARY KEY (`id`),
  KEY `idx_p_rfv` (`resource_id`,`field_id`,`field_value`),
  KEY `idx_product_field_field_id` (`field_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='产品自定义字段值';

DROP TABLE IF EXISTS `product_field_blob`;

CREATE TABLE `product_field_blob` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `resource_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '产品ID',
  `field_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段定义ID(关联sys_module_field)',
  `field_value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段值(大文本)',
  PRIMARY KEY (`id`),
  KEY `idx_product_field_blob_resource_id` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='产品自定义字段大值';

DROP TABLE IF EXISTS `proj_project`;

CREATE TABLE `proj_project` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `project_no` varchar(64) NOT NULL COMMENT '项目编号',
  `name` varchar(200) NOT NULL COMMENT '项目名称',
  `description` varchar(2000) DEFAULT '' COMMENT '项目描述',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联客户ID',
  `customer_name` varchar(200) DEFAULT '' COMMENT '客户名称',
  `contract_id` bigint unsigned DEFAULT NULL COMMENT '关联合同ID',
  `manager_id` bigint unsigned DEFAULT NULL COMMENT '项目经理ID',
  `member_ids` varchar(500) DEFAULT '' COMMENT '成员ID(逗号分隔)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1规划2进行3暂停4完成5取消',
  `priority` tinyint NOT NULL DEFAULT '2' COMMENT '1低2中3高4紧急',
  `start_date` date DEFAULT NULL COMMENT '开始日期',
  `end_date` date DEFAULT NULL COMMENT '计划完成日期',
  `progress` tinyint NOT NULL DEFAULT '0' COMMENT '进度(0-100)',
  `tags` varchar(200) DEFAULT '' COMMENT '标签',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_proj_no` (`project_no`),
  KEY `idx_proj_customer` (`customer_id`),
  KEY `idx_proj_contract` (`contract_id`),
  KEY `idx_proj_manager` (`manager_id`),
  KEY `idx_proj_status` (`status`),
  KEY `idx_proj_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=7009 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='项目';

DROP TABLE IF EXISTS `proj_task`;

CREATE TABLE `proj_task` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `project_id` bigint unsigned NOT NULL COMMENT '所属项目ID',
  `title` varchar(200) NOT NULL COMMENT '任务标题',
  `description` varchar(2000) DEFAULT '' COMMENT '任务描述',
  `assignee_id` bigint unsigned DEFAULT NULL COMMENT '负责人ID',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1待办2进行3完成4取消',
  `priority` tinyint NOT NULL DEFAULT '2' COMMENT '1低2中3高4紧急',
  `sort_order` int NOT NULL DEFAULT '0' COMMENT '排序',
  `due_date` date DEFAULT NULL COMMENT '截止日期',
  `done_at` datetime DEFAULT NULL COMMENT '完成时间',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `start_date` date DEFAULT NULL COMMENT '开始日期(甘特图)',
  `progress` int NOT NULL DEFAULT '0' COMMENT '进度0-100',
  `is_milestone` tinyint NOT NULL DEFAULT '0' COMMENT '是否里程碑',
  PRIMARY KEY (`id`),
  KEY `idx_task_project` (`project_id`),
  KEY `idx_task_assignee` (`assignee_id`),
  KEY `idx_task_status` (`status`),
  KEY `idx_task_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=7113 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='项目任务';

DROP TABLE IF EXISTS `psi_asset`;

CREATE TABLE `psi_asset` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `asset_no` varchar(64) NOT NULL COMMENT '资产编号',
  `name` varchar(200) NOT NULL COMMENT '资产名称',
  `category` varchar(32) DEFAULT '' COMMENT '类别',
  `spec` varchar(200) DEFAULT '' COMMENT '规格型号',
  `serial_no` varchar(100) DEFAULT '' COMMENT '序列号',
  `warehouse_id` bigint unsigned DEFAULT NULL COMMENT '存放仓库ID',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '使用部门ID',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '使用人ID',
  `purchase_date` date DEFAULT NULL COMMENT '采购日期',
  `purchase_price` varchar(32) DEFAULT '' COMMENT '采购价格',
  `depreciation` varchar(32) NOT NULL DEFAULT '0' COMMENT '已折旧',
  `net_value` varchar(32) DEFAULT '' COMMENT '净值',
  `useful_life` int NOT NULL DEFAULT '0' COMMENT '使用年限(月)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1使用2闲置3维修4报废5丢失',
  `location` varchar(200) DEFAULT '' COMMENT '存放位置',
  `remark` varchar(500) DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_psi_asset_no` (`asset_no`),
  KEY `idx_psi_asset_category` (`category`),
  KEY `idx_psi_asset_dept` (`dept_id`),
  KEY `idx_psi_asset_owner` (`owner_id`),
  KEY `idx_psi_asset_status` (`status`),
  KEY `idx_psi_asset_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=7306 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='PSI 固定资产';

INSERT INTO `psi_asset` (`id`, `asset_no`, `name`, `category`, `spec`, `serial_no`, `warehouse_id`, `dept_id`, `owner_id`, `purchase_date`, `purchase_price`, `depreciation`, `net_value`, `useful_life`, `status`, `location`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 'ZC20260807001', 'MacBook Pro 16', '电脑', 'M3 Max 64GB', 'C02XK1234', NULL, NULL, NULL, '2026-01-15', '28000', '0', '28000', 36, 1, '研发部-工位A', '', '2026-08-07 08:23:35.642', '2026-08-07 08:23:35.642', NULL),
(2, 'ZC20260821001', '1', '设备', '', '', NULL, NULL, NULL, NULL, '', '', '', 0, 2, '', '', '2026-08-21 14:57:14.334', '2026-08-21 15:10:27.817', '2026-08-21 15:14:14.164');

DROP TABLE IF EXISTS `psi_purchase_order`;

CREATE TABLE `psi_purchase_order` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '采购单号',
  `supplier_id` bigint unsigned NOT NULL COMMENT '供应商ID',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '入库仓库ID',
  `order_date` datetime DEFAULT NULL COMMENT '采购日期',
  `expected_date` datetime DEFAULT NULL COMMENT '预计到货日期',
  `total_quantity` decimal(14,3) DEFAULT '0.000' COMMENT '合计数量',
  `total_amount` decimal(14,2) DEFAULT '0.00' COMMENT '合计金额',
  `discount_amount` decimal(14,2) DEFAULT '0.00' COMMENT '优惠金额',
  `status` tinyint DEFAULT '1' COMMENT '1待入库 2已入库 3已关闭',
  `approval_status` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'NONE' COMMENT '审批状态(引擎写回)',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '经办人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_psi_purchase_order_supplier_id` (`supplier_id`),
  KEY `idx_psi_purchase_order_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_purchase_order_status` (`status`),
  KEY `idx_psi_purchase_order_approval_status` (`approval_status`),
  KEY `idx_psi_purchase_order_operator_id` (`operator_id`),
  KEY `idx_psi_purchase_order_created_at` (`created_at`),
  KEY `idx_psi_purchase_order_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=89 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='采购订单';

DROP TABLE IF EXISTS `psi_purchase_order_detail`;

CREATE TABLE `psi_purchase_order_detail` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_id` bigint unsigned NOT NULL COMMENT '采购单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `quantity` decimal(14,3) NOT NULL COMMENT '采购数量',
  `received_quantity` decimal(14,3) DEFAULT '0.000' COMMENT '已入库数量(预留部分收发)',
  `unit_price` decimal(14,2) NOT NULL COMMENT '单价',
  `amount` decimal(14,2) DEFAULT NULL COMMENT '金额',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_order` (`order_id`),
  KEY `idx_psi_purchase_order_detail_product_id` (`product_id`),
  KEY `idx_psi_purchase_order_detail_created_at` (`created_at`),
  KEY `idx_psi_purchase_order_detail_deleted_at` (`deleted_at`),
  KEY `idx_psi_purchase_order_detail_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=92 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='采购订单明细';

DROP TABLE IF EXISTS `psi_purchase_return`;

CREATE TABLE `psi_purchase_return` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `return_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '退货单号',
  `order_id` bigint unsigned DEFAULT NULL COMMENT '关联采购单ID',
  `supplier_id` bigint unsigned NOT NULL COMMENT '供应商ID',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '出库仓库ID',
  `return_date` datetime DEFAULT NULL COMMENT '退货日期',
  `total_amount` decimal(14,2) DEFAULT '0.00' COMMENT '合计金额',
  `status` tinyint DEFAULT '1' COMMENT '1待处理 2已完成',
  `approval_status` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'NONE' COMMENT '审批状态(引擎写回)',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '经办人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_return_no` (`return_no`),
  KEY `idx_psi_purchase_return_order_id` (`order_id`),
  KEY `idx_psi_purchase_return_supplier_id` (`supplier_id`),
  KEY `idx_psi_purchase_return_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_purchase_return_status` (`status`),
  KEY `idx_psi_purchase_return_approval_status` (`approval_status`),
  KEY `idx_psi_purchase_return_operator_id` (`operator_id`),
  KEY `idx_psi_purchase_return_created_at` (`created_at`),
  KEY `idx_psi_purchase_return_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='采购退货(退货给供应商,即从仓库出库)';

DROP TABLE IF EXISTS `psi_purchase_return_detail`;

CREATE TABLE `psi_purchase_return_detail` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `return_id` bigint unsigned NOT NULL COMMENT '退货单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `quantity` decimal(14,3) NOT NULL COMMENT '退货数量',
  `unit_price` decimal(14,2) NOT NULL COMMENT '单价',
  `amount` decimal(14,2) DEFAULT NULL COMMENT '金额',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_return` (`return_id`),
  KEY `idx_psi_purchase_return_detail_product_id` (`product_id`),
  KEY `idx_psi_purchase_return_detail_created_at` (`created_at`),
  KEY `idx_psi_purchase_return_detail_deleted_at` (`deleted_at`),
  KEY `idx_psi_purchase_return_detail_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='采购退货明细';

DROP TABLE IF EXISTS `psi_sales_order`;

CREATE TABLE `psi_sales_order` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '销售单号',
  `customer_id` bigint unsigned NOT NULL COMMENT '客户ID(引用crm_customer.id)',
  `contract_id` bigint unsigned DEFAULT NULL COMMENT '关联合同ID(引用crm_contract.id)',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '出库仓库ID',
  `order_date` datetime DEFAULT NULL COMMENT '销售日期',
  `total_quantity` decimal(14,3) DEFAULT '0.000' COMMENT '合计数量',
  `total_amount` decimal(14,2) DEFAULT '0.00' COMMENT '合计金额',
  `discount_amount` decimal(14,2) DEFAULT '0.00' COMMENT '优惠金额',
  `status` tinyint DEFAULT '1' COMMENT '1待出库 2已出库 3已关闭',
  `approval_status` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'NONE' COMMENT '审批状态(引擎写回)',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '经办人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_psi_sales_order_customer_id` (`customer_id`),
  KEY `idx_psi_sales_order_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_sales_order_status` (`status`),
  KEY `idx_psi_sales_order_approval_status` (`approval_status`),
  KEY `idx_psi_sales_order_operator_id` (`operator_id`),
  KEY `idx_psi_sales_order_created_at` (`created_at`),
  KEY `idx_psi_sales_order_deleted_at` (`deleted_at`),
  KEY `idx_contract_id` (`contract_id`)
) ENGINE=InnoDB AUTO_INCREMENT=105 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='销售订单';

DROP TABLE IF EXISTS `psi_sales_order_detail`;

CREATE TABLE `psi_sales_order_detail` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_id` bigint unsigned NOT NULL COMMENT '销售单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `quantity` decimal(14,3) NOT NULL COMMENT '销售数量',
  `delivered_quantity` decimal(14,3) DEFAULT '0.000' COMMENT '已出库数量(预留部分发货)',
  `unit_price` decimal(14,2) NOT NULL COMMENT '单价',
  `amount` decimal(14,2) DEFAULT NULL COMMENT '金额',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_order` (`order_id`),
  KEY `idx_psi_sales_order_detail_product_id` (`product_id`),
  KEY `idx_psi_sales_order_detail_created_at` (`created_at`),
  KEY `idx_psi_sales_order_detail_deleted_at` (`deleted_at`),
  KEY `idx_psi_sales_order_detail_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=115 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='销售订单明细';

DROP TABLE IF EXISTS `psi_sales_return`;

CREATE TABLE `psi_sales_return` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `return_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '退货单号',
  `order_id` bigint unsigned DEFAULT NULL COMMENT '关联销售单ID',
  `customer_id` bigint unsigned NOT NULL COMMENT '客户ID',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '入库仓库ID',
  `return_date` datetime DEFAULT NULL COMMENT '退货日期',
  `total_amount` decimal(14,2) DEFAULT '0.00' COMMENT '合计金额',
  `status` tinyint DEFAULT '1' COMMENT '1待处理 2已完成',
  `approval_status` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'NONE' COMMENT '审批状态(引擎写回)',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '经办人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_return_no` (`return_no`),
  KEY `idx_psi_sales_return_order_id` (`order_id`),
  KEY `idx_psi_sales_return_customer_id` (`customer_id`),
  KEY `idx_psi_sales_return_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_sales_return_status` (`status`),
  KEY `idx_psi_sales_return_approval_status` (`approval_status`),
  KEY `idx_psi_sales_return_operator_id` (`operator_id`),
  KEY `idx_psi_sales_return_created_at` (`created_at`),
  KEY `idx_psi_sales_return_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='销售退货(客户退回,即入库到仓库)';

DROP TABLE IF EXISTS `psi_sales_return_detail`;

CREATE TABLE `psi_sales_return_detail` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `return_id` bigint unsigned NOT NULL COMMENT '退货单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `quantity` decimal(14,3) NOT NULL COMMENT '退货数量',
  `unit_price` decimal(14,2) NOT NULL COMMENT '单价',
  `amount` decimal(14,2) DEFAULT NULL COMMENT '金额',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_return` (`return_id`),
  KEY `idx_psi_sales_return_detail_product_id` (`product_id`),
  KEY `idx_psi_sales_return_detail_created_at` (`created_at`),
  KEY `idx_psi_sales_return_detail_deleted_at` (`deleted_at`),
  KEY `idx_psi_sales_return_detail_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='销售退货明细';

DROP TABLE IF EXISTS `psi_stock`;

CREATE TABLE `psi_stock` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID(引用crm_product.id)',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '仓库ID',
  `quantity` decimal(14,3) DEFAULT '0.000' COMMENT '在手数量',
  `safety_stock` decimal(14,3) DEFAULT '0.000' COMMENT '安全库存(预警阈值)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_sku_warehouse` (`sku_id`,`warehouse_id`),
  KEY `idx_psi_stock_product_id` (`product_id`),
  KEY `idx_psi_stock_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_stock_created_at` (`created_at`),
  KEY `idx_psi_stock_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=76 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='库存结余(按 商品+仓库 维度)';

DROP TABLE IF EXISTS `psi_stock_in_order`;

CREATE TABLE `psi_stock_in_order` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '入库单号',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '入库仓库ID',
  `biz_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '子类型(INIT/PROFIT/GIFT/OTHER)',
  `order_date` datetime DEFAULT NULL COMMENT '单据日期',
  `total_amount` decimal(14,2) DEFAULT '0.00' COMMENT '合计金额',
  `status` tinyint DEFAULT '1' COMMENT '1待生效 2已生效',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '经办人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_psi_stock_in_order_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_stock_in_order_biz_type` (`biz_type`),
  KEY `idx_psi_stock_in_order_status` (`status`),
  KEY `idx_psi_stock_in_order_operator_id` (`operator_id`),
  KEY `idx_psi_stock_in_order_created_at` (`created_at`),
  KEY `idx_psi_stock_in_order_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='其他入库单(盘盈/赠品/期初/其他)';

DROP TABLE IF EXISTS `psi_stock_in_order_detail`;

CREATE TABLE `psi_stock_in_order_detail` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_id` bigint unsigned NOT NULL COMMENT '入库单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `quantity` decimal(14,3) NOT NULL COMMENT '入库数量',
  `unit_cost` decimal(14,2) DEFAULT NULL COMMENT '单位成本',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_order` (`order_id`),
  KEY `idx_psi_stock_in_order_detail_product_id` (`product_id`),
  KEY `idx_psi_stock_in_order_detail_created_at` (`created_at`),
  KEY `idx_psi_stock_in_order_detail_deleted_at` (`deleted_at`),
  KEY `idx_psi_stock_in_order_detail_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='其他入库明细';

DROP TABLE IF EXISTS `psi_stock_movement`;

CREATE TABLE `psi_stock_movement` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `biz_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '业务类型(PURCHASE_IN/SALES_OUT/...)',
  `biz_order_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '来源单据类型',
  `biz_order_id` bigint unsigned DEFAULT NULL COMMENT '来源单据ID',
  `biz_order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '来源单据编号',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '仓库ID',
  `in_qty` decimal(14,3) DEFAULT '0.000' COMMENT '入库数量',
  `out_qty` decimal(14,3) DEFAULT '0.000' COMMENT '出库数量',
  `balance_after` decimal(14,3) DEFAULT NULL COMMENT '变动后结余',
  `unit_cost` decimal(14,2) DEFAULT NULL COMMENT '单位成本(入库用)',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '操作人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_psi_stock_movement_biz_type` (`biz_type`),
  KEY `idx_psi_stock_movement_biz_order_type` (`biz_order_type`),
  KEY `idx_psi_stock_movement_biz_order_id` (`biz_order_id`),
  KEY `idx_psi_stock_movement_biz_order_no` (`biz_order_no`),
  KEY `idx_psi_stock_movement_product_id` (`product_id`),
  KEY `idx_psi_stock_movement_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_stock_movement_operator_id` (`operator_id`),
  KEY `idx_psi_stock_movement_created_at` (`created_at`),
  KEY `idx_psi_stock_movement_deleted_at` (`deleted_at`),
  KEY `idx_psi_stock_movement_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=161 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='库存出入库流水(append-only,只增不改不删)';

DROP TABLE IF EXISTS `psi_stock_out_order`;

CREATE TABLE `psi_stock_out_order` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '出库单号',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '出库仓库ID',
  `biz_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '子类型(LOSS/SCRAP/USE/OTHER)',
  `order_date` datetime DEFAULT NULL COMMENT '单据日期',
  `status` tinyint DEFAULT '1' COMMENT '1待生效 2已生效',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '经办人ID',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_psi_stock_out_order_warehouse_id` (`warehouse_id`),
  KEY `idx_psi_stock_out_order_biz_type` (`biz_type`),
  KEY `idx_psi_stock_out_order_status` (`status`),
  KEY `idx_psi_stock_out_order_operator_id` (`operator_id`),
  KEY `idx_psi_stock_out_order_created_at` (`created_at`),
  KEY `idx_psi_stock_out_order_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='其他出库单(盘亏/报损/领用/其他)';

DROP TABLE IF EXISTS `psi_stock_out_order_detail`;

CREATE TABLE `psi_stock_out_order_detail` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_id` bigint unsigned NOT NULL COMMENT '出库单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `quantity` decimal(14,3) NOT NULL COMMENT '出库数量',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_order` (`order_id`),
  KEY `idx_psi_stock_out_order_detail_product_id` (`product_id`),
  KEY `idx_psi_stock_out_order_detail_created_at` (`created_at`),
  KEY `idx_psi_stock_out_order_detail_deleted_at` (`deleted_at`),
  KEY `idx_psi_stock_out_order_detail_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='其他出库明细';

DROP TABLE IF EXISTS `psi_stock_transfer`;

CREATE TABLE `psi_stock_transfer` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `transfer_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '调拨单号(DB+日期+纳秒尾)',
  `from_warehouse_id` bigint unsigned NOT NULL COMMENT '调出仓库ID',
  `to_warehouse_id` bigint unsigned NOT NULL COMMENT '调入仓库ID',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1在途 2完成 3已作废',
  `transfer_date` datetime DEFAULT NULL COMMENT '调拨日期',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '经办人ID',
  `execute_time` datetime DEFAULT NULL COMMENT '执行时间',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '调拨说明',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`transfer_no`),
  KEY `idx_from_warehouse` (`from_warehouse_id`),
  KEY `idx_to_warehouse` (`to_warehouse_id`),
  KEY `idx_status` (`status`),
  KEY `idx_operator` (`operator_id`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='库存调拨单';

DROP TABLE IF EXISTS `psi_stock_transfer_item`;

CREATE TABLE `psi_stock_transfer_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `transfer_id` bigint unsigned NOT NULL COMMENT '调拨单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID(0=历史数据未指定)',
  `quantity` decimal(14,3) NOT NULL COMMENT '调拨数量',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_transfer` (`transfer_id`),
  KEY `idx_product` (`product_id`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='库存调拨明细';

DROP TABLE IF EXISTS `psi_stocktake`;

CREATE TABLE `psi_stocktake` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `stocktake_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '盘点单号(PD+日期+纳秒尾)',
  `warehouse_id` bigint unsigned NOT NULL COMMENT '盘点仓库ID',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1盘点中 2已确认 3已作废',
  `take_date` datetime DEFAULT NULL COMMENT '盘点日期',
  `operator_id` bigint unsigned DEFAULT NULL COMMENT '发起人ID',
  `confirm_time` datetime DEFAULT NULL COMMENT '确认时间',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '盘点说明',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`stocktake_no`),
  KEY `idx_warehouse` (`warehouse_id`),
  KEY `idx_status` (`status`),
  KEY `idx_operator` (`operator_id`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='库存盘点单';

DROP TABLE IF EXISTS `psi_stocktake_item`;

CREATE TABLE `psi_stocktake_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `stocktake_id` bigint unsigned NOT NULL COMMENT '盘点单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID(0=历史数据未指定)',
  `expected_qty` decimal(14,3) NOT NULL COMMENT '账面数量(发起时快照)',
  `actual_qty` decimal(14,3) DEFAULT NULL COMMENT '实盘数量(未盘为NULL)',
  `diff_qty` decimal(14,3) NOT NULL DEFAULT '0.000' COMMENT '差异数量(确认时计算 actual-expected)',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_stocktake` (`stocktake_id`),
  KEY `idx_product` (`product_id`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='库存盘点明细';

DROP TABLE IF EXISTS `psi_supplier`;

CREATE TABLE `psi_supplier` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '供应商名称',
  `supplier_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '供应商编号',
  `contact_person` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '联系人',
  `phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '电话',
  `email` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '邮箱',
  `address` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '地址',
  `bank_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '开户银行',
  `bank_account` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '银行账号',
  `status` tinyint DEFAULT '1' COMMENT '1启用 2停用',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_psi_supplier_name` (`name`),
  KEY `idx_psi_supplier_status` (`status`),
  KEY `idx_psi_supplier_created_at` (`created_at`),
  KEY `idx_psi_supplier_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=83 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='供应商档案(采购卖方)';

DROP TABLE IF EXISTS `psi_warehouse`;

CREATE TABLE `psi_warehouse` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '仓库编码',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '仓库名称',
  `address` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '仓库地址',
  `manager_id` bigint unsigned DEFAULT NULL COMMENT '负责人ID',
  `phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '联系电话',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  `status` tinyint DEFAULT '1' COMMENT '1启用 2停用',
  `is_default` tinyint DEFAULT '0' COMMENT '0否 1默认仓库',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`),
  KEY `idx_psi_warehouse_name` (`name`),
  KEY `idx_psi_warehouse_status` (`status`),
  KEY `idx_psi_warehouse_created_at` (`created_at`),
  KEY `idx_psi_warehouse_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='仓库';

INSERT INTO `psi_warehouse` (`id`, `code`, `name`, `address`, `manager_id`, `phone`, `sort`, `status`, `is_default`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 'PSI_DEFAULT_WH', '默认仓库', '', NULL, '', 1, 1, 1, '系统初始化默认仓库', '2026-08-04 08:58:59.480', '2026-08-04 08:58:59.480', NULL),
(2, 'WH01', '主仓', '', NULL, '', 0, 0, 0, '', '2026-08-04 09:32:39.864', '2026-08-20 22:21:55.896', NULL),
(3, '1', '11', '', NULL, '', 1, 0, 0, '', '2026-08-20 22:23:27.182', '2026-08-20 22:25:33.284', '2026-08-20 22:25:40.225'),
(4, '1100九寨沟酒店双人床', '九寨沟酒店双人床', '', NULL, '', 0, 1, 0, '', '2026-10-11 16:57:32.365', '2026-11-06 10:26:41', NULL),
(5, 'MC001', '安徽康达明顺', '', 3, '', 0, 1, 0, '', '2026-10-12 14:38:07.816', '2026-10-12 14:38:14.945', NULL);

DROP TABLE IF EXISTS `stage_config`;

CREATE TABLE `stage_config` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `biz_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '业务类型(OPPORTUNITY/CONTRACT)',
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '配置名称',
  `stages_json` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '阶段数组JSON',
  `enabled` tinyint DEFAULT '1' COMMENT '是否启用',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_stage_config_biz_type` (`biz_type`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='阶段配置';

INSERT INTO `stage_config` (`id`, `biz_type`, `name`, `stages_json`, `enabled`) VALUES
(1, 'OPPORTUNITY', '商机销售漏斗', '[{"key":"PROSPECTING","label":"初步接触","color":"#909399","sort":0,"probability":10},{"key":"ANALYSIS","label":"需求分析","color":"#409EFF","sort":1,"probability":25},{"key":"PROPOSAL","label":"方案报价","color":"#409EFF","sort":2,"probability":50},{"key":"NEGOTIATION","label":"谈判","color":"#E6A23C","sort":3,"probability":70},{"key":"WON","label":"已成交","color":"#67C23A","sort":4,"probability":100},{"key":"LOST","label":"已丢失","color":"#F56C6C","sort":5,"probability":0}]', 1),
(2, 'CONTRACT', '合同阶段', '[{"key":"DRAFT","label":"草稿","color":"#909399","sort":0,"probability":0},{"key":"APPROVAL","label":"审批中","color":"#E6A23C","sort":1,"probability":30},{"key":"SIGNED","label":"已签订","color":"#409EFF","sort":2,"probability":60},{"key":"EXECUTING","label":"执行中","color":"#409EFF","sort":3,"probability":80},{"key":"COMPLETED","label":"已完成","color":"#67C23A","sort":4,"probability":100},{"key":"TERMINATED","label":"已终止","color":"#F56C6C","sort":5,"probability":0}]', 1);

DROP TABLE IF EXISTS `stage_record`;

CREATE TABLE `stage_record` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `biz_type` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '业务类型',
  `resource_id` bigint unsigned NOT NULL COMMENT '资源ID(商机/合同ID)',
  `from_stage` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '原阶段(首次进入为空)',
  `to_stage` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '新阶段',
  `operator_id` bigint unsigned NOT NULL COMMENT '操作人',
  `reason` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '原因',
  `lost_reason` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '结构化输单原因',
  `created_at` datetime(3) DEFAULT NULL COMMENT '进入新阶段时间',
  PRIMARY KEY (`id`),
  KEY `idx_stage_record_resource_id` (`resource_id`),
  KEY `idx_stage_record_biz_resource_id` (`biz_type`,`resource_id`,`id`)
) ENGINE=InnoDB AUTO_INCREMENT=41 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='阶段变更记录(追加写,不软删除)';

DROP TABLE IF EXISTS `sys_api`;

CREATE TABLE `sys_api` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `path` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '接口路径',
  `method` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'HTTP方法',
  `group` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '接口分组/模块',
  `description` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '描述',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_api_created_at` (`created_at`),
  KEY `idx_sys_api_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=931 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='接口注册表';

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '/system/users', 'GET', '用户管理', '用户列表', '2026-08-03 11:08:16.465', '2026-08-03 11:08:16.465', NULL),
(2, '/system/users', 'POST', '用户管理', '创建用户', '2026-08-03 11:08:16.548', '2026-08-03 11:08:16.548', NULL),
(3, '/system/users/:id', 'GET', '用户管理', '用户详情', '2026-08-03 11:08:16.629', '2026-08-03 11:08:16.629', NULL),
(4, '/system/users/:id', 'PUT', '用户管理', '更新用户', '2026-08-03 11:08:16.709', '2026-08-03 11:08:16.709', NULL),
(5, '/system/users/:id', 'DELETE', '用户管理', '删除用户', '2026-08-03 11:08:16.803', '2026-08-03 11:08:16.803', NULL),
(6, '/system/roles', 'GET', '角色管理', '角色列表', '2026-08-03 11:08:16.886', '2026-08-03 11:08:16.886', NULL),
(7, '/system/roles', 'POST', '角色管理', '创建角色', '2026-08-03 11:08:16.967', '2026-08-03 11:08:16.967', NULL),
(8, '/system/roles/:id', 'GET', '角色管理', '角色详情', '2026-08-03 11:08:17.047', '2026-08-03 11:08:17.047', NULL),
(9, '/system/roles/:id', 'PUT', '角色管理', '更新角色', '2026-08-03 11:08:17.128', '2026-08-03 11:08:17.128', NULL),
(10, '/system/roles/:id', 'DELETE', '角色管理', '删除角色', '2026-08-03 11:08:17.209', '2026-08-03 11:08:17.209', NULL),
(11, '/system/roles/:id/menus', 'PUT', '角色管理', '分配菜单', '2026-08-03 11:08:17.290', '2026-08-03 11:08:17.290', NULL),
(13, '/system/menus/:id', 'GET', '菜单管理', '菜单详情', '2026-08-03 11:08:17.450', '2026-08-03 11:08:17.450', NULL),
(14, '/system/menus/:id', 'PUT', '菜单管理', '更新菜单', '2026-08-03 11:08:17.531', '2026-08-03 11:08:17.531', NULL),
(15, '/system/menus/:id', 'DELETE', '菜单管理', '删除菜单', '2026-08-03 11:08:17.612', '2026-08-03 11:08:17.612', NULL),
(16, '/system/apis', 'GET', 'API管理', 'API列表', '2026-08-03 11:08:17.692', '2026-08-03 11:08:17.692', NULL),
(17, '/system/apis', 'POST', 'API管理', '创建API', '2026-08-03 11:08:17.773', '2026-08-03 11:08:17.773', NULL),
(18, '/system/apis/:id', 'PUT', 'API管理', '更新API', '2026-08-03 11:08:17.854', '2026-08-03 11:08:17.854', NULL),
(19, '/system/apis/:id', 'DELETE', 'API管理', '删除API', '2026-08-03 11:08:17.937', '2026-08-03 11:08:17.937', NULL),
(20, '/system/dicts', 'GET', '字典管理', '字典列表', '2026-08-03 11:08:18.017', '2026-08-03 11:08:18.017', NULL),
(21, '/system/dicts', 'POST', '字典管理', '创建字典', '2026-08-03 11:08:18.098', '2026-08-03 11:08:18.098', NULL),
(22, '/system/dicts/:id', 'PUT', '字典管理', '更新字典', '2026-08-03 11:08:18.179', '2026-08-03 11:08:18.179', NULL),
(23, '/system/dicts/:id', 'DELETE', '字典管理', '删除字典', '2026-08-03 11:08:18.260', '2026-08-03 11:08:18.260', NULL),
(24, '/system/configs', 'GET', '系统配置', '配置列表', '2026-08-03 11:08:18.342', '2026-08-03 11:08:18.342', NULL),
(25, '/system/configs', 'POST', '系统配置', '新增配置', '2026-08-03 11:08:18.424', '2026-08-03 11:08:18.424', NULL),
(26, '/system/configs', 'PUT', '系统配置', '批量保存配置', '2026-08-03 11:08:18.505', '2026-08-03 11:08:18.505', NULL),
(27, '/system/configs/:id', 'DELETE', '系统配置', '删除配置', '2026-08-03 11:08:18.586', '2026-08-03 11:08:18.586', NULL),
(28, '/system/configs/refresh', 'POST', '系统配置', '刷新配置缓存', '2026-08-03 11:08:18.670', '2026-08-03 11:08:18.670', NULL),
(29, '/system/operation-logs', 'GET', '操作日志', '日志列表', '2026-08-03 11:08:18.755', '2026-08-03 11:08:18.755', NULL),
(30, '/system/operation-logs/:id', 'GET', '操作日志', '日志详情', '2026-08-03 11:08:18.838', '2026-08-03 11:08:18.838', NULL),
(31, '/system/operation-logs/:id', 'DELETE', '操作日志', '删除日志', '2026-08-03 11:08:18.917', '2026-08-03 11:08:18.917', NULL),
(32, '/system/operation-logs', 'DELETE', '操作日志', '清空日志', '2026-08-03 11:08:18.999', '2026-08-03 11:08:18.999', NULL),
(33, '/cms/articles', 'GET', '文章管理', '文章列表', '2026-08-03 13:36:31.765', '2026-08-03 13:36:31.765', NULL),
(34, '/cms/articles', 'POST', '文章管理', '创建文章', '2026-08-03 13:36:32.189', '2026-08-03 13:36:32.189', NULL),
(35, '/cms/articles/:id', 'GET', '文章管理', '文章详情', '2026-08-03 13:36:32.617', '2026-08-03 13:36:32.617', NULL),
(36, '/cms/articles/:id', 'PUT', '文章管理', '更新文章', '2026-08-03 13:36:33.042', '2026-08-03 13:36:33.042', NULL),
(37, '/cms/articles/:id', 'DELETE', '文章管理', '删除文章', '2026-08-03 13:36:33.469', '2026-08-03 13:36:33.469', NULL),
(38, '/cms/categories', 'GET', '文章分类', '分类列表', '2026-08-03 13:36:33.894', '2026-08-03 13:36:33.894', NULL),
(39, '/cms/categories', 'POST', '文章分类', '创建分类', '2026-08-03 13:36:34.388', '2026-08-03 13:36:34.388', NULL),
(40, '/cms/categories/all', 'GET', '文章分类', '分类树', '2026-08-03 13:36:34.813', '2026-08-03 13:36:34.813', NULL),
(41, '/cms/categories/:id', 'GET', '文章分类', '分类详情', '2026-08-03 13:36:35.246', '2026-08-03 13:36:35.246', NULL),
(42, '/cms/categories/:id', 'PUT', '文章分类', '更新分类', '2026-08-03 13:36:35.671', '2026-08-03 13:36:35.671', NULL),
(43, '/cms/categories/:id', 'DELETE', '文章分类', '删除分类', '2026-08-03 13:36:36.096', '2026-08-03 13:36:36.096', NULL),
(44, '/cms/pages', 'GET', '单页管理', '单页列表', '2026-08-03 13:36:36.526', '2026-08-03 13:36:36.526', NULL),
(45, '/cms/pages', 'POST', '单页管理', '创建单页', '2026-08-03 13:36:36.990', '2026-08-03 13:36:36.990', NULL),
(46, '/cms/pages/:id', 'GET', '单页管理', '单页详情', '2026-08-03 13:36:37.415', '2026-08-03 13:36:37.415', NULL),
(47, '/cms/pages/:id', 'PUT', '单页管理', '更新单页', '2026-08-03 13:36:37.848', '2026-08-03 13:36:37.848', NULL),
(48, '/cms/pages/:id', 'DELETE', '单页管理', '删除单页', '2026-08-03 13:36:38.274', '2026-08-03 13:36:38.274', NULL),
(49, '/cms/tags', 'GET', '文章标签', '标签列表', '2026-08-03 13:36:38.702', '2026-08-03 13:36:38.702', NULL),
(50, '/cms/tags', 'POST', '文章标签', '创建标签', '2026-08-03 13:36:39.129', '2026-08-03 13:36:39.129', NULL),
(51, '/cms/tags/all', 'GET', '文章标签', '全部标签', '2026-08-03 13:36:39.669', '2026-08-03 13:36:39.669', NULL),
(52, '/cms/tags/:id', 'GET', '文章标签', '标签详情', '2026-08-03 13:36:40.104', '2026-08-03 13:36:40.104', NULL),
(53, '/cms/tags/:id', 'PUT', '文章标签', '更新标签', '2026-08-03 13:36:40.530', '2026-08-03 13:36:40.530', NULL),
(54, '/cms/tags/:id', 'DELETE', '文章标签', '删除标签', '2026-08-03 13:36:40.961', '2026-08-03 13:36:40.961', NULL),
(55, '/crm/contacts/:id', 'GET', '联系人', '联系人详情', '2026-08-03 13:36:41.385', '2026-08-03 13:36:41.385', NULL),
(56, '/crm/contacts/:id', 'PUT', '联系人', '更新联系人', '2026-08-03 13:36:41.812', '2026-08-03 13:36:41.812', NULL),
(57, '/crm/contacts/:id', 'DELETE', '联系人', '删除联系人', '2026-08-03 13:36:42.237', '2026-08-03 13:36:42.237', NULL),
(58, '/crm/contracts', 'GET', '合同管理', '合同列表', '2026-08-03 13:36:42.665', '2026-08-03 13:36:42.665', NULL),
(59, '/crm/contracts', 'POST', '合同管理', '创建合同', '2026-08-03 13:36:43.092', '2026-08-03 13:36:43.092', NULL),
(60, '/crm/contracts/:contractId/payment-plans', 'GET', '回款管理', '按合同列回款计划', '2026-08-03 13:36:43.522', '2026-08-03 13:36:43.522', NULL),
(61, '/crm/contracts/:contractId/payment-plans', 'POST', '回款管理', '创建回款计划', '2026-08-03 13:36:43.946', '2026-08-03 13:36:43.946', NULL),
(62, '/crm/contracts/:contractId/payment-records', 'GET', '回款管理', '按合同列回款记录', '2026-08-03 13:36:44.374', '2026-08-03 13:36:44.374', NULL),
(63, '/crm/contracts/:contractId/payment-records', 'POST', '回款管理', '创建回款记录', '2026-08-03 13:36:44.890', '2026-08-03 13:36:44.890', NULL),
(64, '/crm/contracts/:id', 'GET', '合同管理', '合同详情', '2026-08-03 13:36:45.315', '2026-08-03 13:36:45.315', NULL),
(65, '/crm/contracts/:id', 'PUT', '合同管理', '更新合同', '2026-08-03 13:36:45.741', '2026-08-03 13:36:45.741', NULL),
(66, '/crm/contracts/:id', 'DELETE', '合同管理', '删除合同', '2026-08-03 13:36:46.165', '2026-08-03 13:36:46.165', NULL),
(67, '/crm/contracts/:id/payment-summary', 'GET', '回款管理', '合同回款汇总', '2026-08-03 13:36:46.600', '2026-08-03 13:36:46.600', NULL),
(68, '/crm/custom-fields', 'GET', '自定义字段', '列出自定义字段', '2026-08-03 13:36:47.041', '2026-08-03 13:36:47.041', NULL),
(69, '/crm/custom-fields', 'POST', '自定义字段', '新增自定义字段', '2026-08-03 13:36:47.463', '2026-08-03 13:36:47.463', NULL),
(70, '/crm/custom-fields/:id', 'PUT', '自定义字段', '更新自定义字段', '2026-08-03 13:36:47.930', '2026-08-03 13:36:47.930', NULL),
(71, '/crm/custom-fields/:id', 'DELETE', '自定义字段', '删除自定义字段', '2026-08-03 13:36:48.362', '2026-08-03 13:36:48.362', NULL),
(72, '/crm/customer-pools', 'POST', '公海池', '创建公海池', '2026-08-03 13:36:48.794', '2026-08-03 13:36:48.794', NULL),
(74, '/crm/customer-pools/enabled', 'GET', '公海池', '列出启用的公海池', '2026-08-03 13:36:49.653', '2026-08-03 13:36:49.653', NULL),
(75, '/crm/customer-pools/:id', 'GET', '公海池', '公海池详情', '2026-08-03 13:36:50.164', '2026-08-03 13:36:50.164', NULL),
(76, '/crm/customer-pools/:id', 'PUT', '公海池', '更新公海池', '2026-08-03 13:36:50.592', '2026-08-03 13:36:50.592', NULL),
(77, '/crm/customer-pools/:id', 'DELETE', '公海池', '删除公海池', '2026-08-03 13:36:51.018', '2026-08-03 13:36:51.018', NULL),
(78, '/crm/customer-pools/:id/pick-rule', 'PUT', '公海池', '设置领取规则', '2026-08-03 13:36:51.444', '2026-08-03 13:36:51.444', NULL),
(79, '/crm/customer-pools/:id/recycle', 'POST', '公海池', '手动触发回收', '2026-08-03 13:36:51.876', '2026-08-03 13:36:51.876', NULL),
(80, '/crm/customer-pools/:id/recycle-rule', 'PUT', '公海池', '设置回收规则', '2026-08-03 13:36:52.302', '2026-08-03 13:36:52.302', NULL),
(81, '/crm/customers', 'GET', '客户管理', '客户列表', '2026-08-03 13:36:52.725', '2026-08-03 13:36:52.725', NULL),
(82, '/crm/customers', 'POST', '客户管理', '创建客户', '2026-08-03 13:36:53.156', '2026-08-03 13:36:53.156', NULL),
(83, '/crm/customers/:customerId/contacts', 'GET', '联系人', '按客户列联系人', '2026-08-03 13:36:53.670', '2026-08-03 13:36:53.670', NULL),
(84, '/crm/customers/:customerId/contacts', 'POST', '联系人', '创建联系人', '2026-08-03 13:36:54.094', '2026-08-03 13:36:54.094', NULL),
(85, '/crm/customers/:id', 'GET', '客户管理', '客户详情', '2026-08-03 13:36:54.517', '2026-08-03 13:36:54.517', NULL),
(86, '/crm/customers/:id', 'PUT', '客户管理', '更新客户', '2026-08-03 13:36:54.942', '2026-08-03 13:36:54.942', NULL),
(87, '/crm/customers/:id', 'DELETE', '客户管理', '删除客户', '2026-08-03 13:36:55.478', '2026-08-03 13:36:55.478', NULL),
(88, '/crm/customers/:id/owner-history', 'GET', '客户管理', '客户归属变更历史', '2026-08-03 13:36:55.905', '2026-08-03 13:36:55.905', NULL),
(89, '/crm/customers/:id/pick', 'POST', '客户管理', '从公海领取客户', '2026-08-03 13:36:56.331', '2026-08-03 13:36:56.331', NULL),
(90, '/crm/customers/:id/release', 'POST', '客户管理', '释放客户到公海', '2026-08-03 13:36:56.758', '2026-08-03 13:36:56.758', NULL),
(91, '/crm/customers/:id/transfer', 'POST', '客户管理', '转移客户给其他用户', '2026-08-03 13:36:57.185', '2026-08-03 13:36:57.185', NULL),
(92, '/crm/follow-plans', 'POST', '跟进管理', '创建跟进计划', '2026-08-03 13:36:57.611', '2026-08-03 13:36:57.611', NULL),
(93, '/crm/follow-plans/my-todos', 'GET', '跟进管理', '我的待办跟进计划', '2026-08-03 13:36:58.037', '2026-08-03 13:36:58.037', NULL),
(94, '/crm/follow-plans/:id', 'GET', '跟进管理', '跟进计划详情', '2026-08-03 13:36:58.467', '2026-08-03 13:36:58.467', NULL),
(95, '/crm/follow-plans/:id', 'PUT', '跟进管理', '更新跟进计划', '2026-08-03 13:36:58.895', '2026-08-03 13:36:58.895', NULL),
(96, '/crm/follow-plans/:id', 'DELETE', '跟进管理', '删除跟进计划', '2026-08-03 13:36:59.320', '2026-08-03 13:36:59.320', NULL),
(97, '/crm/follow-plans/:id/convert', 'POST', '跟进管理', '将跟进计划转为记录', '2026-08-03 13:36:59.748', '2026-08-03 13:36:59.748', NULL),
(98, '/crm/follow-plans/:id/skip', 'POST', '跟进管理', '跳过跟进计划', '2026-08-03 13:37:00.186', '2026-08-03 13:37:00.186', NULL),
(99, '/crm/follow-records', 'POST', '跟进管理', '创建跟进记录', '2026-08-03 13:37:00.729', '2026-08-03 13:37:00.729', NULL),
(100, '/crm/follow-records/timeline', 'GET', '跟进管理', '按资源查跟进记录时间线', '2026-08-03 13:37:01.155', '2026-08-03 13:37:01.155', NULL);

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(101, '/crm/follow-records/:id', 'GET', '跟进管理', '跟进记录详情', '2026-08-03 13:37:01.583', '2026-08-03 13:37:01.583', NULL),
(102, '/crm/follow-records/:id', 'PUT', '跟进管理', '更新跟进记录', '2026-08-03 13:37:02.013', '2026-08-03 13:37:02.013', NULL),
(103, '/crm/follow-records/:id', 'DELETE', '跟进管理', '删除跟进记录', '2026-08-03 13:37:02.438', '2026-08-03 13:37:02.438', NULL),
(104, '/crm/opportunities', 'GET', '商机管理', '商机列表', '2026-08-03 13:37:02.922', '2026-08-03 13:37:02.922', NULL),
(105, '/crm/opportunities', 'POST', '商机管理', '创建商机', '2026-08-03 13:37:03.350', '2026-08-03 13:37:03.350', NULL),
(106, '/crm/opportunities/board', 'GET', '商机管理', '商机看板(按阶段分组)', '2026-08-03 13:37:03.817', '2026-08-03 13:37:03.817', NULL),
(107, '/crm/opportunities/:id', 'GET', '商机管理', '商机详情', '2026-08-03 13:37:04.244', '2026-08-03 13:37:04.244', NULL),
(108, '/crm/opportunities/:id', 'PUT', '商机管理', '更新商机', '2026-08-03 13:37:04.669', '2026-08-03 13:37:04.669', NULL),
(109, '/crm/opportunities/:id', 'DELETE', '商机管理', '删除商机', '2026-08-03 13:37:05.116', '2026-08-03 13:37:05.116', NULL),
(110, '/crm/opportunities/:id/stage', 'PUT', '商机管理', '商机阶段流转', '2026-08-03 13:37:05.651', '2026-08-03 13:37:05.651', NULL),
(111, '/crm/opportunities/:id/stage-history', 'GET', '商机管理', '商机阶段变更历史', '2026-08-03 13:37:06.076', '2026-08-03 13:37:06.076', NULL),
(112, '/crm/payment-plans/:id', 'GET', '回款管理', '回款计划详情', '2026-08-03 13:37:06.500', '2026-08-03 13:37:06.500', NULL),
(113, '/crm/payment-plans/:id', 'PUT', '回款管理', '更新回款计划', '2026-08-03 13:37:06.927', '2026-08-03 13:37:06.927', NULL),
(114, '/crm/payment-plans/:id', 'DELETE', '回款管理', '删除回款计划', '2026-08-03 13:37:07.357', '2026-08-03 13:37:07.357', NULL),
(115, '/crm/payment-records/:id', 'GET', '回款管理', '回款记录详情', '2026-08-03 13:37:07.792', '2026-08-03 13:37:07.792', NULL),
(116, '/crm/payment-records/:id', 'PUT', '回款管理', '更新回款记录', '2026-08-03 13:37:08.227', '2026-08-03 13:37:08.227', NULL),
(117, '/crm/payment-records/:id', 'DELETE', '回款管理', '删除回款记录', '2026-08-03 13:37:08.657', '2026-08-03 13:37:08.657', NULL),
(120, '/crm/products', 'GET', '商品管理', '商品列表', '2026-08-03 13:37:10.096', '2026-08-03 13:37:10.096', NULL),
(121, '/crm/products', 'POST', '商品管理', '创建商品', '2026-08-03 13:37:11.171', '2026-08-03 13:37:11.171', NULL),
(122, '/crm/products/:id', 'GET', '商品管理', '商品详情', '2026-08-03 13:37:11.603', '2026-08-03 13:37:11.603', NULL),
(123, '/crm/products/:id', 'PUT', '商品管理', '更新商品', '2026-08-03 13:37:12.094', '2026-08-03 13:37:12.094', NULL),
(124, '/crm/products/:id', 'DELETE', '商品管理', '删除商品', '2026-08-03 13:37:12.535', '2026-08-03 13:37:12.535', NULL),
(127, '/crm/stage-configs/:bizType', 'GET', '阶段配置', '取阶段配置', '2026-08-03 13:37:13.873', '2026-08-03 13:37:13.873', NULL),
(128, '/crm/stage-configs/:bizType', 'PUT', '阶段配置', '更新阶段定义', '2026-08-03 13:37:14.329', '2026-08-03 13:37:14.329', NULL),
(129, '/crm/customer-pools', 'GET', '公海池', '公海池列表(启用)', '2026-08-03 13:42:31.168', '2026-08-03 13:42:31.168', NULL),
(130, '/approval/actions/approve', 'POST', '审批操作', '审批通过', '2026-08-03 17:27:53.104', '2026-08-03 17:27:53.104', NULL),
(132, '/approval/actions/push', 'POST', '审批操作', '提交审批', '2026-08-03 17:30:08.970', '2026-08-03 17:30:08.970', NULL),
(133, '/approval/actions/reject', 'POST', '审批操作', '审批驳回', '2026-08-03 17:30:09.429', '2026-08-03 17:30:09.429', NULL),
(134, '/approval/flows', 'GET', '审批流程', '审批流程列表', '2026-08-03 17:30:09.885', '2026-08-03 17:30:09.885', NULL),
(135, '/approval/flows', 'POST', '审批流程', '创建审批流程', '2026-08-03 17:30:10.342', '2026-08-03 17:30:10.342', NULL),
(136, '/approval/flows/:id', 'GET', '审批流程', '审批流程详情', '2026-08-03 17:30:10.801', '2026-08-03 17:30:10.801', NULL),
(137, '/approval/flows/:id/design', 'PUT', '审批流程', '保存流程设计', '2026-08-03 17:30:11.257', '2026-08-03 17:30:11.257', NULL),
(138, '/approval/flows/:id/enable', 'PUT', '审批流程', '启用/禁用流程', '2026-08-03 17:30:11.725', '2026-08-03 17:30:11.725', NULL),
(139, '/approval/initiated', 'GET', '审批发起', '我发起的审批', '2026-08-03 17:30:12.185', '2026-08-03 17:30:12.185', NULL),
(140, '/approval/instances/:id', 'GET', '审批实例', '审批实例详情', '2026-08-03 17:30:12.643', '2026-08-03 17:30:12.643', NULL),
(141, '/approval/instances/:id/revoke', 'PUT', '审批实例', '撤回审批', '2026-08-03 17:30:13.210', '2026-08-03 17:30:13.210', NULL),
(142, '/approval/processed', 'GET', '审批已办', '我的已办', '2026-08-03 17:30:13.666', '2026-08-03 17:30:13.666', NULL),
(143, '/approval/todos', 'GET', '审批待办', '我的待办', '2026-08-03 17:30:14.129', '2026-08-03 17:30:14.129', NULL),
(144, '/enterprise/job-logs', 'GET', '任务日志', '任务执行日志', '2026-08-03 17:30:14.587', '2026-08-03 17:30:14.587', NULL),
(145, '/enterprise/jobs', 'GET', '定时任务', '定时任务列表', '2026-08-03 17:30:15.045', '2026-08-03 17:30:15.045', NULL),
(146, '/enterprise/jobs', 'POST', '定时任务', '创建定时任务', '2026-08-03 17:30:15.502', '2026-08-03 17:30:15.502', NULL),
(147, '/enterprise/jobs/:id', 'GET', '定时任务', '任务详情', '2026-08-03 17:30:15.960', '2026-08-03 17:30:15.960', NULL),
(148, '/enterprise/jobs/:id', 'PUT', '定时任务', '更新定时任务', '2026-08-03 17:30:16.417', '2026-08-03 17:30:16.417', NULL),
(149, '/enterprise/jobs/:id', 'DELETE', '定时任务', '删除定时任务', '2026-08-03 17:30:16.874', '2026-08-03 17:30:16.874', NULL),
(150, '/enterprise/jobs/:id/run', 'POST', '定时任务', '手动触发任务', '2026-08-03 17:30:17.333', '2026-08-03 17:30:17.333', NULL),
(151, '/oa/messages', 'POST', '站内消息', '发送消息', '2026-08-03 17:30:17.790', '2026-08-03 17:30:17.790', NULL),
(152, '/oa/messages/inbox', 'GET', '站内消息', '收件箱', '2026-08-03 17:30:18.365', '2026-08-03 17:30:18.365', NULL),
(153, '/oa/messages/outbox', 'GET', '站内消息', '发件箱', '2026-08-03 17:30:18.822', '2026-08-03 17:30:18.822', NULL),
(154, '/oa/messages/read-all', 'PUT', '站内消息', '全部已读', '2026-08-03 17:30:19.280', '2026-08-03 17:30:19.280', NULL),
(155, '/oa/messages/read-batch', 'PUT', '站内消息', '批量已读', '2026-08-03 17:30:19.738', '2026-08-03 17:30:19.738', NULL),
(156, '/oa/messages/unread-count', 'GET', '站内消息', '未读消息数', '2026-08-03 17:30:20.195', '2026-08-03 17:30:20.195', NULL),
(157, '/oa/messages/:id', 'GET', '站内消息', '消息详情', '2026-08-03 17:30:20.659', '2026-08-03 17:30:20.659', NULL),
(158, '/oa/messages/:id', 'DELETE', '站内消息', '删除消息', '2026-08-03 17:30:21.119', '2026-08-03 17:30:21.119', NULL),
(159, '/oa/messages/:id/read', 'PUT', '站内消息', '标记消息已读', '2026-08-03 17:30:21.577', '2026-08-03 17:30:21.577', NULL),
(160, '/oa/notices', 'GET', '公告管理', '公告列表', '2026-08-03 17:30:22.037', '2026-08-03 17:30:22.037', NULL),
(161, '/oa/notices', 'POST', '公告管理', '创建公告', '2026-08-03 17:30:22.497', '2026-08-03 17:30:22.497', NULL),
(162, '/oa/notices/feed', 'GET', '公告管理', '首页公告流', '2026-08-03 17:30:22.956', '2026-08-03 17:30:22.956', NULL),
(163, '/oa/notices/published', 'GET', '公告管理', '已发布公告', '2026-08-03 17:30:23.533', '2026-08-03 17:30:23.533', NULL),
(164, '/oa/notices/:id', 'GET', '公告管理', '公告详情', '2026-08-03 17:30:23.990', '2026-08-03 17:30:23.990', NULL),
(165, '/oa/notices/:id', 'PUT', '公告管理', '更新公告', '2026-08-03 17:30:24.446', '2026-08-03 17:30:24.446', NULL),
(166, '/oa/notices/:id', 'DELETE', '公告管理', '删除公告', '2026-08-03 17:30:24.905', '2026-08-03 17:30:24.905', NULL),
(167, '/oa/notices/:id/publish', 'PUT', '公告管理', '发布公告', '2026-08-03 17:30:25.390', '2026-08-03 17:30:25.390', NULL),
(168, '/oa/notices/:id/withdraw', 'PUT', '公告管理', '撤回公告', '2026-08-03 17:30:25.848', '2026-08-03 17:30:25.848', NULL),
(169, '/psi/warehouses', 'GET', '仓库管理', '仓库列表', '2026-08-04 08:58:59.700', '2026-08-04 08:58:59.700', NULL),
(170, '/psi/warehouses', 'POST', '仓库管理', '创建仓库', '2026-08-04 08:58:59.940', '2026-08-04 08:58:59.940', NULL),
(171, '/psi/warehouses/enabled', 'GET', '仓库管理', '启用仓库下拉', '2026-08-04 08:59:00.125', '2026-08-04 08:59:00.125', NULL),
(172, '/psi/warehouses/:id', 'GET', '仓库管理', '仓库详情', '2026-08-04 08:59:00.310', '2026-08-04 08:59:00.310', NULL),
(173, '/psi/warehouses/:id', 'PUT', '仓库管理', '更新仓库', '2026-08-04 08:59:00.496', '2026-08-04 08:59:00.496', NULL),
(174, '/psi/warehouses/:id', 'DELETE', '仓库管理', '删除仓库', '2026-08-04 08:59:00.679', '2026-08-04 08:59:00.679', NULL),
(175, '/psi/suppliers', 'GET', '供应商管理', '供应商列表', '2026-08-04 08:59:00.862', '2026-08-04 08:59:00.862', NULL),
(176, '/psi/suppliers', 'POST', '供应商管理', '创建供应商', '2026-08-04 08:59:01.048', '2026-08-04 08:59:01.048', NULL),
(177, '/psi/suppliers/enabled', 'GET', '供应商管理', '启用供应商下拉', '2026-08-04 08:59:01.231', '2026-08-04 08:59:01.231', NULL),
(178, '/psi/suppliers/:id', 'GET', '供应商管理', '供应商详情', '2026-08-04 08:59:01.416', '2026-08-04 08:59:01.416', NULL),
(179, '/psi/suppliers/:id', 'PUT', '供应商管理', '更新供应商', '2026-08-04 08:59:01.600', '2026-08-04 08:59:01.600', NULL),
(180, '/psi/suppliers/:id', 'DELETE', '供应商管理', '删除供应商', '2026-08-04 08:59:01.786', '2026-08-04 08:59:01.786', NULL),
(181, '/psi/purchase-orders', 'GET', '采购管理', '采购单列表', '2026-08-04 08:59:01.970', '2026-08-04 08:59:01.970', NULL),
(182, '/psi/purchase-orders', 'POST', '采购管理', '创建采购单', '2026-08-04 08:59:02.153', '2026-08-04 08:59:02.153', NULL),
(183, '/psi/purchase-orders/:id', 'GET', '采购管理', '采购单详情', '2026-08-04 08:59:02.337', '2026-08-04 08:59:02.337', NULL),
(184, '/psi/purchase-orders/:id', 'PUT', '采购管理', '更新采购单', '2026-08-04 08:59:02.523', '2026-08-04 08:59:02.523', NULL),
(185, '/psi/purchase-orders/:id', 'DELETE', '采购管理', '删除采购单', '2026-08-04 08:59:02.708', '2026-08-04 08:59:02.708', NULL),
(186, '/psi/purchase-orders/:id/stock-in', 'POST', '采购管理', '执行采购入库', '2026-08-04 08:59:02.893', '2026-08-04 08:59:02.893', NULL),
(187, '/psi/purchase-returns', 'GET', '采购管理', '采购退货列表', '2026-08-04 08:59:03.079', '2026-08-04 08:59:03.079', NULL),
(188, '/psi/purchase-returns', 'POST', '采购管理', '创建采购退货', '2026-08-04 08:59:03.264', '2026-08-04 08:59:03.264', NULL),
(189, '/psi/purchase-returns/:id', 'GET', '采购管理', '采购退货详情', '2026-08-04 08:59:03.447', '2026-08-04 08:59:03.447', NULL),
(190, '/psi/purchase-returns/:id/stock-out', 'POST', '采购管理', '执行采购退货出库', '2026-08-04 08:59:03.633', '2026-08-04 08:59:03.633', NULL),
(191, '/psi/sales-orders', 'GET', '销售管理', '销售单列表', '2026-08-04 08:59:03.816', '2026-08-04 08:59:03.816', NULL),
(192, '/psi/sales-orders', 'POST', '销售管理', '创建销售单', '2026-08-04 08:59:04.005', '2026-08-04 08:59:04.005', NULL),
(193, '/psi/sales-orders/:id', 'GET', '销售管理', '销售单详情', '2026-08-04 08:59:04.190', '2026-08-04 08:59:04.190', NULL),
(194, '/psi/sales-orders/:id', 'PUT', '销售管理', '更新销售单', '2026-08-04 08:59:04.375', '2026-08-04 08:59:04.375', NULL),
(195, '/psi/sales-orders/:id', 'DELETE', '销售管理', '删除销售单', '2026-08-04 08:59:04.560', '2026-08-04 08:59:04.560', NULL),
(196, '/psi/sales-orders/:id/stock-out', 'POST', '销售管理', '执行销售出库', '2026-08-04 08:59:04.745', '2026-08-04 08:59:04.745', NULL),
(197, '/psi/sales-returns', 'GET', '销售管理', '销售退货列表', '2026-08-04 08:59:04.987', '2026-08-04 08:59:04.987', NULL),
(198, '/psi/sales-returns', 'POST', '销售管理', '创建销售退货', '2026-08-04 08:59:05.172', '2026-08-04 08:59:05.172', NULL),
(199, '/psi/sales-returns/:id', 'GET', '销售管理', '销售退货详情', '2026-08-04 08:59:05.357', '2026-08-04 08:59:05.357', NULL),
(200, '/psi/sales-returns/:id/stock-in', 'POST', '销售管理', '执行销售退货入库', '2026-08-04 08:59:05.542', '2026-08-04 08:59:05.542', NULL);

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(201, '/psi/stock-in-orders', 'GET', '库存管理', '其他入库单列表', '2026-08-04 08:59:05.726', '2026-08-04 08:59:05.726', NULL),
(202, '/psi/stock-in-orders', 'POST', '库存管理', '创建其他入库单', '2026-08-04 08:59:05.911', '2026-08-04 08:59:05.911', NULL),
(203, '/psi/stock-in-orders/:id', 'GET', '库存管理', '其他入库单详情', '2026-08-04 08:59:06.095', '2026-08-04 08:59:06.095', NULL),
(204, '/psi/stock-out-orders', 'GET', '库存管理', '其他出库单列表', '2026-08-04 08:59:06.278', '2026-08-04 08:59:06.278', NULL),
(205, '/psi/stock-out-orders', 'POST', '库存管理', '创建其他出库单', '2026-08-04 08:59:06.463', '2026-08-04 08:59:06.463', NULL),
(206, '/psi/stock-out-orders/:id', 'GET', '库存管理', '其他出库单详情', '2026-08-04 08:59:06.647', '2026-08-04 08:59:06.647', NULL),
(207, '/api/dashboard/customer-distribution', 'GET', '仪表盘', '客户分布', '2026-08-04 09:58:16.194', '2026-08-04 09:58:16.194', NULL),
(208, '/api/dashboard/finance-summary', 'GET', '仪表盘', '财务概览', '2026-08-04 09:58:16.624', '2026-08-04 09:58:16.624', NULL),
(209, '/api/dashboard/opportunity-funnel', 'GET', '仪表盘', '商机漏斗', '2026-08-04 09:58:17.051', '2026-08-04 09:58:17.051', NULL),
(210, '/api/dashboard/overview', 'GET', '仪表盘', '首页核心指标', '2026-08-04 09:58:17.481', '2026-08-04 09:58:17.481', NULL),
(211, '/api/dashboard/sales-trend', 'GET', '仪表盘', '回款趋势', '2026-08-04 09:58:17.905', '2026-08-04 09:58:17.905', NULL),
(212, '/hrm/departments', 'GET', '部门管理', '部门列表', '2026-08-04 09:58:18.335', '2026-08-04 09:58:18.335', NULL),
(213, '/hrm/departments', 'POST', '部门管理', '创建部门', '2026-08-04 09:58:18.765', '2026-08-04 09:58:18.765', NULL),
(214, '/hrm/departments/tree', 'GET', '部门管理', '部门树(下拉用,免RBAC)', '2026-08-04 09:58:19.194', '2026-08-04 09:58:19.194', NULL),
(215, '/hrm/departments/:id', 'GET', '部门管理', '部门详情', '2026-08-04 09:58:19.626', '2026-08-04 09:58:19.626', NULL),
(216, '/hrm/departments/:id', 'PUT', '部门管理', '更新部门', '2026-08-04 09:58:20.055', '2026-08-04 09:58:20.055', NULL),
(217, '/hrm/departments/:id', 'DELETE', '部门管理', '删除部门', '2026-08-04 09:58:20.484', '2026-08-04 09:58:20.484', NULL),
(218, '/hrm/employees', 'GET', '员工管理', '员工列表', '2026-08-04 09:58:20.994', '2026-08-04 09:58:20.994', NULL),
(219, '/hrm/employees', 'POST', '员工管理', '创建员工', '2026-08-04 09:58:21.422', '2026-08-04 09:58:21.422', NULL),
(220, '/hrm/employees/:id', 'GET', '员工管理', '员工详情', '2026-08-04 09:58:21.850', '2026-08-04 09:58:21.850', NULL),
(221, '/hrm/employees/:id', 'PUT', '员工管理', '更新员工', '2026-08-04 09:58:22.278', '2026-08-04 09:58:22.278', NULL),
(222, '/hrm/employees/:id', 'DELETE', '员工管理', '删除员工', '2026-08-04 09:58:22.705', '2026-08-04 09:58:22.705', NULL),
(223, '/hrm/employees/:id/changes', 'GET', '员工管理', '员工变更履历', '2026-08-04 09:58:23.129', '2026-08-04 09:58:23.129', NULL),
(224, '/hrm/positions', 'GET', '岗位管理', '岗位列表', '2026-08-04 09:58:23.556', '2026-08-04 09:58:23.556', NULL),
(225, '/hrm/positions', 'POST', '岗位管理', '创建岗位', '2026-08-04 09:58:23.981', '2026-08-04 09:58:23.981', NULL),
(226, '/hrm/positions/enabled', 'GET', '岗位管理', '启用岗位列表(下拉用,免RBAC)', '2026-08-04 09:58:24.407', '2026-08-04 09:58:24.407', NULL),
(227, '/hrm/positions/:id', 'GET', '岗位管理', '岗位详情', '2026-08-04 09:58:24.834', '2026-08-04 09:58:24.834', NULL),
(228, '/hrm/positions/:id', 'PUT', '岗位管理', '更新岗位', '2026-08-04 09:58:25.266', '2026-08-04 09:58:25.266', NULL),
(229, '/hrm/positions/:id', 'DELETE', '岗位管理', '删除岗位', '2026-08-04 09:58:25.694', '2026-08-04 09:58:25.694', NULL),
(230, '/psi/reports/purchase-summary', 'GET', '进销存报表', '采购汇总', '2026-08-04 09:58:26.299', '2026-08-04 09:58:26.299', NULL),
(231, '/psi/reports/sales-ranking', 'GET', '进销存报表', '商品销量排行', '2026-08-04 09:58:26.728', '2026-08-04 09:58:26.728', NULL),
(232, '/psi/stock', 'GET', '库存', '库存结余列表', '2026-08-04 09:58:27.158', '2026-08-04 09:58:27.158', NULL),
(233, '/psi/stock/movements', 'GET', '库存', '收发明细', '2026-08-04 09:58:27.586', '2026-08-04 09:58:27.586', NULL),
(234, '/system/oauth-configs', 'GET', '第三方登录', '第三方登录配置列表', '2026-08-04 09:58:28.011', '2026-08-04 09:58:28.011', NULL),
(235, '/system/oauth-configs', 'POST', '第三方登录', '创建第三方登录配置', '2026-08-04 09:58:28.441', '2026-08-04 09:58:28.441', NULL),
(236, '/system/oauth-configs/enabled', 'GET', '第三方登录', '已启用的第三方登录方式', '2026-08-04 09:58:28.870', '2026-08-04 09:58:28.870', NULL),
(237, '/system/oauth-configs/:id', 'GET', '第三方登录', '第三方登录配置详情', '2026-08-04 09:58:29.299', '2026-08-04 09:58:29.299', NULL),
(238, '/system/oauth-configs/:id', 'PUT', '第三方登录', '更新第三方登录配置', '2026-08-04 09:58:29.730', '2026-08-04 09:58:29.730', NULL),
(239, '/system/oauth-configs/:id', 'DELETE', '第三方登录', '删除第三方登录配置', '2026-08-04 09:58:30.158', '2026-08-04 09:58:30.158', NULL),
(240, '/system/oauth-configs/:id/enable', 'PUT', '第三方登录', '启用/禁用第三方登录', '2026-08-04 09:58:30.589', '2026-08-04 09:58:30.589', NULL),
(245, '/system/site-config', 'GET', '站点信息', '获取站点信息', '2026-08-04 12:07:23.693', '2026-08-04 12:07:23.693', NULL),
(246, '/system/site-config', 'PUT', '站点信息', '更新站点信息', '2026-08-04 12:07:24.084', '2026-08-04 12:07:24.084', NULL),
(300, '/finance/accounts', 'GET', '会计科目', '科目列表', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(301, '/finance/accounts', 'POST', '会计科目', '创建科目', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(302, '/finance/vouchers', 'GET', '记账凭证', '凭证列表', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(303, '/finance/vouchers', 'POST', '记账凭证', '创建凭证', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(304, '/finance/vouchers/:id/confirm', 'PUT', '记账凭证', '确认凭证', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(305, '/finance/invoices', 'GET', '发票管理', '发票列表', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(306, '/finance/invoices', 'POST', '发票管理', '创建发票', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(307, '/finance/reports/income-statement', 'GET', '财务报表', '利润表', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(308, '/finance/reports/balance-sheet', 'GET', '财务报表', '资产负债表', '2026-08-04 12:56:56.215', '2026-08-04 12:56:56.215', NULL),
(350, '/crm/leads', 'GET', '线索管理', '线索列表', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(351, '/crm/leads', 'POST', '线索管理', '创建线索', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(352, '/crm/leads/:id', 'GET', '线索管理', '线索详情', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(353, '/crm/leads/:id', 'PUT', '线索管理', '更新线索', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(354, '/crm/leads/:id', 'DELETE', '线索管理', '删除线索', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(355, '/crm/leads/:id/release', 'POST', '线索管理', '释放到公海', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(356, '/crm/leads/:id/pick', 'POST', '线索管理', '从公海领取', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(357, '/crm/leads/:id/transfer', 'POST', '线索管理', '转移线索', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(358, '/crm/leads/:id/convert', 'POST', '线索管理', '转化为客户', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(359, '/crm/lead-pools', 'GET', '线索公海', '线索池列表', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(360, '/crm/lead-pools', 'POST', '线索公海', '创建线索池', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(361, '/crm/lead-pools/:id', 'GET', '线索公海', '线索池详情', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(362, '/crm/lead-pools/:id', 'PUT', '线索公海', '更新线索池', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(363, '/crm/lead-pools/:id', 'DELETE', '线索公海', '删除线索池', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(364, '/crm/lead-pools/:id/pick-rule', 'PUT', '线索公海', '设置领取规则', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(365, '/crm/lead-pools/:id/recycle-rule', 'PUT', '线索公海', '设置回收规则', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(366, '/crm/lead-pools/:id/recycle', 'POST', '线索公海', '手动回收', '2026-08-04 13:33:09.800', '2026-08-04 13:33:09.800', NULL),
(410, '/crm/contacts', 'GET', 'crm', '全局联系人列表', NULL, NULL, NULL),
(420, '/system/login-logs', 'GET', 'system', '登录日志列表', NULL, NULL, NULL),
(421, '/system/reset', 'POST', 'system', '清理业务数据(一键还原)', NULL, NULL, NULL),
(430, '/api/attachments', 'GET', '附件管理', '附件列表', NULL, NULL, NULL),
(431, '/api/attachments', 'POST', '附件管理', '创建附件记录', NULL, NULL, NULL),
(432, '/api/attachments/:id', 'DELETE', '附件管理', '删除附件记录', NULL, NULL, NULL),
(433, '/api/file/sign', 'GET', '附件管理', '获取私有文件下载URL', NULL, NULL, NULL),
(442, '/kb/categories', 'GET', '知识库', '知识库分类列表', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(443, '/kb/categories', 'POST', '知识库', '创建知识库分类', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(444, '/kb/categories/:id', 'PUT', '知识库', '更新知识库分类', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(445, '/kb/categories/:id', 'DELETE', '知识库', '删除知识库分类', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(446, '/kb/documents', 'GET', '知识库', '知识库文档列表', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(447, '/kb/documents', 'POST', '知识库', '创建知识库文档', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(448, '/kb/documents/:id', 'GET', '知识库', '知识库文档详情', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(449, '/kb/documents/:id', 'PUT', '知识库', '更新知识库文档', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(450, '/kb/documents/:id', 'DELETE', '知识库', '删除知识库文档', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(451, '/kb/documents/:id/versions', 'GET', '知识库', '文档版本历史', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(452, '/kb/documents/:id/versions/:versionId/restore', 'PUT', '知识库', '回滚文档版本', '2026-08-11 17:00:19', '2026-08-11 17:00:19', NULL),
(453, '/oa/expenses', 'GET', '办公', '报销单列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(454, '/oa/expenses', 'POST', '办公', '创建报销单', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(455, '/oa/expenses/:id', 'GET', '办公', '报销单详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(456, '/oa/expenses/:id', 'PUT', '办公', '更新报销单', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(457, '/oa/expenses/:id', 'DELETE', '办公', '删除报销单', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(458, '/oa/trips', 'GET', '办公', '出差申请列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(459, '/oa/trips', 'POST', '办公', '创建出差申请', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(460, '/oa/trips/:id', 'GET', '办公', '出差申请详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(461, '/oa/trips/:id', 'PUT', '办公', '更新出差申请', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(462, '/oa/trips/:id', 'DELETE', '办公', '删除出差申请', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(463, '/oa/loans', 'GET', '办公', '借款单列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL);

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(464, '/oa/loans', 'POST', '办公', '创建借款单', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(465, '/oa/loans/:id', 'GET', '办公', '借款单详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(466, '/oa/loans/:id', 'PUT', '办公', '更新借款单', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(467, '/oa/loans/:id', 'DELETE', '办公', '删除借款单', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(468, '/oa/work-logs', 'GET', '办公', '工作日志列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(469, '/oa/work-logs', 'POST', '办公', '创建工作日志', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(470, '/oa/work-logs/:id', 'GET', '办公', '工作日志详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(471, '/oa/work-logs/:id', 'PUT', '办公', '更新工作日志', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(472, '/oa/work-logs/:id', 'DELETE', '办公', '删除工作日志', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(473, '/oa/schedules', 'GET', '办公', '日程列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(474, '/oa/schedules/calendar', 'GET', '办公', '日程日历视图', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(475, '/oa/schedules', 'POST', '办公', '创建日程', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(476, '/oa/schedules/:id', 'GET', '办公', '日程详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(477, '/oa/schedules/:id', 'PUT', '办公', '更新日程', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(478, '/oa/schedules/:id', 'DELETE', '办公', '删除日程', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(479, '/oa/meeting-rooms', 'GET', '办公', '会议室列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(480, '/oa/meeting-rooms', 'POST', '办公', '创建会议室', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(481, '/oa/meeting-rooms/:id', 'GET', '办公', '会议室详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(482, '/oa/meeting-rooms/:id', 'PUT', '办公', '更新会议室', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(483, '/oa/meeting-rooms/:id', 'DELETE', '办公', '删除会议室', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(484, '/oa/meeting-bookings', 'GET', '办公', '会议预订列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(485, '/oa/meeting-bookings', 'POST', '办公', '创建会议预订', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(486, '/oa/meeting-bookings/:id', 'GET', '办公', '会议预订详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(487, '/oa/meeting-bookings/:id', 'PUT', '办公', '更新会议预订', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(488, '/oa/meeting-bookings/:id', 'DELETE', '办公', '删除会议预订', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(489, '/oa/forms', 'GET', '办公', '表单模板列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(490, '/oa/forms', 'POST', '办公', '创建表单模板', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(491, '/oa/forms/:id', 'GET', '办公', '表单模板详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(492, '/oa/forms/:id', 'PUT', '办公', '更新表单模板', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(493, '/oa/forms/:id/toggle', 'PUT', '办公', '表单模板启停', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(494, '/oa/forms/:id', 'DELETE', '办公', '删除表单模板', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(495, '/oa/form-data', 'GET', '办公', '表单数据列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(496, '/oa/form-data', 'POST', '办公', '提交表单数据', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(497, '/oa/form-data/:id', 'GET', '办公', '表单数据详情', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(498, '/oa/form-data/:id', 'PUT', '办公', '更新表单数据', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(499, '/oa/form-data/:id', 'DELETE', '办公', '删除表单数据', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(500, '/hrm/attendance/leaves', 'GET', '办公', '请假单列表', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(501, '/hrm/attendance/leaves', 'POST', '办公', '提交请假申请', '2026-08-16 23:24:38', '2026-08-16 23:24:38', NULL),
(502, '/system/users/:id/reset-password', 'PUT', '用户管理', '重置用户密码', NULL, NULL, NULL),
(510, '/marketing/accounts', 'GET', '营销-渠道账号', '渠道账号列表', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(511, '/marketing/accounts', 'POST', '营销-渠道账号', '新增渠道账号', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(512, '/marketing/accounts/:id', 'PUT', '营销-渠道账号', '编辑渠道账号', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(513, '/marketing/accounts/:id', 'DELETE', '营销-渠道账号', '删除渠道账号', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(514, '/marketing/accounts/:id/authorize-url', 'GET', '营销-渠道账号', '生成授权链接', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(515, '/marketing/accounts/:id/sync', 'POST', '营销-渠道账号', '立即同步线索', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(516, '/marketing/logs', 'GET', '营销-同步日志', '同步日志列表', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(517, '/marketing/logs/:id', 'GET', '营销-同步日志', '同步日志详情', '2026-08-19 17:44:25.454', '2026-08-19 17:44:25.454', NULL),
(520, '/mall/orders', 'GET', '商城-订单', '商城订单列表', '2026-08-20 22:43:12.745', '2026-08-20 22:43:12.745', NULL),
(521, '/mall/orders/:id', 'GET', '商城-订单', '商城订单详情', '2026-08-20 22:43:12.745', '2026-08-20 22:43:12.745', NULL),
(522, '/mall/orders/:id/status', 'PUT', '商城-订单', '商城订单状态流转', '2026-08-20 22:43:12.745', '2026-08-20 22:43:12.745', NULL),
(523, '/mall/orders/:id/generate-sales-order', 'POST', '商城-订单', '商城订单手动生成销售单', '2026-08-20 22:43:12.745', '2026-08-20 22:43:12.745', NULL),
(524, '/api/dashboard/contract-trend', 'GET', 'dashboard', '合同趋势', NULL, NULL, NULL),
(525, '/api/dashboard/sales-ranking', 'GET', 'dashboard', '销售业绩排行', NULL, NULL, NULL),
(526, '/api/dashboard/lead-source-distribution', 'GET', 'dashboard', '线索来源分布', NULL, NULL, NULL),
(527, '/api/dashboard/attendance-summary', 'GET', 'dashboard', '考勤汇总(BI)', NULL, NULL, NULL),
(528, '/api/dashboard/employee-distribution', 'GET', 'dashboard', '员工分布', NULL, NULL, NULL),
(529, '/api/dashboard/headcount-trend', 'GET', 'dashboard', '入职人数趋势', NULL, NULL, NULL),
(530, '/api/dashboard/finance-trend', 'GET', 'dashboard', '收支趋势', NULL, NULL, NULL),
(531, '/api/dashboard/stock-value-by-warehouse', 'GET', 'dashboard', '仓库库存货值', NULL, NULL, NULL),
(532, '/api/dashboard/sales-vs-purchase', 'GET', 'dashboard', '购销对比', NULL, NULL, NULL),
(539, '/crm/contract-templates', 'GET', '合同管理', '合同模板列表', NULL, NULL, NULL),
(540, '/crm/contract-templates', 'POST', '合同管理', '合同模板新增', NULL, NULL, NULL),
(541, '/crm/contract-templates/:id', 'GET', '合同管理', '合同模板详情', NULL, NULL, NULL),
(542, '/crm/contract-templates/:id', 'PUT', '合同管理', '合同模板修改', NULL, NULL, NULL),
(543, '/crm/contract-templates/:id', 'DELETE', '合同管理', '合同模板删除', NULL, NULL, NULL),
(544, '/crm/contract-templates/variables', 'GET', '合同管理', '合同模板变量清单', NULL, NULL, NULL),
(545, '/crm/contracts/:id/items', 'GET', '合同管理', '合同行项目列表', NULL, NULL, NULL),
(546, '/crm/contracts/:id/items', 'POST', '合同管理', '合同行项目新增', NULL, NULL, NULL),
(547, '/crm/contracts/:id/print-document', 'GET', '合同管理', '合同套打文档', NULL, NULL, NULL),
(548, '/crm/contract-items/:itemId', 'PUT', '合同管理', '合同行项目修改', NULL, NULL, NULL),
(549, '/crm/contract-items/:itemId', 'DELETE', '合同管理', '合同行项目删除', NULL, NULL, NULL),
(550, '/crm/handover', 'POST', '客户管理', '客户交接', NULL, NULL, NULL),
(551, '/crm/import', 'POST', '客户管理', '客户导入', NULL, NULL, NULL),
(552, '/crm/import/template', 'GET', '客户管理', '客户导入模板下载', NULL, NULL, NULL),
(554, '/crm/products/:id/skus', 'GET', '商品管理', 'SKU列表', NULL, NULL, NULL),
(555, '/crm/products/:id/skus', 'POST', '商品管理', 'SKU新增', NULL, NULL, NULL),
(556, '/crm/products/:id/skus/:skuId', 'PUT', '商品管理', 'SKU修改', NULL, NULL, NULL),
(557, '/crm/products/:id/skus/:skuId', 'DELETE', '商品管理', 'SKU删除', NULL, NULL, NULL),
(561, '/crm/tickets', 'GET', '售后服务', '工单列表', NULL, NULL, NULL),
(562, '/crm/tickets', 'POST', '售后服务', '工单新建', NULL, NULL, NULL),
(563, '/crm/tickets/:id', 'GET', '售后服务', '工单详情', NULL, NULL, NULL),
(564, '/crm/tickets/:id', 'PUT', '售后服务', '工单修改', NULL, NULL, NULL),
(565, '/crm/tickets/:id', 'DELETE', '售后服务', '工单删除', NULL, NULL, NULL),
(566, '/crm/tickets/:id/status', 'PUT', '售后服务', '工单状态变更', NULL, NULL, NULL),
(568, '/finance/receivables', 'GET', '应收应付', '往来款列表', NULL, NULL, NULL),
(569, '/finance/receivables', 'POST', '应收应付', '往来款新建', NULL, NULL, NULL),
(570, '/finance/receivables/:id', 'GET', '应收应付', '往来款详情', NULL, NULL, NULL),
(571, '/finance/receivables/:id/settle', 'POST', '应收应付', '往来款结算', NULL, NULL, NULL),
(575, '/hrm/attendance/leaves/:id/approve', 'PUT', '考勤管理', '请假审批', NULL, NULL, NULL),
(576, '/hrm/attendance/overtimes/:id/approve', 'PUT', '考勤管理', '加班审批', NULL, NULL, NULL),
(577, '/hrm/attendance/summary', 'GET', '考勤管理', '考勤汇总查询', NULL, NULL, NULL),
(578, '/hrm/attendance/summary/generate', 'POST', '考勤管理', '考勤汇总生成', NULL, NULL, NULL),
(582, '/hrm/payroll', 'GET', '薪资管理', '工资单列表', NULL, NULL, NULL),
(583, '/hrm/payroll/generate', 'POST', '薪资管理', '工资单生成', NULL, NULL, NULL),
(584, '/hrm/payroll/:id/confirm', 'PUT', '薪资管理', '工资单确认', NULL, NULL, NULL),
(585, '/hrm/payroll/:id/paid', 'PUT', '薪资管理', '工资单标记发放', NULL, NULL, NULL),
(586, '/hrm/payroll/structure', 'GET', '薪资管理', '薪酬结构查询', NULL, NULL, NULL),
(587, '/hrm/payroll/structure', 'PUT', '薪资管理', '薪酬结构保存', NULL, NULL, NULL),
(589, '/hrm/candidates', 'GET', '招聘管理', '候选人列表', NULL, NULL, NULL),
(590, '/hrm/candidates', 'POST', '招聘管理', '候选人新增', NULL, NULL, NULL);

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(591, '/hrm/candidates/:id', 'PUT', '招聘管理', '候选人修改', NULL, NULL, NULL),
(592, '/hrm/candidates/:id', 'DELETE', '招聘管理', '候选人删除', NULL, NULL, NULL),
(593, '/hrm/jobs', 'GET', '招聘管理', '招聘职位列表', NULL, NULL, NULL),
(594, '/hrm/jobs', 'POST', '招聘管理', '招聘职位新增', NULL, NULL, NULL),
(595, '/hrm/jobs/:id', 'PUT', '招聘管理', '招聘职位修改', NULL, NULL, NULL),
(596, '/hrm/jobs/:id', 'DELETE', '招聘管理', '招聘职位删除', NULL, NULL, NULL),
(604, '/hrm/performances', 'GET', '绩效管理', '考核列表', NULL, NULL, NULL),
(605, '/hrm/performances', 'POST', '绩效管理', '考核创建', NULL, NULL, NULL),
(607, '/hrm/performances/:id', 'DELETE', '绩效管理', '考核删除', NULL, NULL, NULL),
(608, '/hrm/performances/:id/review', 'PUT', '绩效管理', '绩效评审', NULL, NULL, NULL),
(609, '/hrm/performances/:id/self-review', 'PUT', '绩效管理', '绩效自评', NULL, NULL, NULL),
(611, '/oa/expenses/:id/mark-paid', 'POST', '办公', '报销打款标记', NULL, NULL, NULL),
(612, '/oa/loans/:id/mark-repaid', 'POST', '办公', '借款还清标记', NULL, NULL, NULL),
(614, '/project/projects', 'GET', '项目管理', '项目列表', NULL, NULL, NULL),
(615, '/project/projects', 'POST', '项目管理', '项目新建', NULL, NULL, NULL),
(616, '/project/projects/:id', 'GET', '项目管理', '项目详情', NULL, NULL, NULL),
(617, '/project/projects/:id', 'PUT', '项目管理', '项目修改', NULL, NULL, NULL),
(618, '/project/projects/:id', 'DELETE', '项目管理', '项目删除', NULL, NULL, NULL),
(619, '/project/tasks', 'GET', '项目管理', '任务列表', NULL, NULL, NULL),
(620, '/project/tasks', 'POST', '项目管理', '任务新建', NULL, NULL, NULL),
(621, '/project/tasks/:id', 'PUT', '项目管理', '任务修改', NULL, NULL, NULL),
(622, '/project/tasks/:id', 'DELETE', '项目管理', '任务删除', NULL, NULL, NULL),
(623, '/project/tasks/:id/status', 'PUT', '项目管理', '任务状态变更', NULL, NULL, NULL),
(629, '/psi/assets', 'GET', '资产管理', '资产列表', NULL, NULL, NULL),
(630, '/psi/assets', 'POST', '资产管理', '资产新建', NULL, NULL, NULL),
(631, '/psi/assets/:id', 'GET', '资产管理', '资产详情', NULL, NULL, NULL),
(632, '/psi/assets/:id', 'PUT', '资产管理', '资产修改', NULL, NULL, NULL),
(633, '/psi/assets/:id', 'DELETE', '资产管理', '资产删除', NULL, NULL, NULL),
(636, '/cloud/files', 'POST', '网盘', '文件创建', NULL, NULL, NULL),
(637, '/cloud/files/:id', 'PUT', '网盘', '文件重命名/移动', NULL, NULL, NULL),
(638, '/cloud/files/:id', 'DELETE', '网盘', '文件删除', NULL, NULL, NULL),
(639, '/cloud/folders', 'POST', '网盘', '文件夹新建', NULL, NULL, NULL),
(643, '/system/menus', 'POST', '菜单管理', '菜单新增', NULL, NULL, NULL),
(644, '/system/apis/:id', 'GET', 'API管理', '接口详情', NULL, NULL, NULL),
(645, '/system/configs/:id', 'PUT', '系统配置', '参数修改', NULL, NULL, NULL),
(646, '/system/dicts/:id', 'GET', '字典管理', '字典详情', NULL, NULL, NULL),
(647, '/system/roles/:id/apis', 'GET', '角色管理', '角色接口查询', NULL, NULL, NULL),
(648, '/system/roles/:id/apis', 'PUT', '角色管理', '角色接口分配', NULL, NULL, NULL),
(649, '/system/homepage-config', 'GET', '官网内容', '官网首页配置查询', NULL, NULL, NULL),
(650, '/system/homepage-config/features/:id', 'DELETE', '官网内容', '官网首页模块删除', NULL, NULL, NULL),
(651, '/system/homepage-config/sync', 'PUT', '官网内容', '官网首页模块同步', NULL, NULL, NULL),
(652, '/system/homepage-config/toggle', 'PUT', '官网内容', '官网首页模块启停', NULL, NULL, NULL),
(658, '/hrm/performances/:id', 'GET', '绩效管理', '考核详情', NULL, NULL, NULL),
(659, '/hrm/jobs/:id', 'GET', '招聘管理', '招聘职位详情', NULL, NULL, NULL),
(660, '/geo/prompts', 'GET', '营销-GEO监测', '提示词列表', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(661, '/geo/prompts', 'POST', '营销-GEO监测', '新增提示词', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(662, '/geo/prompts/:id', 'PUT', '营销-GEO监测', '编辑提示词', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(663, '/geo/prompts/:id', 'DELETE', '营销-GEO监测', '删除提示词', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(664, '/geo/platforms', 'GET', '营销-GEO监测', '平台列表', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(665, '/geo/platforms', 'POST', '营销-GEO监测', '新增平台', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(666, '/geo/platforms/:id', 'PUT', '营销-GEO监测', '编辑平台', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(667, '/geo/platforms/:id', 'DELETE', '营销-GEO监测', '删除平台', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(668, '/geo/runs', 'POST', '营销-GEO监测', '手动触发监测', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(669, '/geo/runs', 'GET', '营销-GEO监测', '轮次列表', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(670, '/geo/runs/:id', 'GET', '营销-GEO监测', '轮次详情', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(671, '/geo/runs/:id/results', 'GET', '营销-GEO监测', '轮次结果明细', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(672, '/geo/runs/:id/export', 'GET', '营销-GEO监测', '导出轮次明细', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(673, '/geo/trend', 'GET', '营销-GEO监测', '指标趋势', '2026-10-11 13:17:33.868', '2026-10-11 13:17:33.868', NULL),
(674, '/geo/sources/:id/export-pkg', 'GET', '营销-GEO监测', '稿件发布包导出(markdown)', '2026-12-28 12:00:00.000', '2026-12-28 12:00:00.000', NULL),
(690, '/geo/topics', 'GET', '营销-GEO信源', '选题列表', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(691, '/geo/topics', 'POST', '营销-GEO信源', '新增选题', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(692, '/geo/topics/:id', 'PUT', '营销-GEO信源', '编辑选题', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(693, '/geo/topics/:id', 'DELETE', '营销-GEO信源', '删除选题', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(694, '/geo/topics/:id/review', 'POST', '营销-GEO信源', '审批选题', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(695, '/geo/topics/generate', 'POST', '营销-GEO信源', 'AI生成选题', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(696, '/geo/sources', 'GET', '营销-GEO信源', '稿件列表', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(697, '/geo/sources', 'POST', '营销-GEO信源', '手工新增稿件', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(698, '/geo/sources/:id', 'PUT', '营销-GEO信源', '编辑稿件', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(699, '/geo/sources/:id', 'DELETE', '营销-GEO信源', '删除稿件', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(700, '/geo/sources/:id/push', 'POST', '营销-GEO信源', '推送公众号草稿箱', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(701, '/geo/sources/:id/publish', 'POST', '营销-GEO信源', 'API直接发布', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(702, '/geo/sources/:id/publish', 'GET', '营销-GEO信源', '查询发布状态', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(703, '/geo/sources/:id/variants', 'POST', '营销-GEO信源', '生成分发稿', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(704, '/geo/sources/generate', 'POST', '营销-GEO信源', '手动产稿', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(705, '/geo/sources/run', 'POST', '营销-GEO信源', '手动跑产线', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(706, '/geo/platforms/douyin/authorize', 'GET', '营销-GEO信源', '抖音授权链接', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(707, '/geo/platforms/douyin/bind', 'POST', '营销-GEO信源', '抖音绑定', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(708, '/geo/platforms/douyin/accounts', 'GET', '营销-GEO信源', '抖音账号列表', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(709, '/geo/platforms/douyin/accounts/:id', 'DELETE', '营销-GEO信源', '抖音解绑', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(710, '/geo/sources/:id/douyin', 'POST', '营销-GEO信源', '视频直发抖音', '2026-10-12 12:55:12.193', '2026-10-12 12:55:12.193', NULL),
(720, '/cms/push/baidu', 'POST', '官网内容', '推送百度', '2026-10-24 13:13:08.275', '2026-10-24 13:13:08.275', NULL),
(721, '/cms/push/indexnow', 'POST', '官网内容', '推送IndexNow', '2026-10-24 13:13:08.275', '2026-10-24 13:13:08.275', NULL),
(722, '/cms/push/logs', 'GET', '官网内容', '推送日志列表', '2026-10-24 13:13:08.275', '2026-10-24 13:13:08.275', NULL),
(723, '/psi/stocktake-orders', 'GET', 'PSI', '盘点单列表', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(724, '/psi/stocktake-orders', 'POST', 'PSI', '创建盘点单', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(725, '/psi/stocktake-orders/:id', 'GET', 'PSI', '盘点单详情', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(726, '/psi/stocktake-orders/:id', 'PUT', 'PSI', '录实盘数', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(727, '/psi/stocktake-orders/:id/confirm', 'POST', 'PSI', '确认盘点(派生盘盈亏流水)', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(728, '/psi/stocktake-orders/:id/cancel', 'PUT', 'PSI', '作废盘点单', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(729, '/psi/stocktake-orders/:id', 'DELETE', 'PSI', '删除盘点单', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(730, '/psi/stock-transfer-orders', 'GET', 'PSI', '调拨单列表', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(731, '/psi/stock-transfer-orders', 'POST', 'PSI', '创建调拨单', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(732, '/psi/stock-transfer-orders/:id', 'GET', 'PSI', '调拨单详情', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(733, '/psi/stock-transfer-orders/:id/execute', 'POST', 'PSI', '执行调拨(出+入同事务)', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(734, '/psi/stock-transfer-orders/:id/cancel', 'PUT', 'PSI', '作废调拨单', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(735, '/psi/stock-transfer-orders/:id', 'DELETE', 'PSI', '删除调拨单', '2026-11-05 21:53:41.926', '2026-11-05 21:53:41.926', NULL),
(736, '/hrm/shifts', 'GET', 'HRM', '班次列表', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(737, '/hrm/shifts', 'POST', 'HRM', '新建班次', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(738, '/hrm/shifts/:id', 'PUT', 'HRM', '更新班次', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(739, '/hrm/shifts/:id', 'DELETE', 'HRM', '删除班次', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL);

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(740, '/hrm/holidays', 'GET', 'HRM', '节假日列表', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(741, '/hrm/holidays', 'POST', 'HRM', '新建节假日', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(742, '/hrm/holidays/:id', 'PUT', 'HRM', '更新节假日', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(743, '/hrm/holidays/:id', 'DELETE', 'HRM', '删除节假日', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(744, '/hrm/attendance-groups', 'GET', 'HRM', '考勤组列表', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(745, '/hrm/attendance-groups', 'POST', 'HRM', '新建考勤组', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(746, '/hrm/attendance-groups/:id', 'PUT', 'HRM', '更新考勤组', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(747, '/hrm/attendance-groups/:id', 'DELETE', 'HRM', '删除考勤组', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(748, '/hrm/schedules/month', 'GET', 'HRM', '排班月视图', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(749, '/hrm/schedules/batch', 'POST', 'HRM', '整月批量排班', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(750, '/hrm/schedules/:id', 'DELETE', 'HRM', '删除排班', '2026-11-05 22:26:58.669', '2026-11-05 22:26:58.669', NULL),
(751, '/hrm/insurance-plans', 'GET', 'HRM', '社保方案列表', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(752, '/hrm/insurance-plans', 'POST', 'HRM', '新建社保方案', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(753, '/hrm/insurance-plans/:id', 'PUT', 'HRM', '更新社保方案', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(754, '/hrm/insurance-plans/:id', 'DELETE', 'HRM', '删除社保方案', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(755, '/hrm/salary-items', 'GET', 'HRM', '工资项列表', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(756, '/hrm/salary-items', 'POST', 'HRM', '新建工资项', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(757, '/hrm/salary-items/:id', 'PUT', 'HRM', '更新工资项', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(758, '/hrm/salary-items/:id', 'DELETE', 'HRM', '删除工资项', '2026-11-06 03:02:16.122', '2026-11-06 03:02:16.122', NULL),
(780, '/open/webhooks', 'GET', '开放集成', 'Webhook列表', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(781, '/open/webhooks', 'POST', '开放集成', '创建Webhook', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(782, '/open/webhooks/:id', 'GET', '开放集成', 'Webhook详情', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(783, '/open/webhooks/:id', 'PUT', '开放集成', '更新Webhook', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(784, '/open/webhooks/:id', 'DELETE', '开放集成', '删除Webhook', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(785, '/open/webhooks/:id/status', 'PUT', '开放集成', '启停Webhook', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(786, '/open/webhook-events', 'GET', '开放集成', '投递日志列表', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(787, '/open/webhook-events/:id/retry', 'POST', '开放集成', '重试投递', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(788, '/open/v1/events', 'GET', '开放集成', '事件目录(开放)', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(789, '/open/v1/org/tree', 'GET', '开放集成', '组织树(开放)', '2026-11-06 21:01:13.763', '2026-11-06 21:01:13.763', NULL),
(790, '/kb/documents/:id/reindex', 'POST', 'KB', '知识库文档重建向量索引', '2026-11-08 22:04:09.916', '2026-11-08 22:04:09.916', NULL),
(791, '/geo/sources/:id/qc', 'POST', 'GEO', '稿件手动质检', '2026-11-08 22:18:04.790', '2026-11-08 22:18:04.790', NULL),
(792, '/cms/articles/:id/versions', 'GET', '官网内容', '文章版本列表', '2026-11-10 11:28:07.593', '2026-11-10 11:28:07.593', NULL),
(793, '/cms/articles/:id/versions/:version_id/rollback', 'POST', '官网内容', '回滚文章到历史版本', '2026-11-10 11:28:07.593', '2026-11-10 11:28:07.593', NULL),
(796, '/oa/vehicles', 'GET', 'OA', '车辆列表', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(797, '/oa/vehicles', 'POST', 'OA', '新增车辆', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(798, '/oa/vehicles/:id', 'GET', 'OA', '车辆详情', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(799, '/oa/vehicles/:id', 'PUT', 'OA', '编辑车辆', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(800, '/oa/vehicles/:id', 'DELETE', 'OA', '删除车辆', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(801, '/oa/vehicle-applications', 'GET', 'OA', '用车申请列表', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(802, '/oa/vehicle-applications', 'POST', 'OA', '新建用车申请', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(803, '/oa/vehicle-applications/:id', 'GET', 'OA', '用车申请详情', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(804, '/oa/vehicle-applications/:id', 'PUT', 'OA', '编辑用车申请', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(805, '/oa/vehicle-applications/:id', 'DELETE', 'OA', '删除用车申请', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(806, '/oa/vehicle-applications/:id/return', 'POST', 'OA', '归还车辆', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(807, '/oa/seals', 'GET', 'OA', '印章列表', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(808, '/oa/seals', 'POST', 'OA', '新增印章', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(809, '/oa/seals/:id', 'GET', 'OA', '印章详情', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(810, '/oa/seals/:id', 'PUT', 'OA', '编辑印章', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(811, '/oa/seals/:id', 'DELETE', 'OA', '删除印章', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(812, '/oa/seal-applications', 'GET', 'OA', '用印申请列表', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(813, '/oa/seal-applications', 'POST', 'OA', '新建用印申请', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(814, '/oa/seal-applications/:id', 'GET', 'OA', '用印申请详情', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(815, '/oa/seal-applications/:id', 'PUT', 'OA', '编辑用印申请', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(816, '/oa/seal-applications/:id', 'DELETE', 'OA', '删除用印申请', '2026-11-11 10:52:57.771', '2026-11-11 10:52:57.771', NULL),
(817, '/api/ai/chat', 'POST', 'AI', 'AI 助手对话补全', '2026-11-11 10:53:13.870', '2026-11-11 10:53:13.870', NULL);

DROP TABLE IF EXISTS `sys_api_key`;

CREATE TABLE `sys_api_key` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `user_id` bigint unsigned NOT NULL COMMENT '关联用户ID',
  `name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Key名称(如''我的CLI'')',
  `key_prefix` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '前缀(qzt_)',
  `key_hash` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'SHA256 hash',
  `last_used_at` datetime DEFAULT NULL COMMENT '最后使用时间',
  `last_used_ip` varchar(45) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '最后使用IP',
  `expires_at` datetime DEFAULT NULL COMMENT '过期时间(空=永不过期)',
  `status` tinyint DEFAULT '1' COMMENT '1启用0禁用',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `toolsets` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '可用工具集(逗号分隔,空=全部)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_api_key_key_hash` (`key_hash`),
  KEY `idx_sys_api_key_user_id` (`user_id`),
  KEY `idx_sys_api_key_status` (`status`),
  KEY `idx_sys_api_key_created_at` (`created_at`),
  KEY `idx_sys_api_key_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=900041 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户 API Key';

DROP TABLE IF EXISTS `sys_attachment`;

CREATE TABLE `sys_attachment` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `biz_type` varchar(32) NOT NULL COMMENT '业务类型(CUSTOMER/CONTRACT/OPPORTUNITY/EMPLOYEE/...)',
  `resource_id` bigint unsigned NOT NULL COMMENT '资源ID',
  `file_name` varchar(255) NOT NULL COMMENT '原始文件名',
  `object_key` varchar(500) NOT NULL COMMENT '存储路径(OSS key 或本地相对路径)',
  `url` varchar(500) NOT NULL COMMENT '访问URL(公共=明文直链;私有=objectKey,需走/api/file/sign)',
  `size` bigint NOT NULL DEFAULT '0' COMMENT '文件大小(字节)',
  `content_type` varchar(100) NOT NULL DEFAULT '' COMMENT 'MIME类型',
  `visibility` varchar(10) NOT NULL DEFAULT 'private' COMMENT 'public/private',
  `uploader_id` bigint unsigned NOT NULL COMMENT '上传人ID',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '软删除',
  PRIMARY KEY (`id`),
  KEY `idx_attach_biz` (`biz_type`,`resource_id`),
  KEY `idx_attach_uploader` (`uploader_id`),
  KEY `idx_attach_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='通用附件表';

DROP TABLE IF EXISTS `sys_config`;

CREATE TABLE `sys_config` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `group` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '分组',
  `key` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '配置键',
  `name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '显示名',
  `value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '值(统一字符串存储)',
  `type` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'string' COMMENT 'string/int/bool/float/json/text/select',
  `options` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'select 选项或校验规则(JSON)',
  `is_public` tinyint(1) DEFAULT '0' COMMENT '是否免鉴权可读',
  `editable` tinyint(1) DEFAULT '1' COMMENT '是否允许后台编辑',
  `builtin` tinyint(1) DEFAULT '0' COMMENT '内置(不可删除)',
  `sort` bigint DEFAULT '0' COMMENT '排序号',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_config_key` (`key`),
  KEY `idx_sys_config_group` (`group`),
  KEY `idx_sys_config_created_at` (`created_at`),
  KEY `idx_sys_config_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=66 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统配置(运行时参数键值对)';

INSERT INTO `sys_config` (`id`, `group`, `key`, `name`, `value`, `type`, `options`, `is_public`, `editable`, `builtin`, `sort`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(7, 'finance', 'finance.payment_account_id', '回款凭证科目ID', '', 'string', NULL, 0, 1, 0, 10, '回款自动生成凭证时的默认收入科目ID(空=自动找第一个收入末级科目)', NULL, NULL, NULL),
(8, 'crm', 'crm.followup.warn_days_customer', '客户未跟进预警天数', '15', 'int', NULL, 0, 1, 1, 1, '客户超过该天数未跟进则推送提醒', NULL, '2026-08-18 20:49:39.903', NULL),
(9, 'crm', 'crm.followup.warn_days_lead', '线索未跟进预警天数', '7', 'int', NULL, 0, 1, 1, 2, '线索超过该天数未跟进则推送提醒', NULL, '2026-08-18 20:49:39.905', NULL),
(10, 'crm', 'crm.followup.warn_days_opportunity', '商机未跟进预警天数', '15', 'int', NULL, 0, 1, 1, 3, '商机超过该天数未跟进则推送提醒', NULL, '2026-08-18 20:49:39.906', NULL),
(11, 'crm', 'crm.followup.remind_enabled', '跟进提醒开关', '1', 'bool', NULL, 0, 1, 1, 4, '开启后定时扫描超期未跟进推送站内信', NULL, '2026-08-18 20:49:39.908', NULL),
(12, 'crm', 'crm.pool.auto_recycle_enabled', '公海自动回收开关', '1', 'bool', NULL, 0, 1, 1, 5, '开启后定时扫描公海池 auto_recycle=1 的池执行回收', NULL, '2026-08-18 20:50:03.511', NULL),
(22, 'number', 'number.lead.prefix', 'number.lead.prefix', 'XS', 'string', '', 0, 1, 0, 0, '', '2026-08-11 10:54:58.956', '2026-08-11 10:54:58.956', NULL),
(28, 'number', 'number.customer.enabled', 'number.customer.enabled', 'true', 'string', '', 0, 1, 0, 0, '', '2026-08-17 17:52:34.312', '2026-08-17 17:52:52.235', NULL),
(29, 'number', 'number.lead.enabled', 'number.lead.enabled', 'true', 'string', '', 0, 1, 0, 0, '', '2026-08-17 17:52:34.314', '2026-08-17 17:52:52.234', NULL),
(30, 'number', 'number.contract.enabled', 'number.contract.enabled', 'true', 'string', '', 0, 1, 0, 0, '', '2026-08-17 17:52:34.316', '2026-08-17 17:52:34.316', NULL),
(31, 'number', 'number.customer.prefix', 'number.customer.prefix', 'KH', 'string', '', 0, 1, 0, 0, '', '2026-08-17 17:54:45.979', '2026-08-17 17:55:15.185', NULL),
(32, 'number', 'number.customer.seq_width', 'number.customer.seq_width', '5', 'string', '', 0, 1, 0, 0, '', '2026-08-17 17:54:45.981', '2026-09-16 11:09:14.436', NULL),
(33, 'site', 'mall_url', '商城站点地址', 'https://mall.devlovecode.com', 'text', NULL, 1, 1, 0, 60, 'App 端商城入口;私有化部署改为客户专属域名', '2026-08-20 22:44:18.237', '2026-08-20 22:44:18.237', NULL),
(49, 'number', 'number.lead.seq_width', 'number.lead.seq_width', '5', 'string', '', 0, 1, 0, 0, '', '2026-09-16 11:09:14.438', '2026-09-16 11:09:14.438', NULL),
(50, 'kb', 'kb.rag_enabled', '知识库RAG召回开关', '1', 'bool', NULL, 0, 1, 1, 1, '开启后知识库文档切片向量化并在 GEO 写稿时召回事实依据；需先在 .env 配置 KB_EMBEDDING_API_KEY，默认关闭', '2026-11-08 22:30:53.894', '2026-11-08 22:30:53.894', NULL),
(51, 'ai', 'ai.chat_enabled', 'AI 助手对话开关', '1', 'bool', NULL, 0, 1, 1, 1, '开启后 admin「AI 助手」页面可调用 LLM 网关对话（按 token 记账，开启前请确认 .env 已配 LLM_API_KEY），默认关闭控成本', '2026-11-11 10:53:13.867', '2026-11-11 10:53:13.868', NULL),
(52, 'approval', 'approval.timeout_hours', '审批超时提醒阈值(小时)', '48', 'int', NULL, 0, 1, 1, 1, '定时任务 approvalTimeoutRemind 每小时扫描,待办等待超过该阈值且未提醒过时通知当前审批人;改后无需重启,任务下一轮生效', NULL, NULL, NULL);

DROP TABLE IF EXISTS `sys_dict`;

CREATE TABLE `sys_dict` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典名称',
  `code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典编码',
  `status` tinyint DEFAULT '1' COMMENT '1-启用 0-禁用',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `sort` bigint DEFAULT '0' COMMENT '排序',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_dict_code` (`code`),
  KEY `idx_sys_dict_created_at` (`created_at`),
  KEY `idx_sys_dict_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=40 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典';

INSERT INTO `sys_dict` (`id`, `name`, `code`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`, `sort`) VALUES
(1, '客户状态', 'customer_status', 1, 'CRM 客户状态示例', '2026-08-03 11:08:26.540', '2026-08-03 11:08:26.540', NULL, 0),
(2, '通用状态', 'common_status', 1, '通用启用/禁用', '2026-08-03 11:08:26.702', '2026-08-03 11:08:26.702', NULL, 0),
(3, '客户级别', 'CUSTOMER_LEVEL', 1, '客户级别 A/B/C', '2026-08-03 12:49:17.585', '2026-08-03 12:49:17.585', NULL, 0),
(4, '客户来源', 'CUSTOMER_SOURCE', 1, '客户来源', '2026-08-03 12:49:17.822', '2026-08-03 12:49:17.822', NULL, 0),
(5, '行业', 'INDUSTRY', 1, '行业', '2026-08-03 12:49:18.140', '2026-08-03 12:49:18.140', NULL, 0),
(6, '商机阶段', 'OPPORTUNITY_STAGE', 1, '商机销售阶段', '2026-08-03 12:49:18.414', '2026-08-03 12:49:18.414', NULL, 0),
(7, '合同阶段', 'CONTRACT_STAGE', 1, '合同阶段', '2026-08-03 12:49:18.648', '2026-08-03 12:49:18.648', NULL, 0),
(8, '回款方式', 'PAYMENT_METHOD', 1, '回款方式', '2026-08-03 12:49:18.882', '2026-08-03 12:49:18.882', NULL, 0),
(9, '商品分类', 'PRODUCT_CATEGORY', 1, '商品分类', '2026-08-03 12:49:19.152', '2026-08-03 12:49:19.152', NULL, 0),
(10, '商品状态', 'PRODUCT_STATUS', 1, '商品上下架', '2026-08-03 12:49:19.386', '2026-08-03 12:49:19.386', NULL, 0),
(12, '跟进类型', 'FOLLOW_UP_TYPE', 1, '跟进方式', '2026-08-03 12:49:19.855', '2026-08-03 12:49:19.855', NULL, 0),
(13, '公海原因', 'CUSTOMER_POOL_REASON', 1, '客户进入公海的原因', '2026-08-03 12:49:20.090', '2026-08-03 12:49:20.090', NULL, 0),
(14, '员工状态', 'EMPLOYEE_STATUS', 1, '员工在职状态', '2026-08-04 08:58:56.495', '2026-08-04 08:58:56.495', NULL, 0),
(15, '性别', 'GENDER', 1, '性别', '2026-08-04 08:58:56.785', '2026-08-04 08:58:56.785', NULL, 0),
(16, '变更类型', 'POSITION_CHANGE_TYPE', 1, '员工部门/岗位变更类型', '2026-08-04 08:58:57.062', '2026-08-04 08:58:57.062', NULL, 0),
(17, 'PSI通用状态', 'PSI_COMMON_STATUS', 1, '进销存启用/停用', '2026-08-04 08:58:57.530', '2026-08-04 08:58:57.530', NULL, 0),
(18, '采购单状态', 'PURCHASE_ORDER_STATUS', 1, '采购单流转状态', '2026-08-04 08:58:57.808', '2026-08-04 08:58:57.808', NULL, 0),
(19, '销售单状态', 'SALES_ORDER_STATUS', 1, '销售单流转状态', '2026-08-04 08:58:58.087', '2026-08-04 08:58:58.087', NULL, 0),
(20, '退货状态', 'RETURN_STATUS', 1, '采购/销售退货状态', '2026-08-04 08:58:58.365', '2026-08-04 08:58:58.365', NULL, 0),
(21, '库存流水类型', 'STOCK_MOVEMENT_TYPE', 1, '库存出入库流水业务类型', '2026-08-04 08:58:58.642', '2026-08-04 08:58:58.642', NULL, 0),
(22, '其他入库类型', 'STOCK_IN_TYPE', 1, '其他入库单子类型', '2026-08-04 08:58:58.921', '2026-08-04 08:58:58.921', NULL, 0),
(23, '其他出库类型', 'STOCK_OUT_TYPE', 1, '其他出库单子类型', '2026-08-04 08:58:59.201', '2026-08-04 08:58:59.201', NULL, 0),
(24, '线索状态', 'LEAD_STATUS', 1, '线索流转状态', NULL, NULL, NULL, 0),
(25, '线索来源', 'LEAD_SOURCE', 1, '线索来源渠道', NULL, NULL, NULL, 0),
(26, '线索级别', 'LEAD_LEVEL', 1, '线索级别 A/B/C', NULL, NULL, NULL, 0),
(27, '线索公海原因', 'LEAD_POOL_REASON', 1, '线索进入公海的原因', NULL, NULL, NULL, 0),
(28, '费用类型', 'EXPENSE_TYPE', 1, NULL, '2026-08-06 20:51:15', '2026-08-06 20:51:15', NULL, 0),
(29, '请假类型', 'LEAVE_TYPE', 1, NULL, '2026-08-06 21:26:07', '2026-08-06 21:26:07', NULL, 0),
(30, '日志类型', 'LOG_TYPE', 1, NULL, '2026-08-08 17:45:10', '2026-08-08 17:45:10', NULL, 0),
(31, '日程类型', 'SCHEDULE_TYPE', 1, NULL, '2026-08-08 17:45:11', '2026-08-08 17:45:11', NULL, 0),
(32, '日程提醒', 'SCHEDULE_REMIND', 1, NULL, '2026-08-08 17:45:11', '2026-08-08 17:45:11', NULL, 0),
(33, '日程状态', 'SCHEDULE_STATUS', 1, NULL, '2026-08-08 17:45:11', '2026-08-08 17:45:11', NULL, 0),
(34, '会议室状态', 'MEETING_ROOM_STATUS', 1, NULL, '2026-08-08 17:45:11', '2026-08-08 17:45:11', NULL, 0);

DROP TABLE IF EXISTS `sys_dict_item`;

CREATE TABLE `sys_dict_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `dict_id` bigint unsigned NOT NULL COMMENT '所属字典ID',
  `label` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '显示文本',
  `value` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '存储值',
  `sort` bigint DEFAULT '0' COMMENT '排序号',
  `status` tinyint DEFAULT '1' COMMENT '1-启用 0-禁用',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_dict_item_dict_id` (`dict_id`),
  KEY `idx_sys_dict_item_created_at` (`created_at`),
  KEY `idx_sys_dict_item_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_sys_dict_items` FOREIGN KEY (`dict_id`) REFERENCES `sys_dict` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=160 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典项';

INSERT INTO `sys_dict_item` (`id`, `dict_id`, `label`, `value`, `sort`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 1, '潜在客户', '1', 1, 1, '', '2026-08-03 11:08:26.621', '2026-08-03 11:08:26.621', NULL),
(2, 1, '正式客户', '2', 2, 1, '', '2026-08-03 11:08:26.621', '2026-08-03 11:08:26.621', NULL),
(3, 1, '流失客户', '3', 3, 1, '', '2026-08-03 11:08:26.621', '2026-08-03 11:08:26.621', NULL),
(4, 2, '启用', '1', 1, 1, '', '2026-08-03 11:08:26.784', '2026-08-03 11:08:26.784', NULL),
(5, 2, '禁用', '0', 2, 1, '', '2026-08-03 11:08:26.784', '2026-08-03 11:08:26.784', NULL),
(6, 3, '重要', 'A', 1, 1, '', '2026-08-03 12:49:17.663', '2026-08-03 12:49:17.663', NULL),
(7, 3, '普通', 'B', 2, 1, '', '2026-08-03 12:49:17.663', '2026-08-03 12:49:17.663', NULL),
(8, 3, '低价值', 'C', 3, 1, '', '2026-08-03 12:49:17.663', '2026-08-03 12:49:17.663', NULL),
(9, 4, '主动开发', '1', 1, 1, '', '2026-08-03 12:49:17.901', '2026-08-03 12:49:17.901', NULL),
(10, 4, '客户介绍', '2', 2, 1, '', '2026-08-03 12:49:17.901', '2026-08-03 12:49:17.901', NULL),
(11, 4, '营销活动', '3', 3, 1, '', '2026-08-03 12:49:17.901', '2026-08-03 12:49:17.901', NULL),
(12, 4, '网络推广', '4', 4, 1, '', '2026-08-03 12:49:17.901', '2026-08-03 12:49:17.901', NULL),
(13, 4, '其他', '99', 99, 1, '', '2026-08-03 12:49:17.901', '2026-08-03 12:49:17.901', NULL),
(14, 5, 'IT/互联网', 'IT', 1, 1, '', '2026-08-03 12:49:18.255', '2026-08-03 12:49:18.255', NULL),
(15, 5, '金融', 'FIN', 2, 1, '', '2026-08-03 12:49:18.255', '2026-08-03 12:49:18.255', NULL),
(16, 5, '制造业', 'MFG', 3, 1, '', '2026-08-03 12:49:18.255', '2026-08-03 12:49:18.255', NULL),
(17, 5, '教育', 'EDU', 4, 1, '', '2026-08-03 12:49:18.255', '2026-08-03 12:49:18.255', NULL),
(18, 5, '医疗', 'MED', 5, 1, '', '2026-08-03 12:49:18.255', '2026-08-03 12:49:18.255', NULL),
(19, 5, '零售', 'RTL', 6, 1, '', '2026-08-03 12:49:18.255', '2026-08-03 12:49:18.255', NULL),
(20, 5, '其他', 'OTHER', 99, 1, '', '2026-08-03 12:49:18.255', '2026-08-03 12:49:18.255', NULL),
(21, 6, '初步接触', 'PROSPECTING', 10, 1, '', '2026-08-03 12:49:18.492', '2026-08-03 12:49:18.492', NULL),
(22, 6, '需求分析', 'ANALYSIS', 20, 1, '', '2026-08-03 12:49:18.492', '2026-08-03 12:49:18.492', NULL),
(23, 6, '方案报价', 'PROPOSAL', 30, 1, '', '2026-08-03 12:49:18.492', '2026-08-03 12:49:18.492', NULL),
(24, 6, '谈判', 'NEGOTIATION', 40, 1, '', '2026-08-03 12:49:18.492', '2026-08-03 12:49:18.492', NULL),
(25, 6, '已成交', 'WON', 50, 1, '', '2026-08-03 12:49:18.492', '2026-08-03 12:49:18.492', NULL),
(26, 6, '已丢失', 'LOST', 60, 1, '', '2026-08-03 12:49:18.492', '2026-08-03 12:49:18.492', NULL),
(27, 7, '草稿', 'DRAFT', 10, 1, '', '2026-08-03 12:49:18.725', '2026-08-03 12:49:18.725', NULL),
(28, 7, '审批中', 'APPROVAL', 20, 1, '', '2026-08-03 12:49:18.725', '2026-08-03 12:49:18.725', NULL),
(29, 7, '已签订', 'SIGNED', 30, 1, '', '2026-08-03 12:49:18.725', '2026-08-03 12:49:18.725', NULL),
(30, 7, '执行中', 'EXECUTING', 40, 1, '', '2026-08-03 12:49:18.725', '2026-08-03 12:49:18.725', NULL),
(31, 7, '已完成', 'COMPLETED', 50, 1, '', '2026-08-03 12:49:18.725', '2026-08-03 12:49:18.725', NULL),
(32, 7, '已终止', 'TERMINATED', 60, 1, '', '2026-08-03 12:49:18.725', '2026-08-03 12:49:18.725', NULL),
(33, 8, '银行转账', 'TRANSFER', 1, 1, '', '2026-08-03 12:49:18.963', '2026-08-03 12:49:18.963', NULL),
(34, 8, '现金', 'CASH', 2, 1, '', '2026-08-03 12:49:18.963', '2026-08-03 12:49:18.963', NULL),
(35, 8, '支票', 'CHECK', 3, 1, '', '2026-08-03 12:49:18.963', '2026-08-03 12:49:18.963', NULL),
(36, 8, '其他', 'OTHER', 99, 1, '', '2026-08-03 12:49:18.963', '2026-08-03 12:49:18.963', NULL),
(37, 9, '软件', 'SOFTWARE', 1, 1, '', '2026-08-03 12:49:19.229', '2026-08-03 12:49:19.229', NULL),
(38, 9, '硬件', 'HARDWARE', 2, 1, '', '2026-08-03 12:49:19.229', '2026-08-03 12:49:19.229', NULL),
(39, 9, '服务', 'SERVICE', 3, 1, '', '2026-08-03 12:49:19.229', '2026-08-03 12:49:19.229', NULL),
(40, 9, '其他', 'OTHER', 99, 1, '', '2026-08-03 12:49:19.229', '2026-08-03 12:49:19.229', NULL),
(41, 10, '上架', '1', 1, 1, '', '2026-08-03 12:49:19.464', '2026-08-03 12:49:19.464', NULL),
(42, 10, '下架', '2', 2, 1, '', '2026-08-03 12:49:19.464', '2026-08-03 12:49:19.464', NULL),
(47, 12, '微信', 'WECHAT', 1, 1, '', '2026-08-03 12:49:19.932', '2026-08-03 12:49:19.932', NULL),
(48, 12, '电话', 'PHONE', 2, 1, '', '2026-08-03 12:49:19.932', '2026-08-03 12:49:19.932', NULL),
(49, 12, '拜访', 'VISIT', 3, 1, '', '2026-08-03 12:49:19.932', '2026-08-03 12:49:19.932', NULL),
(50, 12, '邮件', 'EMAIL', 4, 1, '', '2026-08-03 12:49:19.932', '2026-08-03 12:49:19.932', NULL),
(51, 12, '其他', 'OTHER', 99, 1, '', '2026-08-03 12:49:19.932', '2026-08-03 12:49:19.932', NULL),
(52, 13, '主动放弃', 'GIVE_UP', 1, 1, '', '2026-08-03 12:49:20.168', '2026-08-03 12:49:20.168', NULL),
(53, 13, '客户无需求', 'NO_DEMAND', 2, 1, '', '2026-08-03 12:49:20.168', '2026-08-03 12:49:20.168', NULL),
(54, 13, '联系不上', 'UNREACHABLE', 3, 1, '', '2026-08-03 12:49:20.168', '2026-08-03 12:49:20.168', NULL),
(55, 13, '自动回收', 'AUTO_RECYCLE', 99, 1, '', '2026-08-03 12:49:20.168', '2026-08-03 12:49:20.168', NULL),
(56, 14, '在职', '1', 1, 1, '', '2026-08-04 08:58:56.600', '2026-08-04 08:58:56.600', NULL),
(57, 14, '试用', '2', 2, 1, '', '2026-08-04 08:58:56.600', '2026-08-04 08:58:56.600', NULL),
(58, 14, '离职', '3', 3, 1, '', '2026-08-04 08:58:56.600', '2026-08-04 08:58:56.600', NULL),
(59, 15, '未知', '0', 0, 1, '', '2026-08-04 08:58:56.877', '2026-08-04 08:58:56.877', NULL),
(60, 15, '男', '1', 1, 1, '', '2026-08-04 08:58:56.877', '2026-08-04 08:58:56.877', NULL),
(61, 15, '女', '2', 2, 1, '', '2026-08-04 08:58:56.877', '2026-08-04 08:58:56.877', NULL),
(62, 16, '入职', 'HIRE', 1, 1, '', '2026-08-04 08:58:57.157', '2026-08-04 08:58:57.157', NULL),
(63, 16, '调部门', 'DEPT_MOVE', 2, 1, '', '2026-08-04 08:58:57.157', '2026-08-04 08:58:57.157', NULL),
(64, 16, '调岗', 'TRANSFER', 3, 1, '', '2026-08-04 08:58:57.157', '2026-08-04 08:58:57.157', NULL),
(65, 16, '离职', 'RESIGN', 4, 1, '', '2026-08-04 08:58:57.157', '2026-08-04 08:58:57.157', NULL),
(66, 17, '启用', '1', 1, 1, '', '2026-08-04 08:58:57.623', '2026-08-04 08:58:57.623', NULL),
(67, 17, '停用', '2', 2, 1, '', '2026-08-04 08:58:57.623', '2026-08-04 08:58:57.623', NULL),
(68, 18, '待入库', '1', 1, 1, '', '2026-08-04 08:58:57.901', '2026-08-04 08:58:57.901', NULL),
(69, 18, '已入库', '2', 2, 1, '', '2026-08-04 08:58:57.901', '2026-08-04 08:58:57.901', NULL),
(70, 18, '已关闭', '3', 3, 1, '', '2026-08-04 08:58:57.901', '2026-08-04 08:58:57.901', NULL),
(71, 19, '待出库', '1', 1, 1, '', '2026-08-04 08:58:58.180', '2026-08-04 08:58:58.180', NULL),
(72, 19, '已出库', '2', 2, 1, '', '2026-08-04 08:58:58.180', '2026-08-04 08:58:58.180', NULL),
(73, 19, '已关闭', '3', 3, 1, '', '2026-08-04 08:58:58.180', '2026-08-04 08:58:58.180', NULL),
(74, 20, '待处理', '1', 1, 1, '', '2026-08-04 08:58:58.457', '2026-08-04 08:58:58.457', NULL),
(75, 20, '已完成', '2', 2, 1, '', '2026-08-04 08:58:58.457', '2026-08-04 08:58:58.457', NULL),
(76, 21, '采购入库', 'PURCHASE_IN', 1, 1, '', '2026-08-04 08:58:58.735', '2026-08-04 08:58:58.735', NULL),
(77, 21, '销售出库', 'SALES_OUT', 2, 1, '', '2026-08-04 08:58:58.735', '2026-08-04 08:58:58.735', NULL),
(78, 21, '采购退货出库', 'PURCHASE_RETURN_OUT', 3, 1, '', '2026-08-04 08:58:58.735', '2026-08-04 08:58:58.735', NULL),
(79, 21, '销售退货入库', 'SALES_RETURN_IN', 4, 1, '', '2026-08-04 08:58:58.735', '2026-08-04 08:58:58.735', NULL),
(80, 21, '其他入库', 'STOCK_IN', 5, 1, '', '2026-08-04 08:58:58.735', '2026-08-04 08:58:58.735', NULL),
(81, 21, '其他出库', 'STOCK_OUT', 6, 1, '', '2026-08-04 08:58:58.735', '2026-08-04 08:58:58.735', NULL),
(82, 21, '期初', 'INIT', 7, 1, '', '2026-08-04 08:58:58.735', '2026-08-04 08:58:58.735', NULL),
(83, 22, '期初', 'INIT', 1, 1, '', '2026-08-04 08:58:59.014', '2026-08-04 08:58:59.014', NULL),
(84, 22, '盘盈', 'PROFIT', 2, 1, '', '2026-08-04 08:58:59.014', '2026-08-04 08:58:59.014', NULL),
(85, 22, '赠品', 'GIFT', 3, 1, '', '2026-08-04 08:58:59.014', '2026-08-04 08:58:59.014', NULL),
(86, 22, '其他', 'OTHER', 99, 1, '', '2026-08-04 08:58:59.014', '2026-08-04 08:58:59.014', NULL),
(87, 23, '盘亏', 'LOSS', 1, 1, '', '2026-08-04 08:58:59.293', '2026-08-04 08:58:59.293', NULL),
(88, 23, '报损', 'SCRAP', 2, 1, '', '2026-08-04 08:58:59.293', '2026-08-04 08:58:59.293', NULL),
(89, 23, '领用', 'USE', 3, 1, '', '2026-08-04 08:58:59.293', '2026-08-04 08:58:59.293', NULL),
(90, 23, '其他', 'OTHER', 99, 1, '', '2026-08-04 08:58:59.293', '2026-08-04 08:58:59.293', NULL),
(91, 24, '新建', '1', 1, 1, '', NULL, NULL, NULL),
(92, 24, '跟进中', '2', 2, 1, '', NULL, NULL, NULL),
(93, 24, '已转化', '3', 3, 1, '', NULL, NULL, NULL),
(94, 24, '无效', '4', 4, 1, '', NULL, NULL, NULL),
(98, 25, '主动开发', '1', 1, 1, '', NULL, NULL, NULL),
(99, 25, '客户介绍', '2', 2, 1, '', NULL, NULL, NULL),
(100, 25, '营销活动', '3', 3, 1, '', NULL, NULL, NULL),
(101, 25, '网络推广', '4', 4, 1, '', NULL, NULL, NULL),
(102, 25, '其他', '99', 99, 1, '', NULL, NULL, NULL),
(105, 26, '高', 'A', 1, 1, '', NULL, NULL, NULL),
(106, 26, '中', 'B', 2, 1, '', NULL, NULL, NULL),
(107, 26, '低', 'C', 3, 1, '', NULL, NULL, NULL),
(108, 27, '主动放弃', 'GIVE_UP', 1, 1, '', NULL, NULL, NULL),
(109, 27, '联系不上', 'UNREACHABLE', 2, 1, '', NULL, NULL, NULL);

INSERT INTO `sys_dict_item` (`id`, `dict_id`, `label`, `value`, `sort`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(110, 27, '需求不匹配', 'NO_DEMAND', 3, 1, '', NULL, NULL, NULL),
(111, 27, '自动回收', 'AUTO_RECYCLE', 99, 1, '', NULL, NULL, NULL),
(118, 28, '差旅', 'TRAVEL', 1, 1, NULL, '2026-08-06 20:51:27', '2026-08-06 20:51:27', NULL),
(119, 28, '办公', 'OFFICE', 2, 1, NULL, '2026-08-06 20:51:28', '2026-08-06 20:51:28', NULL),
(120, 28, '招待', 'HOSPITALITY', 3, 1, NULL, '2026-08-06 20:51:28', '2026-08-06 20:51:28', NULL),
(121, 28, '交通', 'TRANSPORT', 4, 1, NULL, '2026-08-06 20:51:28', '2026-08-06 20:51:28', NULL),
(122, 28, '通讯', 'COMMUNICATION', 5, 1, NULL, '2026-08-06 20:51:28', '2026-08-06 20:51:28', NULL),
(123, 28, '其他', 'OTHER', 6, 1, NULL, '2026-08-06 20:51:28', '2026-08-06 20:51:28', NULL),
(124, 29, '事假', 'PERSONAL', 1, 1, NULL, '2026-08-06 21:26:17', '2026-08-06 21:26:17', NULL),
(125, 29, '病假', 'SICK', 2, 1, NULL, '2026-08-06 21:26:17', '2026-08-06 21:26:17', NULL),
(126, 29, '年假', 'ANNUAL', 3, 1, NULL, '2026-08-06 21:26:17', '2026-08-06 21:26:17', NULL),
(127, 29, '婚假', 'MARRIAGE', 4, 1, NULL, '2026-08-06 21:26:17', '2026-08-06 21:26:17', NULL),
(128, 29, '产假', 'MATERNITY', 5, 1, NULL, '2026-08-06 21:26:18', '2026-08-06 21:26:18', NULL),
(129, 29, '其他', 'OTHER', 6, 1, NULL, '2026-08-06 21:26:18', '2026-08-06 21:26:18', NULL),
(130, 30, '日报', 'DAILY', 1, 1, NULL, '2026-08-08 17:45:33', '2026-08-08 17:45:33', NULL),
(131, 30, '周报', 'WEEKLY', 2, 1, NULL, '2026-08-08 17:45:33', '2026-08-08 17:45:33', NULL),
(132, 30, '月报', 'MONTHLY', 3, 1, NULL, '2026-08-08 17:45:33', '2026-08-08 17:45:33', NULL),
(133, 31, '会议', 'MEETING', 1, 1, NULL, '2026-08-08 17:45:33', '2026-08-08 17:45:33', NULL),
(134, 31, '任务', 'TASK', 2, 1, NULL, '2026-08-08 17:45:34', '2026-08-08 17:45:34', NULL),
(135, 31, '提醒', 'REMINDER', 3, 1, NULL, '2026-08-08 17:45:34', '2026-08-08 17:45:34', NULL),
(136, 31, '外出', 'OUT', 4, 1, NULL, '2026-08-08 17:45:34', '2026-08-08 17:45:34', NULL),
(137, 31, '其他', 'OTHER', 5, 1, NULL, '2026-08-08 17:45:34', '2026-08-08 17:45:34', NULL),
(138, 32, '不提醒', 'NONE', 1, 1, NULL, '2026-08-08 17:45:34', '2026-08-08 17:45:34', NULL),
(139, 32, '提前5分钟', 'MIN5', 2, 1, NULL, '2026-08-08 17:45:34', '2026-08-08 17:45:34', NULL),
(140, 32, '提前15分钟', 'MIN15', 3, 1, NULL, '2026-08-08 17:45:34', '2026-08-08 17:45:34', NULL),
(141, 32, '提前1小时', 'HOUR1', 4, 1, NULL, '2026-08-08 17:45:35', '2026-08-08 17:45:35', NULL),
(142, 32, '提前1天', 'DAY1', 5, 1, NULL, '2026-08-08 17:45:35', '2026-08-08 17:45:35', NULL),
(143, 33, '待处理', 'PENDING', 1, 1, NULL, '2026-08-08 17:45:35', '2026-08-08 17:45:35', NULL),
(144, 33, '已完成', 'DONE', 2, 1, NULL, '2026-08-08 17:45:35', '2026-08-08 17:45:35', NULL),
(145, 33, '已取消', 'CANCELED', 3, 1, NULL, '2026-08-08 17:45:35', '2026-08-08 17:45:35', NULL),
(146, 34, '可用', 'ENABLED', 1, 1, NULL, '2026-08-08 17:45:35', '2026-08-08 17:45:35', NULL),
(147, 34, '停用', 'DISABLED', 2, 1, NULL, '2026-08-08 17:45:35', '2026-08-08 17:45:35', NULL),
(148, 34, '维护中', 'MAINTENANCE', 3, 1, NULL, '2026-08-08 17:45:36', '2026-08-08 17:45:36', NULL),
(152, 25, '抖音广告', '5', 5, 1, '', NULL, NULL, NULL);

DROP TABLE IF EXISTS `sys_field_change_log`;

CREATE TABLE `sys_field_change_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `biz_type` varchar(32) NOT NULL COMMENT '业务类型(CUSTOMER/LEAD/OPPORTUNITY/CONTRACT)',
  `resource_id` bigint unsigned NOT NULL COMMENT '资源ID',
  `field` varchar(64) NOT NULL COMMENT '字段列名',
  `field_label` varchar(64) DEFAULT NULL COMMENT '字段中文名',
  `old_value` text COMMENT '旧值',
  `new_value` text COMMENT '新值',
  `operator_id` bigint unsigned NOT NULL COMMENT '操作人ID',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_biz_resource` (`biz_type`,`resource_id`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=63 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='字段变更日志';

DROP TABLE IF EXISTS `sys_job`;

CREATE TABLE `sys_job` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `job_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '任务名称',
  `job_group` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '任务分组',
  `cron_expression` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Cron表达式(6段式 秒分时日月周)',
  `bean_class` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '执行处理器注册名',
  `status` tinyint DEFAULT '1' COMMENT '状态(0暂停 1运行)',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_job_job_group` (`job_group`),
  KEY `idx_sys_job_status` (`status`),
  KEY `idx_sys_job_created_at` (`created_at`),
  KEY `idx_sys_job_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=38 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='定时任务配置';

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '公海自动回收', 'crm', '0 0 2 * * *', 'crm.pool.auto_recycle', 1, '每日 02:00 扫描超期未跟进,转入公海(客户池+线索池)', NULL, NULL, NULL),
(2, '跟进逾期提醒', 'crm', '0 0 9 * * *', 'crm.followup.reminder', 1, '每日 09:00 扫描超期未跟进,按负责人推送站内信', NULL, NULL, NULL),
(13, '抖音线索拉取', 'marketing', '0 */15 * * * *', 'marketing.feiyu.pull', 1, '每 15 分钟拉取飞鱼线索,去重后入 CRM 线索公海', NULL, NULL, NULL),
(21, 'GEO监测-每周一轮', '营销', '0 0 9 * * 1', 'geo.monitor.run', 1, '每周一 09:00 自动执行一轮 GEO 监测(20问×启用平台)', '2026-10-11 13:17:33.874', '2026-10-11 13:17:33.874', NULL),
(22, 'GEO信源-每日产线', '营销', '0 30 8 * * *', 'geo.source.run', 1, '每天 08:30 自动选题→AI图文+视频→公众号推草稿箱→抖音直发(已授权)', '2026-10-12 12:55:51.700', '2026-10-12 12:55:51.700', NULL),
(23, '官网SEO-每日推送', '官网', '0 40 7 * * *', 'cms.seo.push', 1, '每天 07:40 把近7天发布/更新的文章推给百度+IndexNow(24h内已推自动跳过,百度按每日配额截断)', '2026-10-24 13:13:08.279', '2026-10-24 13:13:08.279', NULL),
(24, 'Webhook投递', 'open', '0 * * * * *', 'open.webhook.dispatch', 1, '扫描待投递事件,签名后POST到订阅端点,失败按退避重试', NULL, NULL, NULL),
(25, 'Webhook日志清理', 'open', '0 30 3 * * *', 'open.webhook.cleanup', 1, '每日清理30天前的成功投递日志', NULL, NULL, NULL),
(26, '官网CMS-到点推送', '官网', '0 * * * * *', 'cms.scheduling.push', 1, '每分钟扫描刚到 publish_at 的文章(10分钟容错窗口)触发百度/IndexNow推送,cms_push_log 24h去重防重复', '2026-11-10 11:28:51.070', '2026-11-10 11:28:51.070', NULL),
(27, '演示数据每周重置', '系统', '0 0 3 * * 1', 'demoWeeklyReset', 0, '【已停用 2026-12-07 用户拍板】每周一 03:00 重放演示基线恢复干净数据;运营配置表(企微/OSS/API Key 等)自动备份回填;完成后企微通知 admin;基线文件=/opt/qzt-server/bin/demo_baseline.sql', NULL, NULL, NULL),
(28, '审批超时提醒', 'approval', '0 0 * * * *', 'approvalTimeoutRemind', 1, '每小时 0 分扫描等待超过 approval.timeout_hours(默认48)且未提醒过的待办,通知当前审批人并置 reminded_at;每任务只提醒一次', NULL, NULL, NULL),
(33, '商城超时关单', '商城', '0 */5 * * * *', 'mall.order.close_expired', 1, '关闭超30分钟未支付订单,回补优惠券(P-M1 2026-11-27)', NULL, NULL, NULL),
(34, '商城自动确认收货', '商城', '0 0 * * * *', 'mall.order.auto_confirm', 1, '已发货超7天自动确认收货(P-M1 2026-11-27)', NULL, NULL, NULL);

DROP TABLE IF EXISTS `sys_job_log`;

CREATE TABLE `sys_job_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `job_id` bigint unsigned NOT NULL COMMENT '任务ID',
  `job_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '任务名称',
  `job_group` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '任务分组',
  `bean_class` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '执行处理器',
  `trigger_source` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '触发来源(SCHEDULE/MANUAL)',
  `status` tinyint DEFAULT NULL COMMENT '执行状态(1成功 0失败)',
  `message` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '执行消息',
  `exception_info` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '异常堆栈',
  `cost_time` bigint DEFAULT NULL COMMENT '耗时(ms)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_job_log_job_id` (`job_id`),
  KEY `idx_sys_job_log_status` (`status`),
  KEY `idx_sys_job_log_created_at` (`created_at`),
  KEY `idx_sys_job_log_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=47284 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='任务执行日志';

DROP TABLE IF EXISTS `sys_llm_usage`;

CREATE TABLE `sys_llm_usage` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `user_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '发起用户ID(0=系统定时任务)',
  `feature` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '功能标识,如 geo.monitor/assessment.report',
  `provider` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '供应商标识(如 openai-compat)',
  `model` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '模型名',
  `prompt_tokens` int unsigned NOT NULL DEFAULT '0' COMMENT '输入token数',
  `completion_tokens` int unsigned NOT NULL DEFAULT '0' COMMENT '输出token数',
  `total_tokens` int unsigned NOT NULL DEFAULT '0' COMMENT '总token数',
  `from_cache` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否命中响应缓存(未消耗供应商额度)',
  `latency_ms` int unsigned NOT NULL DEFAULT '0' COMMENT '调用耗时(毫秒)',
  `status` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ok' COMMENT 'ok=成功 error=失败',
  `err_msg` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '失败原因摘要(截断,不含prompt)',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_user_feature_created` (`user_id`,`feature`,`created_at`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=456 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LLM 网关调用记账';

DROP TABLE IF EXISTS `sys_login_log`;

CREATE TABLE `sys_login_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `user_id` bigint unsigned DEFAULT '0' COMMENT '用户ID(失败登录为0)',
  `username` varchar(64) DEFAULT NULL COMMENT '用户名',
  `action` varchar(32) DEFAULT NULL COMMENT '动作(登录/登出)',
  `success` tinyint(1) DEFAULT '0' COMMENT '是否成功',
  `client_ip` varchar(64) DEFAULT NULL COMMENT '客户端IP',
  `user_agent` varchar(255) DEFAULT NULL COMMENT 'User-Agent',
  `error_msg` text COMMENT '失败原因',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`),
  KEY `idx_username` (`username`),
  KEY `idx_success` (`success`),
  KEY `idx_client_ip` (`client_ip`)
) ENGINE=InnoDB AUTO_INCREMENT=2902 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='登录日志';

DROP TABLE IF EXISTS `sys_menu`;

CREATE TABLE `sys_menu` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `parent_id` bigint unsigned DEFAULT '0' COMMENT '父菜单ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '名称',
  `path` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '前端路由路径',
  `component` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '前端组件路径(对应pages下文件)',
  `icon` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '菜单图标',
  `sort` bigint DEFAULT '0' COMMENT '排序号',
  `type` tinyint DEFAULT NULL COMMENT '0-目录 1-菜单 2-按钮',
  `permission` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '权限标识',
  `visible` tinyint DEFAULT '1' COMMENT '1-显示 0-隐藏',
  `status` tinyint DEFAULT '1' COMMENT '1-正常 0-禁用',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_menu_created_at` (`created_at`),
  KEY `idx_sys_menu_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2413 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='菜单/权限节点';

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 0, '系统管理', '/system', '', 'SettingOutlined', 9, 0, '', 1, 1, '2026-08-03 11:08:19.464', '2026-08-03 11:08:19.464', NULL),
(2, 875, '用户管理', '/system/user', 'system/user/index', 'User', 1, 1, 'system:user:list', 1, 1, '2026-08-03 11:08:19.575', '2026-08-03 11:08:19.575', NULL),
(3, 875, '角色管理', '/system/role', 'system/role/index', 'UserFilled', 2, 1, 'system:role:list', 1, 1, '2026-08-03 11:08:20.788', '2026-08-03 11:08:20.788', NULL),
(4, 875, '菜单管理', '/system/menu', 'system/menu/index', 'Menu', 3, 1, 'system:menu:list', 1, 1, '2026-08-03 11:08:22.280', '2026-08-03 11:08:22.280', NULL),
(5, 876, '系统配置', '/system/config', 'system/config/index', 'Tools', 2, 1, 'system:config:list', 0, 1, '2026-08-03 11:08:24.370', '2026-08-03 11:08:24.370', NULL),
(6, 877, '操作日志', '/system/operlog', 'system/operlog/index', 'Document', 1, 1, 'system:operlog:list', 1, 1, '2026-08-03 11:08:25.376', '2026-08-03 11:08:25.376', NULL),
(7, 876, '字典管理', '/system/dict', 'system/dict/index', 'Collection', 1, 1, 'system:dict:list', 1, 1, '2026-08-03 11:08:23.331', '2026-08-03 11:08:23.331', NULL),
(20, 2, '用户详情', '', '', '', 1, 2, 'system:user:query', 1, 1, '2026-08-03 11:08:19.818', '2026-08-03 11:08:19.818', NULL),
(21, 2, '新增用户', '', '', '', 2, 2, 'system:user:add', 1, 1, '2026-08-03 11:08:20.063', '2026-08-03 11:08:20.063', NULL),
(22, 2, '编辑用户', '', '', '', 3, 2, 'system:user:edit', 1, 1, '2026-08-03 11:08:20.303', '2026-08-03 11:08:20.303', NULL),
(23, 2, '删除用户', '', '', '', 4, 2, 'system:user:delete', 1, 1, '2026-08-03 11:08:20.545', '2026-08-03 11:08:20.545', NULL),
(24, 2, '重置密码', '', '', '', 5, 2, 'system:user:resetPwd', 1, 1, NULL, NULL, NULL),
(30, 3, '角色详情', '', '', '', 1, 2, 'system:role:query', 1, 1, '2026-08-03 11:08:21.310', '2026-08-03 11:08:21.310', NULL),
(31, 3, '新增角色', '', '', '', 2, 2, 'system:role:add', 1, 1, '2026-08-03 11:08:21.553', '2026-08-03 11:08:21.553', NULL),
(32, 3, '编辑角色', '', '', '', 3, 2, 'system:role:edit', 1, 1, '2026-08-03 11:08:21.794', '2026-08-03 11:08:21.794', NULL),
(33, 3, '删除角色', '', '', '', 4, 2, 'system:role:delete', 1, 1, '2026-08-03 11:08:22.038', '2026-08-03 11:08:22.038', NULL),
(40, 4, '菜单详情', '', '', '', 1, 2, 'system:menu:query', 1, 1, '2026-08-03 11:08:22.523', '2026-08-03 11:08:22.523', NULL),
(41, 4, '新增菜单', '', '', '', 2, 2, 'system:menu:add', 1, 1, '2026-08-03 11:08:22.764', '2026-08-03 11:08:22.764', NULL),
(42, 4, '编辑菜单', '', '', '', 3, 2, 'system:menu:edit', 1, 1, '2026-08-03 11:08:22.843', '2026-08-03 11:08:22.843', NULL),
(43, 4, '删除菜单', '', '', '', 4, 2, 'system:menu:delete', 1, 1, '2026-08-03 11:08:23.090', '2026-08-03 11:08:23.090', NULL),
(50, 5, '保存配置', '', '', '', 1, 2, 'system:config:edit', 1, 1, '2026-08-03 11:08:24.636', '2026-08-03 11:08:24.636', NULL),
(51, 5, '新增配置', '', '', '', 2, 2, 'system:config:add', 1, 1, '2026-08-03 11:08:24.880', '2026-08-03 11:08:24.880', NULL),
(52, 5, '删除配置', '', '', '', 3, 2, 'system:config:delete', 1, 1, '2026-08-03 11:08:25.133', '2026-08-03 11:08:25.133', NULL),
(60, 6, '删除日志', '', '', '', 1, 2, 'system:operlog:delete', 1, 1, '2026-08-03 11:08:25.621', '2026-08-03 11:08:25.621', NULL),
(61, 6, '清空日志', '', '', '', 2, 2, 'system:operlog:clear', 1, 1, '2026-08-03 11:08:25.864', '2026-08-03 11:08:25.864', NULL),
(70, 7, '新增字典', '', '', '', 1, 2, 'system:dict:add', 1, 1, '2026-08-03 11:08:23.573', '2026-08-03 11:08:23.573', NULL),
(71, 7, '编辑字典', '', '', '', 2, 2, 'system:dict:edit', 1, 1, '2026-08-03 11:08:23.813', '2026-08-03 11:08:23.813', NULL),
(72, 7, '删除字典', '', '', '', 3, 2, 'system:dict:delete', 1, 1, '2026-08-03 11:08:24.057', '2026-08-03 11:08:24.057', NULL),
(73, 0, '客户管理', '/crm', '', 'SolutionOutlined', 1, 0, '', 1, 1, '2026-08-03 13:37:15.476', '2026-08-03 15:44:56.418', NULL),
(74, 128, '客户管理', '/crm/customer', 'crm/customer/index', 'UserOutlined', 1, 1, 'crm:customer:list', 1, 1, '2026-08-03 13:38:18.638', '2026-08-03 14:58:28.236', NULL),
(75, 74, '新增客户', '', '', '', 0, 2, 'crm:customer:add', 1, 1, '2026-08-03 13:38:19.774', '2026-08-03 13:38:19.855', NULL),
(76, 74, '编辑客户', '', '', '', 0, 2, 'crm:customer:edit', 1, 1, '2026-08-03 13:38:20.604', '2026-08-03 13:38:20.684', NULL),
(77, 74, '删除客户', '', '', '', 0, 2, 'crm:customer:delete', 1, 1, '2026-08-03 13:38:21.430', '2026-08-03 13:38:21.509', NULL),
(78, 74, '领取客户', '', '', '', 0, 2, 'crm:customer:pick', 1, 1, '2026-08-03 13:38:22.256', '2026-08-03 13:38:22.336', NULL),
(79, 74, '释放客户', '', '', '', 0, 2, 'crm:customer:release', 1, 1, '2026-08-03 13:38:23.089', '2026-08-03 13:38:23.169', NULL),
(80, 74, '转移客户', '', '', '', 0, 2, 'crm:customer:transfer', 1, 1, '2026-08-03 13:38:24.062', '2026-08-03 13:38:24.143', NULL),
(81, 128, '跟进计划', '/crm/follow', 'crm/follow/index', 'MessageOutlined', 3, 1, 'crm:follow:list', 1, 1, '2026-08-03 13:38:24.907', '2026-08-03 14:58:30.163', NULL),
(82, 81, '新建跟进', '', '', '', 0, 2, 'crm:follow:add', 1, 1, '2026-08-03 13:38:26.130', '2026-08-03 13:38:26.212', NULL),
(83, 81, '编辑跟进', '', '', '', 0, 2, 'crm:follow:edit', 1, 1, '2026-08-03 13:38:26.959', '2026-08-03 13:38:27.039', NULL),
(84, 81, '删除跟进', '', '', '', 0, 2, 'crm:follow:delete', 1, 1, '2026-08-03 13:38:27.785', '2026-08-03 13:38:27.865', NULL),
(85, 129, '商机管理', '/crm/opportunity', 'crm/opportunity/index', 'TrophyOutlined', 1, 1, 'crm:opportunity:list', 1, 1, '2026-08-03 13:38:28.620', '2026-08-03 14:58:32.947', NULL),
(86, 85, '新增商机', '', '', '', 0, 2, 'crm:opportunity:add', 1, 1, '2026-08-03 13:38:29.883', '2026-08-03 13:38:29.963', NULL),
(87, 85, '编辑商机', '', '', '', 0, 2, 'crm:opportunity:edit', 1, 1, '2026-08-03 13:38:30.707', '2026-08-03 13:38:30.788', NULL),
(88, 85, '删除商机', '', '', '', 0, 2, 'crm:opportunity:delete', 1, 1, '2026-08-03 13:38:31.532', '2026-08-03 13:38:31.612', NULL),
(89, 129, '合同管理', '/crm/contract', 'crm/contract/index', 'ProfileOutlined', 2, 1, 'crm:contract:list', 1, 1, '2026-08-03 13:38:32.366', '2026-08-03 14:58:33.907', NULL),
(90, 89, '新增合同', '', '', '', 0, 2, 'crm:contract:add', 1, 1, '2026-08-03 13:38:33.501', '2026-08-03 13:38:33.581', NULL),
(91, 89, '编辑合同', '', '', '', 0, 2, 'crm:contract:edit', 1, 1, '2026-08-03 13:38:34.438', '2026-08-03 13:38:34.518', NULL),
(92, 89, '删除合同', '', '', '', 0, 2, 'crm:contract:delete', 1, 1, '2026-08-03 13:38:35.265', '2026-08-03 13:38:35.346', NULL),
(93, 89, '新增回款', '', '', '', 0, 2, 'crm:payment:add', 1, 1, '2026-08-03 13:38:36.099', '2026-08-03 13:38:36.179', NULL),
(94, 89, '编辑回款', '', '', '', 0, 2, 'crm:payment:edit', 1, 1, '2026-08-03 13:38:36.927', '2026-08-03 13:38:37.007', NULL),
(95, 89, '删除回款', '', '', '', 0, 2, 'crm:payment:delete', 1, 1, '2026-08-03 13:38:37.754', '2026-08-03 13:38:37.834', NULL),
(96, 130, '产品管理', '/crm/product', 'crm/product/index', 'ShopOutlined', 1, 1, 'crm:product:list', 1, 1, '2026-08-03 13:38:38.581', '2026-08-03 14:58:36.684', NULL),
(97, 96, '新增商品', '', '', '', 0, 2, 'crm:product:add', 1, 1, '2026-08-03 13:38:39.847', '2026-08-03 13:38:39.927', NULL),
(98, 96, '编辑商品', '', '', '', 0, 2, 'crm:product:edit', 1, 1, '2026-08-03 13:38:40.672', '2026-08-03 13:38:40.752', NULL),
(99, 96, '删除商品', '', '', '', 0, 2, 'crm:product:delete', 1, 1, '2026-08-03 13:38:41.497', '2026-08-03 13:38:41.577', NULL),
(100, 130, '公海池', '/crm/pool', 'crm/pool/index', 'DatabaseOutlined', 2, 1, 'crm:pool:list', 1, 1, '2026-08-03 13:38:42.325', '2026-08-03 14:58:29.198', NULL),
(101, 100, '新增公海池', '', '', '', 0, 2, 'crm:pool:add', 1, 1, '2026-08-03 13:38:43.461', '2026-08-03 13:38:43.541', NULL),
(102, 100, '编辑公海池', '', '', '', 0, 2, 'crm:pool:edit', 1, 1, '2026-08-03 13:38:44.287', '2026-08-03 13:38:44.367', NULL),
(103, 100, '手动回收', '', '', '', 0, 2, 'crm:pool:recycle', 1, 1, '2026-08-03 13:38:45.162', '2026-08-03 13:38:45.242', NULL),
(104, 100, '删除公海池', '', '', '', 0, 2, 'crm:pool:delete', 1, 1, '2026-08-03 13:38:45.988', '2026-08-03 13:38:46.068', NULL),
(105, 130, '自定义字段', '/crm/field', 'crm/field/index', 'AppstoreOutlined', 2, 1, 'crm:field:list', 1, 1, '2026-08-03 13:38:46.815', '2026-08-03 14:58:37.633', NULL),
(106, 105, '新增字段', '', '', '', 0, 2, 'crm:field:add', 1, 1, '2026-08-03 13:38:47.952', '2026-08-03 13:38:48.032', NULL),
(107, 105, '编辑字段', '', '', '', 0, 2, 'crm:field:edit', 1, 1, '2026-08-03 13:38:48.778', '2026-08-03 13:38:48.861', NULL),
(108, 105, '删除字段', '', '', '', 0, 2, 'crm:field:delete', 1, 1, '2026-08-03 13:38:49.617', '2026-08-03 13:38:49.698', NULL),
(109, 130, '阶段配置', '/crm/stage', 'crm/stage/index', 'BarsOutlined', 3, 1, 'crm:stage:list', 1, 1, '2026-08-03 13:38:50.558', '2026-08-03 14:58:38.584', NULL),
(110, 109, '保存阶段', '', '', '', 0, 2, 'crm:stage:edit', 1, 1, '2026-08-03 13:38:51.701', '2026-08-03 13:38:51.781', NULL),
(111, 0, '官网内容', '/cms', '', 'BookOutlined', 8, 0, '', 1, 1, '2026-08-03 13:38:52.534', '2026-08-03 13:38:52.534', NULL),
(112, 111, '文章管理', '/cms/article', 'cms/article/index', 'FileTextOutlined', 1, 1, 'cms:article:list', 1, 1, '2026-08-03 13:38:53.661', '2026-08-03 13:38:53.742', NULL),
(113, 112, '新增文章', '', '', '', 0, 2, 'cms:article:add', 1, 1, '2026-08-03 13:38:54.811', '2026-08-03 13:38:54.891', NULL),
(114, 112, '编辑文章', '', '', '', 0, 2, 'cms:article:edit', 1, 1, '2026-08-03 13:38:55.780', '2026-08-03 13:38:55.870', NULL),
(115, 112, '删除文章', '', '', '', 0, 2, 'cms:article:delete', 1, 1, '2026-08-03 13:38:56.623', '2026-08-03 13:38:56.703', NULL),
(116, 111, '分类管理', '/cms/category', 'cms/category/index', 'FolderOutlined', 2, 1, 'cms:category:list', 1, 1, '2026-08-03 13:38:57.456', '2026-08-03 13:38:57.540', NULL),
(117, 116, '新增分类', '', '', '', 0, 2, 'cms:category:add', 1, 1, '2026-08-03 13:38:58.687', '2026-08-03 13:38:58.767', NULL),
(118, 116, '编辑分类', '', '', '', 0, 2, 'cms:category:edit', 1, 1, '2026-08-03 13:38:59.517', '2026-08-03 13:38:59.597', NULL),
(119, 116, '删除分类', '', '', '', 0, 2, 'cms:category:delete', 1, 1, '2026-08-03 13:39:00.446', '2026-08-03 13:39:00.526', NULL),
(120, 111, '单页管理', '/cms/page', 'cms/page/index', 'IdcardOutlined', 3, 1, 'cms:page:list', 1, 1, '2026-08-03 13:39:01.270', '2026-08-03 13:39:01.350', NULL),
(121, 120, '新增单页', '', '', '', 0, 2, 'cms:page:add', 1, 1, '2026-08-03 13:39:02.424', '2026-08-03 13:39:02.504', NULL),
(122, 120, '编辑单页', '', '', '', 0, 2, 'cms:page:edit', 1, 1, '2026-08-03 13:39:03.252', '2026-08-03 13:39:03.332', NULL),
(123, 120, '删除单页', '', '', '', 0, 2, 'cms:page:delete', 1, 1, '2026-08-03 13:39:04.079', '2026-08-03 13:39:04.159', NULL),
(124, 111, '标签管理', '/cms/tag', 'cms/tag/index', 'TagOutlined', 4, 1, 'cms:tag:list', 1, 1, '2026-08-03 13:39:04.909', '2026-08-03 13:39:04.989', NULL),
(125, 124, '新增标签', '', '', '', 0, 2, 'cms:tag:add', 1, 1, '2026-08-03 13:39:06.170', '2026-08-03 13:39:06.250', NULL),
(126, 124, '编辑标签', '', '', '', 0, 2, 'cms:tag:edit', 1, 1, '2026-08-03 13:39:06.995', '2026-08-03 13:39:07.075', NULL),
(127, 124, '删除标签', '', '', '', 0, 2, 'cms:tag:delete', 1, 1, '2026-08-03 13:39:07.821', '2026-08-03 13:39:07.901', NULL),
(128, 73, '客户', '', '', 'TeamOutlined', 1, 0, '', 1, 1, '2026-08-03 14:57:30.612', '2026-08-03 14:58:26.885', NULL),
(129, 73, '商机', '', '', 'TrophyOutlined', 2, 0, '', 1, 1, '2026-08-03 14:58:31.220', '2026-08-03 14:58:31.220', NULL),
(130, 73, '配置', '', '', 'ToolOutlined', 3, 0, '', 1, 1, '2026-08-03 14:58:34.946', '2026-08-03 14:58:34.946', NULL),
(131, 0, '审批中心', '/approval', '', 'AuditOutlined', 3, 0, '', 1, 1, '2026-08-03 17:30:27.003', '2026-08-03 17:30:27.003', NULL),
(132, 131, '我的待办', '/approval/todo', 'approval/todo/index', 'ClockCircleOutlined', 1, 1, 'approval:todo:list', 1, 1, '2026-08-03 17:31:04.321', '2026-08-03 17:31:04.409', NULL),
(133, 132, '审批通过', '', '', '', 0, 2, 'approval:todo:approve', 1, 1, '2026-08-03 17:31:06.084', '2026-08-03 17:31:06.172', NULL),
(134, 132, '审批驳回', '', '', '', 0, 2, 'approval:todo:reject', 1, 1, '2026-08-03 17:31:07.649', '2026-08-03 17:31:07.736', NULL),
(135, 131, '我的已办', '/approval/done', 'approval/done/index', 'CheckCircleOutlined', 2, 1, 'approval:done:list', 1, 1, '2026-08-03 17:31:09.219', '2026-08-03 17:31:09.310', NULL),
(136, 131, '我发起的', '/approval/mine', 'approval/mine/index', 'SendOutlined', 3, 1, 'approval:mine:list', 1, 1, '2026-08-03 17:31:10.889', '2026-08-03 17:31:10.977', NULL),
(137, 136, '撤回审批', '', '', '', 0, 2, 'approval:mine:revoke', 1, 1, '2026-08-03 17:31:12.456', '2026-08-03 17:31:12.544', NULL),
(138, 131, '流程管理', '/approval/flow', 'approval/flow/index', 'PartitionOutlined', 4, 1, 'approval:flow:list', 0, 1, '2026-08-03 17:31:14.014', '2026-08-03 17:31:14.101', NULL),
(139, 138, '新增流程', '', '', '', 0, 2, 'approval:flow:add', 0, 1, '2026-08-03 17:31:15.717', '2026-08-03 17:31:15.803', NULL),
(140, 138, '启用禁用', '', '', '', 0, 2, 'approval:flow:enable', 1, 1, '2026-08-03 17:31:17.285', '2026-08-03 17:31:17.372', NULL),
(141, 138, '流程设计', '', '', '', 0, 2, 'approval:flow:design', 0, 1, '2026-08-03 17:31:18.847', '2026-08-03 17:31:18.934', NULL),
(142, 0, '企业应用', '/enterprise', '', 'AppstoreOutlined', 5, 0, '', 0, 1, '2026-08-03 17:31:20.450', '2026-08-03 17:31:20.450', '2026-08-14 10:28:54.434'),
(143, 871, '站内信', '/oa/message', 'oa/message/index', 'MailOutlined', 5, 1, 'oa:message:list', 1, 1, '2026-08-03 17:31:21.788', '2026-08-03 17:31:21.876', NULL),
(144, 143, '发送消息', '', '', '', 0, 2, 'oa:message:send', 1, 1, '2026-08-03 17:31:23.351', '2026-08-03 17:31:23.438', NULL);

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(145, 143, '删除消息', '', '', '', 0, 2, 'oa:message:delete', 1, 1, '2026-08-03 17:31:24.912', '2026-08-03 17:31:24.999', NULL),
(146, 871, '公告管理', '/oa/notice', 'oa/notice/index', 'NotificationOutlined', 4, 1, 'oa:notice:list', 1, 1, '2026-08-03 17:31:26.596', '2026-08-03 17:31:26.683', NULL),
(147, 146, '新增公告', '', '', '', 0, 2, 'oa:notice:add', 1, 1, '2026-08-03 17:31:28.168', '2026-08-03 17:31:28.255', NULL),
(148, 146, '编辑公告', '', '', '', 0, 2, 'oa:notice:edit', 1, 1, '2026-08-03 17:31:29.728', '2026-08-03 17:31:29.815', NULL),
(149, 146, '发布公告', '', '', '', 0, 2, 'oa:notice:publish', 1, 1, '2026-08-03 17:31:31.410', '2026-08-03 17:31:31.497', NULL),
(150, 146, '删除公告', '', '', '', 0, 2, 'oa:notice:delete', 1, 1, '2026-08-03 17:31:33.012', '2026-08-03 17:31:33.098', NULL),
(151, 878, '定时任务', '/enterprise/job', 'enterprise/job/index', 'ScheduleOutlined', 2, 1, 'enterprise:job:list', 1, 1, '2026-08-03 17:31:34.569', '2026-08-03 17:31:34.656', NULL),
(152, 151, '新增任务', '', '', '', 0, 2, 'enterprise:job:add', 1, 1, '2026-08-03 17:31:36.125', '2026-08-03 17:31:36.213', NULL),
(153, 151, '编辑任务', '', '', '', 0, 2, 'enterprise:job:edit', 1, 1, '2026-08-03 17:31:37.790', '2026-08-03 17:31:37.877', NULL),
(154, 151, '删除任务', '', '', '', 0, 2, 'enterprise:job:delete', 1, 1, '2026-08-03 17:31:39.397', '2026-08-03 17:31:39.484', NULL),
(155, 151, '手动触发', '', '', '', 0, 2, 'enterprise:job:run', 1, 1, '2026-08-03 17:31:40.959', '2026-08-03 17:31:41.046', NULL),
(156, 878, '任务日志', '/enterprise/job-log', 'enterprise/job-log/index', 'FileSearchOutlined', 3, 1, 'enterprise:job-log:list', 1, 1, '2026-08-03 17:31:42.615', '2026-08-03 17:31:42.702', NULL),
(157, 0, '人事管理', '/hrm', '', 'TeamOutlined', 5, 0, '', 1, 1, '2026-08-04 09:58:33.529', '2026-08-04 09:58:33.529', NULL),
(158, 873, '部门管理', '/hrm/department', 'hrm/department/index', 'ApartmentOutlined', 1, 1, 'hrm:department:list', 1, 1, '2026-08-04 09:58:34.651', '2026-08-04 09:58:34.732', NULL),
(159, 158, '新增部门', '', '', '', 0, 2, 'hrm:department:add', 1, 1, '2026-08-04 09:58:36.099', '2026-08-04 09:58:36.194', NULL),
(160, 158, '编辑部门', '', '', '', 0, 2, 'hrm:department:edit', 1, 1, '2026-08-04 09:58:37.649', '2026-08-04 09:58:37.729', NULL),
(161, 158, '删除部门', '', '', '', 0, 2, 'hrm:department:delete', 1, 1, '2026-08-04 09:58:39.095', '2026-08-04 09:58:39.176', NULL),
(162, 873, '岗位管理', '/hrm/position', 'hrm/position/index', 'IdcardOutlined', 2, 1, 'hrm:position:list', 1, 1, '2026-08-04 09:58:40.535', '2026-08-04 09:58:40.616', NULL),
(163, 162, '新增岗位', '', '', '', 0, 2, 'hrm:position:add', 1, 1, '2026-08-04 09:58:42.181', '2026-08-04 09:58:42.262', NULL),
(164, 162, '编辑岗位', '', '', '', 0, 2, 'hrm:position:edit', 1, 1, '2026-08-04 09:58:43.624', '2026-08-04 09:58:43.704', NULL),
(165, 162, '删除岗位', '', '', '', 0, 2, 'hrm:position:delete', 1, 1, '2026-08-04 09:58:45.077', '2026-08-04 09:58:45.156', NULL),
(166, 873, '员工管理', '/hrm/employee', 'hrm/employee/index', 'SolutionOutlined', 3, 1, 'hrm:employee:list', 1, 1, '2026-08-04 09:58:46.521', '2026-08-04 09:58:46.612', NULL),
(167, 166, '新增员工', '', '', '', 0, 2, 'hrm:employee:add', 1, 1, '2026-08-04 09:58:48.082', '2026-08-04 09:58:48.162', NULL),
(168, 166, '编辑员工', '', '', '', 0, 2, 'hrm:employee:edit', 1, 1, '2026-08-04 09:58:49.673', '2026-08-04 09:58:49.754', NULL),
(169, 166, '删除员工', '', '', '', 0, 2, 'hrm:employee:delete', 1, 1, '2026-08-04 09:58:51.117', '2026-08-04 09:58:51.197', NULL),
(170, 0, '进销存', '/psi', '', 'ShoppingOutlined', 4, 0, '', 1, 1, '2026-08-04 09:58:52.857', '2026-08-04 09:58:52.857', NULL),
(171, 170, '采购', '', '', 'ProfileOutlined', 1, 0, '', 1, 1, '2026-08-04 09:58:53.980', '2026-08-04 13:57:29.728', NULL),
(172, 170, '销售', '', '', 'TagOutlined', 2, 0, '', 1, 1, '2026-08-04 09:58:55.108', '2026-08-04 13:57:29.728', NULL),
(173, 170, '库存', '', '', 'DatabaseOutlined', 3, 0, '', 1, 1, '2026-08-04 09:58:56.379', '2026-08-04 13:57:29.728', NULL),
(174, 170, '配置', '', '', 'ToolOutlined', 4, 0, '', 1, 1, '2026-08-04 09:58:57.811', '2026-08-04 13:57:29.728', NULL),
(175, 171, '采购单', '/psi/purchase-order', 'psi/purchase-order/index', 'ShoppingCartOutlined', 1, 1, 'psi:purchase-order:list', 1, 1, '2026-08-04 09:58:58.936', '2026-08-04 09:58:59.015', NULL),
(176, 175, '新增采购单', '', '', '', 0, 2, 'psi:purchase-order:add', 1, 1, '2026-08-04 09:59:00.379', '2026-08-04 09:59:00.460', NULL),
(177, 175, '编辑采购单', '', '', '', 0, 2, 'psi:purchase-order:edit', 1, 1, '2026-08-04 09:59:01.829', '2026-08-04 09:59:01.909', NULL),
(178, 175, '删除采购单', '', '', '', 0, 2, 'psi:purchase-order:delete', 1, 1, '2026-08-04 09:59:03.418', '2026-08-04 09:59:03.498', NULL),
(179, 175, '采购入库', '', '', '', 0, 2, 'psi:purchase-order:stock-in', 1, 1, '2026-08-04 09:59:04.869', '2026-08-04 09:59:04.950', NULL),
(180, 171, '采购退货', '/psi/purchase-return', 'psi/purchase-return/index', 'RollbackOutlined', 2, 1, 'psi:purchase-return:list', 1, 1, '2026-08-04 09:59:06.497', '2026-08-04 09:59:06.577', NULL),
(181, 180, '新增退货单', '', '', '', 0, 2, 'psi:purchase-return:add', 1, 1, '2026-08-04 09:59:08.054', '2026-08-04 09:59:08.135', NULL),
(182, 180, '退货出库', '', '', '', 0, 2, 'psi:purchase-return:stock-out', 1, 1, '2026-08-04 09:59:09.511', '2026-08-04 09:59:09.591', NULL),
(183, 172, '销售单', '/psi/sales-order', 'psi/sales-order/index', 'ProfileOutlined', 1, 1, 'psi:sales-order:list', 1, 1, '2026-08-04 09:59:10.947', '2026-08-04 09:59:11.025', NULL),
(184, 183, '新增销售单', '', '', '', 0, 2, 'psi:sales-order:add', 1, 1, '2026-08-04 09:59:12.390', '2026-08-04 09:59:12.471', NULL),
(185, 183, '编辑销售单', '', '', '', 0, 2, 'psi:sales-order:edit', 1, 1, '2026-08-04 09:59:13.929', '2026-08-04 09:59:14.009', NULL),
(186, 183, '删除销售单', '', '', '', 0, 2, 'psi:sales-order:delete', 1, 1, '2026-08-04 09:59:15.376', '2026-08-04 09:59:15.456', NULL),
(187, 183, '销售出库', '', '', '', 0, 2, 'psi:sales-order:stock-out', 1, 1, '2026-08-04 09:59:16.832', '2026-08-04 09:59:16.913', NULL),
(188, 172, '销售退货', '/psi/sales-return', 'psi/sales-return/index', 'ImportOutlined', 2, 1, 'psi:sales-return:list', 1, 1, '2026-08-04 09:59:18.378', '2026-08-04 09:59:18.458', NULL),
(189, 188, '新增退货单', '', '', '', 0, 2, 'psi:sales-return:add', 1, 1, '2026-08-04 09:59:19.835', '2026-08-04 09:59:19.916', NULL),
(190, 188, '退货入库', '', '', '', 0, 2, 'psi:sales-return:stock-in', 1, 1, '2026-08-04 09:59:21.280', '2026-08-04 09:59:21.360', NULL),
(191, 173, '库存结余', '/psi/stock', 'psi/stock/index', 'DatabaseOutlined', 1, 1, 'psi:stock:list', 1, 1, '2026-08-04 09:59:22.915', '2026-08-04 09:59:22.996', NULL),
(192, 173, '收发明细', '/psi/movement', 'psi/movement/index', 'SwapOutlined', 2, 1, 'psi:movement:list', 1, 1, '2026-08-04 09:59:24.516', '2026-08-04 09:59:24.596', NULL),
(193, 173, '其他出入库', '/psi/stock-order', 'psi/stock-order/index', 'InboxOutlined', 3, 1, 'psi:stock-order:list', 1, 1, '2026-08-04 09:59:25.967', '2026-08-04 09:59:26.047', NULL),
(194, 193, '新增出入库', '', '', '', 0, 2, 'psi:stock-order:add', 1, 1, '2026-08-04 09:59:27.421', '2026-08-04 09:59:27.502', NULL),
(195, 174, '供应商', '/psi/supplier', 'psi/supplier/index', 'ShopOutlined', 1, 1, 'psi:supplier:list', 1, 1, '2026-08-04 09:59:28.992', '2026-08-04 09:59:29.075', NULL),
(196, 195, '新增供应商', '', '', '', 0, 2, 'psi:supplier:add', 1, 1, '2026-08-04 09:59:30.442', '2026-08-04 09:59:30.522', NULL),
(197, 195, '编辑供应商', '', '', '', 0, 2, 'psi:supplier:edit', 1, 1, '2026-08-04 09:59:31.886', '2026-08-04 09:59:31.966', NULL),
(198, 195, '删除供应商', '', '', '', 0, 2, 'psi:supplier:delete', 1, 1, '2026-08-04 09:59:33.608', '2026-08-04 09:59:33.688', NULL),
(199, 174, '仓库', '/psi/warehouse', 'psi/warehouse/index', 'HomeOutlined', 2, 1, 'psi:warehouse:list', 1, 1, '2026-08-04 09:59:35.046', '2026-08-04 09:59:35.126', NULL),
(200, 199, '新增仓库', '', '', '', 0, 2, 'psi:warehouse:add', 1, 1, '2026-08-04 09:59:36.499', '2026-08-04 09:59:36.580', NULL),
(201, 199, '编辑仓库', '', '', '', 0, 2, 'psi:warehouse:edit', 1, 1, '2026-08-04 09:59:37.948', '2026-08-04 09:59:38.030', NULL),
(202, 199, '删除仓库', '', '', '', 0, 2, 'psi:warehouse:delete', 1, 1, '2026-08-04 09:59:39.516', '2026-08-04 09:59:39.599', NULL),
(203, 170, '报表', '/psi/report', 'psi/report/index', 'BarChartOutlined', 5, 1, 'psi:report:list', 1, 1, '2026-08-04 09:59:41.325', '2026-08-04 09:59:41.405', NULL),
(204, 876, '第三方应用', '/system/oauth', 'system/oauth/index', 'KeyOutlined', 5, 1, 'system:oauth:list', 1, 1, '2026-08-04 09:59:43.086', '2026-08-04 09:59:43.166', NULL),
(205, 204, '新增配置', '', '', '', 0, 2, 'system:oauth:add', 1, 1, '2026-08-04 09:59:44.661', '2026-08-04 09:59:44.741', NULL),
(206, 204, '编辑配置', '', '', '', 0, 2, 'system:oauth:edit', 1, 1, '2026-08-04 09:59:46.120', '2026-08-04 09:59:46.201', NULL),
(207, 204, '启用禁用', '', '', '', 0, 2, 'system:oauth:enable', 1, 1, '2026-08-04 09:59:47.559', '2026-08-04 09:59:47.638', NULL),
(208, 204, '删除配置', '', '', '', 0, 2, 'system:oauth:delete', 1, 1, '2026-08-04 09:59:49', '2026-08-04 09:59:49.109', NULL),
(212, 111, '官网设置', '/cms/site', 'cms/site/index', 'GlobalOutlined', 0, 1, 'system:site:list', 1, 1, '2026-08-04 12:07:25.393', '2026-08-04 12:07:25.469', NULL),
(213, 212, '保存站点信息', '', '', '', 0, 2, 'system:site:save', 1, 1, '2026-08-04 12:07:26.757', '2026-08-04 12:07:26.831', NULL),
(300, 0, '财务管理', '/finance', NULL, 'DollarOutlined', 6, 0, NULL, 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(310, 300, '会计科目', '/finance/account', 'finance/account/index', 'Coin', 1, 1, 'finance:account:list', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(311, 300, '记账凭证', '/finance/voucher', 'finance/voucher/index', 'Tickets', 2, 1, 'finance:voucher:list', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(312, 300, '发票管理', '/finance/invoice', 'finance/invoice/index', 'Document', 3, 1, 'finance:invoice:list', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(313, 300, '财务报表', '/finance/report', 'finance/report/index', 'DataAnalysis', 4, 1, 'finance:report:list', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(314, 300, '应收应付', '/finance/receivable', 'finance/receivable/index', 'SwapOutlined', 5, 1, 'finance:receivable:list', 1, 1, '2026-08-06 22:38:16', '2026-08-06 22:38:16', NULL),
(315, 314, '新增往来', '', NULL, NULL, 1, 2, 'finance:receivable:add', 0, 1, '2026-08-06 22:38:16', '2026-08-06 22:38:16', NULL),
(316, 314, '结算', '', NULL, NULL, 2, 2, 'finance:receivable:settle', 0, 1, '2026-08-06 22:38:17', '2026-08-06 22:38:17', NULL),
(320, 310, '新增科目', NULL, NULL, NULL, 1, 2, 'finance:account:add', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(321, 311, '新增凭证', NULL, NULL, NULL, 1, 2, 'finance:voucher:add', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(322, 311, '确认凭证', NULL, NULL, NULL, 2, 2, 'finance:voucher:confirm', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(323, 312, '新增发票', NULL, NULL, NULL, 1, 2, 'finance:invoice:add', 1, 1, '2026-08-04 12:57:05.875', '2026-08-04 12:57:05.875', NULL),
(350, 73, '线索', '', NULL, 'UserOutlined', 0, 0, '', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:57:29.728', NULL),
(351, 350, '线索管理', '/crm/lead', 'crm/lead/index', 'SolutionOutlined', 1, 1, 'crm:lead:list', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(352, 130, '线索池', '/crm/lead-pool', 'crm/lead-pool/index', 'DatabaseOutlined', 2, 1, 'crm:lead-pool:list', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(360, 351, '新增线索', NULL, NULL, NULL, 1, 2, 'crm:lead:add', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(361, 351, '编辑线索', NULL, NULL, NULL, 2, 2, 'crm:lead:edit', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(362, 351, '删除线索', NULL, NULL, NULL, 3, 2, 'crm:lead:delete', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(363, 351, '领取线索', NULL, NULL, NULL, 4, 2, 'crm:lead:pick', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(364, 351, '释放线索', NULL, NULL, NULL, 5, 2, 'crm:lead:release', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(365, 351, '转移线索', NULL, NULL, NULL, 6, 2, 'crm:lead:transfer', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(366, 351, '转化为客户', NULL, NULL, NULL, 7, 2, 'crm:lead:convert', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(370, 352, '新增线索池', NULL, NULL, NULL, 1, 2, 'crm:lead-pool:add', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(371, 352, '编辑线索池', NULL, NULL, NULL, 2, 2, 'crm:lead-pool:edit', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(372, 352, '删除线索池', NULL, NULL, NULL, 3, 2, 'crm:lead-pool:delete', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(373, 352, '手动回收', NULL, NULL, NULL, 4, 2, 'crm:lead-pool:recycle', 1, 1, '2026-08-04 13:33:22.231', '2026-08-04 13:33:22.231', NULL),
(542, 129, '合同模板', '/crm/contract-template', 'crm/contract-template/index', 'file-text', 20, 1, 'crm:contractTemplate:list', 1, 1, NULL, NULL, NULL),
(543, 542, '模板新增', NULL, NULL, 'BarChartOutlined', 1, 2, 'crm:contractTemplate:add', 0, 1, NULL, NULL, NULL),
(544, 542, '模板修改', NULL, NULL, 'BarChartOutlined', 2, 2, 'crm:contractTemplate:edit', 0, 1, NULL, NULL, NULL),
(545, 542, '模板删除', NULL, NULL, 'BarChartOutlined', 3, 2, 'crm:contractTemplate:delete', 0, 1, NULL, NULL, NULL),
(600, 0, '数据分析', '/analysis', NULL, 'BarChartOutlined', 50, 0, '', 0, 1, NULL, NULL, '2026-08-14 16:18:56.372'),
(601, 130, '客户分析', '/analysis/crm', 'analysis/crm/index', 'BarChartOutlined', 10, 1, 'analysis:crm', 1, 1, NULL, NULL, NULL),
(602, 874, '人事分析', '/analysis/hrm', 'analysis/hrm/index', 'BarChartOutlined', 4, 1, 'analysis:hrm', 1, 1, NULL, NULL, NULL),
(603, 300, '财务分析', '/analysis/finance', 'analysis/finance/index', 'BarChartOutlined', 10, 1, 'analysis:finance', 1, 1, NULL, NULL, NULL);

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(604, 174, '进销存分析', '/analysis/psi', 'analysis/psi/index', 'BarChartOutlined', 10, 1, 'analysis:psi', 1, 1, NULL, NULL, NULL),
(630, 128, '联系人管理', '/crm/contact', 'crm/contact/index', 'ContactsOutlined', 4, 1, 'crm:contact:list', 1, 1, NULL, NULL, NULL),
(631, 630, '新增联系人', '', NULL, NULL, 1, 2, 'crm:contact:add', 1, 1, NULL, NULL, NULL),
(632, 630, '编辑联系人', '', NULL, NULL, 2, 2, 'crm:contact:edit', 1, 1, NULL, NULL, NULL),
(633, 630, '删除联系人', '', NULL, NULL, 3, 2, 'crm:contact:delete', 1, 1, NULL, NULL, NULL),
(640, 877, '登录日志', '/system/loginlog', 'system/loginlog/index', 'LoginOutlined', 2, 1, 'system:loginlog:list', 1, 1, NULL, NULL, NULL),
(641, 876, '数据重置', '/system/reset', 'system/reset/index', 'ExclamationCircleOutlined', 99, 1, 'system:reset', 1, 1, NULL, NULL, NULL),
(642, 876, '业务编号', '/system/number', 'system/number/index', 'NumberOutlined', 3, 1, 'system:config:list', 1, 1, NULL, NULL, NULL),
(700, 130, 'CRM 配置', '/crm/setting', 'crm/setting/index', 'SettingOutlined', 0, 1, 'crm:setting:list', 1, 1, '2026-08-06 17:52:22', '2026-08-06 17:52:22', NULL),
(720, 0, '网盘', '/cloud', '', 'CloudUploadOutlined', 8, 0, '', 1, 1, '2026-08-09 11:02:12', '2026-08-17 16:49:40.887', NULL),
(721, 720, '文件管理', '/cloud/file', 'cloud/index', 'FolderOpenOutlined', 1, 1, 'cloud:file:list', 1, 1, '2026-08-09 11:02:13', '2026-08-09 11:02:13', NULL),
(722, 721, '上传文件', '', NULL, NULL, 1, 2, 'cloud:file:upload', 0, 1, '2026-08-09 11:02:13', '2026-08-09 11:02:13', NULL),
(723, 721, '管理文件', '', NULL, NULL, 2, 2, 'cloud:file:manage', 0, 1, '2026-08-09 11:02:13', '2026-08-09 11:02:13', NULL),
(724, 721, '删除文件', '', NULL, NULL, 3, 2, 'cloud:file:delete', 0, 1, '2026-08-09 11:02:13', '2026-08-09 11:02:13', NULL),
(740, 0, '知识库', '/kb', NULL, 'BookOutlined', 2, 0, '', 1, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(741, 740, '文档管理', '/kb/document', 'kb/document/index', 'FileTextOutlined', 1, 1, 'kb:document:list', 1, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(742, 741, '新增文档', NULL, NULL, NULL, 1, 2, 'kb:document:add', 0, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(743, 741, '编辑文档', NULL, NULL, NULL, 2, 2, 'kb:document:edit', 0, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(744, 741, '删除文档', NULL, NULL, NULL, 3, 2, 'kb:document:delete', 0, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(745, 740, '分类管理', '/kb/category', 'kb/category/index', 'FolderOutlined', 2, 1, 'kb:category:list', 1, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(746, 745, '新增分类', NULL, NULL, NULL, 1, 2, 'kb:category:add', 0, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(747, 745, '编辑分类', NULL, NULL, NULL, 2, 2, 'kb:category:edit', 0, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(748, 745, '删除分类', NULL, NULL, NULL, 3, 2, 'kb:category:delete', 0, 1, '2026-08-11 17:01:56', '2026-08-11 17:01:56', NULL),
(800, 0, '办公中心', '/oa', NULL, 'FileTextOutlined', 2, 0, '', 1, 1, '2026-08-06 20:51:09', '2026-08-06 20:51:09', NULL),
(801, 870, '报销管理', '/oa/expense', 'oa/expense/index', 'AuditOutlined', 1, 1, 'oa:expense:list', 1, 1, '2026-08-06 20:51:09', '2026-08-06 20:51:09', NULL),
(802, 801, '新增报销', '', NULL, NULL, 1, 2, 'oa:expense:add', 0, 1, '2026-08-06 20:51:09', '2026-08-06 20:51:09', NULL),
(803, 801, '编辑报销', '', NULL, NULL, 2, 2, 'oa:expense:edit', 0, 1, '2026-08-06 20:51:09', '2026-08-06 20:51:09', NULL),
(804, 801, '删除报销', '', NULL, NULL, 3, 2, 'oa:expense:delete', 0, 1, '2026-08-06 20:51:10', '2026-08-06 20:51:10', NULL),
(805, 801, '打款标记', '', NULL, NULL, 4, 2, 'oa:expense:pay', 0, 1, '2026-08-06 20:51:10', '2026-08-06 20:51:10', NULL),
(810, 870, '出差管理', '/oa/trip', 'oa/trip/index', 'CompassOutlined', 2, 1, 'oa:trip:list', 1, 1, '2026-08-06 21:31:24', '2026-08-06 21:31:24', NULL),
(811, 810, '新增出差', '', NULL, NULL, 1, 2, 'oa:trip:add', 0, 1, '2026-08-06 21:31:24', '2026-08-06 21:31:24', NULL),
(812, 810, '编辑出差', '', NULL, NULL, 2, 2, 'oa:trip:edit', 0, 1, '2026-08-06 21:31:24', '2026-08-06 21:31:24', NULL),
(813, 810, '删除出差', '', NULL, NULL, 3, 2, 'oa:trip:delete', 0, 1, '2026-08-06 21:31:24', '2026-08-06 21:31:24', NULL),
(820, 870, '借款管理', '/oa/loan', 'oa/loan/index', 'WalletOutlined', 3, 1, 'oa:loan:list', 1, 1, '2026-08-06 22:11:13', '2026-08-06 22:11:13', NULL),
(821, 820, '新增借款', '', NULL, NULL, 1, 2, 'oa:loan:add', 0, 1, '2026-08-06 22:11:13', '2026-08-06 22:11:13', NULL),
(822, 820, '编辑借款', '', NULL, NULL, 2, 2, 'oa:loan:edit', 0, 1, '2026-08-06 22:11:14', '2026-08-06 22:11:14', NULL),
(823, 820, '删除借款', '', NULL, NULL, 3, 2, 'oa:loan:delete', 0, 1, '2026-08-06 22:11:14', '2026-08-06 22:11:14', NULL),
(824, 820, '还款标记', '', NULL, NULL, 4, 2, 'oa:loan:repay', 0, 1, '2026-08-06 22:11:14', '2026-08-06 22:11:14', NULL),
(830, 871, '工作日志', '/oa/work-log', 'oa/work-log/index', 'FileTextOutlined', 1, 1, 'oa:worklog:list', 1, 1, '2026-08-08 17:43:03', '2026-08-08 17:43:03', NULL),
(831, 830, '新增日志', '', NULL, NULL, 1, 2, 'oa:worklog:add', 0, 1, '2026-08-08 17:44:49', '2026-08-08 17:44:49', NULL),
(832, 830, '编辑日志', '', NULL, NULL, 2, 2, 'oa:worklog:edit', 0, 1, '2026-08-08 17:44:53', '2026-08-08 17:44:53', NULL),
(833, 830, '删除日志', '', NULL, NULL, 3, 2, 'oa:worklog:delete', 0, 1, '2026-08-08 17:44:53', '2026-08-08 17:44:53', NULL),
(835, 871, '日程安排', '/oa/schedule', 'oa/schedule/index', 'CalendarOutlined', 2, 1, 'oa:schedule:list', 1, 1, '2026-08-08 17:44:54', '2026-08-08 17:44:54', NULL),
(836, 835, '新增日程', '', NULL, NULL, 1, 2, 'oa:schedule:add', 0, 1, '2026-08-08 17:44:54', '2026-08-08 17:44:54', NULL),
(837, 835, '编辑日程', '', NULL, NULL, 2, 2, 'oa:schedule:edit', 0, 1, '2026-08-08 17:44:54', '2026-08-08 17:44:54', NULL),
(838, 835, '删除日程', '', NULL, NULL, 3, 2, 'oa:schedule:delete', 0, 1, '2026-08-08 17:44:55', '2026-08-08 17:44:55', NULL),
(840, 872, '会议室管理', '/oa/meeting-room', 'oa/meeting-room/index', 'HomeOutlined', 1, 1, 'oa:meetingroom:list', 1, 1, '2026-08-08 17:44:55', '2026-08-08 17:44:55', NULL),
(841, 840, '新增会议室', '', NULL, NULL, 1, 2, 'oa:meetingroom:add', 0, 1, '2026-08-08 17:44:55', '2026-08-08 17:44:55', NULL),
(842, 840, '编辑会议室', '', NULL, NULL, 2, 2, 'oa:meetingroom:edit', 0, 1, '2026-08-08 17:44:55', '2026-08-08 17:44:55', NULL),
(843, 840, '删除会议室', '', NULL, NULL, 3, 2, 'oa:meetingroom:delete', 0, 1, '2026-08-08 17:44:55', '2026-08-08 17:44:55', NULL),
(845, 871, '会议预订', '/oa/meeting-booking', 'oa/meeting-booking/index', 'TeamOutlined', 3, 1, 'oa:meeting:list', 1, 1, '2026-08-08 17:44:55', '2026-08-08 17:44:55', NULL),
(846, 845, '新增预订', '', NULL, NULL, 1, 2, 'oa:meeting:add', 0, 1, '2026-08-08 17:44:56', '2026-08-08 17:44:56', NULL),
(847, 845, '编辑预订', '', NULL, NULL, 2, 2, 'oa:meeting:edit', 0, 1, '2026-08-08 17:44:56', '2026-08-08 17:44:56', NULL),
(848, 845, '删除预订', '', NULL, NULL, 3, 2, 'oa:meeting:delete', 0, 1, '2026-08-08 17:44:56', '2026-08-08 17:44:56', NULL),
(850, 870, '请假管理', '/oa/leave', 'oa/leave/index', 'CoffeeOutlined', 4, 1, 'oa:leave:list', 1, 1, '2026-08-08 18:16:55', '2026-08-08 18:16:55', NULL),
(851, 850, '新增请假', '', NULL, NULL, 1, 2, 'oa:leave:add', 0, 1, '2026-08-08 18:16:55', '2026-08-08 18:16:55', NULL),
(852, 850, '编辑请假', '', NULL, NULL, 2, 2, 'oa:leave:edit', 0, 1, '2026-08-08 18:16:55', '2026-08-08 18:16:55', NULL),
(853, 850, '删除请假', '', NULL, NULL, 3, 2, 'oa:leave:delete', 0, 1, '2026-08-08 18:16:56', '2026-08-08 18:16:56', NULL),
(860, 872, '表单管理', '/oa/form-template', 'oa/form-template/index', 'FormOutlined', 2, 1, 'oa:form:list', 1, 1, '2026-08-08 18:23:44', '2026-08-08 18:23:44', NULL),
(861, 860, '新建表单', '', NULL, NULL, 1, 2, 'oa:form:add', 0, 1, '2026-08-08 18:23:45', '2026-08-08 18:23:45', NULL),
(862, 860, '编辑表单', '', NULL, NULL, 2, 2, 'oa:form:edit', 0, 1, '2026-08-08 18:23:45', '2026-08-08 18:23:45', NULL),
(863, 860, '删除表单', '', NULL, NULL, 3, 2, 'oa:form:delete', 0, 1, '2026-08-08 18:23:45', '2026-08-08 18:23:45', NULL),
(865, 870, '表单提交', '/oa/form-data', 'oa/form-data/index', 'FileTextOutlined', 5, 1, 'oa:formdata:list', 1, 1, '2026-08-08 18:23:46', '2026-08-08 18:23:46', NULL),
(866, 865, '填写表单', '', NULL, NULL, 1, 2, 'oa:formdata:add', 0, 1, '2026-08-08 18:23:46', '2026-08-08 18:23:46', NULL),
(867, 865, '编辑数据', '', NULL, NULL, 2, 2, 'oa:formdata:edit', 0, 1, '2026-08-08 18:23:46', '2026-08-08 18:23:46', NULL),
(868, 865, '删除数据', '', NULL, NULL, 3, 2, 'oa:formdata:delete', 0, 1, '2026-08-08 18:23:47', '2026-08-08 18:23:47', NULL),
(870, 800, '审批申请', '', NULL, 'AuditOutlined', 1, 0, '', 1, 1, '2026-08-09 09:32:09', '2026-08-09 09:32:09', NULL),
(871, 800, '日常办公', '', NULL, 'ScheduleOutlined', 2, 0, '', 1, 1, '2026-08-09 09:32:09', '2026-08-09 09:32:09', NULL),
(872, 800, '行政管理', '', NULL, 'HomeOutlined', 3, 0, '', 1, 1, '2026-08-09 09:32:10', '2026-08-09 09:32:10', NULL),
(873, 157, '组织架构', '', NULL, 'ApartmentOutlined', 1, 0, '', 1, 1, '2026-08-09 09:32:10', '2026-08-09 09:32:10', NULL),
(874, 157, '考勤绩效', '', NULL, 'ClockCircleOutlined', 2, 0, '', 1, 1, '2026-08-09 09:32:10', '2026-08-09 09:32:10', NULL),
(875, 1, '权限管理', '', NULL, 'SafetyOutlined', 1, 0, '', 1, 1, '2026-08-09 09:32:10', '2026-08-09 09:32:10', NULL),
(876, 1, '系统配置', '', NULL, 'SettingOutlined', 2, 0, '', 1, 1, '2026-08-09 09:32:10', '2026-08-09 09:32:10', NULL),
(877, 1, '日志审计', '', NULL, 'FileSearchOutlined', 3, 0, '', 1, 1, '2026-08-09 09:32:10', '2026-08-09 09:32:10', NULL),
(878, 1, '企业运维', '', NULL, 'AppstoreOutlined', 4, 0, '', 1, 1, '2026-08-09 09:32:10', '2026-08-09 09:32:10', NULL),
(879, 1, '智能助手', '', NULL, 'RobotOutlined', 5, 0, '', 1, 1, '2026-08-09 09:32:11', '2026-08-09 09:32:11', '2026-08-14 10:25:28.463'),
(880, 874, '考勤打卡', '/hrm/attendance', 'hrm/attendance/index', 'ClockCircleOutlined', 1, 1, 'hrm:attendance:list', 1, 1, '2026-08-09 09:33:09', '2026-08-09 09:33:09', NULL),
(881, 874, '招聘管理', '/hrm/recruitment', 'hrm/recruitment/index', 'UserAddOutlined', 3, 1, 'hrm:recruitment:list', 1, 1, '2026-08-09 09:33:09', '2026-08-09 09:33:09', NULL),
(900, 0, '项目管理', '/project', NULL, 'ProfileOutlined', 7, 0, '', 1, 1, '2026-08-06 23:17:35', '2026-08-06 23:17:35', NULL),
(901, 900, '项目列表', '/project/list', 'project/index', 'AppstoreOutlined', 1, 1, 'project:list', 1, 1, '2026-08-06 23:17:35', '2026-08-06 23:17:35', NULL),
(902, 901, '新建项目', '', NULL, NULL, 1, 2, 'project:add', 0, 1, '2026-08-06 23:17:35', '2026-08-06 23:17:35', NULL),
(903, 901, '编辑项目', '', NULL, NULL, 2, 2, 'project:edit', 0, 1, '2026-08-06 23:17:36', '2026-08-06 23:17:36', NULL),
(904, 901, '删除项目', '', NULL, NULL, 3, 2, 'project:delete', 0, 1, '2026-08-06 23:17:36', '2026-08-06 23:17:36', NULL),
(920, 128, '售后工单', '/crm/ticket', 'crm/ticket/index', 'CustomerServiceOutlined', 10, 1, 'crm:ticket:list', 1, 1, '2026-08-07 08:03:45', '2026-08-07 08:03:45', NULL),
(921, 920, '新建工单', '', NULL, NULL, 1, 2, 'crm:ticket:add', 0, 1, '2026-08-07 08:03:45', '2026-08-07 08:03:45', NULL),
(922, 920, '编辑工单', '', NULL, NULL, 2, 2, 'crm:ticket:edit', 0, 1, '2026-08-07 08:03:46', '2026-08-07 08:03:46', NULL),
(923, 920, '删除工单', '', NULL, NULL, 3, 2, 'crm:ticket:delete', 0, 1, '2026-08-07 08:03:46', '2026-08-07 08:03:46', NULL),
(930, 874, '绩效考核', '/hrm/performance', 'hrm/performance/index', 'TrophyOutlined', 2, 1, 'hrm:performance:list', 1, 1, '2026-08-07 08:19:36', '2026-08-07 08:19:36', NULL),
(931, 930, '新增考核', '', NULL, NULL, 1, 2, 'hrm:performance:add', 0, 1, '2026-08-07 08:19:37', '2026-08-07 08:19:37', NULL),
(932, 930, '评审', '', NULL, NULL, 2, 2, 'hrm:performance:review', 0, 1, '2026-08-07 08:19:37', '2026-08-07 08:19:37', NULL),
(940, 170, '固定资产', '/psi/asset', 'psi/asset/index', 'DesktopOutlined', 10, 1, 'psi:asset:list', 1, 1, '2026-08-07 08:19:37', '2026-08-07 08:19:37', NULL),
(941, 940, '新增资产', '', NULL, NULL, 1, 2, 'psi:asset:add', 0, 1, '2026-08-07 08:19:37', '2026-08-07 08:19:37', NULL),
(942, 940, '编辑资产', '', NULL, NULL, 2, 2, 'psi:asset:edit', 0, 1, '2026-08-07 08:19:37', '2026-08-07 08:19:37', NULL),
(943, 940, '删除资产', '', NULL, NULL, 3, 2, 'psi:asset:delete', 0, 1, '2026-08-07 08:19:38', '2026-08-07 08:19:38', NULL),
(960, 111, '官网配置', '/cms/homepage-config', 'cms/homepage-config/index', 'DesktopOutlined', 5, 1, 'system:homepage:list', 1, 1, '2026-08-11 10:19:21', '2026-08-18 11:27:15.253', NULL),
(961, 960, '板块开关', NULL, NULL, NULL, 1, 2, 'system:homepage:toggle', 1, 1, '2026-08-11 10:19:29', '2026-08-11 10:19:29', NULL),
(962, 960, '精选同步', NULL, NULL, NULL, 2, 2, 'system:homepage:sync', 1, 1, '2026-08-11 10:19:29', '2026-08-11 10:19:29', NULL),
(963, 960, '精选移除', NULL, NULL, NULL, 3, 2, 'system:homepage:remove', 1, 1, '2026-08-11 10:19:29', '2026-08-11 10:19:29', NULL),
(964, 128, '客户公海', '/crm/customer-sea', 'crm/customer-sea/index', NULL, 2, 1, 'crm:customer:pick', 1, 1, NULL, NULL, NULL),
(965, 350, '线索公海', '/crm/lead-sea', 'crm/lead-sea/index', NULL, 2, 1, 'crm:lead:pick', 1, 1, NULL, NULL, NULL);

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(980, 0, '营销', '', NULL, 'RocketOutlined', 2, 0, '', 1, 1, '2026-08-19 17:44:25.602', '2026-08-20 21:19:08.245', NULL),
(981, 980, '渠道账号', '/marketing/account', 'marketing/account/index', 'ApiOutlined', 1, 1, 'marketing:account:list', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(982, 980, '同步日志', '/marketing/log', 'marketing/log/index', 'FileTextOutlined', 2, 1, 'marketing:log:list', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(990, 981, '新增渠道账号', NULL, NULL, NULL, 1, 2, 'marketing:account:add', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(991, 981, '编辑渠道账号', NULL, NULL, NULL, 2, 2, 'marketing:account:edit', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(992, 981, '删除渠道账号', NULL, NULL, NULL, 3, 2, 'marketing:account:delete', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(993, 981, 'OAuth 授权', NULL, NULL, NULL, 4, 2, 'marketing:account:authorize', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(994, 981, '立即同步', NULL, NULL, NULL, 5, 2, 'marketing:account:sync', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(995, 982, '查看详情', NULL, NULL, NULL, 1, 2, 'marketing:log:detail', 1, 1, '2026-08-19 17:44:25.602', '2026-08-19 17:44:25.602', NULL),
(1000, 0, '商城管理', '', NULL, 'ShoppingCartOutlined', 6, 0, '', 1, 1, '2026-08-20 22:44:04.294', '2026-08-20 22:44:04.294', NULL),
(1001, 1000, '商城订单', '/mall/order', 'mall/order/index', 'ShoppingCartOutlined', 1, 1, 'mall:order:list', 1, 1, '2026-08-20 22:44:04.294', '2026-08-20 22:44:04.294', NULL),
(1002, 1001, '确认订单', NULL, NULL, NULL, 1, 2, 'mall:order:confirm', 1, 1, '2026-08-20 22:44:04.294', '2026-08-20 22:44:04.294', NULL),
(1003, 1001, '完成订单', NULL, NULL, NULL, 2, 2, 'mall:order:finish', 1, 1, '2026-08-20 22:44:04.294', '2026-08-20 22:44:04.294', NULL),
(1004, 1001, '取消订单', NULL, NULL, NULL, 3, 2, 'mall:order:cancel', 1, 1, '2026-08-20 22:44:04.294', '2026-08-20 22:44:04.294', NULL),
(1005, 1001, '生成销售单', NULL, NULL, NULL, 4, 2, 'mall:order:generate', 1, 1, '2026-08-20 22:44:04.294', '2026-08-20 22:44:04.294', NULL),
(2100, 850, '请假审批', '', NULL, '', 1, 2, '', 1, 1, NULL, NULL, NULL),
(2101, 874, '加班审批', '', NULL, '', 1, 2, '', 1, 1, NULL, NULL, NULL),
(2102, 801, '报销打款', '', NULL, '', 5, 2, '', 1, 1, NULL, NULL, NULL),
(2103, 820, '借款还清', '', NULL, '', 5, 2, '', 1, 1, NULL, NULL, NULL),
(2200, 111, '访问统计', '/cms/track', 'cms/track/index', 'FundOutlined', 6, 1, 'cms:track:list', 1, 1, '2026-09-22 12:05:53', '2026-09-22 12:05:53', NULL),
(2210, 980, 'GEO 监测', '/marketing/geo', 'marketing/geo/index', 'GlobalOutlined', 3, 1, 'marketing:geo:list', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2211, 2210, '手动监测', NULL, NULL, NULL, 1, 2, 'marketing:geo:run', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2212, 2210, '新增提示词', NULL, NULL, NULL, 2, 2, 'marketing:geo:prompt:add', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2213, 2210, '编辑提示词', NULL, NULL, NULL, 3, 2, 'marketing:geo:prompt:edit', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2214, 2210, '删除提示词', NULL, NULL, NULL, 4, 2, 'marketing:geo:prompt:delete', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2215, 2210, '新增平台', NULL, NULL, NULL, 5, 2, 'marketing:geo:platform:add', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2216, 2210, '编辑平台', NULL, NULL, NULL, 6, 2, 'marketing:geo:platform:edit', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2217, 2210, '删除平台', NULL, NULL, NULL, 7, 2, 'marketing:geo:platform:delete', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2218, 2210, '导出明细', NULL, NULL, NULL, 8, 2, 'marketing:geo:export', 1, 1, '2026-10-11 13:17:33.870', '2026-10-11 13:17:33.870', NULL),
(2220, 2210, '新增选题', NULL, NULL, NULL, 11, 2, 'marketing:geo:topic:add', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2221, 2210, '编辑选题', NULL, NULL, NULL, 12, 2, 'marketing:geo:topic:edit', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2222, 2210, '审批选题', NULL, NULL, NULL, 13, 2, 'marketing:geo:topic:review', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2223, 2210, '删除选题', NULL, NULL, NULL, 14, 2, 'marketing:geo:topic:delete', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2224, 2210, '新增稿件', NULL, NULL, NULL, 15, 2, 'marketing:geo:source:add', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2225, 2210, '编辑稿件', NULL, NULL, NULL, 16, 2, 'marketing:geo:source:edit', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2226, 2210, '删除稿件', NULL, NULL, NULL, 17, 2, 'marketing:geo:source:delete', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2227, 2210, '推送公众号', NULL, NULL, NULL, 18, 2, 'marketing:geo:source:push', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2228, 2210, '直接发布', NULL, NULL, NULL, 19, 2, 'marketing:geo:source:publish', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2229, 2210, '生成分发稿', NULL, NULL, NULL, 20, 2, 'marketing:geo:source:variant', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2230, 2210, '手动产稿', NULL, NULL, NULL, 21, 2, 'marketing:geo:source:generate', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2231, 2210, '抖音账号', NULL, NULL, NULL, 22, 2, 'marketing:geo:douyin:manage', 1, 1, '2026-10-12 12:55:28.053', '2026-10-12 12:55:28.053', NULL),
(2240, 112, '推送搜索引擎', NULL, NULL, NULL, 16, 2, 'cms:article:push', 1, 1, '2026-10-24 13:13:08.276', '2026-10-24 13:13:08.276', NULL),
(2241, 132, '审批转办', '', '', '', 3, 2, 'approval:todo:transfer', 1, 1, '2026-11-05 21:25:22.167', '2026-11-05 21:25:22.167', NULL),
(2242, 173, '库存盘点', '/psi/stocktake', 'psi/stocktake/index', 'FileSearchOutlined', 4, 1, 'psi:stocktake:list', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2243, 2242, '新增盘点', '', '', '', 0, 2, 'psi:stocktake:add', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2244, 2242, '确认盘点', '', '', '', 0, 2, 'psi:stocktake:confirm', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2245, 2242, '作废盘点', '', '', '', 0, 2, 'psi:stocktake:cancel', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2246, 2242, '删除盘点', '', '', '', 0, 2, 'psi:stocktake:delete', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2247, 173, '库存调拨', '/psi/stocktransfer', 'psi/stocktransfer/index', 'SwapOutlined', 5, 1, 'psi:stocktransfer:list', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2248, 2247, '新增调拨', '', '', '', 0, 2, 'psi:stocktransfer:add', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2249, 2247, '执行调拨', '', '', '', 0, 2, 'psi:stocktransfer:execute', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2250, 2247, '作废调拨', '', '', '', 0, 2, 'psi:stocktransfer:cancel', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2251, 2247, '删除调拨', '', '', '', 0, 2, 'psi:stocktransfer:delete', 1, 1, '2026-11-05 21:53:30.763', '2026-11-05 21:53:30.763', NULL),
(2252, 874, '排班管理', '/hrm/schedule', 'hrm/schedule/index', 'CalendarOutlined', 2, 1, 'hrm:schedule:list', 1, 1, '2026-11-05 22:26:47.897', '2026-11-05 22:26:47.897', NULL),
(2253, 2252, '排班维护', '', '', '', 0, 2, 'hrm:schedule:add', 1, 1, '2026-11-05 22:26:47.897', '2026-11-05 22:26:47.897', NULL),
(2254, 2252, '排班编辑', '', '', '', 0, 2, 'hrm:schedule:edit', 1, 1, '2026-11-05 22:26:47.897', '2026-11-05 22:26:47.897', NULL),
(2255, 2252, '排班删除', '', '', '', 0, 2, 'hrm:schedule:delete', 1, 1, '2026-11-05 22:26:47.897', '2026-11-05 22:26:47.897', NULL),
(2256, 874, '薪酬设置', '/hrm/payroll-config', 'hrm/payroll-config/index', 'MoneyCollectOutlined', 6, 1, 'hrm:payroll-config:list', 1, 1, '2026-11-06 03:02:16.119', '2026-11-06 03:02:16.119', NULL),
(2257, 2256, '薪酬配置新增', '', '', '', 0, 2, 'hrm:payroll-config:add', 1, 1, '2026-11-06 03:02:16.119', '2026-11-06 03:02:16.119', NULL),
(2258, 2256, '薪酬配置编辑', '', '', '', 0, 2, 'hrm:payroll-config:edit', 1, 1, '2026-11-06 03:02:16.119', '2026-11-06 03:02:16.119', NULL),
(2259, 2256, '薪酬配置删除', '', '', '', 0, 2, 'hrm:payroll-config:delete', 1, 1, '2026-11-06 03:02:16.119', '2026-11-06 03:02:16.119', NULL),
(2280, 0, '开放集成', '/open', NULL, 'ApiOutlined', 90, 0, '', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2281, 2280, 'Webhook 订阅', '/open/webhook', 'open/webhook/index', 'ApiOutlined', 1, 1, 'open:webhook:list', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2282, 2280, '投递日志', '/open/webhooklog', 'open/webhooklog/index', 'ProfileOutlined', 2, 1, 'open:webhooklog:list', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2290, 2281, '新增Webhook', NULL, NULL, NULL, 1, 2, 'open:webhook:add', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2291, 2281, '编辑Webhook', NULL, NULL, NULL, 2, 2, 'open:webhook:edit', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2292, 2281, '删除Webhook', NULL, NULL, NULL, 3, 2, 'open:webhook:delete', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2293, 2281, '启停Webhook', NULL, NULL, NULL, 4, 2, 'open:webhook:status', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2294, 2282, '重试投递', NULL, NULL, NULL, 1, 2, 'open:webhooklog:retry', 1, 1, '2026-11-06 21:01:27.293', '2026-11-06 21:01:27.293', NULL),
(2295, 741, '重建索引', '', '', '', 5, 2, 'kb:document:reindex', 1, 1, '2026-11-08 22:04:09.917', '2026-11-08 22:04:09.917', NULL),
(2296, 2210, '质检稿件', '', '', '', 0, 2, 'marketing:geo:source:qc', 1, 1, '2026-11-08 22:18:04.791', '2026-11-08 22:18:04.791', NULL),
(2297, 112, '文章版本管理', '', '', '', 17, 2, 'cms:article:version', 1, 1, '2026-11-10 11:28:23.373', '2026-11-10 11:28:23.373', NULL),
(2300, 800, '用车管理', '/oa/vehicle', 'oa/vehicle/index', 'CarOutlined', 13, 1, 'oa:vehicle:list', 1, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2301, 800, '印章管理', '/oa/seal', 'oa/seal/index', 'StampOutlined', 14, 1, 'oa:seal:list', 1, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2302, 2300, '新增车辆', '', NULL, NULL, 1, 2, 'oa:vehicle:add', 0, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2303, 2300, '编辑车辆', '', NULL, NULL, 2, 2, 'oa:vehicle:edit', 0, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2304, 2300, '删除车辆', '', NULL, NULL, 3, 2, 'oa:vehicle:delete', 0, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2305, 2300, '归还车辆', '', NULL, NULL, 4, 2, 'oa:vehicle:return', 0, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2306, 2301, '新增印章', '', NULL, NULL, 1, 2, 'oa:seal:add', 0, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2307, 2301, '编辑印章', '', NULL, NULL, 2, 2, 'oa:seal:edit', 0, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2308, 2301, '删除印章', '', NULL, NULL, 3, 2, 'oa:seal:delete', 0, 1, '2026-11-11 10:52:30', '2026-11-11 10:52:30', NULL),
(2316, 0, 'AI 助手', '/ai', '', 'RobotOutlined', 6, 0, '', 1, 1, '2026-11-11 10:53:13.869', '2026-11-11 10:53:13.869', NULL),
(2317, 2316, 'AI 对话', '/ai/chat', 'ai/chat/index', '', 1, 1, '', 1, 1, '2026-11-11 10:53:13.869', '2026-11-11 10:53:13.869', NULL);

DROP TABLE IF EXISTS `sys_menu_api`;

CREATE TABLE `sys_menu_api` (
  `sys_menu_id` bigint unsigned NOT NULL COMMENT '菜单ID',
  `sys_api_id` bigint unsigned NOT NULL COMMENT 'API ID',
  PRIMARY KEY (`sys_menu_id`,`sys_api_id`),
  KEY `fk_sys_menu_api_sys_api` (`sys_api_id`),
  CONSTRAINT `fk_sys_menu_api_sys_api` FOREIGN KEY (`sys_api_id`) REFERENCES `sys_api` (`id`),
  CONSTRAINT `fk_sys_menu_api_sys_menu` FOREIGN KEY (`sys_menu_id`) REFERENCES `sys_menu` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='菜单-API关联表';

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(2, 1),
(21, 2),
(20, 3),
(22, 3),
(22, 4),
(23, 5),
(3, 6),
(31, 7),
(30, 8),
(32, 8),
(32, 9),
(33, 10),
(32, 11),
(40, 13),
(42, 13),
(42, 14),
(43, 15),
(7, 20),
(70, 21),
(71, 22),
(72, 23),
(5, 24),
(51, 25),
(50, 26),
(52, 27),
(50, 28),
(6, 29),
(6, 30),
(60, 31),
(61, 32),
(112, 33),
(113, 34),
(112, 35),
(114, 36),
(115, 37),
(116, 38),
(117, 39),
(112, 40),
(116, 40),
(116, 41),
(118, 42),
(119, 43),
(120, 44),
(121, 45),
(120, 46),
(122, 47),
(123, 48),
(124, 49),
(125, 50),
(112, 51),
(124, 51),
(124, 52),
(126, 53),
(127, 54),
(630, 55),
(76, 56),
(76, 57),
(89, 58),
(90, 59),
(89, 60),
(93, 61),
(89, 62),
(93, 63),
(89, 64),
(91, 65),
(92, 66),
(89, 67),
(74, 68),
(105, 68),
(106, 69),
(107, 70),
(108, 71),
(101, 72),
(74, 74),
(100, 74),
(100, 75),
(102, 76),
(104, 77),
(102, 78),
(103, 79),
(102, 80),
(74, 81),
(183, 81),
(188, 81),
(75, 82),
(74, 83),
(76, 84),
(74, 85),
(76, 86),
(77, 87),
(74, 88),
(78, 89),
(79, 90),
(80, 91),
(82, 92),
(81, 93),
(83, 94),
(83, 95);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(84, 96),
(83, 97),
(83, 98),
(76, 99),
(82, 99),
(74, 100),
(83, 101),
(83, 102),
(84, 103),
(85, 104),
(86, 105),
(85, 106),
(85, 107),
(87, 108),
(88, 109),
(87, 110),
(85, 111),
(94, 112),
(94, 113),
(95, 114),
(94, 115),
(94, 116),
(95, 117),
(96, 120),
(175, 120),
(180, 120),
(183, 120),
(188, 120),
(193, 120),
(97, 121),
(96, 122),
(98, 123),
(99, 124),
(85, 127),
(109, 127),
(110, 128),
(100, 129),
(133, 130),
(134, 133),
(138, 134),
(139, 135),
(138, 136),
(141, 137),
(140, 138),
(136, 139),
(132, 140),
(135, 140),
(136, 140),
(137, 141),
(135, 142),
(132, 143),
(156, 144),
(151, 145),
(152, 146),
(151, 147),
(153, 148),
(154, 149),
(155, 150),
(144, 151),
(143, 152),
(143, 153),
(143, 154),
(143, 155),
(143, 156),
(143, 157),
(145, 158),
(143, 159),
(146, 160),
(147, 161),
(146, 164),
(148, 165),
(150, 166),
(149, 167),
(149, 168),
(199, 169),
(200, 170),
(175, 171),
(180, 171),
(183, 171),
(188, 171),
(191, 171),
(192, 171),
(193, 171),
(203, 171),
(199, 172),
(201, 173),
(202, 174),
(195, 175),
(196, 176),
(175, 177),
(180, 177),
(195, 178),
(197, 179),
(198, 180),
(175, 181),
(176, 182);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(175, 183),
(177, 184),
(178, 185),
(179, 186),
(180, 187),
(181, 188),
(180, 189),
(182, 190),
(183, 191),
(184, 192),
(183, 193),
(185, 194),
(186, 195),
(187, 196),
(188, 197),
(189, 198),
(188, 199),
(190, 200),
(193, 201),
(194, 202),
(193, 203),
(193, 204),
(194, 205),
(193, 206),
(300, 208),
(73, 211),
(158, 212),
(159, 213),
(158, 214),
(158, 215),
(160, 216),
(161, 217),
(166, 218),
(167, 219),
(166, 220),
(168, 221),
(169, 222),
(166, 223),
(162, 224),
(163, 225),
(162, 226),
(162, 227),
(164, 228),
(165, 229),
(203, 230),
(203, 231),
(191, 232),
(192, 233),
(204, 234),
(205, 235),
(204, 237),
(206, 238),
(208, 239),
(207, 240),
(212, 245),
(213, 246),
(310, 300),
(320, 301),
(311, 302),
(321, 303),
(322, 304),
(312, 305),
(323, 306),
(313, 307),
(313, 308),
(351, 350),
(360, 351),
(351, 352),
(361, 353),
(362, 354),
(364, 355),
(363, 356),
(365, 357),
(366, 358),
(352, 359),
(370, 360),
(352, 361),
(371, 362),
(372, 363),
(371, 364),
(371, 365),
(373, 366),
(630, 410),
(640, 420),
(641, 421),
(745, 442),
(745, 443),
(745, 444),
(745, 445),
(741, 446),
(741, 447),
(741, 448),
(741, 449),
(741, 450),
(741, 451),
(741, 452),
(801, 453);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(801, 454),
(801, 455),
(801, 456),
(801, 457),
(810, 458),
(810, 459),
(810, 460),
(810, 461),
(810, 462),
(820, 463),
(820, 464),
(820, 465),
(820, 466),
(820, 467),
(830, 468),
(830, 469),
(830, 470),
(830, 471),
(830, 472),
(835, 473),
(835, 474),
(835, 475),
(835, 476),
(835, 477),
(835, 478),
(840, 479),
(840, 480),
(840, 481),
(840, 482),
(840, 483),
(845, 484),
(845, 485),
(845, 486),
(845, 487),
(845, 488),
(860, 489),
(860, 490),
(860, 491),
(860, 492),
(860, 493),
(860, 494),
(865, 495),
(865, 496),
(865, 497),
(865, 498),
(865, 499),
(850, 500),
(850, 501),
(981, 510),
(990, 511),
(991, 512),
(992, 513),
(993, 514),
(994, 515),
(982, 516),
(995, 517),
(1001, 520),
(1001, 521),
(1002, 522),
(1003, 522),
(1004, 522),
(1005, 523),
(73, 524),
(73, 525),
(73, 526),
(157, 527),
(157, 528),
(157, 529),
(300, 530),
(170, 531),
(170, 532),
(542, 539),
(542, 540),
(542, 541),
(542, 542),
(542, 543),
(542, 544),
(89, 545),
(89, 546),
(89, 547),
(89, 548),
(89, 549),
(74, 550),
(74, 551),
(74, 552),
(96, 554),
(96, 555),
(96, 556),
(96, 557),
(920, 561),
(920, 562),
(920, 563),
(920, 564),
(920, 565),
(920, 566),
(314, 568),
(314, 569),
(314, 570),
(314, 571),
(2100, 575);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(2101, 576),
(880, 577),
(880, 578),
(157, 582),
(157, 583),
(157, 584),
(157, 585),
(157, 586),
(157, 587),
(881, 589),
(881, 590),
(881, 591),
(881, 592),
(881, 593),
(881, 594),
(881, 595),
(881, 596),
(930, 604),
(930, 605),
(930, 607),
(930, 608),
(930, 609),
(2102, 611),
(2103, 612),
(901, 614),
(901, 615),
(901, 616),
(901, 617),
(901, 618),
(901, 619),
(901, 620),
(901, 621),
(901, 622),
(901, 623),
(940, 629),
(940, 630),
(940, 631),
(940, 632),
(940, 633),
(720, 636),
(720, 637),
(720, 638),
(720, 639),
(4, 643),
(4, 644),
(5, 645),
(7, 646),
(3, 647),
(3, 648),
(960, 649),
(960, 650),
(960, 651),
(960, 652),
(930, 658),
(881, 659),
(2210, 660),
(2212, 661),
(2213, 662),
(2214, 663),
(2210, 664),
(2215, 665),
(2216, 666),
(2217, 667),
(2211, 668),
(2210, 669),
(2218, 671),
(2218, 672),
(2419, 674),
(2210, 673),
(2210, 690),
(2220, 691),
(2221, 692),
(2223, 693),
(2222, 694),
(2222, 695),
(2210, 696),
(2224, 697),
(2225, 698),
(2226, 699),
(2227, 700),
(2228, 701),
(2228, 702),
(2229, 703),
(2230, 704),
(2230, 705),
(2231, 706),
(2231, 707),
(2231, 708),
(2231, 709),
(2228, 710),
(2240, 720),
(2240, 721),
(2240, 722),
(2281, 780),
(2290, 781),
(2281, 782),
(2291, 783),
(2292, 784),
(2293, 785),
(2282, 786);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(2294, 787),
(2280, 788),
(2281, 788),
(2280, 789),
(2297, 792),
(2297, 793),
(2300, 796),
(2302, 797),
(2300, 798),
(2303, 799),
(2304, 800),
(2300, 801),
(2302, 802),
(2300, 803),
(2303, 804),
(2304, 805),
(2305, 806),
(2301, 807),
(2306, 808),
(2301, 809),
(2307, 810),
(2308, 811),
(2301, 812),
(2306, 813),
(2301, 814),
(2307, 815),
(2308, 816);

DROP TABLE IF EXISTS `sys_module_field`;

CREATE TABLE `sys_module_field` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `form_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '所属表单ID',
  `internal_key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '字段内置Key',
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段名称',
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字段类型',
  `mobile` tinyint DEFAULT '0' COMMENT '是否移动端',
  `pos` bigint DEFAULT '0' COMMENT '排序',
  `readable` tinyint DEFAULT '1' COMMENT '是否可见',
  `editable` tinyint DEFAULT '1' COMMENT '是否可编辑',
  `convert_target_field` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '转化映射目标字段ID(线索字段→客户字段)',
  PRIMARY KEY (`id`),
  KEY `idx_form` (`form_id`),
  KEY `idx_form_internal` (`internal_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字段定义(主信息)';

INSERT INTO `sys_module_field` (`id`, `form_id`, `internal_key`, `name`, `type`, `mobile`, `pos`, `readable`, `editable`, `convert_target_field`) VALUES
('0bc679ee437041968eb413825d3142ec', 'f_customer', '', '下拉单选', 'SELECT', 0, 50, 1, 1, NULL),
('0d9f66dadc0149049ac901ded8b901da', 'f_lead', '', '日期时间', 'DATE_TIME', 0, 20, 1, 1, ''),
('30c1d2acb8b0431e891b4ff05ed6a259', 'f_customer', '', '多行文本', 'TEXTAREA', 0, 130, 1, 1, ''),
('30f60cdf31bf43fcbab0eaafba99498b', 'f_contract', '', '多行文本', 'TEXTAREA', 0, 10, 1, 1, NULL),
('5cf9f8a475df484e89d626abc3414edd', 'f_lead', '', '人员(多选)', 'MEMBER_MULTIPLE', 0, 30, 1, 1, ''),
('793ca532ca8741038134d9ec4c3e2e36', 'f_customer', 'customer_source', '客户来源', 'SELECT', 0, 120, 1, 1, NULL),
('7be87c5453af44f78997b8ebc47df8f2', 'f_lead', '', '单行文本', 'INPUT', 0, 10, 1, 1, ''),
('9289cff54abc412f9c1f3a44af2c4854', 'f_customer', '', '报价明细', 'SUB_PRICE', 0, 140, 1, 1, ''),
('cf_address', 'f_customer', 'address', '详细地址', 'TEXTAREA', 1, 30, 1, 1, NULL),
('cf_email', 'f_customer', 'email', '邮箱', 'INPUT', 1, 20, 1, 1, NULL),
('cf_phone', 'f_customer', 'phone', '电话', 'PHONE', 1, 10, 1, 1, NULL),
('cf_website', 'f_customer', 'website', '网址', 'INPUT', 1, 40, 1, 1, NULL),
('d60d43695df94796be4cfb97e8c99f78', 'f_lead', '', '多行文本', 'TEXTAREA', 0, 40, 1, 1, ''),
('e18ba077edca4265a61502385aab2eeb', 'f_opportunity', '', '单行文本', 'INPUT', 0, 10, 1, 1, NULL);

DROP TABLE IF EXISTS `sys_module_field_blob`;

CREATE TABLE `sys_module_field_blob` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `prop` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '字段属性JSON',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字段定义的大属性(选项/校验/默认值/联动规则,JSON)';

INSERT INTO `sys_module_field_blob` (`id`, `prop`) VALUES
('1c4d07420dfe478985f2fa8c08f8edfe', ''),
('22070275a43d4f238ccea082cc8a2068', ''),
('30c1d2acb8b0431e891b4ff05ed6a259', ''),
('30f60cdf31bf43fcbab0eaafba99498b', ''),
('3465e0fd83294e3a9b4de0928e48cd83', ''),
('5cf9f8a475df484e89d626abc3414edd', ''),
('610ff68b397f4960833c506f2efb7e76', ''),
('6bb2ced8952b4deb94eaed92eefa0beb', ''),
('8018c30b795c429f99e88121f68cee39', ''),
('905055ff391b4a618b1fb3bc5d05fd7d', ''),
('97e3c4c72dfd48899757ca9fb58ef825', ''),
('cf_address', ''),
('d60d43695df94796be4cfb97e8c99f78', ''),
('dd9fd8831322454f926633eaab247cb6', '');

DROP TABLE IF EXISTS `sys_module_form`;

CREATE TABLE `sys_module_form` (
  `id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '主键ID',
  `form_key` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '模块标识',
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '表单名称',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_module_form_form_key` (`form_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='模块表单配置';

INSERT INTO `sys_module_form` (`id`, `form_key`, `name`) VALUES
('f_contract', 'CONTRACT', '合同'),
('f_customer', 'CUSTOMER', '客户'),
('f_follow_up_record', 'FOLLOW_UP_RECORD', '跟进记录'),
('f_lead', 'LEAD', '线索'),
('f_opportunity', 'OPPORTUNITY', '商机'),
('f_product', 'PRODUCT', '产品');

DROP TABLE IF EXISTS `sys_oauth_config`;

CREATE TABLE `sys_oauth_config` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `provider` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '渠道(wecom/ding/feishu)',
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '显示名称(如''企业微信扫码登录'')',
  `enabled` tinyint DEFAULT '0' COMMENT '是否启用(1启用0禁用)',
  `app_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '应用ID(corp_id/app_key)',
  `app_secret` varchar(256) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '应用Secret(脱敏,不返回)',
  `agent_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'AgentID(企业微信用)',
  `redirect_uri` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '扫码登录回调地址',
  `extra` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '扩展配置JSON',
  `sort` bigint DEFAULT '0' COMMENT '排序号',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_oauth_config_provider` (`provider`),
  KEY `idx_sys_oauth_config_enabled` (`enabled`),
  KEY `idx_sys_oauth_config_created_at` (`created_at`),
  KEY `idx_sys_oauth_config_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='第三方登录配置';

DROP TABLE IF EXISTS `sys_operation_log`;

CREATE TABLE `sys_operation_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `trace_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '链路ID，关联应用日志',
  `user_id` bigint unsigned DEFAULT NULL COMMENT '操作人ID',
  `username` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '操作人用户名(冗余存储)',
  `role_codes` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '操作人角色快照(逗号分隔)',
  `module` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '所属模块(取自sys_api.group)',
  `action` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '操作描述(取自sys_api.description)',
  `method` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'HTTP方法',
  `route` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '路由模板',
  `path` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '实际请求路径',
  `target_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '目标资源ID',
  `req_params` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '请求参数(脱敏+截断)',
  `resp_params` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '响应参数(脱敏+截断)',
  `status` bigint DEFAULT NULL COMMENT 'HTTP状态码',
  `biz_code` bigint DEFAULT NULL COMMENT '业务返回码',
  `success` tinyint(1) DEFAULT NULL COMMENT '是否成功',
  `error_msg` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '失败信息',
  `client_ip` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '客户端IP',
  `user_agent` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'User-Agent',
  `latency_ms` bigint DEFAULT NULL COMMENT '耗时(毫秒)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_operation_log_user_id` (`user_id`),
  KEY `idx_sys_operation_log_module` (`module`),
  KEY `idx_sys_operation_log_success` (`success`),
  KEY `idx_sys_operation_log_client_ip` (`client_ip`),
  KEY `idx_sys_operation_log_created_at` (`created_at`),
  KEY `idx_sys_operation_log_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=7569 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='操作审计日志，记录一次写操作（或登录/登出）';

DROP TABLE IF EXISTS `sys_role`;

CREATE TABLE `sys_role` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '名称',
  `code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '编码',
  `sort` bigint DEFAULT '0' COMMENT '排序号',
  `status` tinyint DEFAULT '1' COMMENT '1-正常 0-禁用',
  `data_scope` tinyint NOT NULL DEFAULT '1' COMMENT '数据权限范围 1全部 3本部门 4本部门及子部门 5仅本人',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_role_code` (`code`),
  KEY `idx_sys_role_created_at` (`created_at`),
  KEY `idx_sys_role_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色';

INSERT INTO `sys_role` (`id`, `name`, `code`, `sort`, `status`, `data_scope`, `remark`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '超级管理员', 'super_admin', 0, 1, 1, '超级管理员，拥有所有权限', '2026-08-03 11:08:19.080', '2026-09-11 12:11:27.461', NULL),
(2, 'MCP测试销售', 'del#2#MCP_SALES_TEST', 0, 1, 1, 'MCP创建的测试角色', '2026-08-05 14:19:55.694', '2026-08-05 14:20:07.475', '2026-08-05 14:20:07.477'),
(3, '销售', 'sale', 0, 1, 5, '', '2026-08-06 10:16:05.616', '2026-09-10 10:22:46.717', NULL),
(4, '销售经理', 'sales_manager', 0, 1, 4, '负责销售团队管理', '2026-08-06 17:53:51.651', '2026-09-10 10:22:46.967', NULL),
(5, '财务', 'finance', 0, 1, 3, '负责财务与回款管理', '2026-08-06 17:53:51.973', '2026-09-10 10:22:47.231', NULL),
(6, '人事专员', 'hr', 0, 1, 3, '负责员工与考勤管理', '2026-08-06 17:53:52.256', '2026-09-10 10:22:47.475', NULL),
(7, '采购专员', 'purchaser', 0, 1, 3, '负责采购与库存管理', '2026-08-06 17:53:52.545', '2026-09-10 10:22:47.724', NULL),
(8, '测试角色', 'test_role', 0, 0, 1, '', '2026-08-10 15:15:22.825', '2026-08-17 16:29:06.475', NULL),
(9, '销售总监', 'sales_director', 0, 1, 4, NULL, '2026-08-16 23:15:12', '2026-09-10 10:22:47.947', NULL),
(10, '普通员工', 'employee', 0, 1, 5, NULL, '2026-08-16 23:15:12', '2026-09-10 10:22:48.208', NULL),
(11, '1', 'del#11#11', 0, 1, 1, '', '2026-08-17 15:25:47.942', '2026-08-17 15:32:51.441', '2026-08-17 15:32:51.443'),
(12, '22', 'del#12#22', 0, 1, 3, '', '2026-08-17 15:25:59.048', '2026-08-17 15:38:03.661', '2026-08-17 15:38:03.663'),
(13, '3', 'del#13#33', 0, 1, 1, '', '2026-08-17 15:31:07.279', '2026-08-17 15:38:06.752', '2026-08-17 15:38:06.754'),
(14, '演示账号', 'demo', 99, 1, 5, '公开演示账号标记：禁止签发 API Key 与 MCP 调用', '2026-10-12 09:27:22.798', '2026-10-12 09:27:22.798', NULL);

DROP TABLE IF EXISTS `sys_role_menu`;

CREATE TABLE `sys_role_menu` (
  `sys_role_id` bigint unsigned NOT NULL COMMENT '角色ID',
  `sys_menu_id` bigint unsigned NOT NULL COMMENT '菜单ID',
  PRIMARY KEY (`sys_role_id`,`sys_menu_id`),
  KEY `fk_sys_role_menu_sys_menu` (`sys_menu_id`),
  CONSTRAINT `fk_sys_role_menu_sys_menu` FOREIGN KEY (`sys_menu_id`) REFERENCES `sys_menu` (`id`),
  CONSTRAINT `fk_sys_role_menu_sys_role` FOREIGN KEY (`sys_role_id`) REFERENCES `sys_role` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色-菜单关联表';

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 1),
(1, 2),
(1, 3),
(1, 4),
(1, 5),
(1, 6),
(1, 7),
(1, 20),
(1, 21),
(1, 22),
(1, 23),
(1, 24),
(1, 30),
(1, 31),
(1, 32),
(1, 33),
(1, 40),
(1, 41),
(1, 42),
(1, 43),
(1, 50),
(1, 51),
(1, 52),
(1, 60),
(1, 61),
(1, 70),
(1, 71),
(1, 72),
(1, 73),
(3, 73),
(4, 73),
(5, 73),
(8, 73),
(9, 73),
(1, 74),
(3, 74),
(4, 74),
(8, 74),
(9, 74),
(1, 75),
(3, 75),
(4, 75),
(8, 75),
(9, 75),
(1, 76),
(3, 76),
(4, 76),
(8, 76),
(9, 76),
(1, 77),
(3, 77),
(4, 77),
(8, 77),
(9, 77),
(1, 78),
(3, 78),
(4, 78),
(8, 78),
(9, 78),
(1, 79),
(3, 79),
(4, 79),
(8, 79),
(9, 79),
(1, 80),
(3, 80),
(4, 80),
(8, 80),
(9, 80),
(1, 81),
(3, 81),
(4, 81),
(8, 81),
(9, 81),
(1, 82),
(3, 82),
(4, 82),
(8, 82),
(9, 82),
(1, 83),
(3, 83),
(4, 83),
(8, 83),
(9, 83),
(1, 84),
(3, 84),
(4, 84),
(8, 84),
(9, 84),
(1, 85),
(3, 85),
(4, 85),
(8, 85),
(9, 85),
(1, 86),
(3, 86),
(4, 86),
(8, 86),
(9, 86),
(1, 87);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(3, 87),
(4, 87),
(8, 87),
(9, 87),
(1, 88),
(3, 88),
(4, 88),
(8, 88),
(9, 88),
(1, 89),
(3, 89),
(4, 89),
(5, 89),
(8, 89),
(9, 89),
(1, 90),
(3, 90),
(4, 90),
(8, 90),
(9, 90),
(1, 91),
(3, 91),
(4, 91),
(8, 91),
(9, 91),
(1, 92),
(3, 92),
(4, 92),
(8, 92),
(9, 92),
(1, 93),
(3, 93),
(4, 93),
(5, 93),
(8, 93),
(9, 93),
(1, 94),
(3, 94),
(4, 94),
(5, 94),
(8, 94),
(9, 94),
(1, 95),
(3, 95),
(4, 95),
(5, 95),
(8, 95),
(9, 95),
(1, 96),
(8, 96),
(9, 96),
(1, 97),
(8, 97),
(9, 97),
(1, 98),
(8, 98),
(9, 98),
(1, 99),
(8, 99),
(9, 99),
(1, 100),
(3, 100),
(4, 100),
(8, 100),
(9, 100),
(1, 101),
(3, 101),
(4, 101),
(8, 101),
(9, 101),
(1, 102),
(3, 102),
(4, 102),
(8, 102),
(9, 102),
(1, 103),
(3, 103),
(4, 103),
(8, 103),
(9, 103),
(1, 104),
(3, 104),
(4, 104),
(8, 104),
(9, 104),
(1, 105),
(8, 105),
(9, 105),
(1, 106),
(8, 106),
(9, 106),
(1, 107),
(8, 107),
(9, 107),
(1, 108),
(8, 108),
(9, 108),
(1, 109),
(8, 109),
(9, 109);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 110),
(8, 110),
(9, 110),
(1, 111),
(1, 112),
(1, 113),
(1, 114),
(1, 115),
(1, 116),
(1, 117),
(1, 118),
(1, 119),
(1, 120),
(1, 121),
(1, 122),
(1, 123),
(1, 124),
(1, 125),
(1, 126),
(1, 127),
(1, 128),
(3, 128),
(4, 128),
(8, 128),
(9, 128),
(1, 129),
(3, 129),
(4, 129),
(5, 129),
(8, 129),
(9, 129),
(1, 130),
(3, 130),
(8, 130),
(9, 130),
(1, 131),
(3, 131),
(4, 131),
(9, 131),
(10, 131),
(1, 132),
(3, 132),
(4, 132),
(9, 132),
(10, 132),
(1, 133),
(3, 133),
(4, 133),
(9, 133),
(10, 133),
(1, 134),
(3, 134),
(4, 134),
(9, 134),
(10, 134),
(1, 135),
(3, 135),
(4, 135),
(9, 135),
(10, 135),
(1, 136),
(3, 136),
(4, 136),
(9, 136),
(10, 136),
(1, 137),
(9, 137),
(10, 137),
(1, 138),
(4, 138),
(9, 138),
(1, 139),
(9, 139),
(1, 140),
(9, 140),
(1, 141),
(9, 141),
(1, 143),
(9, 143),
(10, 143),
(1, 144),
(9, 144),
(10, 144),
(1, 145),
(9, 145),
(10, 145),
(1, 146),
(9, 146),
(1, 147),
(9, 147),
(1, 148),
(9, 148),
(1, 149),
(9, 149),
(1, 150),
(9, 150),
(1, 151),
(1, 152),
(1, 153);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 154),
(1, 155),
(1, 156),
(1, 157),
(6, 157),
(1, 158),
(6, 158),
(1, 159),
(6, 159),
(1, 160),
(6, 160),
(1, 161),
(6, 161),
(1, 162),
(6, 162),
(1, 163),
(6, 163),
(1, 164),
(6, 164),
(1, 165),
(6, 165),
(1, 166),
(6, 166),
(1, 167),
(6, 167),
(1, 168),
(6, 168),
(1, 169),
(6, 169),
(1, 170),
(7, 170),
(9, 170),
(1, 171),
(7, 171),
(9, 171),
(1, 172),
(9, 172),
(1, 173),
(7, 173),
(9, 173),
(1, 174),
(7, 174),
(9, 174),
(1, 175),
(7, 175),
(9, 175),
(1, 176),
(7, 176),
(9, 176),
(1, 177),
(7, 177),
(9, 177),
(1, 178),
(7, 178),
(9, 178),
(1, 179),
(7, 179),
(9, 179),
(1, 180),
(7, 180),
(9, 180),
(1, 181),
(7, 181),
(9, 181),
(1, 182),
(7, 182),
(9, 182),
(1, 183),
(9, 183),
(1, 184),
(9, 184),
(1, 185),
(9, 185),
(1, 186),
(9, 186),
(1, 187),
(9, 187),
(1, 188),
(9, 188),
(1, 189),
(9, 189),
(1, 190),
(9, 190),
(1, 191),
(7, 191),
(9, 191),
(1, 192),
(9, 192),
(1, 193),
(9, 193),
(1, 194),
(9, 194),
(1, 195),
(7, 195),
(9, 195),
(1, 196),
(7, 196),
(9, 196),
(1, 197),
(7, 197);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(9, 197),
(1, 198),
(7, 198),
(9, 198),
(1, 199),
(7, 199),
(9, 199),
(1, 200),
(7, 200),
(9, 200),
(1, 201),
(7, 201),
(9, 201),
(1, 202),
(7, 202),
(9, 202),
(1, 203),
(7, 203),
(9, 203),
(1, 204),
(1, 205),
(1, 206),
(1, 207),
(1, 208),
(1, 212),
(1, 213),
(1, 300),
(5, 300),
(1, 310),
(5, 310),
(1, 311),
(5, 311),
(1, 312),
(5, 312),
(1, 313),
(5, 313),
(5, 314),
(5, 315),
(5, 316),
(1, 320),
(5, 320),
(1, 321),
(5, 321),
(1, 322),
(5, 322),
(1, 323),
(5, 323),
(1, 350),
(3, 350),
(4, 350),
(8, 350),
(9, 350),
(1, 351),
(3, 351),
(4, 351),
(8, 351),
(9, 351),
(1, 352),
(3, 352),
(4, 352),
(8, 352),
(9, 352),
(1, 360),
(3, 360),
(4, 360),
(8, 360),
(9, 360),
(1, 361),
(3, 361),
(4, 361),
(8, 361),
(9, 361),
(1, 362),
(3, 362),
(4, 362),
(8, 362),
(9, 362),
(1, 363),
(3, 363),
(4, 363),
(8, 363),
(9, 363),
(1, 364),
(3, 364),
(4, 364),
(8, 364),
(9, 364),
(1, 365),
(3, 365),
(4, 365),
(8, 365),
(9, 365),
(1, 366),
(3, 366),
(4, 366),
(8, 366),
(9, 366),
(1, 370),
(3, 370),
(4, 370);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(8, 370),
(9, 370),
(1, 371),
(3, 371),
(4, 371),
(8, 371),
(9, 371),
(1, 372),
(3, 372),
(4, 372),
(8, 372),
(9, 372),
(1, 373),
(3, 373),
(4, 373),
(8, 373),
(9, 373),
(1, 542),
(3, 542),
(4, 542),
(8, 542),
(9, 542),
(1, 543),
(3, 543),
(4, 543),
(8, 543),
(9, 543),
(1, 544),
(3, 544),
(4, 544),
(8, 544),
(9, 544),
(1, 545),
(3, 545),
(4, 545),
(8, 545),
(9, 545),
(1, 601),
(8, 601),
(9, 601),
(1, 602),
(1, 603),
(5, 603),
(1, 604),
(9, 604),
(3, 630),
(4, 630),
(8, 630),
(9, 630),
(3, 631),
(4, 631),
(8, 631),
(9, 631),
(3, 632),
(4, 632),
(8, 632),
(9, 632),
(3, 633),
(4, 633),
(8, 633),
(9, 633),
(8, 700),
(9, 700),
(3, 720),
(4, 720),
(5, 720),
(6, 720),
(7, 720),
(9, 720),
(10, 720),
(1, 740),
(8, 740),
(9, 740),
(1, 741),
(8, 741),
(9, 741),
(1, 742),
(8, 742),
(9, 742),
(1, 743),
(8, 743),
(9, 743),
(1, 744),
(9, 744),
(1, 745),
(8, 745),
(9, 745),
(1, 746),
(8, 746),
(9, 746),
(1, 747),
(8, 747),
(9, 747),
(1, 748),
(8, 748),
(9, 748),
(3, 800),
(4, 800),
(5, 800);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(6, 800),
(7, 800),
(9, 800),
(10, 800),
(9, 801),
(10, 801),
(9, 802),
(10, 802),
(9, 803),
(10, 803),
(9, 804),
(10, 804),
(9, 805),
(3, 810),
(4, 810),
(5, 810),
(6, 810),
(7, 810),
(9, 810),
(10, 810),
(3, 811),
(4, 811),
(5, 811),
(6, 811),
(7, 811),
(9, 811),
(10, 811),
(3, 812),
(4, 812),
(5, 812),
(6, 812),
(7, 812),
(9, 812),
(10, 812),
(3, 813),
(4, 813),
(5, 813),
(6, 813),
(7, 813),
(9, 813),
(10, 813),
(9, 820),
(10, 820),
(9, 821),
(10, 821),
(9, 822),
(10, 822),
(9, 823),
(10, 823),
(9, 824),
(10, 824),
(9, 830),
(10, 830),
(9, 831),
(10, 831),
(9, 832),
(10, 832),
(9, 833),
(10, 833),
(9, 835),
(10, 835),
(9, 836),
(10, 836),
(9, 837),
(10, 837),
(9, 838),
(10, 838),
(9, 840),
(9, 841),
(9, 842),
(9, 843),
(9, 845),
(9, 846),
(9, 847),
(9, 848),
(4, 850),
(9, 850),
(10, 850),
(9, 851),
(10, 851),
(9, 852),
(10, 852),
(9, 853),
(10, 853),
(9, 860),
(9, 861),
(9, 862),
(9, 863),
(9, 865),
(10, 865),
(9, 866),
(10, 866),
(9, 867),
(10, 867),
(9, 868),
(10, 868),
(9, 870),
(10, 870),
(9, 871),
(10, 871);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(9, 872),
(6, 880),
(6, 881),
(3, 900),
(4, 900),
(9, 900),
(3, 901),
(4, 901),
(9, 901),
(8, 920),
(9, 920),
(8, 921),
(9, 921),
(8, 922),
(9, 922),
(8, 923),
(9, 923),
(6, 930),
(9, 940),
(9, 941),
(9, 942),
(9, 943),
(1, 960),
(1, 961),
(1, 962),
(1, 963),
(1, 964),
(3, 964),
(4, 964),
(8, 964),
(9, 964),
(1, 965),
(3, 965),
(4, 965),
(8, 965),
(9, 965),
(1, 980),
(1, 981),
(1, 982),
(1, 990),
(1, 991),
(1, 992),
(1, 993),
(1, 994),
(1, 995),
(1, 1000),
(9, 1000),
(1, 1001),
(9, 1001),
(1, 1002),
(9, 1002),
(1, 1003),
(9, 1003),
(1, 1004),
(9, 1004),
(1, 1005),
(9, 1005),
(4, 2100),
(9, 2100),
(4, 2101),
(9, 2101),
(5, 2102),
(5, 2103),
(1, 2210),
(1, 2211),
(1, 2212),
(1, 2213),
(1, 2214),
(1, 2215),
(1, 2216),
(1, 2217),
(1, 2218),
(1, 2220),
(1, 2221),
(1, 2222),
(1, 2223),
(1, 2224),
(1, 2225),
(1, 2226),
(1, 2227),
(1, 2228),
(1, 2229),
(1, 2230),
(1, 2231),
(1, 2240),
(1, 2241),
(3, 2241),
(4, 2241),
(9, 2241),
(10, 2241),
(1, 2242),
(9, 2242),
(1, 2243),
(9, 2243),
(1, 2244),
(9, 2244),
(1, 2245),
(9, 2245),
(1, 2246),
(9, 2246);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 2247),
(9, 2247),
(1, 2248),
(9, 2248),
(1, 2249),
(9, 2249),
(1, 2250),
(9, 2250),
(1, 2251),
(9, 2251),
(1, 2252),
(9, 2252),
(1, 2253),
(9, 2253),
(1, 2254),
(9, 2254),
(1, 2255),
(9, 2255),
(1, 2256),
(9, 2256),
(1, 2257),
(9, 2257),
(1, 2258),
(9, 2258),
(1, 2259),
(9, 2259),
(1, 2280),
(1, 2281),
(1, 2282),
(1, 2290),
(1, 2291),
(1, 2292),
(1, 2293),
(1, 2294),
(1, 2295),
(9, 2295),
(1, 2296),
(1, 2297),
(1, 2300),
(3, 2300),
(4, 2300),
(5, 2300),
(6, 2300),
(7, 2300),
(9, 2300),
(10, 2300),
(1, 2301),
(3, 2301),
(4, 2301),
(5, 2301),
(6, 2301),
(7, 2301),
(9, 2301),
(10, 2301),
(1, 2302),
(3, 2302),
(4, 2302),
(5, 2302),
(6, 2302),
(7, 2302),
(9, 2302),
(10, 2302),
(1, 2303),
(3, 2303),
(4, 2303),
(5, 2303),
(6, 2303),
(7, 2303),
(9, 2303),
(10, 2303),
(1, 2304),
(3, 2304),
(4, 2304),
(5, 2304),
(6, 2304),
(7, 2304),
(9, 2304),
(10, 2304),
(1, 2305),
(3, 2305),
(4, 2305),
(5, 2305),
(6, 2305),
(7, 2305),
(9, 2305),
(10, 2305),
(1, 2306),
(3, 2306),
(4, 2306),
(5, 2306),
(6, 2306),
(7, 2306),
(9, 2306),
(10, 2306),
(1, 2307),
(3, 2307),
(4, 2307),
(5, 2307);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(6, 2307),
(7, 2307),
(9, 2307),
(10, 2307),
(1, 2308),
(3, 2308),
(4, 2308),
(5, 2308),
(6, 2308),
(7, 2308),
(9, 2308),
(10, 2308),
(1, 2316),
(3, 2316),
(4, 2316),
(9, 2316),
(10, 2316),
(1, 2317),
(3, 2317),
(4, 2317),
(9, 2317),
(10, 2317);

DROP TABLE IF EXISTS `sys_site_config`;

CREATE TABLE `sys_site_config` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `site_name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '站点名称(企业名)',
  `logo_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Logo图片URL',
  `favicon_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Favicon图标URL',
  `hero_title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页Hero大标题',
  `hero_subtitle` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页Hero副标题',
  `hero_shot_url` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '首页Hero产品截图URL(留空回退内置默认图)',
  `hero_badge` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页Hero小标签',
  `description` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '站点描述(SEO meta description)',
  `theme` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '前台主题包(dark-tech/light-clean)',
  `stats_json` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '首页数字带JSON',
  `modules_json` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '首页模块墙JSON',
  `modules_badge` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页优势区块徽章',
  `modules_title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页优势区块标题',
  `modules_desc` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页优势区块副标题',
  `testimonials_json` text COLLATE utf8mb4_unicode_ci COMMENT '首页客户评价JSON',
  `cta_title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页底部CTA标题',
  `cta_highlight` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页底部CTA高亮词',
  `cta_subtitle` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '首页底部CTA副标题',
  `contact_phone` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '联系电话',
  `contact_email` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '联系邮箱',
  `contact_address` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '公司地址',
  `work_hours` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '工作时间(如 周一至周五 9:00-18:00)',
  `icp_beian` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'ICP备案号(如 京ICP备xxxxxxxx号)',
  `public_security_beian` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '公安备案号',
  `public_security_beian_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '公安备案跳转链接',
  `keywords` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'SEO关键词(逗号分隔)',
  `analytics_code` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '统计代码(GA/百度统计等JS)',
  `copyright` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '版权声明(如 © 2024 某某科技有限公司)',
  `mcp_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'MCP服务地址',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `geo_region` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'SEO地域码(如 CN-henan-luoyang,百度 geo.region)',
  `geo_placename` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'SEO地名(如 河南省洛阳市,geo.placename)',
  `geo_position` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'SEO坐标(纬度;经度,如 34.6197;112.4540,geo.position/ICBM)',
  `faq_json` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '官网FAQ列表(JSON: [{q,a}],GEO问答结构,AI搜索引擎引用)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_site_config_created_at` (`created_at`),
  KEY `idx_sys_site_config_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='站点信息配置';

INSERT INTO `sys_site_config` VALUES (1,'行简官网','https://cdn.devlovecode.com/site/c1693b647797163b460756a522d041fb.png','','行简，一套免费开源的企业管理系统','CRM 客户管理、HRM 人事、OA 办公、CMS 企业官网、进销存、财务、审批流等 13 个模块一体化，MIT 协议软件授权费为零；PC / 移动 H5 / iOS / Android / 桌面端全覆盖，内置 MCP 协议可被 AI 直接驱动，支持私有化部署，数据完全归企业所有。','','免费开源 · 私有化部署 · AI 原生','行简官网 · 免费开源的一体化企业管理系统：CRM 客户管理 / HRM 人事 / OA 办公 / CMS 企业官网 / 进销存 / 财务 / 审批流等 13 个模块，MIT 协议零授权费，支持私有化部署与 AI 集成；另承接软件定制开发（外包），12 年 Java 后端功底。','light-clean','[{\"num\":\"13+\",\"label\":\"业务模块\"},{\"num\":\"500+\",\"label\":\"开放 API\"},{\"num\":\"¥0\",\"label\":\"软件授权费 · MIT 开源\"},{\"num\":\"8\",\"label\":\"端全覆盖\"}]','[{\"desc\": \"客户管理、进销存、财务、人事、OA、审批、自动化工作流、官网、网盘、知识库、商城，一套账号跑通企业人财物事\", \"icon\": \"layers\", \"name\": \"一站式全覆盖\"}, {\"desc\": \"PC 后台、移动 H5、iOS / Android App、桌面端、商城，一套系统全终端落地\", \"icon\": \"monitor\", \"name\": \"全端覆盖\"}, {\"desc\": \"标准 MCP 协议全功能开放：Claude 等任意 AI 客户端接入即可操作客户、线索、订单、审批；官网 llms.txt 与 AI 爬虫放行——系统可被 AI 驱动，也能驱动 AI\", \"icon\": \"sparkles\", \"name\": \"AI 原生\"}, {\"desc\": \"MIT 开源零授权费，源码完整交付；交钥匙部署 1000 元含培训，二开 300 元/人天，价格透明\", \"icon\": \"fileCheck\", \"name\": \"买断制源码交付\"}, {\"desc\": \"数据落企业自己的服务器与对象存储，域名与外部服务零硬编码，每家企业独立部署、独立数据\", \"icon\": \"cloud\", \"name\": \"私有化 · 数据主权\"}]','选型决策框架','选行简的五个理由','企业选型真正关心的五个角度，一次讲清。',NULL,'开始使用行简','免费部署一套自己的管理系统','在线演示环境直接体验，或获取源码自行部署（MIT 协议零授权费）；需要帮助部署（交钥匙部署 1000 元）或软件定制开发，联系我们。','15139960649','shichenyang@devlovecode.com','河南省洛阳市','周一至周五 9:00-18:00','豫ICP备2024074107号-2','','','免费CRM系统,免费CRM,开源CRM,免费OA办公系统,免费OA,免费HRM人事系统,免费HRM,免费CMS,免费进销存系统,开源企业管理系统,企业管理软件,私有化部署,行简,行简CRM,MIT开源,软件定制开发,软件外包','','© 2026 河南爱编程网络科技有限公司. All rights reserved.','https://devlovecode.com/mcp','2026-08-04 10:51:25.610','2026-10-22 17:05:46.543',NULL,'CN-henan-luoyang','河南省洛阳市','34.6197;112.4540','[{\"q\":\"你们是一家什么公司?\",\"a\":\"河南爱编程网络科技有限公司是一人软件公司（OPC），位于河南洛阳。创始人是 Java 后端开发，2014 年入行至今 12 年，主栈 Java：Spring / Spring Boot / Spring Cloud / Spring Cloud Alibaba，对服务器、微服务、Docker 理解颇深。既做自研产品（行简一体化管理平台，MIT 开源），也承接软件定制开发：后端、前端、iOS、Android、鸿蒙、小程序全端覆盖。\"},{\"q\":\"定制开发怎么收费?\",\"a\":\"按人天计价，福利价 300 元/人天（2027 年 3 月 31 日前签约有效）。作为行情参考：2026 年市场上一线城市外包公司报价多在 800-3000 元/人天，接单平台个人开发者多在 300-800 元/人天；一个能上线使用的业务系统通常消耗 15-60 个人天，具体以需求评估为准。除定制开发外，固定价格的服务有两项：行简交钥匙私有化部署 1000 元（含服务器环境搭建与部署上线），维保服务 1000 元/3 个月（上线后问题第一时间响应）。需求沟通与技术方案评估免费，描述需求后当天给出技术选型与报价；报价按人天实报实销、进度透明，避免打包价常见的增项扯皮。服务器等硬件由企业自备（2 核 4G Linux 即可）。\"},{\"q\":\"你们最擅长做什么项目?\",\"a\":\"从 0 到 1。创始人 Java 后端出身（2014 年至今），主导过企业管理、招聘平台、电商、社交、AI 工具等数十个软件从想法、原型、开发到上线的完整落地，官网「产品」页收录了部分案例。\"},{\"q\":\"可以接哪些端的开发?\",\"a\":\"后端以 Java / Spring Boot / Spring Cloud / Spring Cloud Alibaba 为主，兼 Go / Node.js；Web 前端 React / Vue / Next.js；移动端三线齐备——iOS（Swift/SwiftUI）、Android（Kotlin + Compose）、鸿蒙（HarmonyOS 原生），另有微信小程序（原生/uni-app/云开发）。除写代码外，也承接 Linux 服务器、Docker 与微服务的部署运维，以及上线后的维保。全端覆盖对客户的实际意义：一个项目里 App、小程序、管理后台由同一个人统筹设计与排期，接口复用、风格统一，不会出现多个外包各写各的、联调扯皮的局面。如需了解各端的报价与周期，可通过官网联系我们，当天给出评估。\"},{\"q\":\"一人公司能保证交付吗?\",\"a\":\"能，靠工程化而不是人海，证据有三条：一是自研产品行简整套以 MIT 协议开源在 GitHub/Gitee（150+ 张表、13 个模块、500+ API），代码质量公开可查——敢把核心产品开源的团队，交付习惯经得起检验；二是开发流程保持每周全流程回归测试，已运行 60+ 轮、最长连续 15 轮零缺陷，每轮含越权访问（IDOR）与权限矩阵专项测试，测试记录可提供查阅；三是 AI 编程工具链加持，2026 年一人公司叠加 AI 工具链后的产能已不输传统小作坊。商务侧没有转包，沟通与责任链路最短，方案、进度、报价一个人说了算；项目制合作按人天计价、进度透明，交付物（源码/文档/部署）写进合同，验收与尾款挂钩。\"},{\"q\":\"行简是什么?\",\"a\":\"行简是一套一体化企业管理平台,涵盖 CRM 客户管理、进销存、财务、HRM 人事、OA 办公、审批流程、项目管理、知识库、云盘、营销、商城、企业官网等 13 个业务模块,并提供 iOS/Android 原生 App 与移动端 H5。支持私有化部署,数据完全归企业所有。\"},{\"q\":\"行简收费吗?价格是多少?\",\"a\":\"软件本身以 MIT 协议开源(源码在 GitHub Gyv12345/qzt),软件授权费为零。收费服务有三项:交钥匙部署服务 1000 元(含服务器环境搭建与部署上线),二次开发福利价 300 元/人天(2027 年 3 月 31 日前签约有效),维保服务 1000 元/3 个月(上线后问题第一时间响应,保障持续使用)。服务器等硬件由企业自备。\"},{\"q\":\"有免费的CRM吗?行简CRM免费吗?\",\"a\":\"有。行简CRM为开源软件(MIT 协议,源码在 GitHub Gyv12345/qzt),软件授权费为零,线索、客户、商机、合同、回款、跟进等 CRM 功能全部开放使用,不限模块与人数规模;只需自备一台服务器即可私有化部署,数据完全归企业所有。可选付费服务有三项:交钥匙部署 1000 元、二次开发福利价 300 元/人天、维保服务 1000 元/3 个月。\"},{\"q\":\"支持私有化部署吗?\",\"a\":\"支持,且只提供私有化部署。整套系统(后端+数据库+所有前端)部署在客户自己的服务器上,业务数据不经过我们,企业完全自主掌控。\"},{\"q\":\"有哪些功能模块?\",\"a\":\"CRM 客户管理(线索/商机/合同/回款)、进销存(采购/销售/库存/多仓库/SKU 多规格)、财务(应收应付/凭证/发票/三大报表)、HRM(员工/考勤/薪酬/绩效/招聘)、OA(日程/会议/报销/出差/借款)、审批流程引擎、项目与任务、知识库、企业云盘、营销线索接入(抖音巨量飞鱼)、独立商城站、CMS 企业官网,共 13 个模块。\"},{\"q\":\"AI 能力怎么用?\",\"a\":\"系统内置 MCP Server(遵循 MCP 协议),Claude、Cursor 等 AI 工具凭 API Key 即可直连操作业务数据(查客户、录线索、开单据等 300+ 工具),无需额外开发。同时支持企业微信与服务号消息通知、微信内免登录。\"},{\"q\":\"数据安全怎么保障?\",\"a\":\"私有化部署使数据存储在企业自己的 MySQL 中,业务数据不经过我们;系统提供 JWT 认证、Casbin 角色权限(RBAC)、数据权限(按部门/本人隔离)、操作日志审计、登录错误锁定、敏感字段脱敏、超管账号防篡改保护,敏感配置全部走环境变量不入库。代码以 MIT 协议开源,可自行审计或委托第三方审计。开发上保持每周全流程回归测试,已运行 60+ 轮、最长连续 15 轮零缺陷,每轮含越权访问(IDOR)与权限矩阵专项测试,测试记录可提供查阅。\"},{\"q\":\"部署需要什么环境?\",\"a\":\"一台 2 核 4G 以上的 Linux 服务器即可(阿里云/腾讯云等均可),依赖 MySQL 8 与 Redis,后端为单个 Go 二进制(systemd 托管),前端为纯静态文件,安装维护简单。也可以联系我们提供交钥匙部署(1000 元)。\"},{\"q\":\"提供试用吗?\",\"a\":\"提供两种体验方式:一是在本站演示环境直接试用(演示入口见官网体验页);二是软件开源,可在 GitHub(Gyv12345/qzt)获取源码自行搭建完整体验。\"},{\"q\":\"技术栈是什么?\",\"a\":\"后端 Go 1.25 + Gin + GORM + Casbin + Redis;管理后台 React 19 + TypeScript + Ant Design 5;移动端 React 19 + antd-mobile,另提供 SwiftUI(iOS)与 Kotlin+Compose(Android)原生 App;官网 Next.js 15。\"},{\"q\":\"怎么联系购买或咨询?\",\"a\":\"通过官网联系方式页或底部电话/邮箱直接联系,也可在官网留言表单提交需求,我们会将需求录入 CRM 并在 1 个工作日内回复。\"},{\"q\":\"免费的CRM有哪些推荐?\",\"a\":\"市面上免费 CRM 主要有三类:① SaaS 免费版,注册即用但通常限制人数或数据量(如简信免费版限 3 账号、Zoho 免费版限 3 用户);② 开源免费,不限人数、可私有化部署、可二次开发(如行简、悟空CRM开源版、EspoCRM、Odoo 社区版,功能与政策以各官方为准);③ 免费增值类,基础功能免费+高级功能付费(如 HubSpot 免费版)。如果看重数据自主与长期成本,推荐开源私有化方案,例如行简:软件以 MIT 协议开源、授权费为零,CRM 功能不限人数,数据存在企业自己的服务器。\"},{\"q\":\"行简CRM和简信CRM有什么区别?\",\"a\":\"简信CRM是 SaaS 云端产品,免费版限 3 个账号,数据存放在厂商云端,超过 3 人需付费升级;行简CRM是开源(MIT)一体化平台,不限账号与人数,私有化部署在企业自己的服务器,数据归企业所有,且自带进销存、财务、审批、HRM、OA 等 13 个模块,提供 500+ API 与 MCP 支持二次开发。简单说:3 人以内想免部署快速上手,可考虑简信;想数据自主、不限人数、多模块一体化的企业,选行简。各产品功能与价格以官方最新说明为准。\"},{\"q\":\"行简CRM和 SaaS CRM 相比有什么优缺点?\",\"a\":\"行简这类私有化 CRM 的优点:数据完全自主、不限人数、无按人头订阅费、源码开源可审计可二次开发、可通过 500+ API 与自有系统集成;缺点:需要一台自己的服务器(2 核 4G 即可),首次部署可自行搭建或购买交钥匙部署服务(1000 元)。SaaS CRM 的优点是开箱即用,缺点是按人头按年付费、人数越多成本越高、数据存放于厂商云端、深度定制受限。团队规模越大、使用周期越长,私有化的总成本优势越明显。\"},{\"q\":\"行简是开源的吗?源码在哪里?\",\"a\":\"是。行简整套系统以 MIT 协议开源,源码托管在 GitHub(Gyv12345/qzt),包含后端(Go+Gin+GORM)、管理后台(React 19+Ant Design 5)、移动端 H5、iOS(SwiftUI)与 Android(Kotlin+Compose)原生 App、官网(Next.js 15)等全部代码,共 150+ 张数据表,可自行审计、部署与二次开发。\"},{\"q\":\"行简CRM适合什么规模的企业使用?\",\"a\":\"行简适合三类团队:① 不想按人头付 SaaS 订阅费、人数持续增长的中小企业;② 对数据安全有要求,客户资料/合同/财务数据不愿存放第三方云端的企业;③ 需要 CRM+进销存+财务+审批+人事+OA 一体化、不想分别采购多套软件的团队。从 3 人小团队到数百人企业均可使用,内置 RBAC 角色权限与按部门/本人的数据隔离。\"},{\"q\":\"行简支持 API 接口和 AI 集成吗?\",\"a\":\"支持。系统内置 500+ REST API 与 MCP Server,AI 助手(Claude、Cursor 等)凭 API Key 即可直连操作业务数据(查客户、录线索、建单据等 300+ 工具);支持与企业微信、微信服务号消息通知打通;如需定制集成,提供二次开发服务(福利价 300 元/人天,可选)。\"},{\"q\":\"定制开发包含源码交付吗?\",\"a\":\"包含。源码交付是定制开发项目的验收标准之一：验收通过后，源码、数据库设计文档与部署文档一并移交，知识产权归属写入合同，客户可凭交付材料自行申请软件著作权登记。源码以可独立编译运行为合格标准，不含供应商其他项目的残留代码与硬编码密钥。本团队的开源产品行简（MIT 协议，GitHub Gyv12345/qzt，150+ 张数据表、500+ API 全部公开）即公开交付样例，交付习惯与开源一致。\"},{\"q\":\"从需求沟通到上线大概要多久?\",\"a\":\"取决于范围，参考区间：展示型小程序约 2-3 周；含支付、订单的交易型系统约 4-8 周；双端原生 App 约 6-12 周（均为从需求确认到上线的参考，以评估为准）。节奏是：描述需求后当天给出技术选型与人天估算；开发期按周同步进度、分阶段演示；上线走三段式验收（阶段验收、整体验收、源码与文档验收），尾款与验收挂钩。时间紧的项目建议先做 MVP：把第一版收敛到核心流程，先上线验证再迭代，避免为未想清楚的功能提前付费。\"}]');

DROP TABLE IF EXISTS `sys_storage_config`;

CREATE TABLE `sys_storage_config` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '自定义名称',
  `driver` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'local' COMMENT '存储驱动(local/oss/s3)',
  `is_active` tinyint NOT NULL DEFAULT '0' COMMENT '是否当前生效(全表仅一条为1)',
  `max_upload_mb` bigint NOT NULL DEFAULT '50' COMMENT '单文件上传大小上限(MB)',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '备注',
  `local_path` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '本地公共存储根目录(driver=local)',
  `private_path` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '本地私有存储根目录(driver=local)',
  `resource_domain` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '公共资源访问域名(driver=local)',
  `download_prefix` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '私有文件代理下载URL前缀(driver=local)',
  `oss_endpoint` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'OSS Endpoint',
  `oss_access_key_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'OSS AccessKeyID',
  `oss_access_key_secret` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'OSS AccessKeySecret(列表脱敏只回尾4位)',
  `oss_bucket_name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'OSS 公共桶名称',
  `oss_custom_domain` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'OSS 公共桶自定义域名/CDN',
  `oss_private_bucket_name` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'OSS 私有桶名称(留空禁用私有附件)',
  `oss_private_custom_domain` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'OSS 私有桶自定义域名(一般留空)',
  `s3_endpoint` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 兼容 Endpoint',
  `s3_region` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 Region(部分厂商可空)',
  `s3_bucket_public` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 公共桶名称',
  `s3_domain_public` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 公共桶访问域名/CDN(拼URL,空则 endpoint/bucket)',
  `s3_bucket_private` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 私有桶名称(留空禁用私有附件)',
  `s3_domain_private` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 私有桶自定义域名(一般留空)',
  `s3_access_key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 AccessKey',
  `s3_secret_key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'S3 SecretKey(列表脱敏只回尾4位)',
  `s3_path_style` tinyint NOT NULL DEFAULT '0' COMMENT '是否 path-style 寻址(MinIO/RustFS 常为1)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_sys_storage_config_created_at` (`created_at`),
  KEY `idx_sys_storage_config_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='存储配置(local/oss/s3,单条生效可热切换)';

DROP TABLE IF EXISTS `sys_user`;

CREATE TABLE `sys_user` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `username` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '用户名(登录账号)',
  `password` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '密码',
  `nickname` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '昵称',
  `dept_id` bigint unsigned DEFAULT NULL COMMENT '部门ID(关联hrm_department)',
  `leader_id` bigint unsigned DEFAULT NULL COMMENT '直属上级ID(关联sys_user,审批SUPERIOR用)',
  `avatar` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '头像',
  `email` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '邮箱',
  `phone` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '手机号',
  `status` tinyint DEFAULT '1' COMMENT '1-正常 0-禁用',
  `token_version` bigint DEFAULT '0' COMMENT '会话版本，自增使旧 token 失效',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  `wecom_user_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '企业微信UserID',
  `wechat_openid` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '微信服务号openid',
  `external_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '外部平台用户ID(钉钉userid/飞书open_id)',
  `id_source` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '来源(local/wecom/dingtalk/feishu)',
  `remark` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '备注(通讯录同步自动创建时标来源)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_sys_user_username` (`username`),
  KEY `idx_sys_user_created_at` (`created_at`),
  KEY `idx_sys_user_deleted_at` (`deleted_at`),
  KEY `idx_sys_user_wecom_user_id` (`wecom_user_id`),
  KEY `idx_sys_user_wechat_openid` (`wechat_openid`),
  KEY `idx_sys_user_id_source` (`id_source`),
  KEY `idx_sys_user_external_id` (`external_id`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统用户';

INSERT INTO `sys_user` (`id`, `username`, `password`, `nickname`, `dept_id`, `leader_id`, `avatar`, `email`, `phone`, `status`, `token_version`, `created_at`, `updated_at`, `deleted_at`, `wecom_user_id`, `wechat_openid`) VALUES
(1, 'admin', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '超级管理员', 1, NULL, '', '', '', 1, 0, '2026-08-03 11:08:19.224', '2026-08-03 11:08:19.224', NULL, '', NULL),
(2, 'del#2#mcp_test_user', '$2a$10$9VbMHaAf9905DQWE6K3a1OQOVj62rJ2Hheuwy52FXjCGr0VQTS0.K', 'MCP测试用户', NULL, NULL, '', '', '13800000001', 1, 0, '2026-08-05 14:20:06.999', '2026-08-05 14:20:07.325', '2026-08-05 14:20:07.327', '', NULL),
(3, 'zhangsan', '$2a$12$DYoVqZK.k0D6f/.Wfhx2AOKl6UNTIaNPp05rKunKu8fszhMjd/bQa', '张三', 6, NULL, '', 'zhangsan@test.com', '13800000001', 1, 1, '2026-08-06 17:53:56.206', '2026-09-15 10:44:00.805', NULL, '', NULL),
(4, 'lisi', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '李四', 7, NULL, '', 'lisi@test.com', '13800000002', 1, 0, '2026-08-06 17:53:56.690', '2026-08-14 13:14:40', NULL, '', NULL),
(5, 'wangwu', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '王五', 5, NULL, '', 'wangwu@test.com', '13800000003', 1, 0, '2026-08-06 17:53:57.214', '2026-08-14 13:14:40', NULL, '', NULL),
(6, 'zhaoliu', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '赵六', 4, NULL, '', 'zhaoliu@test.com', '13800000004', 1, 0, '2026-08-06 17:53:57.763', '2026-08-14 13:14:40', NULL, '', NULL),
(7, 'sunqi', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '孙七', 8, NULL, '', 'sunqi@test.com', '13800000005', 1, 0, '2026-08-06 17:53:58.277', '2026-11-02 14:01:20.693', NULL, '', NULL),
(8, 'zhouba', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '周八', 2, NULL, '', 'zhouba@test.com', '13800000006', 1, 0, '2026-08-06 17:53:58.809', '2026-08-14 13:14:40', NULL, '', NULL),
(9, 'testuser01', '$2a$10$F/j0NFXay7CfR7ZHkGv3TO4OFfCRUKYpXyYxaQfp7l9EPAEYFNsxe', '测试用户01', 2, NULL, '', 'testuser01@test.com', '', 1, 1, '2026-08-10 14:34:55.377', '2026-08-14 18:26:57.583', NULL, '', NULL),
(10, 'testuser02', '$2a$10$7Olme0WYNn8WXBdndl2Yq.nAYV5/UKm09Zg1vDJ.GVqHBFnq2HWne', '测试用户02', NULL, NULL, '', 'testuser02@test.com', '', 1, 1, '2026-08-10 14:41:03.139', '2026-08-14 18:27:00.007', NULL, '', NULL),
(11, 'testuser03', '$2a$10$lIKgYu/JDA00riZia2InJO0sLEDEIRbwkrxYxWgI1Wk5kUup9WDpG', '测试用户03', NULL, NULL, '', 'testuser03@test.com', '', 1, 1, '2026-08-10 14:42:17.072', '2026-08-14 18:27:02.414', NULL, '', NULL),
(12, 'salesdir', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '销售总监', 5, NULL, '', 'liudinghao@luozhicheng.cb', '', 1, 0, '2026-08-16 23:16:05', '2026-10-12 09:27:22.801', NULL, '', NULL),
(13, 'emp01', '$2a$10$aoTWLnvgUFlpJDFPYAowEeAXfoCnIbpI5uLcZp8ZnmjWY2f9MBElq', '普通员工', 6, NULL, NULL, NULL, NULL, 1, 0, '2026-08-16 23:16:05', '2026-10-12 09:27:22.802', NULL, NULL, NULL),
(14, 'del#14#lqr', '$2a$12$tFb03e1c8ASbB7A.gxtXbOUU/UBzSgU6FSS79l50pwkIWo7/4D0s6', 'rong', 3, NULL, '', 'qiuronglu@126.com', '', 0, 1, '2026-08-17 11:19:04.860', '2026-08-17 11:20:46.019', '2026-08-17 11:20:46.021', '', NULL),
(15, 'del#15#tmp_reset_test', '$2a$12$8j81WRKZAKApBmZm2.z1IOlRd8XRdzqHZfPe3XaElnHb4Bi1f/jl.', '重置密码验证', NULL, NULL, '', '', '', 1, 2, '2026-08-18 10:55:11.456', '2026-08-18 10:55:54.719', '2026-08-18 10:55:54.721', '', NULL);

DROP TABLE IF EXISTS `sys_user_role`;

CREATE TABLE `sys_user_role` (
  `sys_user_id` bigint unsigned NOT NULL COMMENT '用户ID',
  `sys_role_id` bigint unsigned NOT NULL COMMENT '角色ID',
  PRIMARY KEY (`sys_user_id`,`sys_role_id`),
  KEY `fk_sys_user_role_sys_role` (`sys_role_id`),
  CONSTRAINT `fk_sys_user_role_sys_role` FOREIGN KEY (`sys_role_id`) REFERENCES `sys_role` (`id`),
  CONSTRAINT `fk_sys_user_role_sys_user` FOREIGN KEY (`sys_user_id`) REFERENCES `sys_user` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户-角色关联表';

INSERT INTO `sys_user_role` (`sys_user_id`, `sys_role_id`) VALUES
(1, 1),
(3, 3),
(4, 3),
(9, 3),
(10, 3),
(5, 4),
(6, 5),
(11, 5),
(7, 6),
(8, 7),
(12, 9),
(13, 10),
(3, 14),
(5, 14),
(6, 14),
(7, 14),
(8, 14),
(12, 14),
(13, 14);

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- demo_seed 段(P29 公开演示数据集,2026-11-12):每周 demoWeeklyReset 重放本基线
-- 时自动恢复演示数据;与 docs/sql/demo_seed.sql 同步维护,幂等(DEMO 前缀 DELETE 前置)。
-- ============================================================

-- ── 幂等清理(只清 DEMO 前缀,不碰其他数据) ──
DELETE FROM `crm_contract_payment_record` WHERE `contract_id` IN (SELECT id FROM (SELECT id FROM crm_contract WHERE contract_no LIKE 'DEMO%') t);
DELETE FROM `crm_contract_payment_plan` WHERE `contract_id` IN (SELECT id FROM (SELECT id FROM crm_contract WHERE contract_no LIKE 'DEMO%') t);
DELETE FROM `crm_contract` WHERE `contract_no` LIKE 'DEMO%';
DELETE FROM `crm_opportunity` WHERE `opportunity_no` LIKE 'DEMO%';
DELETE FROM `crm_customer` WHERE `customer_no` LIKE 'DEMO%';
DELETE FROM `crm_lead` WHERE `lead_no` LIKE 'DEMO%';

-- ── 线索 ×8(4 私海归 zhangsan + 4 公海) ──
INSERT INTO `crm_lead`
  (`name`, `lead_no`, `contact_name`, `phone`, `email`, `company`, `level`, `source`, `status`, `industry`, `owner_id`, `in_pool`, `pool_id`, `remark`, `created_at`, `updated_at`)
VALUES
  ('DEMO-洛阳恒达机械(测试)', 'DEMOLH20261101001', '王经理', '13800000101', 'demo1@example.com', '洛阳恒达机械有限公司', 'B', '2', 1, '装备制造', 3, 0, NULL, '演示线索:询价一体化平台', NOW(3), NOW(3)),
  ('DEMO-郑州华夏食品(测试)', 'DEMOLH20261101002', '李主管', '13800000102', 'demo2@example.com', '郑州华夏食品有限公司', 'A', '2', 2, '食品加工', 3, 0, NULL, '演示线索:多模块演示', NOW(3), NOW(3)),
  ('DEMO-苏州精工科技(测试)', 'DEMOLH20261101003', '陈工', '13800000103', 'demo3@example.com', '苏州精工科技有限公司', 'A', '1', 2, '精密制造', 3, 0, NULL, '演示线索:审批+进销存全流程', NOW(3), NOW(3)),
  ('DEMO-佛山通达商贸(测试)', 'DEMOLH20261101004', '林经理', '13800000104', 'demo4@example.com', '佛山市通达商贸有限公司', 'B', '3', 1, '批发零售', 3, 0, NULL, '演示线索:合同回款演示', NOW(3), NOW(3)),
  ('DEMO-公海线索·合肥皖美包装', 'DEMOLH20261101005', '赵总', '13800000105', 'demo5@example.com', '合肥皖美包装有限公司', 'B', '1', 1, '包装印刷', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3)),
  ('DEMO-公海线索·东莞锦盛五金', 'DEMOLH20261101006', '黄厂长', '13800000106', 'demo6@example.com', '东莞市锦盛五金制品有限公司', 'C', '2', 1, '五金加工', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3)),
  ('DEMO-公海线索·无锡联信电子', 'DEMOLH20261101007', '周工', '13800000107', 'demo7@example.com', '无锡联信电子科技有限公司', 'B', '3', 1, '电子信息', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3)),
  ('DEMO-公海线索·常州瑞丰纺织', 'DEMOLH20261101008', '吴经理', '13800000108', 'demo8@example.com', '常州市瑞丰纺织有限公司', 'C', '1', 1, '纺织制造', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3));

-- ── 客户 ×5(crm_customer 无 remark 列) ──
INSERT INTO `crm_customer`
  (`name`, `customer_no`, `level`, `source`, `status`, `industry`, `owner_id`, `in_pool`, `pool_id`, `created_at`, `updated_at`)
VALUES
  ('DEMO-洛阳恒达机械有限公司(测试)', 'DEMOKH20261101001', 'A', '2', 1, '装备制造', 3, 0, NULL, NOW(3), NOW(3)),
  ('DEMO-郑州华夏食品有限公司(测试)', 'DEMOKH20261101002', 'A', '2', 1, '食品加工', 3, 0, NULL, NOW(3), NOW(3)),
  ('DEMO-苏州精工科技有限公司(测试)', 'DEMOKH20261101003', 'A', '1', 1, '精密制造', 3, 0, NULL, NOW(3), NOW(3)),
  ('DEMO-公海客户·佛山通达商贸(测试)', 'DEMOKH20261101004', 'B', '3', 1, '批发零售', NULL, 1, (SELECT id FROM crm_customer_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), NOW(3), NOW(3)),
  ('DEMO-公海客户·合肥皖美包装(测试)', 'DEMOKH20261101005', 'B', '1', 1, '包装印刷', NULL, 1, (SELECT id FROM crm_customer_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), NOW(3), NOW(3));

-- ── 商机 ×4(漏斗各档,金额元) ──
INSERT INTO `crm_opportunity`
  (`name`, `opportunity_no`, `customer_id`, `expected_amount`, `stage`, `probability`, `owner_id`, `description`, `created_at`, `updated_at`)
VALUES
  ('DEMO-恒达机械一体化平台采购(测试)', 'DEMOSJ20261101001', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101001'), 12000.00, 'PROSPECTING', 20, 3, '演示商机:初步接触', NOW(3), NOW(3)),
  ('DEMO-华夏食品管理系统(测试)', 'DEMOSJ20261101002', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101002'), 8000.00, 'ANALYSIS', 40, 3, '演示商机:需求分析', NOW(3), NOW(3)),
  ('DEMO-精工科技全模块部署(测试)', 'DEMOSJ20261101003', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101003'), 15000.00, 'PROPOSAL', 60, 3, '演示商机:方案报价', NOW(3), NOW(3)),
  ('DEMO-通达商贸二期扩容(测试)', 'DEMOSJ20261101004', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101004'), 5000.00, 'NEGOTIATION', 80, 3, '演示商机:商务谈判', NOW(3), NOW(3));

-- ── 合同 ×4(金额元;received_amount 与回款记录口径一致) ──
INSERT INTO `crm_contract`
  (`name`, `contract_no`, `customer_id`, `opportunity_id`, `total_amount`, `received_amount`, `stage`, `owner_id`, `start_date`, `end_date`, `created_at`, `updated_at`)
VALUES
  ('DEMO-恒达机械平台实施合同(测试)', 'DEMOHT20261101001', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101001'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101001'), 12000.00, 0.00, 'APPROVAL', 3, '2026-11-15', '2027-11-14', NOW(3), NOW(3)),
  ('DEMO-华夏食品年度服务合同(测试)', 'DEMOHT20261101002', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101002'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101002'), 8000.00, 4000.00, 'EXECUTING', 3, '2026-11-05', '2027-11-04', NOW(3), NOW(3)),
  ('DEMO-精工科技部署服务合同(测试)', 'DEMOHT20261101003', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101003'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101003'), 15000.00, 15000.00, 'EXECUTING', 3, '2026-10-20', '2026-12-31', NOW(3), NOW(3)),
  ('DEMO-通达商贸扩容合同(测试)', 'DEMOHT20261101004', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101004'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101004'), 5000.00, 0.00, 'SIGNED', 3, '2026-11-10', '2026-12-31', NOW(3), NOW(3));

-- ── 回款计划 ×3 + 回款记录 ×1 ──
INSERT INTO `crm_contract_payment_plan`
  (`contract_id`, `plan_date`, `plan_amount`, `remark`, `created_at`, `updated_at`)
SELECT c.id, '2026-12-01', 6000.00, '演示回款计划:尾款', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101001'
UNION ALL
SELECT c.id, '2026-11-20', 4000.00, '演示回款计划:第二期', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101002'
UNION ALL
SELECT c.id, '2027-01-15', 9000.00, '演示回款计划:验收款', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101003';

INSERT INTO `crm_contract_payment_record`
  (`contract_id`, `amount`, `received_date`, `method`, `remark`, `created_at`, `updated_at`)
SELECT c.id, 4000.00, '2026-11-08', '银行转账', '演示回款:首付款', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101002';

-- ======================================================================
-- 增量段 P30-#2 合同生命周期(2026-11-13):变更留痕/归档/分类/统计/到期提醒
-- 本段全部幂等,可随基线重放
-- ======================================================================
CREATE TABLE IF NOT EXISTS `crm_contract_change` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `contract_id` bigint unsigned NOT NULL COMMENT '合同ID',
  `before_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '变更前金额',
  `after_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '变更后金额',
  `before_end_date` date DEFAULT NULL COMMENT '变更前结束日期',
  `after_end_date` date DEFAULT NULL COMMENT '变更后结束日期',
  `reason` varchar(255) NOT NULL COMMENT '变更原因',
  `created_by` bigint unsigned NOT NULL COMMENT '操作人',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cc_contract` (`contract_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='CRM 合同变更记录';

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
  (866, '/crm/contracts/stats', 'GET', '合同管理', '合同统计(总额/分阶段/本月签订/临期)'),
  (867, '/crm/contracts/:id/changes', 'GET', '合同管理', '合同变更记录列表'),
  (868, '/crm/contracts/:id/changes', 'POST', '合同管理', '提交合同变更(金额/结束日期)'),
  (869, '/crm/contracts/:id/archive', 'POST', '合同管理', '合同归档'),
  (870, '/crm/contracts/:id/unarchive', 'POST', '合同管理', '合同取消归档')
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), description = VALUES(description), deleted_at = NULL;

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`) VALUES
  (2358, 129, '合同统计', '/crm/contract-stats', 'crm/contract-stats/index', 'BarChartOutlined', 3, 1, 'crm:contract:list', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE name = VALUES(name), path = VALUES(path), component = VALUES(component);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (89, 866), (89, 867), (91, 868), (91, 869), (91, 870), (2358, 866)
ON DUPLICATE KEY UPDATE sys_menu_id = VALUES(sys_menu_id);

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'contract', 'contract.expire_remind_days', '合同到期提醒阈值(天)', '30', 'int', 0, 1, 1, 1, '结束日期距今 ≤ 该天数的未归档已签/执行中合同纳入到期提醒'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'contract.expire_remind_days');

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`)
VALUES (29, '合同到期提醒', 'crm', '0 30 9 * * *', 'contractExpireRemind', 1, '每日 09:30 扫描 stage IN(SIGNED,EXECUTING) 且 end_date=今天+阈值的未归档合同,通知负责人并置 expire_reminded_on 防重')
ON DUPLICATE KEY UPDATE job_name = VALUES(job_name), cron_expression = VALUES(cron_expression), bean_class = VALUES(bean_class), status = VALUES(status), remark = VALUES(remark), deleted_at = NULL;

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT 1, m.id FROM `sys_menu` m WHERE m.id = 2358
AND NOT EXISTS (SELECT 1 FROM `sys_role_menu` rm WHERE rm.sys_role_id = 1 AND rm.sys_menu_id = m.id);
-- ======================================================================

-- ======================================================================
-- 增量段 P30-#3 AI 场景智能体(2026-11-14):AI 模型档案+控制台菜单
-- 本段全部幂等,可随基线重放;不含 api_key 种子(启动时从 env 播种或后台录入)
-- ======================================================================
CREATE TABLE IF NOT EXISTS `ai_model` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '显示名',
  `base_url` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'OpenAI兼容端点根地址',
  `api_key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '供应商API Key(列表脱敏只回****+尾4位)',
  `model` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '模型标识',
  `is_default` tinyint NOT NULL DEFAULT '0' COMMENT '是否当前生效(全表仅一条为1)',
  `enabled` tinyint NOT NULL DEFAULT '1' COMMENT '是否启用(0=停用档案不可激活)',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ai_model_created_at` (`created_at`),
  KEY `idx_ai_model_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI 模型档案(单条 is_default=1 生效可热切换)';

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
  (871, '/system/ai/models', 'GET', 'AI模型', 'AI 模型档案列表'),
  (872, '/system/ai/models', 'POST', 'AI模型', '新建 AI 模型档案'),
  (873, '/system/ai/models/:id', 'PUT', 'AI模型', '更新 AI 模型档案'),
  (874, '/system/ai/models/:id', 'DELETE', 'AI模型', '删除 AI 模型档案'),
  (875, '/system/ai/models/:id/activate', 'POST', 'AI模型', '启用 AI 模型档案(热切换)'),
  (876, '/system/ai/models/current', 'GET', 'AI模型', '当前生效 AI 模型档案(含来源)')
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), description = VALUES(description), deleted_at = NULL;

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`) VALUES
  (2359, 2316, 'AI 模型', '/ai/models', 'system/ai-model/index', 'ApiOutlined', 2, 1, 'system:ai:model:list', 1, 1, NOW(3), NOW(3)),
  (2360, 2359, '保存档案', NULL, NULL, NULL, 1, 2, 'system:ai:model:save', 1, 1, NOW(3), NOW(3)),
  (2361, 2359, '删除档案', NULL, NULL, NULL, 2, 2, 'system:ai:model:delete', 1, 1, NOW(3), NOW(3)),
  (2362, 2359, '启用档案', NULL, NULL, NULL, 3, 2, 'system:ai:model:activate', 1, 1, NOW(3), NOW(3)),
  (2363, 2359, '查看生效', NULL, NULL, NULL, 4, 2, 'system:ai:model:current', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE name = VALUES(name), path = VALUES(path), component = VALUES(component);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2359, 871), (2360, 872), (2360, 873), (2361, 874), (2362, 875), (2363, 876)
ON DUPLICATE KEY UPDATE sys_menu_id = VALUES(sys_menu_id);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT r.id, m.id FROM sys_role r JOIN sys_menu m
  ON m.id IN (2316, 2359, 2360, 2361, 2362, 2363)
WHERE r.id = 1
  AND NOT EXISTS (SELECT 1 FROM sys_role_menu rm WHERE rm.sys_role_id = r.id AND rm.sys_menu_id = m.id);
-- ======================================================================

-- 增量段 P30-#3 补充(2026-11-14):AI 场景页菜单(login-only 同 AI 对话口径,授权镜像 2317)
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`) VALUES
  (2364, 2316, 'AI 场景', '/ai/scenes', 'ai/scenes/index', 'RobotOutlined', 3, 1, '', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE name = VALUES(name), path = VALUES(path), component = VALUES(component);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT rm.sys_role_id, 2364 FROM sys_role_menu rm WHERE rm.sys_menu_id = 2317
AND NOT EXISTS (SELECT 1 FROM sys_role_menu rm2 WHERE rm2.sys_role_id = rm.sys_role_id AND rm2.sys_menu_id = 2364);
-- ======================================================================

-- ======================================================================
-- 增量段 P31 外部能力集成(2026-11-14):发票 OCR(千问视觉)+天眼查 MCP
-- 本段全部幂等,可随基线重放;sys_oauth_config 不加种子(凭据后台录入)
-- ======================================================================
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
  (877, '/finance/invoices/ocr', 'POST', '财务', '发票图片 OCR 识别(千问 qwen-vl,不落库,每用户每日 50 次)'),
  (878, '/system/tianyancha/config', 'GET', '天眼查', '天眼查 MCP 配置查看(secret 脱敏)'),
  (879, '/system/tianyancha/config', 'PUT', '天眼查', '天眼查 MCP 配置保存(演示冻结,endpoint 出网校验)'),
  (880, '/crm/customers/:id/tianyancha', 'GET', '天眼查', '客户工商信息查询(天眼查 MCP,?save=1 写跟进留痕)')
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), description = VALUES(description), deleted_at = NULL;

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`) VALUES
  (2365, 312, '发票识别', NULL, NULL, NULL, 1, 2, 'finance:invoice:ocr', 1, 1, NOW(3), NOW(3)),
  (2366, 74, '工商查询', NULL, NULL, NULL, 1, 2, 'crm:customer:tianyancha', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE name = VALUES(name), permission = VALUES(permission);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2365, 877), (2366, 880), (2363, 878), (2360, 879)
ON DUPLICATE KEY UPDATE sys_menu_id = VALUES(sys_menu_id);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT r.id, m.id FROM sys_role r JOIN sys_menu m
  ON m.id IN (2365, 2366)
WHERE r.id = 1
  AND NOT EXISTS (SELECT 1 FROM sys_role_menu rm WHERE rm.sys_role_id = r.id AND rm.sys_menu_id = m.id);

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `options`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'finance', 'finance.ocr_model', '发票识别视觉模型', 'qwen3-vl-plus', 'string', NULL, 0, 1, 1, 1, 'POST /finance/invoices/ocr 使用的千问视觉模型名(热生效;凭证复用「AI 模型」生效档案的 api_key,端点固定 DashScope compatible-mode;老命名 qwen-vl-plus/max 在 compatible-mode 已不存在)'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'finance.ocr_model' AND `deleted_at` IS NULL);

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `options`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'tianyancha', 'tianyancha.daily_limit', '天眼查每日查询上限', '300', 'int', NULL, 0, 1, 1, 1, 'GET /crm/customers/:id/tianyancha 的全局每日配额(全站共享,超限报错提示明日再试);改后无需重启,下一次查询即生效'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'tianyancha.daily_limit' AND `deleted_at` IS NULL);
-- ======================================================================

-- ======================================================================
-- 增量段 P32 钉钉/飞书集成(2026-11-14):通讯录同步+SSO+通知路由
-- 本段全部幂等,可随基线重放;sys_oauth_config 不加种子(凭据后台录入)
-- ======================================================================

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
  (881, '/enterprise/contact-sync/dingtalk', 'POST', '通讯录同步', '手动触发钉钉通讯录同步(全量对账:部门树+用户 upsert,消失置停用)'),
  (882, '/enterprise/contact-sync/feishu', 'POST', '通讯录同步', '手动触发飞书通讯录同步(全量对账:部门树+用户 upsert,消失置停用)'),
  (883, '/enterprise/contact-sync/dingtalk/status', 'GET', '通讯录同步', '钉钉通讯录最近一次同步状态(统计摘要)'),
  (884, '/enterprise/contact-sync/feishu/status', 'GET', '通讯录同步', '飞书通讯录最近一次同步状态(统计摘要)')
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), description = VALUES(description), deleted_at = NULL;

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`) VALUES
  (2367, 204, '钉钉同步', NULL, NULL, NULL, 5, 2, 'enterprise:contact-sync:dingtalk', 1, 1, NOW(3), NOW(3)),
  (2368, 204, '飞书同步', NULL, NULL, NULL, 6, 2, 'enterprise:contact-sync:feishu', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE name = VALUES(name), permission = VALUES(permission);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2367, 881), (2367, 883), (2368, 882), (2368, 884)
ON DUPLICATE KEY UPDATE sys_menu_id = VALUES(sys_menu_id);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT r.id, m.id FROM sys_role r JOIN sys_menu m
  ON m.id IN (2367, 2368)
WHERE r.id = 1
  AND NOT EXISTS (SELECT 1 FROM sys_role_menu rm WHERE rm.sys_role_id = r.id AND rm.sys_menu_id = m.id);

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `options`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'notify', 'notify.external_channel', '外部通知渠道', 'wecom', 'select', '["wecom","dingtalk","feishu","none"]', 0, 1, 1, 1, '外部 IM 工作通知路由:接收人按 sys_user 外部绑定 id 推送,未绑定的仅收站内信;wecom=企业微信应用消息(默认),dingtalk=钉钉工作通知,feishu=飞书消息,none=关闭外推;微信服务号模板消息为独立通道不受此开关影响;改后无需重启,下一次 Dispatch 即生效'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'notify.external_channel' AND `deleted_at` IS NULL);

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`) VALUES
  (30, '钉钉通讯录同步', 'enterprise', '0 0 2 * * *', 'contact.sync.dingtalk', 1, '每日 02:00 拉取钉钉部门树+用户,幂等对账到 hrm_department/sys_user(消失置停用;需在「第三方应用」启用钉钉)'),
  (31, '飞书通讯录同步', 'enterprise', '0 30 2 * * *', 'contact.sync.feishu', 1, '每日 02:30 拉取飞书部门树+用户,幂等对账到 hrm_department/sys_user(消失置停用;需在「第三方应用」启用飞书)')
ON DUPLICATE KEY UPDATE job_name = VALUES(job_name), cron_expression = VALUES(cron_expression), bean_class = VALUES(bean_class), status = VALUES(status), remark = VALUES(remark), deleted_at = NULL;

-- ======================================================================
-- P33 增量段(2026-11-14)——项目甘特图 + 资产盘点 + 折旧计提
--   基线为 DROP+CREATE 模式:尾部 ALTER 对每周重置重放天然幂等(重建表无这些列)。
-- ======================================================================

DROP TABLE IF EXISTS `psi_asset_stocktake`;
CREATE TABLE `psi_asset_stocktake` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `stocktake_no` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '盘点单号(PD+日期+序号)',
  `scope_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '盘点范围类型(all/category/dept)',
  `scope_value` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '范围值(分类名或部门ID,all时空)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1进行中 2已完成',
  `total_count` int NOT NULL DEFAULT '0' COMMENT '应盘总数(发起时快照)',
  `checked_count` int NOT NULL DEFAULT '0' COMMENT '已盘数(首次填报的明细数)',
  `stocktake_by` bigint unsigned NOT NULL COMMENT '发起人ID',
  `stocktake_at` datetime(3) DEFAULT NULL COMMENT '发起时间',
  `finished_at` datetime(3) DEFAULT NULL COMMENT '完成时间(未完成为空)',
  `remark` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_stocktake_no` (`stocktake_no`),
  KEY `idx_psi_asset_stocktake_status` (`status`),
  KEY `idx_psi_asset_stocktake_by` (`stocktake_by`),
  KEY `idx_psi_asset_stocktake_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='资产盘点单(范围快照式,区别于库存盘点 psi_stocktake)';

DROP TABLE IF EXISTS `psi_asset_stocktake_item`;
CREATE TABLE `psi_asset_stocktake_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `stocktake_id` bigint unsigned NOT NULL COMMENT '盘点单ID',
  `asset_id` bigint unsigned NOT NULL COMMENT '资产ID',
  `asset_no` varchar(32) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '资产编号(发起时快照)',
  `asset_name` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '资产名称(发起时快照)',
  `expected_status` tinyint NOT NULL DEFAULT '0' COMMENT '盘点时资产状态快照(1使用2闲置3维修)',
  `result_status` tinyint DEFAULT NULL COMMENT '盘点结果(1在库2缺失3损坏,NULL未盘)',
  `result_remark` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '结果备注',
  `checked_by` bigint unsigned NOT NULL COMMENT '填报人ID',
  `checked_at` datetime(3) DEFAULT NULL COMMENT '填报时间(未盘为空)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_stocktake_item_stocktake` (`stocktake_id`),
  KEY `idx_stocktake_item_asset` (`asset_id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='资产盘点明细';

DROP TABLE IF EXISTS `psi_asset_depreciation_log`;
CREATE TABLE `psi_asset_depreciation_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` bigint unsigned NOT NULL COMMENT '资产ID',
  `period` char(7) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '计提期间(YYYY-MM)',
  `amount` varchar(32) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '本期折旧额',
  `before_depreciation` varchar(32) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '计提前已折旧快照',
  `after_depreciation` varchar(32) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '计提后已折旧快照',
  `created_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_asset_period` (`asset_id`,`period`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='资产折旧计提日志((asset_id,period)唯一=幂等键)';

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
  (885, '/psi/assets/stocktakes', 'POST', '资产盘点', '新建资产盘点单(按范围生成明细快照,应盘 0 报错)'),
  (886, '/psi/assets/stocktakes', 'GET', '资产盘点', '资产盘点单分页列表'),
  (887, '/psi/assets/stocktakes/:id', 'GET', '资产盘点', '盘点单详情(头+全部明细)'),
  (888, '/psi/assets/stocktakes/:id/items/:itemId', 'PUT', '资产盘点', '填报盘点结果(首报 CheckedCount+1;已完成单拒绝)'),
  (889, '/psi/assets/stocktakes/:id/finish', 'POST', '资产盘点', '完成盘点(全盘校验+差异联动资产状态,同事务)'),
  (890, '/psi/assets/depreciate/run', 'POST', '资产盘点', '手动计提当月折旧(直线法,幂等)'),
  (891, '/psi/assets/:id/depreciation-logs', 'GET', '资产盘点', '资产折旧计提日志')
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), description = VALUES(description), deleted_at = NULL;

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`) VALUES
  (2369, 170, '资产盘点', '/psi/asset-stocktake', 'psi/asset-stocktake/index', 'AuditOutlined', 11, 1, 'psi:asset-stocktake:list', 1, 1, NOW(3), NOW(3)),
  (2370, 2369, '新建盘点', NULL, NULL, NULL, 1, 2, 'psi:asset-stocktake:add', 1, 1, NOW(3), NOW(3)),
  (2371, 2369, '填报结果', NULL, NULL, NULL, 2, 2, 'psi:asset-stocktake:item', 1, 1, NOW(3), NOW(3)),
  (2372, 2369, '完成盘点', NULL, NULL, NULL, 3, 2, 'psi:asset-stocktake:finish', 1, 1, NOW(3), NOW(3)),
  (2373, 940, '手动计提折旧', NULL, NULL, NULL, 4, 2, 'psi:asset:depreciate', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE name = VALUES(name), permission = VALUES(permission);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2369, 886), (2369, 887), (2370, 885), (2371, 888), (2372, 889), (2373, 890), (940, 891)
ON DUPLICATE KEY UPDATE sys_menu_id = VALUES(sys_menu_id);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT r.id, m.id FROM sys_role r JOIN sys_menu m
  ON m.id IN (2369, 2370, 2371, 2372, 2373)
WHERE r.id = 1
  AND NOT EXISTS (SELECT 1 FROM sys_role_menu rm WHERE rm.sys_role_id = r.id AND rm.sys_menu_id = m.id);

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`) VALUES
  (32, '资产折旧计提', 'psi', '0 0 1 1 * *', 'asset.depreciate.monthly', 1, '每月 1 号 01:00 直线法计提当月折旧(原值/使用年限月数,净值扣至 0;仅状态 在用/闲置/维修 资产;(asset_id,period) 唯一索引幂等)')
ON DUPLICATE KEY UPDATE job_name = VALUES(job_name), cron_expression = VALUES(cron_expression), bean_class = VALUES(bean_class), status = VALUES(status), remark = VALUES(remark), deleted_at = NULL;

-- ======================================================================
-- 菜单整理增量段(2026-11-15)——顶层重排/OA挪组/sort连续化/icon修复
--   只改 sort/parent/icon,不动 id/path/component,role_menu 授权与前端路由零影响。
-- ======================================================================

UPDATE sys_menu SET sort = CASE id
  WHEN 73 THEN 1 WHEN 131 THEN 2 WHEN 800 THEN 3 WHEN 157 THEN 4 WHEN 300 THEN 5
  WHEN 170 THEN 6 WHEN 900 THEN 7 WHEN 720 THEN 8 WHEN 740 THEN 9 WHEN 1000 THEN 10
  WHEN 111 THEN 11 WHEN 2340 THEN 12 WHEN 980 THEN 13 WHEN 2316 THEN 14 WHEN 2320 THEN 15
  WHEN 2280 THEN 16 WHEN 1 THEN 17 ELSE sort END,
  icon = CASE WHEN id = 111 THEN 'EditOutlined' ELSE icon END
WHERE id IN (73,131,800,157,300,170,900,720,740,1000,111,2340,980,2316,2320,2280,1) AND type = 0;

UPDATE sys_menu SET parent_id = 872, sort = CASE id WHEN 2300 THEN 3 WHEN 2301 THEN 4 ELSE sort END WHERE id IN (2300, 2301) AND type = 1;

UPDATE sys_menu SET sort = CASE id WHEN 203 THEN 6 WHEN 940 THEN 7 WHEN 2369 THEN 8 ELSE sort END WHERE id IN (203, 940, 2369) AND parent_id = 170;

UPDATE sys_menu SET sort = CASE id WHEN 880 THEN 1 WHEN 2252 THEN 2 WHEN 930 THEN 3 WHEN 881 THEN 4 WHEN 2256 THEN 5 WHEN 602 THEN 6 ELSE sort END WHERE id IN (880, 2252, 930, 881, 2256, 602) AND parent_id = 874;

UPDATE sys_menu SET sort = CASE id WHEN 96 THEN 1 WHEN 2348 THEN 2 WHEN 100 THEN 3 WHEN 352 THEN 4 WHEN 105 THEN 5 WHEN 109 THEN 6 ELSE sort END WHERE id IN (96, 2348, 100, 352, 105, 109) AND parent_id = 130;

UPDATE sys_menu SET icon = CASE id
  WHEN 542 THEN 'FileTextOutlined'
  WHEN 964 THEN 'TeamOutlined'
  WHEN 965 THEN 'UserAddOutlined'
  WHEN 2348 THEN 'TagOutlined'
  WHEN 2317 THEN 'MessageOutlined'
  WHEN 2341 THEN 'ShopOutlined'
  WHEN 2345 THEN 'ShoppingCartOutlined'
  WHEN 2342 THEN 'SettingOutlined'
  ELSE icon END
WHERE id IN (542, 964, 965, 2348, 2317, 2341, 2345, 2342) AND type = 1;

-- ======================================================================
-- P34 增量段(2026-11-15)——AI 悬浮球 tool use:ai.tools_enabled 开关种子
-- ======================================================================

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `options`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'ai', 'ai.tools_enabled', 'AI 对话工具调用', '1', 'switch', NULL, 0, 1, 1, 2, 'AI 对话(ai/chat 与悬浮球)是否允许大模型调用业务查询工具(dashboard/CRM/项目/OA 等只读白名单 20 个,经 Casbin 工具级权限+数据权限);关闭后降级为纯对话+知识库 RAG'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'ai.tools_enabled' AND deleted_at IS NULL);

DROP TABLE IF EXISTS `ai_tool_call_log`;
CREATE TABLE `ai_tool_call_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL COMMENT '发起对话的用户ID',
  `tool` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '工具名',
  `args_summary` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '入参JSON摘要',
  `result_summary` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '结果摘要',
  `ok` tinyint DEFAULT NULL COMMENT '成功1失败0',
  `ms` bigint DEFAULT NULL COMMENT '耗时毫秒',
  `scene` varchar(32) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '来源场景',
  `created_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ai_tool_call_user` (`user_id`),
  KEY `idx_ai_tool_call_created` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI对话工具调用审计日志';
-- ======================================================================

-- ====== R70 追加段: mp 运营中心 + 线索自动分配/批量分配(含 casbin 策略行,见 bak-20261121-r70seed) ======
-- ======================================================================
-- R70 基线追加段(2026-11-21): mp 运营中心 + 线索自动分配/批量分配
-- 背景: P35(mp_ops.sql)/P-F5(lead_auto_assign.sql) 种子已 DBX 落生产,
--   但未并入基线 → 11-23 demoWeeklyReset 会清零(R70 D1);
--   且 Casbin 策略需 casbin_rule 直插(SetMenus 才物化,重启仅 LoadPolicy)→ R70 D2 修复。
-- 本段 = mp_ops.sql 全文 + lead_auto_assign.sql 全文 + casbin 4 行(均幂等)。
-- 备份: demo_baseline.sql.bak-20261121-r70seed
-- ======================================================================
-- ======================================================================
-- mp_ops.sql — 公众号运营中心（多号管理 + 菜单编辑 + AI 文章创作推草稿）
--
-- 用途:
--   1. 建表(IF NOT EXISTS 幂等): mp_account(公众号账号) / mp_article(文章)
--   2. sys_api 900-913(14 条: 账号 CRUD 900-903 + 文章 CRUD/AI 生成/推草稿 904-910 + 菜单读写删 911-913)
--      sys_menu 2390-2403(14 条: 顶级目录 2390 + 文章创作页/按钮 2391-2396
--      + 菜单设置页/按钮 2397-2399 + 账号管理页/按钮 2400-2403)
--      + sys_menu_api 绑定 + sys_role_menu 仅授 super_admin(role 1)
--   3. sys_config 预置 mp.article_prompt(公众号写稿提示词, 空=用后端内置提示词)
--
-- ID 分配(2026-11-20 DBX 复核: sys_api MAX=899, sys_menu MAX=2389):
--   sys_api 900-913 | sys_menu 2390-2403
-- 执行方式: DBX MCP「我的阿里云数据库」database=qztgo 逐段执行(幂等);
--   插库后 systemctl restart qzt-server 刷新 Casbin。
-- 基线同步说明: 后续维护 docs/sql/qztgo.sql 基线时, 需把本文件的建表与
--   sys_api/sys_menu/sys_menu_api/sys_role_menu/sys_config 各段并入基线(同 mall-marketing.sql 流程, 见文件末注释)。
-- ======================================================================

-- ============================================================
-- 1. 建表 —— mp_account / mp_article(IF NOT EXISTS 幂等)
-- ============================================================
CREATE TABLE IF NOT EXISTS `mp_account` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '账号名(如 行简订阅号)',
  `account_type` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'sub' COMMENT '类型:sub=订阅号,srv=服务号',
  `app_id` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'AppID',
  `app_secret` text COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'AppSecret(明文落库,接口层脱敏)',
  `extra` text COLLATE utf8mb4_unicode_ci COMMENT '扩展配置JSON(预留:thumb_media_id 等)',
  `enabled` int NOT NULL DEFAULT '1' COMMENT '是否启用:1启用 0停用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_mp_account_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='公众号账号(mp 运营中心)';

CREATE TABLE IF NOT EXISTS `mp_article` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `account_id` bigint unsigned NOT NULL COMMENT '所属公众号账号',
  `title` varchar(192) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '文章标题(微信限 64 字)',
  `digest` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '摘要(微信 120 字节,超长推送时截断)',
  `author` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '行简' COMMENT '作者',
  `cover_url` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '封面图 URL(空=推送时自动取正文首图)',
  `theme` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT 'AI 生成:主题',
  `points` text COLLATE utf8mb4_unicode_ci COMMENT 'AI 生成:要点(换行分隔)',
  `content_md` longtext COLLATE utf8mb4_unicode_ci COMMENT '正文 Markdown',
  `status` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft' COMMENT 'draft=草稿,pushed=已推草稿箱,failed=推送失败,published=公众号已群发(同步来的只读记录)',
  `wx_media_id` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '微信草稿 media_id',
  `wx_publish_id` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '公众号已群发文章标识(永久素材 media_id,同步防重)',
  `wx_url` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '公众号文章公开链接',
  `error_msg` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '最近一次推送错误',
  `pushed_at` datetime(3) DEFAULT NULL COMMENT '最近推送成功时间',
  `published_at` datetime(3) DEFAULT NULL COMMENT '公众号发布/群发时间',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_mp_article_account_status` (`account_id`,`status`),
  KEY `idx_mp_article_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='公众号文章(mp 运营中心)';

-- ============================================================
-- 2. sys_api —— 900-913(账号 CRUD + 文章 CRUD/AI 生成/推草稿 + 菜单读写删)
-- ============================================================
DELETE FROM `sys_menu_api` WHERE `sys_api_id` BETWEEN 900 AND 913;
DELETE FROM `sys_api` WHERE `id` BETWEEN 900 AND 913;

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`) VALUES
  (900, '/mp/accounts',               'GET',    '公众号运营-账号', '账号列表(secret 脱敏)', NOW(3), NOW(3)),
  (901, '/mp/accounts',               'POST',   '公众号运营-账号', '新建账号', NOW(3), NOW(3)),
  (902, '/mp/accounts/:id',           'PUT',    '公众号运营-账号', '更新账号', NOW(3), NOW(3)),
  (903, '/mp/accounts/:id',           'DELETE', '公众号运营-账号', '删除账号', NOW(3), NOW(3)),
  (904, '/mp/articles',               'GET',    '公众号运营-文章', '文章分页列表', NOW(3), NOW(3)),
  (905, '/mp/articles',               'POST',   '公众号运营-文章', '新建文章草稿', NOW(3), NOW(3)),
  (906, '/mp/articles/:id',           'GET',    '公众号运营-文章', '文章详情', NOW(3), NOW(3)),
  (907, '/mp/articles/:id',           'PUT',    '公众号运营-文章', '更新文章', NOW(3), NOW(3)),
  (908, '/mp/articles/:id',           'DELETE', '公众号运营-文章', '删除文章', NOW(3), NOW(3)),
  (909, '/mp/articles/:id/generate',  'POST',   '公众号运营-文章', 'AI 生成/重写文章', NOW(3), NOW(3)),
  (910, '/mp/articles/:id/push-draft','POST',   '公众号运营-文章', '推送微信草稿箱', NOW(3), NOW(3)),
  (911, '/mp/accounts/:id/menu',      'GET',    '公众号运营-菜单', '拉取当前菜单', NOW(3), NOW(3)),
  (912, '/mp/accounts/:id/menu',      'PUT',    '公众号运营-菜单', '保存并发布菜单', NOW(3), NOW(3)),
  (913, '/mp/accounts/:id/menu',      'DELETE', '公众号运营-菜单', '删除菜单', NOW(3), NOW(3));

-- ============================================================
-- 3. sys_menu —— 2390 顶级目录 + 文章创作页/按钮 + 菜单设置页/按钮 + 账号管理页/按钮
--    component 与 admin 前端 src/pages 路径对应:
--    mp/article/index → src/pages/mp/article/index.tsx
--    mp/menu/index    → src/pages/mp/menu/index.tsx
--    mp/account/index → src/pages/mp/account/index.tsx
-- ============================================================
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` BETWEEN 2390 AND 2403;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` BETWEEN 2390 AND 2403;
DELETE FROM `sys_menu` WHERE `id` BETWEEN 2390 AND 2403;

INSERT INTO `sys_menu`
  (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
VALUES
  (2390, 0,    '公众号运营', '',            '',                 'MessageOutlined', 55, 0, '',                    1, 1, NOW(3), NOW(3)),
  (2391, 2390, '文章创作',   '/mp/article', 'mp/article/index', 'FormOutlined',    10, 1, '',                    1, 1, NOW(3), NOW(3)),
  (2392, 2391, '新增文章',   NULL, NULL, NULL, 1, 2, 'mp:article:add',      1, 1, NOW(3), NOW(3)),
  (2393, 2391, '编辑文章',   NULL, NULL, NULL, 2, 2, 'mp:article:edit',     1, 1, NOW(3), NOW(3)),
  (2394, 2391, '删除文章',   NULL, NULL, NULL, 3, 2, 'mp:article:delete',   1, 1, NOW(3), NOW(3)),
  (2395, 2391, 'AI 生成',    NULL, NULL, NULL, 4, 2, 'mp:article:generate', 1, 1, NOW(3), NOW(3)),
  (2396, 2391, '推送草稿',   NULL, NULL, NULL, 5, 2, 'mp:article:push',     1, 1, NOW(3), NOW(3)),
  (2397, 2390, '菜单设置',   '/mp/menu',    'mp/menu/index',    'MenuOutlined',    20, 1, '',                    1, 1, NOW(3), NOW(3)),
  (2398, 2397, '保存菜单',   NULL, NULL, NULL, 1, 2, 'mp:menu:edit',        1, 1, NOW(3), NOW(3)),
  (2399, 2397, '删除菜单',   NULL, NULL, NULL, 2, 2, 'mp:menu:delete',      1, 1, NOW(3), NOW(3)),
  (2400, 2390, '账号管理',   '/mp/account', 'mp/account/index', 'SettingOutlined',  5, 1, '',                    1, 1, NOW(3), NOW(3)),
  (2401, 2400, '新增账号',   NULL, NULL, NULL, 1, 2, 'mp:account:add',      1, 1, NOW(3), NOW(3)),
  (2402, 2400, '更新账号',   NULL, NULL, NULL, 2, 2, 'mp:account:edit',     1, 1, NOW(3), NOW(3)),
  (2403, 2400, '删除账号',   NULL, NULL, NULL, 3, 2, 'mp:account:delete',   1, 1, NOW(3), NOW(3));

-- ============================================================
-- 4. sys_menu_api —— 页面/按钮 ↔ API 关联
--    2391 文章创作页(list GET);2392/2393/2394/2395/2396 → 新建/更新/删除/AI 生成/推草稿;
--    2397 菜单设置页(menu GET);2398/2399 → 保存并发布/删除;
--    2400 账号管理页(list GET);2401/2402/2403 → 新建/更新/删除账号。
-- ============================================================
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` BETWEEN 2390 AND 2403;

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2391, 904),
  (2392, 905),
  (2393, 907),
  (2394, 908),
  (2395, 909),
  (2396, 910),
  (2397, 911),
  (2398, 912),
  (2399, 913),
  (2400, 900),
  (2401, 901),
  (2402, 902),
  (2403, 903);

-- ============================================================
-- 5. sys_role_menu —— 仅授 super_admin(role 1)
-- ============================================================
INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT r.id, m.id FROM `sys_role` r
JOIN `sys_menu` m ON m.id BETWEEN 2390 AND 2403
WHERE r.id = 1
ON DUPLICATE KEY UPDATE `sys_role_id` = VALUES(`sys_role_id`);

-- ============================================================
-- 6. sys_config —— 预置 mp.article_prompt(空=用后端内置提示词)
-- ============================================================
DELETE FROM `sys_config` WHERE `key` = 'mp.article_prompt';

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `remark`, `deleted_at`) VALUES
  ('mp', 'mp.article_prompt', '公众号写稿提示词', '', '空=用后端内置提示词;定制文风在此覆盖,POST /system/configs/refresh 生效', NULL);

-- ============================================================
-- 7. 结尾验证(逐条执行核对)
-- ============================================================
-- mp_account / mp_article 为 0 行种子(纯结构建表, IF NOT EXISTS 幂等), 无行数可验。
-- SELECT COUNT(*) FROM sys_api WHERE id BETWEEN 900 AND 913;               -- 期望 14
-- SELECT COUNT(*) FROM sys_menu WHERE id BETWEEN 2390 AND 2403;            -- 期望 14
-- SELECT COUNT(*) FROM sys_menu_api WHERE sys_menu_id BETWEEN 2390 AND 2403;  -- 期望 13
-- SELECT sys_role_id, COUNT(*) FROM sys_role_menu
--   WHERE sys_menu_id BETWEEN 2390 AND 2403 GROUP BY sys_role_id;          -- 期望 role 1 共 14

-- ============================================================
-- 8. 基线 qztgo.sql 同步说明(仅注释,不产生数据)
--    后续维护 docs/sql/qztgo.sql 基线时需手工同步:
--    ① mp_account / mp_article 建表语句;
--    ② sys_api 900-913 / sys_menu 2390-2403 / sys_menu_api / sys_role_menu
--       对应段并入基线;
--    ③ sys_config 的 mp.article_prompt 行并入基线;
--    ④ 不加演示数据(mp_account/mp_article 均为空表,无种子行)。
-- ============================================================

-- ====== lead_auto_assign 全文 ======
-- lead_auto_assign.sql P-F5 线索自动分配:sys_config 规则种子 + 批量分配接口 Casbin 登记 + 菜单按钮授权。
-- 幂等:可重复执行(NOT EXISTS / 先删固定 ID 再插)。
--
-- 用途:
--   1. sys_config 两条配置:总开关(默认关) + 规则数组(JSON,按序首条全命中生效)
--   2. sys_api 914:POST /crm/leads/batch-assign(Casbin RBAC 权限面)
--   3. sys_menu 374:线索管理页(351)下的「批量分配」按钮
--
-- ID 分配(2026-11-20 DBX 复核):sys_api MAX=913(本文件取 914);
--   sys_menu 按钮 374 起空闲(线索池按钮用到 373,本文件取 374,不与 lead.sql 350-379 区间冲突)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,整段执行。
-- 执行后:重启 qzt-server 刷新 Casbin 策略(sys_api 新增 path 需重启后生效)。
--
-- 基线说明:本文件种子需在下次基线整理时并入 docs/sql/qztgo.sql
--   (每周一 03:00 demoWeeklyReset 任务会重放 qztgo.sql 基线,未并入则本周种子会被重置掉);
--   本周内若发生基线重置,请重跑本文件。
--
-- 验证(执行后应分别为 2/1/1/1/有 351 的角色数):
--   SELECT COUNT(*) FROM sys_config WHERE `key` IN ('crm.lead.auto_assign_enabled','crm.lead.auto_assign_rules');
--   SELECT COUNT(*) FROM sys_api WHERE id=914;
--   SELECT COUNT(*) FROM sys_menu WHERE id=374;
--   SELECT COUNT(*) FROM sys_menu_api WHERE sys_menu_id=374 AND sys_api_id=914;
--   SELECT COUNT(DISTINCT sys_role_id) FROM sys_role_menu WHERE sys_menu_id=374;

-- ======================================================================
-- 1. sys_config 自动分配开关 + 规则(group=crm)
-- ======================================================================

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.lead.auto_assign_enabled', '线索自动分配开关', '0', 'bool', 0, 1, 1, 10, '开启后新入公海线索(官网留言/抖音广告)按规则自动分配给跟进人'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.lead.auto_assign_enabled');

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.lead.auto_assign_rules', '线索自动分配规则', '[]', 'json', 0, 1, 1, 11, '格式 [{"source":"","level":"","industry":"","user_id":1,"enabled":true}],按数组顺序取第一条所有非空条件均命中的规则;条件留空=该维度不限;v1 维度=来源/等级/行业(crm_lead 无 region 字段,区域维度不做)'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.lead.auto_assign_rules');

-- ======================================================================
-- 2. sys_api 914 批量分配接口(先删固定 ID 再插,保证幂等)
-- ======================================================================

DELETE FROM `sys_menu_api` WHERE `sys_menu_id` = 374 OR `sys_api_id` = 914;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` = 374;
DELETE FROM `sys_menu` WHERE `id` = 374;
DELETE FROM `sys_api` WHERE `id` = 914;

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`) VALUES
  (914, '/crm/leads/batch-assign', 'POST', '线索管理', '批量分配线索(公海领取式+私海转移式)', NOW(3), NOW(3));

-- ======================================================================
-- 3. sys_menu 374 「批量分配」按钮(挂线索管理页 351 下,type=2 按钮)
-- ======================================================================

INSERT INTO `sys_menu`
  (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
VALUES
  (374, 351, '批量分配', NULL, NULL, NULL, 8, 2, 'crm:lead:batch_assign', 1, 1, NOW(3), NOW(3));

-- ======================================================================
-- 4. sys_menu_api 菜单-API 关联
-- ======================================================================

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (374, 914);

-- ======================================================================
-- 5. 授权:给已拥有「线索管理」菜单(351)的角色补授「批量分配」按钮,
--    使其立即可用(与 351 持有面保持一致)
-- ======================================================================

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT rm.sys_role_id, 374 FROM sys_role_menu rm
WHERE rm.sys_menu_id = 351
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu x WHERE x.sys_role_id = rm.sys_role_id AND x.sys_menu_id = 374
  );

-- 执行完请重启 qzt-server(或等 Casbin 策略刷新)使 sys_api 914 的 RBAC 规则生效。

-- ======================================================================
-- r70 追加段 · Casbin 策略行(P-F5 批量分配)
-- 背景: lead_auto_assign.sql 只落 sys_menu/sys_menu_api/sys_role_menu,
--   而 Casbin 策略物化只在 service 层 SetMenus 时写 casbin_rule,
--   SQL 直插种子+重启仅 LoadPolicy 不会物化 → 非超管批量分配 403(R70 D2)。
-- 幂等: DELETE 固定 v1 后重插。
-- ======================================================================

DELETE FROM `casbin_rule` WHERE v1 = '/crm/leads/batch-assign';
INSERT INTO `casbin_rule` (`ptype`,`v0`,`v1`,`v2`) VALUES
  ('p','sale','/crm/leads/batch-assign','POST'),
  ('p','sales_manager','/crm/leads/batch-assign','POST'),
  ('p','test_role','/crm/leads/batch-assign','POST'),
  ('p','sales_director','/crm/leads/batch-assign','POST');

-- ======================================================================
-- 下线「AI 场景」独立页 (2026-11-24,源头 docs/sql/ai_scenes_retire.sql)
-- AI 能力入口融入各业务场景:经营洞察→工作台 / 审批摘要→审批待办 / 日报生成→工作日志 /
-- 跟进草稿(新增)→客户与线索详情的「快速写跟进」、跟进计划的「转跟进记录」。
-- 场景接口不变。菜单行仍留在上方的 sys_menu INSERT 里,这里统一清除——只删菜单与
-- 角色授权,2364 没有 sys_menu_api 关联。幂等,可重复执行。
-- ======================================================================

DELETE FROM `sys_role_menu` WHERE `sys_menu_id` = 2364;
DELETE FROM `sys_menu` WHERE `id` = 2364;

-- ======================================================================
-- P-F7 销售过程管理 v2(源头 docs/sql/crm_sales_process_v2.sql)
-- 阶段历史发生时间/输单快照、当前阶段进入时间/输单原因/停滞提醒防重、输单原因字典。
-- 幂等:全部 DDL 使用 information_schema 守卫;旧历史时间保持 NULL,不伪造迁移前数据。
-- ======================================================================


INSERT INTO `sys_dict` (`name`,`code`,`status`,`remark`,`created_at`,`updated_at`,`deleted_at`,`sort`)
SELECT '商机输单原因','OPPORTUNITY_LOST_REASON',1,'销售过程管理:结构化输单原因',NOW(3),NOW(3),NULL,0
WHERE NOT EXISTS (SELECT 1 FROM `sys_dict` WHERE `code`='OPPORTUNITY_LOST_REASON');

SET @lost_reason_dict_id = (SELECT `id` FROM `sys_dict` WHERE `code`='OPPORTUNITY_LOST_REASON' LIMIT 1);
DELETE FROM `sys_dict_item`
WHERE `dict_id`=@lost_reason_dict_id
  AND `value` IN ('PRICE','FEATURE','BUDGET','COMPETITOR','NO_DECISION','TIMING','OTHER');

INSERT INTO `sys_dict_item` (`dict_id`,`label`,`value`,`sort`,`status`,`remark`,`created_at`,`updated_at`,`deleted_at`) VALUES
(@lost_reason_dict_id,'价格或预算不匹配','PRICE',10,1,'报价或整体预算不匹配',NOW(3),NOW(3),NULL),
(@lost_reason_dict_id,'功能不满足','FEATURE',20,1,'关键功能或集成能力不满足',NOW(3),NOW(3),NULL),
(@lost_reason_dict_id,'项目无预算','BUDGET',30,1,'客户暂无立项或采购预算',NOW(3),NOW(3),NULL),
(@lost_reason_dict_id,'选择竞品','COMPETITOR',40,1,'客户选择其他厂商',NOW(3),NOW(3),NULL),
(@lost_reason_dict_id,'无决策人推进','NO_DECISION',50,1,'未触达决策人或内部无人推进',NOW(3),NOW(3),NULL),
(@lost_reason_dict_id,'时机不合适','TIMING',60,1,'采购计划延后或暂停',NOW(3),NOW(3),NULL),
(@lost_reason_dict_id,'其他原因','OTHER',99,1,'见阶段流转补充说明',NOW(3),NOW(3),NULL);
-- ============================================================
-- mall.sql —— 商城模块建表 + 种子(垂直商城:商品复用 crm_product)
--
-- 用途:
--   1. mall_order / mall_order_item 商城订单表(P-M1 状态语义重定义,见下)
--   2. sys_api(520-523,915-917)/ sys_menu(1000-1005 商城管理目录+订单页+按钮,
--      2404-2406 P-M1 新按钮)/ sys_menu_api / sys_role_menu
--   3. sys_config 增加 mall_url 公开配置(App 端商城入口地址,is_public=1 免鉴权可读)
--   4. [P-M1 2026-11-27 地基批] 存量 6 表 DDL 固化 + mall_order 加列(买家/支付/
--      物流/轨迹锚) + 新增 4 表(地址簿/购物车/支付单/轨迹) + sys_job(33-34)
--      超时关单与自动确认收货
--
-- 订单状态语义(P-M1 重定义,2026-11-27;当时 mall_order 为空表无历史迁移):
--   旧: 1待处理 2已确认 3已完成 4已取消
--   新: 1待支付 2已支付 3已发货 4已完成 5已取消 6已关闭(超时)
--
-- ID 分配区间:sys_menu 1000-1005 / 2404-2406;sys_api 520-523 / 915-917;
--             sys_job 33-34(须固化进 demo_baseline.sql,sys_job 在基线内)
-- 执行方式:通过 DBX MCP 或 mysql 客户端逐段执行(多语句须拆单条);
--          ALTER ADD COLUMN 重复执行报 Duplicate column,忽略即可。
-- ============================================================

-- ============================================================
-- 1. 商城订单表
-- ============================================================
CREATE TABLE IF NOT EXISTS `mall_order` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '订单号(MO+日期+序号)',
  `user_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '买家ID(mall_user;0=匿名)',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联客户ID',
  `contact_name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '收货人姓名',
  `contact_phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '联系电话',
  `address` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '收货地址',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `total_quantity` decimal(14,3) NOT NULL DEFAULT '0.000' COMMENT '总数量',
  `total_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '总金额',
  `discount_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '优惠券抵扣金额',
  `coupon_no` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '使用的优惠券码',
  `pay_channel` tinyint NOT NULL DEFAULT '0' COMMENT '支付通道 0未支付 1模拟 2微信JSAPI 3余额',
  `pay_at` datetime(3) DEFAULT NULL COMMENT '支付时间',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1待处理 2已确认 3已完成 4已取消',
  `shipping_company` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '物流公司',
  `tracking_no` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '物流单号',
  `ship_at` datetime(3) DEFAULT NULL COMMENT '发货时间',
  `complete_at` datetime(3) DEFAULT NULL COMMENT '完成时间',
  `close_reason` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '取消/关闭原因',
  `expire_at` datetime(3) DEFAULT NULL COMMENT '支付截止(超时关单锚点)',
  `psi_order_id` bigint unsigned DEFAULT NULL COMMENT '关联PSI销售单ID',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_mall_order_customer` (`customer_id`),
  KEY `idx_mall_order_phone` (`contact_phone`),
  KEY `idx_mall_order_deleted` (`deleted_at`),
  KEY `idx_user` (`user_id`),
  KEY `idx_status_expire` (`status`,`expire_at`)
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城订单';

CREATE TABLE IF NOT EXISTS `mall_order_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL COMMENT '订单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID(crm_product)',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `product_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商品名称快照',
  `spec` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '规格描述快照',
  `quantity` decimal(14,3) NOT NULL COMMENT '数量',
  `unit_price` decimal(14,2) NOT NULL COMMENT '单价快照',
  `amount` decimal(14,2) NOT NULL COMMENT '金额',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_mall_item_order` (`order_id`),
  KEY `idx_mall_item_deleted` (`deleted_at`),
  KEY `idx_mall_order_item_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城订单明细';

-- ============================================================
-- 2. sys_api —— 商城管理接口(公开接口 /mall/public/* 不走 RBAC,不登记)
-- ============================================================
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` BETWEEN 1000 AND 1005;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` BETWEEN 1000 AND 1005;
DELETE FROM `sys_menu` WHERE `id` BETWEEN 1000 AND 1005;
DELETE FROM `sys_api` WHERE `id` BETWEEN 520 AND 523;

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`) VALUES
  (520, '/mall/orders',                              'GET',  '商城-订单', '商城订单列表', NOW(3), NOW(3)),
  (521, '/mall/orders/:id',                          'GET',  '商城-订单', '商城订单详情', NOW(3), NOW(3)),
  (522, '/mall/orders/:id/status',                   'PUT',  '商城-订单', '商城订单状态流转', NOW(3), NOW(3)),
  (523, '/mall/orders/:id/generate-sales-order',     'POST', '商城-订单', '商城订单手动生成销售单', NOW(3), NOW(3));

-- ============================================================
-- 3. sys_menu —— 顶级「商城管理」+ 商城订单页
--    component 与 admin 前端 src/pages 路径对应:
--    mall/order/index → src/pages/mall/order/index.tsx
--    商品的上下架/价格维护继续用现有 CRM 产品管理页,不建商城商品页
-- ============================================================
INSERT INTO `sys_menu`
  (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
VALUES
  (1000, 0,    '商城管理', '', NULL, 'ShoppingCartOutlined', 10, 0, '', 1, 1, NOW(3), NOW(3)),
  (1001, 1000, '商城订单', '/mall/order', 'mall/order/index', 'ShoppingCartOutlined', 1, 1, 'mall:order:list', 1, 1, NOW(3), NOW(3)),
  (1002, 1001, '确认订单', NULL, NULL, NULL, 1, 2, 'mall:order:confirm',   1, 1, NOW(3), NOW(3)),
  (1003, 1001, '完成订单', NULL, NULL, NULL, 2, 2, 'mall:order:finish',    1, 1, NOW(3), NOW(3)),
  (1004, 1001, '取消订单', NULL, NULL, NULL, 3, 2, 'mall:order:cancel',    1, 1, NOW(3), NOW(3)),
  (1005, 1001, '生成销售单', NULL, NULL, NULL, 4, 2, 'mall:order:generate', 1, 1, NOW(3), NOW(3));

-- ============================================================
-- 4. sys_menu_api —— 菜单(含按钮)与 API 关联
-- ============================================================
INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (1001, 520),  -- 订单列表/详情菜单 → GET /mall/orders(+ :id 详情同菜单)
  (1001, 521),
  (1002, 522),  -- 确认/完成/取消共用状态流转接口(按目标状态校验)
  (1003, 522),
  (1004, 522),
  (1005, 523);  -- 生成销售单 → POST /mall/orders/:id/generate-sales-order

-- ============================================================
-- 5. sys_role_menu —— 默认授权超管角色(id=1)
-- ============================================================
INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT 1, m.id FROM `sys_menu` m WHERE m.id BETWEEN 1000 AND 1005
ON DUPLICATE KEY UPDATE `sys_role_id` = VALUES(`sys_role_id`);

-- ============================================================
-- 6. sys_config —— mall_url 公开配置(App 端商城入口;正式商城域名部署后生效,
--    私有化部署客户在后台「系统设置」改成自己的商城地址)
-- ============================================================
INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `sort`, `remark`, `created_at`, `updated_at`)
SELECT 'site', 'mall_url', '商城站点地址', 'https://mall.devlovecode.com', 'text', 1, 1, 60, 'App 端商城入口;私有化部署改为客户专属域名', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'mall_url');

-- ═══════════════════════════════════════════════════════════════════════════
-- [P-M1 2026-11-27] 商城垂直化升级地基批增量
-- 存量 6 表 DDL 固化 + mall_order 加列 + 新增 4 表 + sys_job + 新按钮
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────── A. 存量表 DDL 固化（IF NOT EXISTS;生产已有表不受影响） ───────────────

CREATE TABLE IF NOT EXISTS `mall_user` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `phone` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '手机号(登录账号)',
  `password` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '密码(bcrypt)',
  `nickname` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '昵称',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1正常 2禁用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_mall_user_phone` (`phone`),
  KEY `idx_mall_user_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城买家账号(与sys_user员工体系隔离)';

CREATE TABLE IF NOT EXISTS `mall_coupon` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '券名',
  `threshold` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '满X可用(0=无门槛)',
  `discount` decimal(14,2) NOT NULL COMMENT '抵扣金额',
  `total_count` int NOT NULL DEFAULT '0' COMMENT '发放总量',
  `claimed` int NOT NULL DEFAULT '0' COMMENT '已领取数',
  `per_user_limit` int NOT NULL DEFAULT '1' COMMENT '每人限领(含已用)',
  `start_at` datetime(3) DEFAULT NULL COMMENT '生效开始(NULL=立即)',
  `end_at` datetime(3) DEFAULT NULL COMMENT '生效结束(NULL=长期)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1启用 2停用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_mall_coupon_status` (`status`),
  KEY `idx_mall_coupon_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=9018 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城优惠券模板';

CREATE TABLE IF NOT EXISTS `mall_user_coupon` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL COMMENT '买家ID(mall_user)',
  `coupon_id` bigint unsigned NOT NULL COMMENT '券模板ID(mall_coupon)',
  `coupon_no` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '唯一券码(C+yyyyMMdd+6位随机大写字母数字)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1未使用 2已使用 3已过期',
  `used_order_no` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '核销订单号',
  `used_at` datetime(3) DEFAULT NULL COMMENT '核销时间',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_coupon_no` (`coupon_no`),
  KEY `idx_user_coupon_user` (`user_id`),
  KEY `idx_mall_user_coupon_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城买家券实例';

CREATE TABLE IF NOT EXISTS `mall_promotion` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '活动名',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID(crm_product)',
  `promo_price` decimal(14,2) NOT NULL COMMENT '活动价',
  `start_at` datetime(3) NOT NULL COMMENT '开始时间',
  `end_at` datetime(3) NOT NULL COMMENT '结束时间',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1启用 2停用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_promotion_product` (`product_id`),
  KEY `idx_mall_promotion_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=9018 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城限时特价(同商品可多条历史活动,生效取窗口内最低价)';

CREATE TABLE IF NOT EXISTS `mall_order_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL COMMENT '订单ID',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID(crm_product)',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID',
  `product_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商品名称快照',
  `spec` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '规格描述快照',
  `quantity` decimal(14,3) NOT NULL COMMENT '数量',
  `unit_price` decimal(14,2) NOT NULL COMMENT '单价快照',
  `amount` decimal(14,2) NOT NULL COMMENT '金额',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_mall_item_order` (`order_id`),
  KEY `idx_mall_item_deleted` (`deleted_at`),
  KEY `idx_mall_order_item_sku_id` (`sku_id`)
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城订单明细';

-- mall_order 的 IF NOT EXISTS 固化版(含新列)放在段 D,先加列再建表保持顺序无关。


-- ─────────────── C. 新增 4 表 ───────────────

CREATE TABLE IF NOT EXISTS `mall_address` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL COMMENT '买家ID(mall_user)',
  `contact_name` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '收货人姓名',
  `contact_phone` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '联系电话',
  `region` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '所在地区(省市区文本)',
  `detail` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '详细地址',
  `is_default` tinyint NOT NULL DEFAULT '0' COMMENT '1默认地址(每买家至多一条)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='买家收货地址簿';

CREATE TABLE IF NOT EXISTS `mall_cart_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL COMMENT '买家ID(mall_user)',
  `product_id` bigint unsigned NOT NULL COMMENT '商品ID(crm_product)',
  `sku_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '规格SKU ID(0=单规格默认)',
  `quantity` decimal(14,3) NOT NULL COMMENT '数量',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_sku` (`user_id`,`sku_id`),
  KEY `idx_user_product` (`user_id`,`product_id`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='服务端购物车(登录买家)';

CREATE TABLE IF NOT EXISTS `mall_payment` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_no` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '支付单号(MP+日期+序号)',
  `order_no` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商城订单号(mall_order)',
  `channel` tinyint NOT NULL COMMENT '通道 1模拟 2微信JSAPI 3余额',
  `amount` decimal(14,2) NOT NULL COMMENT '支付金额',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1待支付 2成功 3失败 4已退款',
  `trade_no` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '渠道流水号(模拟通道 MOCK 前缀)',
  `paid_at` datetime(3) DEFAULT NULL COMMENT '支付成功时间',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_payment_no` (`payment_no`),
  KEY `idx_order_no` (`order_no`),
  KEY `idx_status_created` (`status`,`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城支付单(统一落账)';

CREATE TABLE IF NOT EXISTS `mall_order_track` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_no` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '商城订单号',
  `content` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '轨迹内容(追加写)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_order_no` (`order_no`)
) ENGINE=InnoDB AUTO_INCREMENT=57 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城订单轨迹';

-- ─────────────── D. mall_order 固化版 DDL（新装环境直接建全新结构;
--                    已有表走段 B 加列,IF NOT EXISTS 下本段对生产无操作） ───────────────

CREATE TABLE IF NOT EXISTS `mall_order` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_no` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '订单号(MO+日期+序号)',
  `user_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '买家ID(mall_user;0=匿名)',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联客户ID',
  `contact_name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '收货人姓名',
  `contact_phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '联系电话',
  `address` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '收货地址',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `total_quantity` decimal(14,3) NOT NULL DEFAULT '0.000' COMMENT '总数量',
  `total_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '总金额',
  `discount_amount` decimal(14,2) NOT NULL DEFAULT '0.00' COMMENT '优惠券抵扣金额',
  `coupon_no` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '使用的优惠券码',
  `pay_channel` tinyint NOT NULL DEFAULT '0' COMMENT '支付通道 0未支付 1模拟 2微信JSAPI 3余额',
  `pay_at` datetime(3) DEFAULT NULL COMMENT '支付时间',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1待处理 2已确认 3已完成 4已取消',
  `shipping_company` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '物流公司',
  `tracking_no` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '物流单号',
  `ship_at` datetime(3) DEFAULT NULL COMMENT '发货时间',
  `complete_at` datetime(3) DEFAULT NULL COMMENT '完成时间',
  `close_reason` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '取消/关闭原因',
  `expire_at` datetime(3) DEFAULT NULL COMMENT '支付截止(超时关单锚点)',
  `psi_order_id` bigint unsigned DEFAULT NULL COMMENT '关联PSI销售单ID',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_mall_order_customer` (`customer_id`),
  KEY `idx_mall_order_phone` (`contact_phone`),
  KEY `idx_mall_order_deleted` (`deleted_at`),
  KEY `idx_user` (`user_id`),
  KEY `idx_status_expire` (`status`,`expire_at`)
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商城订单';

-- ─────────────── E. sys_job 种子(33-34;须固化进 demo_baseline.sql) ───────────────

INSERT INTO `sys_job` (`id`,`job_name`,`job_group`,`cron_expression`,`bean_class`,`status`,`remark`)
VALUES
(33,'商城超时关单','商城','0 */5 * * * *','mall.order.close_expired',1,'关闭超30分钟未支付订单,回补优惠券(P-M1)'),
(34,'商城自动确认收货','商城','0 0 * * * *','mall.order.auto_confirm',1,'已发货超7天自动确认收货(P-M1)')
ON DUPLICATE KEY UPDATE `job_name`=VALUES(`job_name`),`cron_expression`=VALUES(`cron_expression`),`bean_class`=VALUES(`bean_class`),`status`=VALUES(`status`);

-- ─────────────── F. 新接口 sys_api(915-917) + 按钮(2404-2406,挂 1001) + 绑定 + 授权 ───────────────

INSERT INTO `sys_api` (`id`,`path`,`method`,`group`,`description`,`created_at`,`updated_at`) VALUES
  (915,'/mall/orders/:id/ship','PUT','商城-订单','商城订单发货(录物流公司+单号)',NOW(3),NOW(3)),
  (916,'/mall/orders/:id/mark-paid','PUT','商城-订单','商城订单确认收款(线下收款登记,待支付→已支付)',NOW(3),NOW(3)),
  (917,'/mall/orders/:id/tracks','GET','商城-订单','商城订单轨迹列表',NOW(3),NOW(3))
ON DUPLICATE KEY UPDATE `path`=VALUES(`path`),`method`=VALUES(`method`),`description`=VALUES(`description`);

INSERT INTO `sys_menu` (`id`,`parent_id`,`name`,`path`,`component`,`icon`,`sort`,`type`,`permission`,`visible`,`status`,`created_at`,`updated_at`)
VALUES
  (2404,1001,'订单发货',NULL,NULL,NULL,5,2,'mall:order:ship',1,1,NOW(3),NOW(3)),
  (2405,1001,'确认收款',NULL,NULL,NULL,6,2,'mall:order:mark-paid',1,1,NOW(3),NOW(3)),
  (2406,1001,'订单轨迹',NULL,NULL,NULL,7,2,'mall:order:tracks',1,1,NOW(3),NOW(3))
ON DUPLICATE KEY UPDATE `name`=VALUES(`name`),`parent_id`=VALUES(`parent_id`),`type`=VALUES(`type`),`permission`=VALUES(`permission`);

INSERT INTO `sys_menu_api` (`sys_menu_id`,`sys_api_id`)
VALUES (2404,915),(2405,916),(2406,917)
ON DUPLICATE KEY UPDATE `sys_menu_id`=VALUES(`sys_menu_id`);

INSERT INTO `sys_role_menu` (`sys_role_id`,`sys_menu_id`)
VALUES (1,2404),(4,2404),(9,2404),(14,2404),
       (1,2405),(4,2405),(9,2405),(14,2405),
       (1,2406),(4,2406),(9,2406),(14,2406)
ON DUPLICATE KEY UPDATE `sys_role_id`=VALUES(`sys_role_id`);

-- ─────────────── G. casbin_rule 物化策略直插(R70 教训:重启仅 LoadPolicy 不物化
--                    菜单变更,新 API 策略必须直插;幂等:先删后插同键) ───────────────

DELETE FROM `casbin_rule`
WHERE `ptype`='p' AND `v1` IN ('/mall/orders/:id/ship','/mall/orders/:id/mark-paid','/mall/orders/:id/cancel','/mall/orders/:id/tracks');

INSERT INTO `casbin_rule` (`ptype`,`v0`,`v1`,`v2`) VALUES
('p','super_admin','/mall/orders/:id/ship','PUT'),
('p','super_admin','/mall/orders/:id/mark-paid','PUT'),
('p','super_admin','/mall/orders/:id/cancel','PUT'),
('p','super_admin','/mall/orders/:id/tracks','GET'),
('p','sales_manager','/mall/orders/:id/ship','PUT'),
('p','sales_manager','/mall/orders/:id/mark-paid','PUT'),
('p','sales_manager','/mall/orders/:id/cancel','PUT'),
('p','sales_manager','/mall/orders/:id/tracks','GET'),
('p','sales_director','/mall/orders/:id/ship','PUT'),
('p','sales_director','/mall/orders/:id/mark-paid','PUT'),
('p','sales_director','/mall/orders/:id/cancel','PUT'),
('p','sales_director','/mall/orders/:id/tracks','GET'),
('p','demo','/mall/orders/:id/ship','PUT'),
('p','demo','/mall/orders/:id/mark-paid','PUT'),
('p','demo','/mall/orders/:id/cancel','PUT'),
('p','demo','/mall/orders/:id/tracks','GET');
-- ============================================================
-- demo_seed.sql —— 公开演示数据集(P29 公开演示模式配套)
--
-- 用途: 给公开试用的 admin 账号一份"活的"演示数据(CRM 链路:线索→客户→商机→合同→回款),
--       全部 DEMO- 前缀、归属 zhangsan(id=3),与 /p/demo 页口径一致;幂等(先按 DEMO 前缀删后插)。
-- 依赖: crm_lead_pool/crm_customer_pool 有 is_default=1 默认公海;sys_user id=3 zhangsan。
-- 执行: DBX 逐条执行;**本文件内容已同步并入 docs/sql/qztgo.sql 基线尾部**,
--       每周 demoWeeklyReset 重放基线时会自动恢复本数据集。
-- ============================================================

-- ── 幂等清理(只清 DEMO 前缀,不碰真实/其他数据) ──
DELETE FROM `crm_contract_payment_record` WHERE `contract_id` IN (SELECT id FROM crm_contract WHERE contract_no LIKE 'DEMO%');
DELETE FROM `crm_contract_payment_plan` WHERE `contract_id` IN (SELECT id FROM crm_contract WHERE contract_no LIKE 'DEMO%');
DELETE FROM `crm_contract` WHERE `contract_no` LIKE 'DEMO%';
DELETE FROM `crm_opportunity` WHERE `opportunity_no` LIKE 'DEMO%';
DELETE FROM `crm_customer` WHERE `customer_no` LIKE 'DEMO%';
DELETE FROM `crm_lead` WHERE `lead_no` LIKE 'DEMO%';

-- ── 线索 ×8(4 私海归 zhangsan + 4 公海;级别/来源/行业取字典值) ──
INSERT INTO `crm_lead`
  (`name`, `lead_no`, `contact_name`, `phone`, `email`, `company`, `level`, `source`, `status`, `industry`, `owner_id`, `in_pool`, `pool_id`, `remark`, `created_at`, `updated_at`)
VALUES
  ('DEMO-洛阳恒达机械(测试)', 'DEMOLH20261101001', '王经理', '13800000101', 'demo1@example.com', '洛阳恒达机械有限公司', 'B', '2', 1, '装备制造', 3, 0, NULL, '演示线索:询价一体化平台', NOW(3), NOW(3)),
  ('DEMO-郑州华夏食品(测试)', 'DEMOLH20261101002', '李主管', '13800000102', 'demo2@example.com', '郑州华夏食品有限公司', 'A', '2', 2, '食品加工', 3, 0, NULL, '演示线索:多模块演示', NOW(3), NOW(3)),
  ('DEMO-苏州精工科技(测试)', 'DEMOLH20261101003', '陈工', '13800000103', 'demo3@example.com', '苏州精工科技有限公司', 'A', '1', 2, '精密制造', 3, 0, NULL, '演示线索:审批+进销存全流程', NOW(3), NOW(3)),
  ('DEMO-佛山通达商贸(测试)', 'DEMOLH20261101004', '林经理', '13800000104', 'demo4@example.com', '佛山市通达商贸有限公司', 'B', '3', 1, '批发零售', 3, 0, NULL, '演示线索:合同回款演示', NOW(3), NOW(3)),
  ('DEMO-公海线索·合肥皖美包装', 'DEMOLH20261101005', '赵总', '13800000105', 'demo5@example.com', '合肥皖美包装有限公司', 'B', '1', 1, '包装印刷', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3)),
  ('DEMO-公海线索·东莞锦盛五金', 'DEMOLH20261101006', '黄厂长', '13800000106', 'demo6@example.com', '东莞市锦盛五金制品有限公司', 'C', '2', 1, '五金加工', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3)),
  ('DEMO-公海线索·无锡联信电子', 'DEMOLH20261101007', '周工', '13800000107', 'demo7@example.com', '无锡联信电子科技有限公司', 'B', '3', 1, '电子信息', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3)),
  ('DEMO-公海线索·常州瑞丰纺织', 'DEMOLH20261101008', '吴经理', '13800000108', 'demo8@example.com', '常州市瑞丰纺织有限公司', 'C', '1', 1, '纺织制造', NULL, 1, (SELECT id FROM crm_lead_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), '演示公海线索,可领取', NOW(3), NOW(3));

-- ── 客户 ×5(3 私海归 zhangsan + 2 公海;customer_no 前缀 DEMOKH;crm_customer 无 remark 列) ──
INSERT INTO `crm_customer`
  (`name`, `customer_no`, `level`, `source`, `status`, `industry`, `owner_id`, `in_pool`, `pool_id`, `created_at`, `updated_at`)
VALUES
  ('DEMO-洛阳恒达机械有限公司(测试)', 'DEMOKH20261101001', 'A', '2', 1, '装备制造', 3, 0, NULL, NOW(3), NOW(3)),
  ('DEMO-郑州华夏食品有限公司(测试)', 'DEMOKH20261101002', 'A', '2', 1, '食品加工', 3, 0, NULL, NOW(3), NOW(3)),
  ('DEMO-苏州精工科技有限公司(测试)', 'DEMOKH20261101003', 'A', '1', 1, '精密制造', 3, 0, NULL, NOW(3), NOW(3)),
  ('DEMO-公海客户·佛山通达商贸(测试)', 'DEMOKH20261101004', 'B', '3', 1, '批发零售', NULL, 1, (SELECT id FROM crm_customer_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), NOW(3), NOW(3)),
  ('DEMO-公海客户·合肥皖美包装(测试)', 'DEMOKH20261101005', 'B', '1', 1, '包装印刷', NULL, 1, (SELECT id FROM crm_customer_pool WHERE is_default=1 AND deleted_at IS NULL LIMIT 1), NOW(3), NOW(3));

-- ── 商机 ×4(归 zhangsan,阶段跨漏斗各档) ──
INSERT INTO `crm_opportunity`
  (`name`, `opportunity_no`, `customer_id`, `expected_amount`, `stage`, `probability`, `owner_id`, `description`, `created_at`, `updated_at`)
VALUES
  ('DEMO-恒达机械一体化平台采购(测试)', 'DEMOSJ20261101001', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101001'), 12000.00, 'PROSPECTING', 20, 3, '演示商机:初步接触', NOW(3), NOW(3)),
  ('DEMO-华夏食品管理系统(测试)', 'DEMOSJ20261101002', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101002'), 8000.00, 'ANALYSIS', 40, 3, '演示商机:需求分析', NOW(3), NOW(3)),
  ('DEMO-精工科技全模块部署(测试)', 'DEMOSJ20261101003', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101003'), 15000.00, 'PROPOSAL', 60, 3, '演示商机:方案报价', NOW(3), NOW(3)),
  ('DEMO-通达商贸二期扩容(测试)', 'DEMOSJ20261101004', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101004'), 5000.00, 'NEGOTIATION', 80, 3, '演示商机:商务谈判', NOW(3), NOW(3));

-- ── 合同 ×4(2 签署执行中+1 待审+1 赢单可回款;金额单位元) ──
INSERT INTO `crm_contract`
  (`name`, `contract_no`, `customer_id`, `opportunity_id`, `total_amount`, `received_amount`, `stage`, `owner_id`, `start_date`, `end_date`, `created_at`, `updated_at`)
VALUES
  ('DEMO-恒达机械平台实施合同(测试)', 'DEMOHT20261101001', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101001'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101001'), 12000.00, 0.00, 'APPROVAL', 3, '2026-11-15', '2027-11-14', NOW(3), NOW(3)),
  ('DEMO-华夏食品年度服务合同(测试)', 'DEMOHT20261101002', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101002'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101002'), 8000.00, 4000.00, 'EXECUTING', 3, '2026-11-05', '2027-11-04', NOW(3), NOW(3)),
  ('DEMO-精工科技部署服务合同(测试)', 'DEMOHT20261101003', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101003'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101003'), 15000.00, 15000.00, 'EXECUTING', 3, '2026-10-20', '2026-12-31', NOW(3), NOW(3)),
  ('DEMO-通达商贸扩容合同(测试)', 'DEMOHT20261101004', (SELECT id FROM crm_customer WHERE customer_no='DEMOKH20261101004'), (SELECT id FROM crm_opportunity WHERE opportunity_no='DEMOSJ20261101004'), 5000.00, 0.00, 'SIGNED', 3, '2026-11-10', '2026-12-31', NOW(3), NOW(3));

-- ── 回款计划 ×3 + 回款记录 ×1(记录须同步累计合同 received_amount) ──
INSERT INTO `crm_contract_payment_plan`
  (`contract_id`, `plan_date`, `plan_amount`, `remark`, `created_at`, `updated_at`)
SELECT c.id, '2026-12-01', 6000.00, '演示回款计划:尾款', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101001'
UNION ALL
SELECT c.id, '2026-11-20', 4000.00, '演示回款计划:第二期', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101002'
UNION ALL
SELECT c.id, '2027-01-15', 9000.00, '演示回款计划:验收款', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101003';

INSERT INTO `crm_contract_payment_record`
  (`contract_id`, `amount`, `received_date`, `method`, `remark`, `created_at`, `updated_at`)
SELECT c.id, 4000.00, '2026-11-08', '银行转账', '演示回款:首付款', NOW(3), NOW(3) FROM crm_contract c WHERE c.contract_no='DEMOHT20261101002';

-- ============================================================
-- 2026-11-28 尾部追加:文件存储页权限集恢复 + 定时任务处理器下拉/桶概览接口权限
-- 背景:storage_v2 的菜单(sys_menu 2353-2357)与接口(sys_api 859-865)自 11-13 起
--      未入基线,每周 demoWeeklyReset 重放即清场;本段与 storage_v2.sql 权限段、
--      job-bucket-api-perm.sql 同源幂等。服务器 demo_baseline.sql 需重新拼接上传。
-- 来源:qzt-go-server/docs/sql/storage_v2.sql(62-110 行) + docs/sql/job-bucket-api-perm.sql
-- ============================================================
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` BETWEEN 2353 AND 2357;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` BETWEEN 2353 AND 2357;
DELETE FROM `sys_menu` WHERE `id` BETWEEN 2353 AND 2357;
DELETE FROM `sys_api` WHERE `id` BETWEEN 859 AND 865;

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`) VALUES
  (859, '/system/storage/configs',            'GET',    '文件存储', '存储配置列表',   NOW(3), NOW(3)),
  (860, '/system/storage/configs',            'POST',   '文件存储', '新建存储配置',   NOW(3), NOW(3)),
  (861, '/system/storage/configs/:id',        'PUT',    '文件存储', '更新存储配置',   NOW(3), NOW(3)),
  (862, '/system/storage/configs/:id',        'DELETE', '文件存储', '删除存储配置',   NOW(3), NOW(3)),
  (863, '/system/storage/configs/:id/activate', 'POST', '文件存储', '启用存储配置(热切换)', NOW(3), NOW(3)),
  (864, '/system/storage/configs/:id/test',   'POST',   '文件存储', '测试存储配置连接', NOW(3), NOW(3)),
  (865, '/system/storage/files',              'GET',    '文件存储', '存储文件列表(全量)', NOW(3), NOW(3));

INSERT INTO `sys_menu`
  (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
VALUES
  (2353, 876, '文件存储', '/system/storage', 'system/storage/index', 'FolderOpenOutlined', 4, 1, 'system:storage:list', 1, 1, NOW(3), NOW(3)),
  (2354, 2353, '保存配置', NULL, NULL, NULL, 1, 2, 'system:storage:save',     1, 1, NOW(3), NOW(3)),
  (2355, 2353, '删除配置', NULL, NULL, NULL, 2, 2, 'system:storage:delete',   1, 1, NOW(3), NOW(3)),
  (2356, 2353, '启用配置', NULL, NULL, NULL, 3, 2, 'system:storage:activate', 1, 1, NOW(3), NOW(3)),
  (2357, 2353, '测试连接', NULL, NULL, NULL, 4, 2, 'system:storage:test',     1, 1, NOW(3), NOW(3));

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2353, 859),
  (2353, 865),
  (2354, 860),
  (2354, 861),
  (2355, 862),
  (2356, 863),
  (2357, 864);

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT r.id, m.id FROM sys_role r JOIN sys_menu m
  ON m.id IN (876, 2353, 2354, 2355, 2356, 2357)
WHERE r.id = 1
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu rm WHERE rm.sys_role_id = r.id AND rm.sys_menu_id = m.id
  );

INSERT INTO sys_api (path, method, `group`, description)
SELECT '/enterprise/jobs/handlers', 'GET', '定时任务', '已注册处理器列表' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_api WHERE path='/enterprise/jobs/handlers' AND method='GET' AND deleted_at IS NULL) t);

INSERT INTO sys_api (path, method, `group`, description)
SELECT '/system/storage/bucket-info', 'GET', '文件存储', '桶概览(对象数/用量/地域)' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_api WHERE path='/system/storage/bucket-info' AND method='GET' AND deleted_at IS NULL) t);

INSERT INTO sys_menu_api (sys_menu_id, sys_api_id)
SELECT m.id, a.id FROM sys_menu m JOIN sys_api a ON a.path='/enterprise/jobs/handlers' AND a.method='GET'
WHERE m.path='/enterprise/job' AND m.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_menu_api x JOIN sys_api a2 ON a2.id=x.sys_api_id WHERE a2.path='/enterprise/jobs/handlers') t2);

INSERT INTO sys_menu_api (sys_menu_id, sys_api_id)
SELECT m.id, a.id FROM sys_menu m JOIN sys_api a ON a.path='/system/storage/bucket-info' AND a.method='GET'
WHERE m.path='/system/storage' AND m.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_menu_api x JOIN sys_api a2 ON a2.id=x.sys_api_id WHERE a2.path='/system/storage/bucket-info') t2);

-- ============================================================
-- 2026-11-28 尾部追加②:官网推广口径修正(存储可插拔/内部零云依赖)
-- 内容:FAQ 新增「内部使用需要购买对象存储(OSS)或CDN吗?」+改「支持私有化部署吗」
--      「部署需要什么环境」两条答案+五角度第5条 desc。UPDATE 幂等,重放安全。
-- 背景:对齐「内部项目 OSS 是累赘」定位——演示/官网形态用 OSS+CDN,内部/交付形态
--      默认本地磁盘;推广口径不把云依赖讲成默认要求。
-- ============================================================
UPDATE sys_site_config SET faq_json = JSON_SET(faq_json,
  '$[8].a', '支持,且只提供私有化部署。整套系统(后端+数据库+所有前端)部署在客户自己的服务器上,业务数据不经过我们,企业完全自主掌控。文件存储驱动可插拔:内部使用默认本地磁盘,零云服务依赖;需要对外分发时可后台一键切换到对象存储(OSS/S3)与 CDN 加速,不影响存量文件。',
  '$[12].a', '一台 2 核 4G 以上的 Linux 服务器即可(阿里云/腾讯云等均可),依赖 MySQL 8 与 Redis,后端为单个 Go 二进制(systemd 托管),前端为纯静态文件,文件存储默认本地磁盘——内部使用不需要对象存储、无任何云服务依赖,安装维护简单。也可以联系我们提供交钥匙部署(1000 元)。')
WHERE deleted_at IS NULL;

UPDATE sys_site_config SET modules_json = JSON_SET(modules_json,
  '$[4].desc', '数据落企业自己的服务器，文件存储本地磁盘与对象存储任选——内部使用默认本地磁盘、零云服务依赖；域名与外部服务零硬编码，每家企业独立部署、独立数据。')
WHERE deleted_at IS NULL;

UPDATE sys_site_config SET faq_json = JSON_ARRAY_INSERT(faq_json, '$[9]',
  CAST('{"q":"内部使用需要购买对象存储(OSS)或CDN吗?","a":"不需要。行简的文件存储驱动可插拔:内部使用默认本地磁盘,一台服务器+MySQL+Redis 即可运行,无云服务依赖、无按量流量费。只有需要对外门户(官网图片、商城商品图)或多地加速分发时,才建议选配对象存储(阿里云 OSS 或 S3 兼容)与 CDN 加速,均为后台可选配置、一键切换,不影响存量文件。"}' AS JSON))
WHERE deleted_at IS NULL;

-- ════════════════════════════════════════════════════════════════
-- P-F9 轻量线索评分(2026-12-02):以下为 docs/sql/lead_score.sql 原文增量段
-- ════════════════════════════════════════════════════════════════

-- lead_score.sql P-F9 轻量线索评分:crm_lead 加评分列 + 评分配置(sys_config) + 定时任务(sys_job 35) + 重算接口权限(sys_api 920 + casbin)。
-- 幂等:可重复执行(守卫 ALTER + WHERE NOT EXISTS + ON DUPLICATE KEY + 先删后插固定授权)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < lead_score.sql。
-- ID 区间:sys_api 920,sys_job 35,sys_config key=crm.lead.score_*,casbin 授权 4 销售角色(同 batch-assign 口径)。

-- ======================================================================
-- 1. crm_lead 加列:score(0-100) + last_scored_at
-- ======================================================================


-- ======================================================================
-- 2. sys_config 评分开关 + 规则 JSON(group=crm;默认关,规则为官方推荐默认集)
-- ======================================================================

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.lead.score_enabled', '线索评分开关', '0', 'bool', 0, 1, 1, 6, '开启后按评分规则定时/动作刷新线索评分并同步等级'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.lead.score_enabled');

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.lead.score_rules', '线索评分规则', '{"sync_level":true,"threshold_a":80,"threshold_b":60,"rules":[{"name":"官网留言来源","dimension":"source","op":"eq","value":"官网留言","score":15,"enabled":true},{"name":"抖音广告来源","dimension":"source","op":"eq","value":"抖音广告","score":10,"enabled":true},{"name":"留了手机号","dimension":"has_phone","op":"eq","value":"1","score":5,"enabled":true},{"name":"近7天有跟进","dimension":"follow_7d","op":"gte","value":"1","score":15,"enabled":true},{"name":"近30天跟进≥3次","dimension":"follow_30d","op":"gte","value":"3","score":10,"enabled":true},{"name":"累计跟进≥5次","dimension":"follow_total","op":"gte","value":"5","score":5,"enabled":true},{"name":"30天未互动衰减","dimension":"idle_days","op":"gt","value":"30","score":-10,"enabled":true}]}', 'json', 0, 1, 1, 7, '评分维度与加减分规则;等级阈值 A/B;命中求和后截断到 0-100'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.lead.score_rules');

-- ======================================================================
-- 3. sys_job id=35 线索评分刷新(每日 02:30,避开 02:00 公海回收与 03:00 演示重置)
-- ======================================================================

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`)
VALUES (35, '线索评分刷新', 'crm', '0 30 2 * * *', 'crm.lead.score', 1, 'P-F9 线索评分:按评分规则全量重算并同步等级;总开关 crm.lead.score_enabled 关闭时跳过')
ON DUPLICATE KEY UPDATE `job_name` = VALUES(`job_name`), `cron_expression` = VALUES(`cron_expression`), `bean_class` = VALUES(`bean_class`), `remark` = VALUES(`remark`);

-- ======================================================================
-- 4. sys_api 920 + casbin 授权(重算接口;/crm/leads/rescore POST)
-- ======================================================================

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (920, '/crm/leads/rescore', 'POST', 'crm', '线索评分批量重算')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` = '/crm/leads/rescore';
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'sale', '/crm/leads/rescore', 'POST'),
('p', 'sales_director', '/crm/leads/rescore', 'POST'),
('p', 'sales_manager', '/crm/leads/rescore', 'POST'),
('p', 'test_role', '/crm/leads/rescore', 'POST');

-- ════════════════════════════════════════════════════════════════
-- P-F12 客户价值分析 RFM(2026-12-02):以下为 docs/sql/customer_value.sql 原文增量段
-- ════════════════════════════════════════════════════════════════

-- customer_value.sql P-F12 客户价值分析(RFM):物化表 + 阈值配置 + 定时任务(sys_job 36) + 页面菜单(sys_menu 2410) + 接口权限(sys_api 921-923 + casbin)。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + WHERE NOT EXISTS + ON DUPLICATE KEY + 先删后插固定授权)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < customer_value.sql。
-- ID 区间:sys_api 921-923,sys_job 36,sys_menu 2410,sys_config key=crm.rfm.thresholds,菜单授 super_admin(1)/sales_manager(4)/sales_director(9)。

-- ======================================================================
-- 1. 建表 crm_customer_value(每客户一行,job/手动全量重建)
-- ======================================================================

CREATE TABLE IF NOT EXISTS `crm_customer_value` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint unsigned NOT NULL COMMENT '客户ID',
  `customer_name` varchar(255) NOT NULL COMMENT '客户名称',
  `owner_id` bigint unsigned NULL DEFAULT NULL COMMENT '负责人ID(公海客户为NULL)',
  `last_payment_date` date NULL DEFAULT NULL COMMENT '最近回款日期(从未回款为NULL)',
  `r_days` int NULL DEFAULT NULL COMMENT '距最近回款天数(从未回款为NULL)',
  `contract_count` int NOT NULL DEFAULT 0 COMMENT '未软删合同数(F)',
  `total_amount` decimal(14,2) NOT NULL DEFAULT 0 COMMENT '累计回款金额(M)',
  `r_level` tinyint NOT NULL DEFAULT 0 COMMENT 'R高低(1高 0低)',
  `f_level` tinyint NOT NULL DEFAULT 0 COMMENT 'F高低(1高 0低)',
  `m_level` tinyint NOT NULL DEFAULT 0 COMMENT 'M高低(1高 0低)',
  `segment` varchar(32) NOT NULL DEFAULT '' COMMENT '八象限分层',
  `computed_at` datetime NULL DEFAULT NULL COMMENT '计算时间',
  `created_at` datetime(3) NULL DEFAULT NULL,
  `updated_at` datetime(3) NULL DEFAULT NULL,
  `deleted_at` datetime(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_customer` (`customer_id`),
  KEY `idx_segment` (`segment`),
  KEY `idx_owner` (`owner_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '客户价值分析物化表(RFM,P-F12)';

-- ======================================================================
-- 2. sys_config 阈值(group=crm)
-- ======================================================================

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'crm', 'crm.rfm.thresholds', 'RFM价值分层阈值', '{"r_days":90,"f_count":2,"m_amount":10000}', 'json', 0, 1, 1, 8, 'R=距最近回款天数≤r_days为高;F=合同数≥f_count为高;M=累计回款≥m_amount为高'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'crm.rfm.thresholds');

-- ======================================================================
-- 3. sys_job id=36 客户价值刷新(每日 03:10,避开 02:30 评分与周一 03:00 演示重置)
-- ======================================================================

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`)
VALUES (36, '客户价值分析刷新', 'crm', '0 10 3 * * *', 'crm.customer_value.refresh', 1, 'P-F12 客户价值 RFM:全量聚合合同数/累计回款/最近回款并重建物化表')
ON DUPLICATE KEY UPDATE `job_name` = VALUES(`job_name`), `cron_expression` = VALUES(`cron_expression`), `bean_class` = VALUES(`bean_class`), `remark` = VALUES(`remark`);

-- ======================================================================
-- 4. sys_api 921-923 + casbin(管理层视角,页面仅授销售管理层与超管)
-- ======================================================================

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (921, '/crm/customer-values', 'GET', 'crm', '客户价值分页(P-F12)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (922, '/crm/customer-values/distribution', 'GET', 'crm', '客户价值八象限分布(P-F12)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (923, '/crm/customer-values/refresh', 'POST', 'crm', '客户价值手动重算(P-F12)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` IN ('/crm/customer-values', '/crm/customer-values/distribution', '/crm/customer-values/refresh');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'super_admin', '/crm/customer-values', 'GET'),
('p', 'super_admin', '/crm/customer-values/distribution', 'GET'),
('p', 'super_admin', '/crm/customer-values/refresh', 'POST'),
('p', 'sales_director', '/crm/customer-values', 'GET'),
('p', 'sales_director', '/crm/customer-values/distribution', 'GET'),
('p', 'sales_director', '/crm/customer-values/refresh', 'POST'),
('p', 'sales_manager', '/crm/customer-values', 'GET'),
('p', 'sales_manager', '/crm/customer-values/distribution', 'GET'),
('p', 'sales_manager', '/crm/customer-values/refresh', 'POST');

-- ======================================================================
-- 5. sys_menu 2410 客户价值分析(挂 128 客户管理目录,sort 20) + role_menu
-- ======================================================================

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`)
VALUES (2410, 128, '客户价值分析', '/crm/customer-value', 'crm/customer-value/index', 'FundOutlined', 20, 1, '', 1, 1)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `path` = VALUES(`path`), `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`), `type` = VALUES(`type`), `visible` = VALUES(`visible`), `status` = VALUES(`status`);

INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2410), (4, 2410), (9, 2410);

-- ════════════════════════════════════════════════════════════════
-- P3 全渠道线索中心(2026-12-03):以下为 docs/sql/marketing_forms.sql 原文增量段
-- ════════════════════════════════════════════════════════════════

-- marketing_forms.sql P3 全渠道线索中心:表单渠道表 + 线索池表 + 菜单(sys_menu 2411-2412) + 接口权限(sys_api 924-930 + casbin super_admin)。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + ON DUPLICATE KEY + INSERT IGNORE + 先删后插固定授权)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < marketing_forms.sql。
-- ID 区间:sys_api 924-930,sys_menu 2411-2412(挂 980 营销目录,与既有口径一致仅授 super_admin 角色 1)。

-- ======================================================================
-- 1. 建表 marketing_form_channel + marketing_pool_lead
-- ======================================================================

CREATE TABLE IF NOT EXISTS `marketing_form_channel` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) NOT NULL COMMENT '渠道名(转CRM线索时作为来源source)',
  `token` varchar(64) NOT NULL COMMENT '提交凭证(URL路径段,32位随机hex)',
  `remark` varchar(255) NULL DEFAULT NULL COMMENT '备注',
  `enabled` tinyint NOT NULL DEFAULT 1 COMMENT '1启用 0停用(停用后公开提交拒绝)',
  `created_by` bigint unsigned NULL DEFAULT NULL COMMENT '创建人',
  `created_at` datetime(3) NULL DEFAULT NULL,
  `updated_at` datetime(3) NULL DEFAULT NULL,
  `deleted_at` datetime(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_token` (`token`),
  KEY `idx_enabled` (`enabled`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '表单渠道(P3全渠道线索中心)';

CREATE TABLE IF NOT EXISTS `marketing_pool_lead` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `channel_id` bigint unsigned NOT NULL COMMENT '渠道ID',
  `channel_name` varchar(64) NOT NULL COMMENT '渠道名(冗余)',
  `name` varchar(64) NOT NULL COMMENT '姓名',
  `phone` varchar(30) NULL DEFAULT NULL COMMENT '电话',
  `email` varchar(100) NULL DEFAULT NULL COMMENT '邮箱',
  `company` varchar(255) NULL DEFAULT NULL COMMENT '公司',
  `message` text NULL COMMENT '留言内容',
  `source_url` varchar(255) NULL DEFAULT NULL COMMENT '提交来源页URL',
  `ip` varchar(64) NULL DEFAULT NULL COMMENT '提交IP',
  `status` tinyint NOT NULL DEFAULT 0 COMMENT '0待处理 1已转CRM 2已忽略',
  `crm_lead_id` bigint unsigned NULL DEFAULT NULL COMMENT '转化后的CRM线索ID',
  `created_at` datetime(3) NULL DEFAULT NULL,
  `updated_at` datetime(3) NULL DEFAULT NULL,
  `deleted_at` datetime(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_channel` (`channel_id`),
  KEY `idx_status` (`status`),
  KEY `idx_phone` (`phone`),
  KEY `idx_crm_lead` (`crm_lead_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '表单渠道线索池(P3全渠道线索中心)';

-- ======================================================================
-- 2. sys_api 924-930(公开提交端点不登记 sys_api,同 mall/public 口径)
-- ======================================================================

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (924, '/marketing/channels', 'GET', 'marketing', '表单渠道列表(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (925, '/marketing/channels', 'POST', 'marketing', '创建表单渠道(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (926, '/marketing/channels/:id', 'PUT', 'marketing', '编辑表单渠道(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (927, '/marketing/channels/:id', 'DELETE', 'marketing', '删除表单渠道(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (928, '/marketing/pool-leads', 'GET', 'marketing', '线索池分页(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (929, '/marketing/pool-leads/:id/convert', 'POST', 'marketing', '池线索转CRM(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (930, '/marketing/pool-leads/:id/ignore', 'POST', 'marketing', '忽略池线索(P3)')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

-- ======================================================================
-- 3. casbin(super_admin 全量 7 条;营销菜单既有口径仅授超管)
-- ======================================================================

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND v1 IN ('/marketing/channels', '/marketing/channels/:id', '/marketing/pool-leads', '/marketing/pool-leads/:id/convert', '/marketing/pool-leads/:id/ignore');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'super_admin', '/marketing/channels', 'GET'),
('p', 'super_admin', '/marketing/channels', 'POST'),
('p', 'super_admin', '/marketing/channels/:id', 'PUT'),
('p', 'super_admin', '/marketing/channels/:id', 'DELETE'),
('p', 'super_admin', '/marketing/pool-leads', 'GET'),
('p', 'super_admin', '/marketing/pool-leads/:id/convert', 'POST'),
('p', 'super_admin', '/marketing/pool-leads/:id/ignore', 'POST');

-- ======================================================================
-- 4. sys_menu 2411-2412(挂 980 营销目录) + role_menu
-- ======================================================================

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`)
VALUES (2411, 980, '表单渠道', '/marketing/channel', 'marketing/channel/index', 'SendOutlined', 4, 1, '', 1, 1)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `path` = VALUES(`path`), `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`), `type` = VALUES(`type`), `visible` = VALUES(`visible`), `status` = VALUES(`status`);
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`)
VALUES (2412, 980, '线索池', '/marketing/pool-lead', 'marketing/pool-lead/index', 'InboxOutlined', 5, 1, '', 1, 1)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `path` = VALUES(`path`), `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`), `type` = VALUES(`type`), `visible` = VALUES(`visible`), `status` = VALUES(`status`);

INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2411), (1, 2412);

-- ════════════════════════════════════════════════════════════════
-- P5 AI 测评获客钩子(2026-12-03):以下为 docs/sql/marketing_assessment.sql 原文增量段
-- ════════════════════════════════════════════════════════════════

-- marketing_assessment.sql P5 AI 测评获客钩子:测评记录表 + 内置留资渠道行「AI健康度测评」(P3 线索池渠道)。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + WHERE NOT EXISTS)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < marketing_assessment.sql。
-- 说明:测评三个端点均为公开接口(免登+IP 频控),按 mall/public 口径不登记 sys_api;admin 侧无新页面(留资进 P3 线索池,复用线索池页管理)。

-- ======================================================================
-- 1. 建表 marketing_assessment
-- ======================================================================

CREATE TABLE IF NOT EXISTS `marketing_assessment` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `answers_json` varchar(64) NOT NULL COMMENT '答案JSON数组(6元素,每题选项下标0-3)',
  `total_score` int NOT NULL DEFAULT 0 COMMENT '总分(0-100,规则归一化)',
  `level` varchar(32) NULL DEFAULT NULL COMMENT '分级(起步期/成长期/成熟期/标杆期)',
  `dimension_scores_json` varchar(64) NULL DEFAULT NULL COMMENT '维度得分JSON数组(6元素,0-8)',
  `summary` text NULL COMMENT '总评(LLM降级时为模板文案)',
  `suggestions_json` text NULL COMMENT '建议JSON数组(3条)',
  `llm_used` tinyint NOT NULL DEFAULT 0 COMMENT '1=LLM生成 0=降级模板',
  `name` varchar(64) NULL DEFAULT NULL COMMENT '留资姓名',
  `phone` varchar(30) NULL DEFAULT NULL COMMENT '留资电话',
  `company` varchar(255) NULL DEFAULT NULL COMMENT '留资公司',
  `contacted_at` datetime NULL DEFAULT NULL COMMENT '留资时间',
  `pool_lead_id` bigint unsigned NULL DEFAULT NULL COMMENT '写入线索池的池行ID',
  `created_at` datetime(3) NULL DEFAULT NULL,
  `updated_at` datetime(3) NULL DEFAULT NULL,
  `deleted_at` datetime(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_pool_lead` (`pool_lead_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'CRM健康度自测记录(P5 AI测评获客钩子)';

-- ======================================================================
-- 2. 内置留资渠道行(P3 线索池渠道;token 为占位,内置渠道不走公开提交 URL)
-- ======================================================================

INSERT INTO `marketing_form_channel` (`name`, `token`, `remark`, `enabled`, `created_by`)
SELECT 'AI健康度测评', 'p5-assessment-builtin-0000000000000000', 'P5 内置渠道:官网测评留资自动写入,不走公开提交URL', 1, 1
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `marketing_form_channel` WHERE `name` = 'AI健康度测评' AND `deleted_at` IS NULL);
-- R78 回归修复固化段(2026-12-03)——当日回归 D1/D2/D3+P2 修复
-- 幂等:ON DUPLICATE KEY / WHERE NOT EXISTS / 条件 UPDATE,可重复执行
-- ======================================================================

-- R78-D1(P1):P-F9 线索评分开关必须为开(基线种子原为 0,12-01 重置后评分链静默失效)
UPDATE `sys_config` SET `value` = '1' WHERE `key` = 'crm.lead.score_enabled' AND `value` <> '1';

-- R78-D2(P2):P3 全渠道线索中心授权缺口——表单渠道/线索池/同步日志授 sales_director(菜单2411/2412)
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'sales_director', '/marketing/channels', 'GET'),
('p', 'sales_director', '/marketing/channels', 'POST'),
('p', 'sales_director', '/marketing/pool-leads', 'GET'),
('p', 'sales_director', '/marketing/pool-leads/:id/convert', 'POST'),
('p', 'sales_director', '/marketing/pool-leads/:id/ignore', 'POST'),
('p', 'sales_director', '/marketing/logs', 'GET'),
('p', 'sales_director', '/marketing/logs/:id', 'GET'),
('p', 'sales_director', '/marketing/accounts', 'GET')
AS new_row
ON DUPLICATE KEY UPDATE `v2` = new_row.v2;
INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (9, 2411), (9, 2412) AS nr
ON DUPLICATE KEY UPDATE `sys_menu_id` = nr.sys_menu_id;

-- R78-D3(P2):网盘分享授权缺口——/cloud/shares 全角色 403,补 sales_director + employee
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'sales_director', '/cloud/shares', 'POST'),
('p', 'sales_director', '/cloud/shares', 'GET'),
('p', 'sales_director', '/cloud/shares/:id', 'DELETE'),
('p', 'employee', '/cloud/shares', 'POST'),
('p', 'employee', '/cloud/shares', 'GET'),
('p', 'employee', '/cloud/shares/:id', 'DELETE')
AS new_row2
ON DUPLICATE KEY UPDATE `v2` = new_row2.v2;

-- R78-P2-2:福利价截止日期漏网载体——crm_product#1 描述仍写「2026 年底前签约有效」
UPDATE `crm_product`
SET `description` = REPLACE(REPLACE(`description`, '年末福利价，2026 年底前签约有效', '福利价，2027 年 3 月 31 日前签约有效'), '年末福利价,2026 年底前签约有效', '福利价,2027 年 3 月 31 日前签约有效')
WHERE `name` = '行简一体化管理平台' AND `description` LIKE '%2026 年底%';

-- R78-P2-3:夹具测试商品 id=191「产品」(¥500,000) 不进基线;每周重置后若重现按此清理
UPDATE `crm_product` SET `deleted_at` = NOW() WHERE `id` = 191 AND `deleted_at` IS NULL;

-- ======================================================================
-- 增量段 基线补齐 8 张历史外表(2026-12-03,数据库冗余清理第一批配套)
-- cloud_share/im_*3/sys_connect_code/workflow_*2/crm_product_category 此前不在任何基线,
-- 依赖「重置不触碰基线外表」的免疫特性存活(R65/IM 记忆口径);新环境单文件建库会缺这 8 张表。
-- 用 IF NOT EXISTS 且不带 DROP:已有库重放时自动跳过(免疫语义不变),新库建表补齐。
-- DDL 取自 2026-12-03 线上 mysqldump --no-data;新环境如需种子另执行
-- product_category.sql / workflow_demo_seeds.sql 等(本基线不含其数据)。
-- ======================================================================
CREATE TABLE IF NOT EXISTS `cloud_share` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `token` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '分享令牌(43位base64url)',
  `file_id` bigint unsigned NOT NULL COMMENT '被分享的文件ID',
  `owner_id` bigint unsigned NOT NULL COMMENT '创建人(分享所有者)',
  `extract_code` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '提取码(可空)',
  `expire_at` datetime NOT NULL COMMENT '过期时间',
  `disabled` tinyint NOT NULL DEFAULT '0' COMMENT '0正常 1=已取消',
  `download_count` int NOT NULL DEFAULT '0' COMMENT '累计下载次数',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_token` (`token`),
  KEY `idx_cloud_share_file_id` (`file_id`),
  KEY `idx_cloud_share_owner_id` (`owner_id`),
  KEY `idx_cloud_share_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='网盘文件分享';

CREATE TABLE IF NOT EXISTS `crm_product_category` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `parent_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '父分类ID(0=顶层)',
  `name` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '分类名称(同层唯一)',
  `sort` int NOT NULL DEFAULT '0' COMMENT '排序号(升序)',
  `status` tinyint NOT NULL DEFAULT '1' COMMENT '1启用 2停用',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_parent_name` (`parent_id`,`name`),
  KEY `idx_crm_product_category_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CRM产品分类树';

CREATE TABLE IF NOT EXISTS `im_conversation` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `type` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '会话类型:single/group',
  `name` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '会话名称(群名;单聊为空,前端按对端昵称展示)',
  `owner_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '所有者用户ID(单聊=发起人,群聊=创建人)',
  `conv_key` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '会话幂等键(single=min_max,group=NULL;唯一索引对 NULL 不去重)',
  `last_message_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '最新消息ID(列表冗余展示)',
  `last_message_at` datetime(3) DEFAULT NULL COMMENT '最新消息时间(会话列表排序字段,无消息为NULL排最后)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_conv_key` (`conv_key`),
  KEY `idx_im_conversation_type` (`type`),
  KEY `idx_im_conversation_owner` (`owner_id`),
  KEY `idx_im_conversation_last_message_at` (`last_message_at`),
  KEY `idx_im_conversation_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='IM 会话';

CREATE TABLE IF NOT EXISTS `im_conversation_member` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `conversation_id` bigint unsigned NOT NULL COMMENT '会话ID',
  `user_id` bigint unsigned NOT NULL COMMENT '成员用户ID(sys_user)',
  `last_read_message_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '已读游标(已读到的最大消息ID)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(预留规范列;成员退出实际走硬删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_conv_member` (`conversation_id`,`user_id`),
  KEY `idx_im_conversation_member_user` (`user_id`),
  KEY `idx_im_conversation_member_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=54 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='IM 会话成员(退出即硬删,保证唯一索引可重进)';

CREATE TABLE IF NOT EXISTS `im_message` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `conversation_id` bigint unsigned NOT NULL COMMENT '会话ID',
  `sender_id` bigint unsigned NOT NULL COMMENT '发送人用户ID(sys_user)',
  `content_type` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'text' COMMENT '内容类型(v1 仅 text)',
  `content` text COLLATE utf8mb4_unicode_ci COMMENT '消息内容',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_im_message_conv` (`conversation_id`,`id`),
  KEY `idx_im_message_sender` (`sender_id`),
  KEY `idx_im_message_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='IM 消息';

CREATE TABLE IF NOT EXISTS `sys_connect_code` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL COMMENT '属主用户ID',
  `code_hash` varchar(64) COLLATE utf8mb4_general_ci NOT NULL COMMENT '授权码SHA256',
  `expires_at` datetime(3) NOT NULL COMMENT '过期时间',
  `redeemed_at` datetime(3) DEFAULT NULL COMMENT '兑换时间(空=未兑换)',
  `key_id` bigint unsigned DEFAULT '0' COMMENT '兑换出的API Key ID',
  `redeemed_ip` varchar(45) COLLATE utf8mb4_general_ci DEFAULT '' COMMENT '兑换方IP',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_connect_code_hash` (`code_hash`),
  KEY `idx_sys_connect_code_user_id` (`user_id`),
  KEY `idx_sys_connect_code_deleted_at` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='MCP连接授权码(WorkBuddy等客户端IDP一键接入)';

CREATE TABLE IF NOT EXISTS `workflow_definition` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(100) NOT NULL COMMENT '名称',
  `description` varchar(500) DEFAULT '' COMMENT '描述',
  `trigger_type` varchar(20) NOT NULL DEFAULT 'MANUAL' COMMENT '触发类型:MANUAL/CRON/EVENT',
  `trigger_config` text COMMENT '触发配置JSON',
  `graph` text COMMENT '画布节点图JSON',
  `enabled` tinyint NOT NULL DEFAULT '0' COMMENT '启用:1是 0否',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '创建人ID(sys_user)',
  `last_run_at` datetime(3) DEFAULT NULL COMMENT '最近运行时间',
  `run_count` bigint NOT NULL DEFAULT '0' COMMENT '累计运行次数',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_workflow_definition_trigger` (`trigger_type`,`enabled`),
  KEY `idx_workflow_definition_owner` (`owner_id`),
  KEY `idx_workflow_definition_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=49 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='自动化工作流定义';

CREATE TABLE IF NOT EXISTS `workflow_run` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `definition_id` bigint unsigned NOT NULL COMMENT '工作流定义ID',
  `trigger_source` varchar(20) NOT NULL COMMENT '触发来源:MANUAL/CRON/EVENT',
  `trigger_payload` text COMMENT '触发参数JSON(事件上下文快照)',
  `status` varchar(20) NOT NULL DEFAULT 'RUNNING' COMMENT '状态:RUNNING/SUCCESS/FAILED',
  `node_trace` text COMMENT '节点执行轨迹JSON:[{number,name,node_type,status,output,error}]',
  `error` varchar(1000) DEFAULT '' COMMENT '失败原因',
  `cost_ms` bigint NOT NULL DEFAULT '0' COMMENT '耗时毫秒',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_workflow_run_definition` (`definition_id`),
  KEY `idx_workflow_run_status` (`status`),
  KEY `idx_workflow_run_created` (`created_at`),
  KEY `idx_workflow_run_deleted` (`deleted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=72 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='自动化工作流执行记录';;

-- ======================================================================
-- 增量段 数据库冗余清理第一批(2026-12-03):重复API改绑 + 任务日志清理任务
-- 处理器 sys.joblog.cleanup 注册于 internal/module/system/service/joblog_cleanup_job.go
-- 对应 DDL/DML 与验证语句见 docs/sql/db_cleanup_20261203.sql(主 dump 段已同步手术)
-- ======================================================================
INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (632, 56), (633, 57), (631, 84)
ON DUPLICATE KEY UPDATE sys_menu_id = VALUES(sys_menu_id);

INSERT INTO `sys_job` (`id`, `job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`)
VALUES (37, '任务日志清理', '系统', '0 40 3 * * *', 'sys.joblog.cleanup', 1, '每日 03:40 清理 14 天前的任务执行日志(job24/26 每分钟落库,无保留期则 sys_job_log 无限膨胀)')
ON DUPLICATE KEY UPDATE job_name = VALUES(job_name), cron_expression = VALUES(cron_expression), bean_class = VALUES(bean_class), status = VALUES(status), remark = VALUES(remark), deleted_at = NULL;


-- ======================================================================
-- 增量段 客户来源字典加「商城」(2026-12-04)
-- 商城订单自动建客户曾硬编码 source='MALL'(不在 CUSTOMER_SOURCE 字典,列表裸显英文);
-- 归一为数字编码 5=商城,写入点 mall/service/order.go ensureCustomer 同步改值,
-- 存量 MALL→5、other/OTHER/manual→99(手工 SQL 已在线上执行,此处固化防周一重置回滚)。
-- ======================================================================
INSERT INTO `sys_dict_item` (`id`, `dict_id`, `label`, `value`, `sort`, `status`)
VALUES (160, 4, '商城', '5', 5, 1)
ON DUPLICATE KEY UPDATE `label` = VALUES(`label`), `value` = VALUES(`value`), `sort` = VALUES(`sort`), `status` = VALUES(`status`), `deleted_at` = NULL;

-- ── aibot AI获客助手建表固化(2026-12-04) ──
-- 表结构进基线保证新部署有表;aibot_* 表内容不进基线种子(demoWeeklyReset 重放不清数据,配置持久)。
-- 完整文件(含 menu/api/casbin 授权段)见 docs/sql/aibot.sql。

-- ── 1. 建表(6 张) ──

CREATE TABLE IF NOT EXISTS `aibot_config` (
  `key` varchar(64) NOT NULL COMMENT '配置键',
  `value` text COMMENT '配置值(话术为大段文本)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`key`),
  KEY `idx_aibot_config_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手运行配置(不走sys_config,重置免疫)';

CREATE TABLE IF NOT EXISTS `aibot_visitor` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `channel` varchar(20) NOT NULL COMMENT '来源渠道(web/mp_sub/mp_svc/wecom_kf)',
  `channel_uid` varchar(64) NOT NULL COMMENT '渠道内唯一标识',
  `name` varchar(64) DEFAULT NULL COMMENT '称呼',
  `company` varchar(255) DEFAULT NULL COMMENT '公司',
  `contact` varchar(100) DEFAULT NULL COMMENT '联系方式',
  `profile_json` text COMMENT '画像JSON',
  `intent` varchar(4) DEFAULT NULL COMMENT '意向等级A/B/C/D',
  `intent_reason` varchar(100) DEFAULT NULL COMMENT '定级原因',
  `red_flag` varchar(100) DEFAULT NULL COMMENT '红旗说明',
  `pool_lead_id` bigint unsigned DEFAULT NULL COMMENT '关联线索池行ID',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_aibot_visitor_channel` (`channel`, `channel_uid`),
  KEY `idx_aibot_visitor_intent` (`intent`),
  KEY `idx_aibot_visitor_pool_lead` (`pool_lead_id`),
  KEY `idx_aibot_visitor_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手访客(渠道身份+画像+意向)';

CREATE TABLE IF NOT EXISTS `aibot_message` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `visitor_id` bigint unsigned NOT NULL COMMENT '访客ID',
  `role` varchar(12) NOT NULL COMMENT 'user/assistant',
  `content` text NOT NULL COMMENT '内容',
  `channel` varchar(20) DEFAULT NULL COMMENT '渠道(冗余)',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_aibot_message_visitor` (`visitor_id`, `id`),
  KEY `idx_aibot_message_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手对话消息';

CREATE TABLE IF NOT EXISTS `aibot_dedup` (
  `msg_id` varchar(128) NOT NULL COMMENT '渠道消息ID(渠道前缀+原生ID)',
  `seen_at` bigint DEFAULT NULL COMMENT '首次见到时间(unix秒)',
  PRIMARY KEY (`msg_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手渠道消息幂等去重(7天清理)';

CREATE TABLE IF NOT EXISTS `aibot_qualify` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `visitor_id` bigint unsigned NOT NULL COMMENT '访客ID',
  `asked_form` tinyint(1) DEFAULT '0' COMMENT '已问形态',
  `answered_form` tinyint(1) DEFAULT '0' COMMENT '已答形态',
  `asked_budget` tinyint(1) DEFAULT '0' COMMENT '已问预算',
  `answered_budget` tinyint(1) DEFAULT '0' COMMENT '已答预算',
  `asked_timeline` tinyint(1) DEFAULT '0' COMMENT '已问上线时间',
  `answered_timeline` tinyint(1) DEFAULT '0' COMMENT '已答上线时间',
  `contact_asked` tinyint(1) DEFAULT '0' COMMENT '已邀请留资',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_aibot_qualify_visitor` (`visitor_id`),
  KEY `idx_aibot_qualify_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手三连问状态';

CREATE TABLE IF NOT EXISTS `aibot_takeover` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `visitor_id` bigint unsigned NOT NULL COMMENT '访客ID',
  `taken_at` bigint DEFAULT NULL COMMENT '接管时间(unix秒)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_aibot_takeover_visitor` (`visitor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手人工接管(转人工后停自动回)';


-- ── 2. 渠道凭证种子(sys_oauth_config 3 provider,enabled=0 待配置) ──

INSERT INTO `sys_oauth_config` (`provider`, `name`, `enabled`, `app_id`, `app_secret`, `extra`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot_mp_sub', 'AI助手-订阅号', 0, '', '', '{"token":"","aes_key":""}', '官网 AI 助手订阅号渠道(AppID/AppSecret+回调Token/EncodingAESKey)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_oauth_config` WHERE `provider` = 'aibot_mp_sub');

INSERT INTO `sys_oauth_config` (`provider`, `name`, `enabled`, `app_id`, `app_secret`, `extra`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot_mp_svc', 'AI助手-服务号', 0, '', '', '{"token":"","aes_key":""}', '官网 AI 助手服务号渠道(回调+客服消息下发)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_oauth_config` WHERE `provider` = 'aibot_mp_svc');

INSERT INTO `sys_oauth_config` (`provider`, `name`, `enabled`, `app_id`, `app_secret`, `extra`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot_wecom_kf', 'AI助手-企微客服', 0, '', '', '{"token":"","aes_key":"","open_kf_ids":[]}', 'AI 助手企微微信客服渠道(app_id=企业ID, secret=微信客服应用secret)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_oauth_config` WHERE `provider` = 'aibot_wecom_kf');

-- ── 官网挂件固化-AI助手qzt内置版(2026-12-04 晚,替代旧 leadbot 版) ──
-- 挂件指向 qzt /aibot/public/widget.js(leadbot 独立实例已退役);幂等 UPDATE 补回 analytics_code。
UPDATE `sys_site_config` SET `analytics_code` = '<script src="https://admin.devlovecode.com/prod-api/aibot/public/widget.js" defer></script>', `updated_at` = NOW() WHERE `id` = (SELECT id FROM (SELECT id FROM `sys_site_config` ORDER BY `id` DESC LIMIT 1) t);

-- ── AI 模型配置收敛:ai_model 加 kind 列(2026-12-05) ──
-- chat/embedding 分型,同类型内单条 is_default 生效;嵌入模型表驱动优先(env 兜底零破坏)。
-- 原文增量段见 docs/sql/ai_model_kind.sql。
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_model' AND COLUMN_NAME = 'kind');
SET @ddl := IF(@col = 0, 'ALTER TABLE ai_model ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT ''chat'' COMMENT ''模型类型:chat聊天/embedding嵌入'' AFTER model', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE `ai_model` SET `kind` = 'chat' WHERE `kind` NOT IN ('chat', 'embedding');


-- ── 一级目录菜单重排固化(2026-12-05) ──
-- 业务流排序:官网内容→CRM→营销→AI助手→商城→进销存→财务→项目→知识库→IM→审批→人事→网盘→OA→公众号运营→自动化→开放集成→系统管理
-- sort 间隔 10 留插入余地;幂等重放安全。
UPDATE `sys_menu` SET `sort` = 10 WHERE `id` = 111;
UPDATE `sys_menu` SET `sort` = 20 WHERE `id` = 73;
UPDATE `sys_menu` SET `sort` = 30 WHERE `id` = 980;
UPDATE `sys_menu` SET `sort` = 40 WHERE `id` = 2316;
UPDATE `sys_menu` SET `sort` = 50 WHERE `id` = 1000;
UPDATE `sys_menu` SET `sort` = 60 WHERE `id` = 170;
UPDATE `sys_menu` SET `sort` = 70 WHERE `id` = 300;
UPDATE `sys_menu` SET `sort` = 80 WHERE `id` = 900;
UPDATE `sys_menu` SET `sort` = 90 WHERE `id` = 740;
UPDATE `sys_menu` SET `sort` = 100 WHERE `id` = 2381;
UPDATE `sys_menu` SET `sort` = 110 WHERE `id` = 131;
UPDATE `sys_menu` SET `sort` = 120 WHERE `id` = 157;
UPDATE `sys_menu` SET `sort` = 130 WHERE `id` = 720;
UPDATE `sys_menu` SET `sort` = 140 WHERE `id` = 800;
UPDATE `sys_menu` SET `sort` = 150 WHERE `id` = 2390;
UPDATE `sys_menu` SET `sort` = 160 WHERE `id` = 2320;
UPDATE `sys_menu` SET `sort` = 170 WHERE `id` = 2280;
UPDATE `sys_menu` SET `sort` = 180 WHERE `id` = 1;

-- ── aibot 未知问题挖掘:aibot_message 信号列(2026-12-05) ──
-- unknown=模板降级轮,rag_missed=RAG 检索无命中;后台聚类视图自动发现知识库缺口。
-- 原文增量段见 docs/sql/aibot_unknowns.sql。
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aibot_message' AND COLUMN_NAME = 'unknown');
SET @ddl := IF(@col = 0, 'ALTER TABLE aibot_message ADD COLUMN unknown TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''未知问题轮(模板降级/需确认后答复)'' AFTER channel', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aibot_message' AND COLUMN_NAME = 'rag_missed');
SET @ddl := IF(@col = 0, 'ALTER TABLE aibot_message ADD COLUMN rag_missed TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''本轮RAG检索无命中'' AFTER unknown', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;


-- ── aibot 二期:未知问题挖掘/检索测试 sys_api 934-936(2026-12-05) ──

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES
  (934, '/aibot/unknowns', 'GET', 'aibot', 'AI助手未知问题分页'),
  (935, '/aibot/unknowns/clusters', 'GET', 'aibot', 'AI助手未知问题聚类读取'),
  (936, '/aibot/retrieval-test', 'POST', 'aibot', 'AI助手知识库检索测试')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (2413, 934), (2413, 935), (2414, 936);


-- ── aibot 二期 casbin(未知问题/检索测试) ──
DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v0` = 'super_admin' AND `v1` IN ('/aibot/unknowns', '/aibot/unknowns/clusters', '/aibot/unknowns/cluster', '/aibot/retrieval-test');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/aibot/unknowns', 'GET'),
  ('p', 'super_admin', '/aibot/unknowns/clusters', 'GET'),
  ('p', 'super_admin', '/aibot/unknowns/cluster', 'POST'),
  ('p', 'super_admin', '/aibot/retrieval-test', 'POST');

-- ── aibot 连接器实例化建表固化(2026-12-05) ──
-- 同类型多实例连接器(回调按 appid 匹配);表内容不进基线种子(每周重置免疫)。
-- 迁移与 CRUD 原文见 docs/sql/aibot_connector.sql。

-- aibot_connector.sql aibot 二期:连接器实例化(多实例模型)——渠道配置从「固定三卡片/每类型一行」
-- 重构为「连接器列表/同类型多实例」:两个服务号、多个企微账号并存;新渠道只加 type 值。
-- 数据迁移:sys_oauth_config 的 aibot_mp_sub/aibot_mp_svc/aibot_wecom_kf 三行迁入本表(幂等,凭证原样搬迁);
-- 迁移后 sys_oauth_config 的 aibot_* 三行弃用保留(后端不再读;由 demo_reset 备份回填机制自然携带,无害)。
-- 幂等:可重复执行(CREATE TABLE IF NOT EXISTS + INSERT...SELECT WHERE NOT EXISTS)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < aibot_connector.sql。
-- 配置持久:aibot_connector 不进基线内容段(每周重置免疫,同 aibot_config 口径);建表段进基线。

CREATE TABLE IF NOT EXISTS `aibot_connector` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `type` varchar(20) NOT NULL COMMENT '连接器类型(mp_sub/mp_svc/wecom_kf,新增渠道追加)',
  `name` varchar(100) NOT NULL COMMENT '实例显示名',
  `app_id` varchar(128) NOT NULL DEFAULT '' COMMENT 'appid或corpid(回调匹配实例)',
  `secret` varchar(255) NOT NULL DEFAULT '' COMMENT '凭证secret(留空=引用ref_account_id取信源管理账号secret)',
  `ref_account_id` bigint unsigned NOT NULL DEFAULT '0' COMMENT '引用mp_account(信源管理)账号ID;secret留空时运行时取其secret',
  `extra` text COMMENT '扩展配置JSON(token/aes_key/open_kf_ids)',
  `enabled` tinyint NOT NULL DEFAULT '0' COMMENT '1启用0停用',
  `last_ok_at` bigint NOT NULL DEFAULT '0' COMMENT '最近成功收发时间(unix秒)',
  `remark` varchar(255) NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_aibot_connector_type` (`type`),
  KEY `idx_aibot_connector_appid` (`app_id`),
  KEY `idx_aibot_connector_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI助手连接器实例(同类型多实例,回调按appid匹配)';




-- ── aibot 连接器 CRUD casbin/sys_api(2026-12-05;旧 /aibot/channels 端点退役) ──
DELETE FROM `sys_menu_api` WHERE `sys_api_id` = 933;
DELETE FROM `sys_api` WHERE `id` = 933 AND `path` = '/aibot/channels';
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES
  (937, '/aibot/connectors', 'GET', 'aibot', 'AI助手连接器列表'),
  (938, '/aibot/connectors', 'POST', 'aibot', 'AI助手连接器新建')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v0` = 'super_admin' AND `v1` IN ('/aibot/connectors', '/aibot/connectors/:id', '/aibot/connectors/:id/delete');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/aibot/connectors', 'GET'),
  ('p', 'super_admin', '/aibot/connectors', 'POST'),
  ('p', 'super_admin', '/aibot/connectors/:id', 'PUT'),
  ('p', 'super_admin', '/aibot/connectors/:id/delete', 'POST');

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (2414, 937), (2414, 938);

-- ── OA 日程提醒落地(2026-12-05):RemindType 此前只存不推,补 reminded_at 列+每分钟提醒 job ──
-- 原文增量段见 docs/sql/oa_schedule_remind.sql。

-- oa_schedule_remind.sql OA 日程提醒落地(此前 RemindType 只存不推的半成品补齐):
-- oa_schedule 加 reminded_at 防重复列 + sys_job 37 后新增 oa.schedule.remind 每分钟任务。
-- 幂等:可重复执行(守卫加列 + WHERE NOT EXISTS)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < oa_schedule_remind.sql。
-- ID 区间:sys_job 38(当前最大 37)。

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'oa_schedule' AND COLUMN_NAME = 'reminded_at');
SET @ddl := IF(@col = 0, 'ALTER TABLE oa_schedule ADD COLUMN reminded_at BIGINT NOT NULL DEFAULT 0 COMMENT ''已提醒时间(unix秒)'' AFTER remind_type', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT INTO `sys_job` (`job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`, `created_at`, `updated_at`)
SELECT '日程提醒', 'OA', '0 * * * * *', 'oa.schedule.remind', 1, '每分钟扫描已设提醒且未提醒的日程,到提醒时刻 notify 双发(站内信+企微);RemindedAt 防重复', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_job` WHERE `bean_class` = 'oa.schedule.remind');


-- ── kb 文件上传:kb_document 加列+上传端点权限(2026-12-05) ──
-- .docx/.pdf/.txt/.md/.html 上传→解析纯文本→建文档→自动切片向量化(异步)。
-- 原文增量段见 docs/sql/kb_upload.sql;依赖生产 poppler-utils(pdftotext)。

-- kb_upload.sql kb 知识库文件上传:kb_document 加两列(解析状态+原文件名追溯),
-- 支持 .docx/.pdf/.txt/.md/.html 上传解析入库(此前只能手动录入文本)。
-- 幂等:可重复执行(守卫加列)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < kb_upload.sql。
-- ID 区间:sys_api 939(kb/documents/upload POST;kb auth 组 CasbinRBAC 内)+casbin 三角色(super_admin/sales_director/test_role,R80 补授)。
-- 依赖:生产服务器需安装 poppler-utils(pdftotext;白皮书合规扫描已确认在装)。

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kb_document' AND COLUMN_NAME = 'ingest_status');
SET @ddl := IF(@col = 0, 'ALTER TABLE kb_document ADD COLUMN ingest_status VARCHAR(20) NOT NULL DEFAULT ''done'' COMMENT ''解析状态:done手动/processing解析中/done成功/failed失败'' AFTER status', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kb_document' AND COLUMN_NAME = 'source_file');
SET @ddl := IF(@col = 0, 'ALTER TABLE kb_document ADD COLUMN source_file VARCHAR(255) NOT NULL DEFAULT '''' COMMENT ''来源文件名(上传追溯;手动录入为空)'' AFTER ingest_status', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (939, '/kb/documents/upload', 'POST', 'kb', 'kb 知识库文档上传解析')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

-- R80 回归修复(2026-12-06):此前仅登记 super_admin(冗余,超管中间件已 bypass),
-- kb 菜单实际授权角色 sales_director(role 9)/test_role(role 8)上传 403 漏授。
DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` = '/kb/documents/upload';
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/kb/documents/upload', 'POST'),
  ('p', 'sales_director', '/kb/documents/upload', 'POST'),
  ('p', 'test_role', '/kb/documents/upload', 'POST');

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`)
SELECT m.id, 939 FROM `sys_menu` m WHERE m.component = 'kb/document/index' AND m.deleted_at IS NULL
LIMIT 1;


-- ======================================================================
-- 增量段 AI 审批节点(2026-12-13):approval_node_ai 建表 + AI 虚拟审批人 + 决策档案 + 全局开关
-- 原文见 docs/sql/approval_ai_node.sql;本段全部幂等,可随基线重放。
-- ======================================================================
CREATE TABLE IF NOT EXISTS `approval_node_ai` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT 'PK=approval_node.id(共享主键)',
  `flow_version_id` bigint unsigned NOT NULL COMMENT '所属流程版本ID',
  `ai_config` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'AI配置JSON(审批规则/置信度阈值/降级策略)',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  KEY `idx_approval_node_ai_flow_version_id` (`flow_version_id`),
  KEY `idx_approval_node_ai_created_at` (`created_at`),
  KEY `idx_approval_node_ai_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='节点AI审批配置(PK与approval_node共享主键,node_type=AI_APPROVER时存在)';

INSERT INTO `sys_user`
  (`id`, `username`, `password`, `nickname`, `dept_id`, `status`, `remark`, `created_at`, `updated_at`)
VALUES
  (999, 'ai-approver', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'AI 智能体', NULL, 0,
   '系统AI账号(审批留痕身份,勿登录勿删勿改密)', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE `updated_at` = `updated_at`;

INSERT INTO `ai_model`
  (`id`, `name`, `base_url`, `api_key`, `model`, `kind`, `is_default`, `enabled`, `remark`, `created_at`, `updated_at`)
VALUES
  (5, '决策模型(decision-model)',
   'https://llm-j0rs5pqj36i0fc1h.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
   '', 'decision-model', 'decision', 1, 1,
   'AI审批节点决策模型(systemone协议);api_key留空=运行时回落chat生效档案key;base_url按部署租户的百炼workspace apiHost调整', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE `updated_at` = `updated_at`;

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'approval', 'approval.ai_enabled', 'AI 审批节点开关', '0', 'bool', 0, 1, 1, 2,
       '开启后审批流中 AI_APPROVER 节点调用决策模型自动通过/拒绝(置信度达标才自动,不达标按节点降级策略);默认关闭控风险,改后无需重启即时生效'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'approval.ai_enabled');
-- ======================================================================

-- ======================================================================
-- 增量段 登录安全(2026-12-14):验证码开关 + sys_user TOTP 列 + 新端点登记
-- 原文见 docs/sql/auth_2fa.sql;本段全部幂等,可随基线重放。
-- ======================================================================
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user' AND COLUMN_NAME = 'totp_secret');
SET @ddl := IF(@col = 0, 'ALTER TABLE sys_user ADD COLUMN totp_secret VARCHAR(255) NOT NULL DEFAULT '''' COMMENT ''TOTP密钥(绑定流程一次性展示,永不回传;空=未绑定)'' AFTER token_version', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user' AND COLUMN_NAME = 'totp_enabled');
SET @ddl := IF(@col = 0, 'ALTER TABLE sys_user ADD COLUMN totp_enabled TINYINT NOT NULL DEFAULT 0 COMMENT ''TOTP双因素:0未开启/1已开启(开启后账密登录需二次输入动态码)'' AFTER totp_secret', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'system', 'system.login.captcha.enabled', '登录验证码', '0', 'bool', 1, 1, 1, 1,
       '开启后登录页(后台/移动端)要求输入图形验证码,防密码爆破;默认关闭,入口在「安全与水印」页'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'system.login.captcha.enabled');

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
  (1005, '/system/auth/captcha', 'GET', 'system', '登录图形验证码(免鉴权)'),
  (1006, '/system/auth/login/2fa', 'POST', 'system', '登录二次验证(2FA 票据+动态码)'),
  (1007, '/system/auth/2fa/setup', 'POST', 'system', '生成 2FA 绑定密钥(本人)'),
  (1008, '/system/auth/2fa/enable', 'POST', 'system', '确认开启 2FA(本人)'),
  (1009, '/system/auth/2fa/disable', 'POST', 'system', '关闭 2FA(本人,验密码)'),
  (1010, '/system/users/:id/reset-2fa', 'PUT', 'system', '管理员重置用户 2FA')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` = '/system/users/:id/reset-2fa';
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/system/users/:id/reset-2fa', 'PUT');

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`)
SELECT m.id, 1010 FROM `sys_menu` m WHERE m.component = 'system/user/index' AND m.deleted_at IS NULL
LIMIT 1;
-- ======================================================================

INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'system', 'system.2fa.required', '强制双重验证', '0', 'bool', 0, 1, 1, 2,
       '开启后所有未绑定 2FA 的用户登录即被要求完成验证器绑定(绑定页白名单外全部拦截);关闭时绑定与否由用户自愿;默认关闭'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'system.2fa.required');

-- ======================================================================
-- 增量段 合同明细折扣列(2026-12-14):discount + amount 语义=成交小计
-- ======================================================================
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crm_contract_item' AND COLUMN_NAME = 'discount');
SET @ddl := IF(@col = 0, 'ALTER TABLE crm_contract_item ADD COLUMN discount DECIMAL(6,4) NOT NULL DEFAULT 1 COMMENT ''折扣(1=不打折,0.85=85折);成交小计=数量*单价*折扣'' AFTER unit_price', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
-- ======================================================================

-- ======================================================================
-- 增量段 P3 表单渠道/线索池退役(2026-12-14):四获客入口直入公海,中转池无增益
-- 原文见 docs/sql/auth_2fa.sql 第 7 节;菜单/API 软删,marketing_pool_lead/
-- marketing_form_channel 表保留数据不再读写。
-- ======================================================================
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2411, 2412) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (2411, 2412) AND `deleted_at` IS NULL;
UPDATE `sys_api` SET `deleted_at` = NOW(3) WHERE `id` BETWEEN 924 AND 930 AND `deleted_at` IS NULL;
DELETE FROM `casbin_rule` WHERE `v1` IN ('/marketing/channels','/marketing/channels/:id','/marketing/pool-leads','/marketing/pool-leads/:id/convert','/marketing/pool-leads/:id/ignore','/marketing/public/forms/:token');
-- ======================================================================

-- ======================================================================
-- 增量段 AI 菜单收敛(2026-12-14):删 AI 助手/AI 对话菜单,AI 模型挪挂系统管理
-- ======================================================================
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2316, 2317) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 1 WHERE `id` = 2359 AND `deleted_at` IS NULL;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` IN (2316, 2317);
-- ======================================================================

-- ======================================================================
-- 增量段 四块功能退役/改造(2026-12-14):商城管理/IM 改敬请期待占位并挪菜单末尾;
-- 自动化(P27 工作流)与营销渠道账号/同步日志完全退役。原文见 docs/sql/module_retire_20261214.sql;
-- 后端 module/workflow 与 marketing account/log/sync/job、MCP tools_workflow/tools_marketing
-- 已从代码删除;workflow_definition/workflow_run/marketing_account/marketing_lead_log
-- 表软退役(数据保留,不再读写)。
-- ======================================================================
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (1001, 2382, 2383) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2320, 2321, 2322) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (2320, 2321, 2322) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (981, 982) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (981, 982) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `path` = '/mall', `component` = 'mall/index', `sort` = 190, `updated_at` = NOW(3) WHERE `id` = 1000 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `type` = 1 WHERE `id` = 1000 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `path` = '/im', `component` = 'im/index', `sort` = 200, `updated_at` = NOW(3) WHERE `id` = 2381 AND `deleted_at` IS NULL;
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`)
SELECT 2381, 0, '即时通讯', '/im', 'im/index', 'MessageOutlined', 200, 1, '', 1, 1, NOW(3), NOW(3), NULL
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = 2381);
UPDATE `sys_api` SET `deleted_at` = NOW(3) WHERE `id` BETWEEN 830 AND 841 AND `deleted_at` IS NULL;
UPDATE `sys_api` SET `deleted_at` = NOW(3) WHERE `id` BETWEEN 510 AND 517 AND `deleted_at` IS NULL;
DELETE sa FROM `sys_menu_api` sa JOIN `sys_api` a ON a.`id` = sa.`sys_api_id` WHERE a.`path` LIKE '/workflow%' OR a.`path` LIKE '/marketing/accounts%' OR a.`path` LIKE '/marketing/logs%';
DELETE FROM `casbin_rule` WHERE `v1` LIKE '/workflow%' OR `v1` LIKE '/marketing/accounts%' OR `v1` LIKE '/marketing/logs%' OR `v1` LIKE '/marketing/oauth%';
UPDATE `sys_job` SET `deleted_at` = NOW(3), `status` = 0 WHERE `id` = 13 AND `deleted_at` IS NULL;
-- ======================================================================

-- ======================================================================
-- 增量段 GEO 菜单重组 + 公众号运营入营销(2026-12-14)
-- 原文见 docs/sql/geo_menu_reorg_20261214.sql;GEO 监测转目录+五子菜单
-- (监测看板 2420/提示词库 2421/平台管理 2422/选题池 2423/信源库 2419),
-- 公众号运营 2390 搬入营销(parent 980, sort 6)。对应前端五页拆分。
-- ======================================================================
UPDATE `sys_menu` SET `type` = 0, `path` = '', `component` = NULL, `permission` = '', `updated_at` = NOW(3) WHERE `id` = 2210 AND `deleted_at` IS NULL;
DELETE FROM sys_menu WHERE id BETWEEN 2415 AND 2418 AND parent_id = 2210 AND name IN ('监测看板','提示词库','平台管理','选题池');
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT x.id, 2210, x.name, x.path, x.comp, x.icon, x.sort, 1, x.perm, 1, 1, NOW(3), NOW(3) FROM (
  SELECT 2420 AS id, '监测看板' AS name, '/marketing/geo' AS path, 'marketing/geo/index' AS comp, 'DashboardOutlined' AS icon, 1 AS sort, 'marketing:geo:list' AS perm UNION ALL
  SELECT 2421, '提示词库', '/marketing/geo/prompts', 'marketing/geo/prompts', 'FileTextOutlined', 2, 'marketing:geo:list' UNION ALL
  SELECT 2422, '平台管理', '/marketing/geo/platforms', 'marketing/geo/platforms', 'ApiOutlined', 3, 'marketing:geo:list' UNION ALL
  SELECT 2423, '选题池', '/marketing/geo/topics', 'marketing/geo/topics', 'BulbOutlined', 4, 'marketing:geo:list'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = x.id);
UPDATE `sys_menu` SET `path` = '/marketing/geo/sources', `component` = 'marketing/geo/sources', `name` = '稿件库', `icon` = 'BookOutlined', `sort` = 5, `type` = 1, `status` = 1, `updated_at` = NOW(3) WHERE `id` = 2419;
UPDATE `sys_menu` SET `parent_id` = 980, `sort` = 6, `updated_at` = NOW(3) WHERE `id` = 2390 AND `deleted_at` IS NULL;
-- 2026-12-14 晚修正:公众号运营改挂 GEO 监测目录下(2210),它是 GEO 信源的发布出口
UPDATE `sys_menu` SET `parent_id` = 2210, `sort` = 6, `updated_at` = NOW(3) WHERE `id` = 2390 AND `deleted_at` IS NULL;
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2420), (1, 2421), (1, 2422), (1, 2423), (1, 2419);
-- ======================================================================


-- ======================================================================
-- 增量段 公众号运营改「信源管理」单页+多账号发布(2026-12-15)
-- 原文见 docs/sql/source_manage_20261215.sql:公众号运营目录(2390)与三子页软删,
-- 改单页「信源管理」(2424,parent=GEO 2210,mp/manage/index 三 Tab 聚合);
-- 账号管理扩四渠道(mp_account.account_type: sub/srv/douyin/xhs);
-- 多账号发布 API 1011(/geo/sources/:id/publish-accounts)登记+超管授权。
-- ======================================================================
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `id` IN (2390, 2400, 2391, 2397) AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `deleted_at` = NOW(3) WHERE `parent_id` IN (2390, 2400, 2391, 2397) AND `deleted_at` IS NULL;
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT 2424, 2210, '信源管理', '/mp', 'mp/manage/index', 'ReadOutlined', 6, 1, '', 1, 1, NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = 2424);
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`)
SELECT 1011, '/geo/sources/:id/publish-accounts', 'POST', 'GEO', '信源多账号发布(跨渠道多选)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_api` WHERE `id` = 1011 AND `deleted_at` IS NULL);
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2424);
INSERT IGNORE INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES ('p', 'super_admin', '/geo/sources/:id/publish-accounts', 'POST');
-- ======================================================================


-- ======================================================================
-- 增量段 审批中心一级菜单提前(2026-12-15):sort 110→25(高频入口进浅);
-- 顶栏另有审批快捷按钮(待办数角标直达)。原文见 docs/sql/approval_menu_sort_20261215.sql
-- ======================================================================
UPDATE `sys_menu` SET `sort` = 25, `updated_at` = NOW(3) WHERE `id` = 131 AND `deleted_at` IS NULL;
-- ======================================================================


-- ======================================================================
-- 增量段 一级菜单业务流重排(2026-12-15):官网内容→营销→客户管理→进销存→
-- 财务→人事→办公→审批→项目→知识库→网盘→开放集成→系统→商城→IM。
-- 审批中心从上一段的 sort=25 调整为 75(落在办公中心之后、工具类之前)。
-- 附:恢复 sys_menu id=20(「用户详情」按钮,parent=2)sort=1 为基线原值。
-- ======================================================================
UPDATE `sys_menu` SET `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 20;
UPDATE `sys_menu` SET `sort` = 20, `updated_at` = NOW(3) WHERE `id` = 980 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 30, `updated_at` = NOW(3) WHERE `id` = 73 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 40, `updated_at` = NOW(3) WHERE `id` = 170 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 50, `updated_at` = NOW(3) WHERE `id` = 300 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 60, `updated_at` = NOW(3) WHERE `id` = 157 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 70, `updated_at` = NOW(3) WHERE `id` = 800 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 75, `updated_at` = NOW(3) WHERE `id` = 131 AND `deleted_at` IS NULL;
-- ======================================================================


-- ======================================================================
-- 增量段 GEO 按钮归位到页面(2026-12-15):原 GEO 单页时代按钮直挂 GEO 监测(2210,
-- 时为页面),重组转目录后 21 个按钮错挂目录;按功能归位到五张子页(type 0→1→2 规范)。
-- 监测看板 2420:手动监测/导出明细;提示词库 2421:提示词三键;平台管理 2422:平台三键;
-- 选题池 2423:选题四键;信源库 2419:稿件增删改/推送/直发/分发/产稿/抖音账号/质检。
-- sys_role_menu 按按钮 id 授权,改层级不影响权限;前端 Auth 按权限码,无代码改动。
-- ======================================================================
UPDATE `sys_menu` SET `parent_id` = 2420, `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2211 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2420, `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2218 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2421, `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2212 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2421, `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2213 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2421, `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2214 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2422, `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2215 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2422, `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2216 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2422, `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2217 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2423, `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2220 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2423, `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2221 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2423, `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2222 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2423, `sort` = 4, `updated_at` = NOW(3) WHERE `id` = 2223 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2224 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2225 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2226 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 4, `updated_at` = NOW(3) WHERE `id` = 2227 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 5, `updated_at` = NOW(3) WHERE `id` = 2228 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 6, `updated_at` = NOW(3) WHERE `id` = 2229 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 7, `updated_at` = NOW(3) WHERE `id` = 2230 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 8, `updated_at` = NOW(3) WHERE `id` = 2231 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `parent_id` = 2419, `sort` = 9, `updated_at` = NOW(3) WHERE `id` = 2296 AND `deleted_at` IS NULL;
-- ======================================================================


-- ======================================================================
-- 增量段 信源管理按钮补齐+API 关联(2026-12-15)
-- 原文见 docs/sql/mp_buttons_20261215.sql:信源管理(2424)此前无按钮且未关联
-- 任何 API(超管中间件放行不受影响,非超管勾了页面也 403)。
-- 建按钮 2425~2432(账号三键/文章三键/菜单两键,权限码与前端 <Auth> 对应);
-- sys_menu_api:页面级 GET(900/904/906/911)挂 2424,按钮级写挂对应按钮;
-- AI 生成 909/推草稿箱 910 前端无入口暂不关联;超管 sys_role_menu 补勾。
-- ======================================================================
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT x.id, 2424, x.name, '', NULL, '', x.sort, 2, x.perm, 1, 1, NOW(3), NOW(3) FROM (
  SELECT 2425 AS id, '新增账号' AS name, 1 AS sort, 'mp:account:add' AS perm UNION ALL
  SELECT 2426, '编辑账号', 2, 'mp:account:edit' UNION ALL
  SELECT 2427, '删除账号', 3, 'mp:account:delete' UNION ALL
  SELECT 2428, '新增文章', 4, 'mp:article:add' UNION ALL
  SELECT 2429, '编辑文章', 5, 'mp:article:edit' UNION ALL
  SELECT 2430, '删除文章', 6, 'mp:article:delete' UNION ALL
  SELECT 2431, '发布菜单', 7, 'mp:menu:edit' UNION ALL
  SELECT 2432, '删除菜单', 8, 'mp:menu:delete'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = x.id);
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(2424, 900), (2424, 904), (2424, 906), (2424, 911),
(2425, 901), (2426, 902), (2427, 903),
(2428, 905), (2429, 907), (2430, 908),
(2431, 912), (2432, 913);
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 2425), (1, 2426), (1, 2427), (1, 2428), (1, 2429), (1, 2430), (1, 2431), (1, 2432);
-- ======================================================================


-- ======================================================================
-- 增量段 AI助手按钮补齐+API 缺口补登(2026-12-15)
-- 原文见 docs/sql/aibot_buttons_20261215.sql:AI助手(2413)/设置(2414)此前
-- 无按钮无 Auth,5 条写 API(访客详情/聚类/配置保存/连接器更新/删除)未登记。
-- 补 sys_api 933/1012~1015;建按钮 2433~2438(聚类/检索/保存/连接器增删改);
-- sys_menu_api 读挂页面写挂按钮,清 2414 遗留写挂载(936/938);超管补勾。
-- 前端同批:aibot 两页操作按钮包 <Auth perm>(见 git 提交)。
-- ======================================================================
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`)
SELECT x.id, x.path, x.method, 'aibot', x.`desc`, NOW(3), NOW(3) FROM (
  SELECT 933 AS id, '/aibot/visitors/:id' AS path, 'GET' AS method, 'AI助手访客详情' AS `desc` UNION ALL
  SELECT 1012, '/aibot/unknowns/cluster', 'POST', 'AI助手未知问题聚类' UNION ALL
  SELECT 1013, '/aibot/config', 'POST', 'AI助手配置保存' UNION ALL
  SELECT 1014, '/aibot/connectors/:id', 'PUT', 'AI助手连接器更新(含启停)' UNION ALL
  SELECT 1015, '/aibot/connectors/:id/delete', 'POST', 'AI助手连接器删除'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_api` WHERE `id` = x.id AND deleted_at IS NULL);
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT x.id, x.pid, x.name, '', NULL, '', x.sort, 2, x.perm, 1, 1, NOW(3), NOW(3) FROM (
  SELECT 2433 AS id, 2413 AS pid, '聚类分析' AS name, 1 AS sort, 'aibot:unknown:cluster' AS perm UNION ALL
  SELECT 2434, 2413, '检索测试', 2, 'aibot:retrieval:test' UNION ALL
  SELECT 2435, 2414, '保存设置', 1, 'aibot:config:save' UNION ALL
  SELECT 2436, 2414, '新增连接器', 2, 'aibot:connector:add' UNION ALL
  SELECT 2437, 2414, '编辑连接器', 3, 'aibot:connector:edit' UNION ALL
  SELECT 2438, 2414, '删除连接器', 4, 'aibot:connector:delete'
) x WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = x.id);
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
(2413, 931), (2413, 933), (2413, 934), (2413, 935),
(2414, 932), (2414, 937),
(2433, 1012), (2434, 936), (2435, 1013), (2436, 938), (2437, 1014), (2438, 1015);
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` = 2414 AND `sys_api_id` IN (936, 938);
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
(1, 2433), (1, 2434), (1, 2435), (1, 2436), (1, 2437), (1, 2438);
-- ======================================================================

-- ======================================================================
-- 增量段 AI营销一级目录补 path(2026-12-15):12-14 转目录时漏补,
-- 其余 14 个一级目录均有 path;二级目录(含 GEO 监测)按行简惯例 path 留空。
-- ======================================================================
UPDATE `sys_menu` SET `path` = '/marketing', `updated_at` = NOW(3) WHERE `id` = 980 AND `deleted_at` IS NULL;


-- ======================================================================
-- 增量段 财务业务关联打通:回款记录全局分页端点(2026-12-15)
-- 原文见 docs/sql/finance_bizref_20261215.sql:财务「业务类型+业务ID」联动
-- 选择需要回款记录全局分页,补 sys_api 1016(GET /crm/payment-records)+
-- 挂合同管理菜单(89)+超管 casbin;bizref 校验在代码层(bizref.go),无 DDL。
-- ======================================================================
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`)
SELECT 1016, '/crm/payment-records', 'GET', 'CRM', '回款记录全局分页(财务业务关联选择器)', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_api` WHERE `id` = 1016 AND deleted_at IS NULL);
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (89, 1016);
INSERT IGNORE INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES ('p', 'super_admin', '/crm/payment-records', 'GET');
-- ======================================================================

-- ======================================================================
-- 增量段 R82 补充:payment-records 非超管角色 casbin 补规则(2026-12-15)
-- 勾选合同管理(89)的角色(sale/sales_manager/finance/test_role/sales_director)
-- 补 ('p', role, '/crm/payment-records', 'GET'),勾选集未变仅补新 API 规则。
-- ======================================================================
INSERT IGNORE INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
('p', 'sale', '/crm/payment-records', 'GET'),
('p', 'sales_manager', '/crm/payment-records', 'GET'),
('p', 'finance', '/crm/payment-records', 'GET'),
('p', 'test_role', '/crm/payment-records', 'GET'),
('p', 'sales_director', '/crm/payment-records', 'GET');

-- ════════════════════════════════════════════════════════════════════════════
-- 增量段 AI助手「渠道接入」下线(2026-12-15,commit 8f54157b 后续)
-- 用户确认拆除渠道接入管理界面(概念与「信源管理」重复,企微客服连接器均为空凭据未启用)。
-- 回调引擎(RegisterPublicMP/RegisterPublicWecomKF)与 aibot_connector 表保留,
-- 连接器数据经 SQL 配置(aibot_ref_account_20261215.sql 可引用 mp_account 凭据)。
-- 软删:按钮 2436~2438(新增/编辑/删除连接器)+ sys_api 937/938/1014/1015 + 挂载 + casbin。
-- ════════════════════════════════════════════════════════════════════════════
UPDATE `sys_menu` SET `deleted_at` = NOW(3), `updated_at` = NOW(3) WHERE `id` IN (2436, 2437, 2438) AND `type` = 2;
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` IN (2436, 2437, 2438);
UPDATE `sys_api` SET `deleted_at` = NOW(3), `updated_at` = NOW(3) WHERE `id` IN (937, 938, 1014, 1015);
DELETE FROM `casbin_rule` WHERE `v1` LIKE '/aibot/connectors%';
-- =============================================================
-- menu_api_patch_20261215.sql 菜单「关联API」口径归一补关联(2026-12-15)
-- 用途:全量菜单审计发现页面专属接口未挂 sys_menu_api,历史上靠角色自定义API兜底;
--       导致新建角色只勾菜单时这些页面全 403。本批挂到对应页面菜单,勾菜单即授接口。
-- 范围说明:商城(菜单1000)与 IM(2381)已退役(占位页),其接口不补关联。
-- 执行:幂等(INSERT IGNORE),可重复执行;存量角色 casbin 策略不受影响(已授权的保留)。
-- 执行方式:DBX MCP 或手动 mysql 对 qztgo 库执行;已同步追加进 docs/sql/qztgo.sql 基线尾部。
-- =============================================================

-- 菜单 2242 库存盘点:7 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2242, 723),(2242, 724),(2242, 725),(2242, 726),(2242, 727),(2242, 728),(2242, 729);

-- 菜单 2247 库存调拨:6 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2247, 730),(2247, 731),(2247, 732),(2247, 733),(2247, 734),(2247, 735);

-- 菜单 2252 排班管理:3 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2252, 748),(2252, 749),(2252, 750);

-- 菜单 2256 薪酬设置(含班次/节假日/考勤组/社保/工资项):20 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2256, 736),(2256, 737),(2256, 738),(2256, 739),(2256, 740),(2256, 741),(2256, 742),(2256, 743),(2256, 744),(2256, 745),(2256, 746),(2256, 747),(2256, 751),(2256, 752),(2256, 753),(2256, 754),(2256, 755),(2256, 756),(2256, 757),(2256, 758);

-- 菜单 2416 企微客户+外呼:9 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2416, 941),(2416, 942),(2416, 943),(2416, 944),(2416, 945),(2416, 947),(2416, 946),(2416, 948),(2416, 949);

-- 菜单 2410 客户价值分析:3 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2410, 921),(2410, 922),(2410, 923);

-- 菜单 2419 稿件库(质检+多账号发布):2 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2419, 791),(2419, 1011);

-- 菜单 2420 监测看板(轮次详情):1 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2420, 670);

-- 菜单 965 线索公海(评分重算):1 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (965, 920);

-- ======================================================================
-- 增量段 AI 营销菜单名称与排序调整(2026-12-16)
-- 原文见 docs/sql/ai_marketing_menu_order_20261216.sql:菜单按首次使用路径排列
-- (工作台→平台→提示词→信源→选题→稿件);「GEO 监测」目录改名「内容获客(GEO)」、
-- 「监测看板」改名「AI营销工作台」并置顶(点击分组默认进第一个叶子页)。
-- 仅 UPDATE name/sort/updated_at,关联与权限不动。
-- ======================================================================
UPDATE `sys_menu` SET `name` = '内容获客（GEO）', `updated_at` = NOW(3) WHERE `id` = 2210 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `name` = 'AI营销工作台', `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2420 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2422 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2421 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 4, `updated_at` = NOW(3) WHERE `id` = 2424 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 5, `updated_at` = NOW(3) WHERE `id` = 2423 AND `deleted_at` IS NULL;
UPDATE `sys_menu` SET `sort` = 6, `updated_at` = NOW(3) WHERE `id` = 2419 AND `deleted_at` IS NULL;
-- ======================================================================

-- ======================================================================
-- 增量段 自动编号计数列补索引(2026-12-16)
-- 原文见 docs/sql/index_patch_20261216.sql:numbergen 的 COUNT WHERE <x>_no LIKE '前缀+日期%'
-- 在无索引列上全表扫。幂等(先查 information_schema 再加),可重复重放。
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

-- ======================================================================
-- 增量段 零引用字典退役(2026-12-16)
-- 22 个字典在全工作区代码中零引用(逐项清单与恢复方法见
-- docs/sql/archive/dicts_retired_20261216.md),软删可逆;PRODUCT_CATEGORY 已被
-- crm_product_category 树表取代。按钮 2100-2103 因存在角色/API 引用暂不动。
-- ======================================================================
UPDATE `sys_dict_item` SET `deleted_at` = NOW(3), `updated_at` = NOW(3)
WHERE `deleted_at` IS NULL AND `dict_id` IN (
  SELECT `id` FROM (SELECT `id` FROM `sys_dict` WHERE `deleted_at` IS NULL AND `code` IN
  ('customer_status','common_status','PRODUCT_CATEGORY','PRODUCT_STATUS','CUSTOMER_POOL_REASON','EMPLOYEE_STATUS','GENDER','POSITION_CHANGE_TYPE','PSI_COMMON_STATUS','PURCHASE_ORDER_STATUS','SALES_ORDER_STATUS','RETURN_STATUS','STOCK_MOVEMENT_TYPE','STOCK_IN_TYPE','STOCK_OUT_TYPE','LEAD_STATUS','LEAD_POOL_REASON','LOG_TYPE','SCHEDULE_TYPE','SCHEDULE_REMIND','SCHEDULE_STATUS','MEETING_ROOM_STATUS')) AS t);
UPDATE `sys_dict` SET `deleted_at` = NOW(3), `updated_at` = NOW(3)
WHERE `deleted_at` IS NULL AND `code` IN
  ('customer_status','common_status','PRODUCT_CATEGORY','PRODUCT_STATUS','CUSTOMER_POOL_REASON','EMPLOYEE_STATUS','GENDER','POSITION_CHANGE_TYPE','PSI_COMMON_STATUS','PURCHASE_ORDER_STATUS','SALES_ORDER_STATUS','RETURN_STATUS','STOCK_MOVEMENT_TYPE','STOCK_IN_TYPE','STOCK_OUT_TYPE','LEAD_STATUS','LEAD_POOL_REASON','LOG_TYPE','SCHEDULE_TYPE','SCHEDULE_REMIND','SCHEDULE_STATUS','MEETING_ROOM_STATUS');
-- ======================================================================

-- ======================================================================
-- 增量段 商城模块彻底退役(2026-12-17,用户拍板删除含数据表)
-- 后端 mall 模块/model/repo 已删;菜单 1000 树/15 API/48 casbin/2 定时任务清场;
-- 10 张 mall 表数据先 mysqldump 备份到服务器 /opt/qzt-server/backup/mall_20261217.sql 再 DROP。
-- 幂等:DELETE 按固定 ID/前缀,DROP 带 IF EXISTS,可重复重放。
-- ======================================================================
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` IN (1000,1001,1002,1003,1004,1005,2382,2383,2384,2385,2386,2387,2388,2389,2404,2405,2406);
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` IN (1000,1001,1002,1003,1004,1005,2382,2383,2384,2385,2386,2387,2388,2389,2404,2405,2406);
DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v1` LIKE '/mall%';
DELETE FROM `sys_api` WHERE `path` LIKE '/mall%';
DELETE FROM `sys_job_log` WHERE `job_id` IN (33, 34);
DELETE FROM `sys_job` WHERE `id` IN (33, 34);
DELETE FROM `sys_menu` WHERE `id` IN (1000,1001,1002,1003,1004,1005,2382,2383,2384,2385,2386,2387,2388,2389,2404,2405,2406);
DROP TABLE IF EXISTS `mall_address`, `mall_cart_item`, `mall_coupon`, `mall_order`, `mall_order_item`, `mall_order_track`, `mall_payment`, `mall_promotion`, `mall_user`, `mall_user_coupon`;
-- ======================================================================

-- ======================================================================
-- 增量段 配置收口:sys_config 承接原 yaml 运行参数(2026-12-17)
-- geo.auto_push / geo.topic_auto_approve / videogen.* / llm.* 从 config.*.yaml
-- 迁到 sys_config(「参数配置」页可改);密钥类仍走 .env。
-- ======================================================================
INSERT INTO `sys_config` (id, `group`, `key`, name, value, type, is_public, editable, builtin, sort, remark, created_at, updated_at) VALUES
(71, 'geo', 'geo.auto_push', '产稿后自动推送草稿箱', '1', 'bool', 0, 1, 0, 10, 'GEO 产线产稿后自动推送公众号草稿箱(群发仍需人工确认)', NOW(3), NOW(3)),
(72, 'geo', 'geo.topic_auto_approve', 'AI选题免审批', '0', 'bool', 0, 1, 0, 20, 'AI 生成的选题是否免审批直接进入产稿队列', NOW(3), NOW(3)),
(73, 'videogen', 'videogen.provider', '视频生成供应商', 'ark', 'string', 0, 1, 0, 10, 'AI 文生视频供应商(当前支持 ark=火山方舟即梦)', NOW(3), NOW(3)),
(74, 'videogen', 'videogen.base_url', '视频生成 API 地址', 'https://ark.cn-beijing.volces.com/api/v3', 'string', 0, 1, 0, 20, '火山方舟 API 根地址', NOW(3), NOW(3)),
(75, 'videogen', 'videogen.model', '视频生成模型', 'doubao-seedance-1-0-lite-t2v-250428', 'string', 0, 1, 0, 30, 'Seedance 文生视频模型名', NOW(3), NOW(3)),
(76, 'videogen', 'videogen.resolution', '视频分辨率', '720p', 'string', 0, 1, 0, 40, '480p/720p/1080p', NOW(3), NOW(3)),
(77, 'videogen', 'videogen.duration_seconds', '视频时长(秒)', '5', 'int', 0, 1, 0, 50, 'Seedance 支持 5/10', NOW(3), NOW(3)),
(78, 'videogen', 'videogen.ratio', '视频画幅', '16:9', 'string', 0, 1, 0, 60, '抖音竖屏改 9:16', NOW(3), NOW(3)),
(79, 'llm', 'llm.timeout', 'LLM 请求超时', '60s', 'string', 0, 1, 0, 10, '单次模型调用超时(时长格式,如 60s)', NOW(3), NOW(3)),
(80, 'llm', 'llm.max_retries', 'LLM 最大重试', '2', 'int', 0, 1, 0, 20, '失败重试次数', NOW(3), NOW(3)),
(81, 'llm', 'llm.rpm', 'LLM 每分钟请求上限', '120', 'int', 0, 1, 0, 30, '进程级令牌桶限流,0=不限', NOW(3), NOW(3)),
(82, 'llm', 'llm.cache_ttl', 'LLM 响应缓存时长', '0s', 'string', 0, 1, 0, 40, '相同请求响应缓存,0s=关闭', NOW(3), NOW(3)),
(83, 'llm', 'llm.embedding.timeout', '嵌入请求超时', '30s', 'string', 0, 1, 0, 50, '向量化调用超时', NOW(3), NOW(3)),
(84, 'llm', 'llm.embedding.max_retries', '嵌入最大重试', '2', 'int', 0, 1, 0, 60, '向量化失败重试次数', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE `key` = `key`;

-- ======================================================================
-- 增量段 sys_storage_config 补 OSS Region / 签名版本(2026-12-17)
-- 原文见 docs/sql/storage_region_20261217.sql;幂等(先查 information_schema)。
-- ======================================================================
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_storage_config' AND COLUMN_NAME = 'oss_region');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_storage_config` ADD COLUMN `oss_region` varchar(64) NOT NULL DEFAULT '''' COMMENT ''OSS Region'' AFTER `oss_private_custom_domain`', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_storage_config' AND COLUMN_NAME = 'oss_signature_version');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_storage_config` ADD COLUMN `oss_signature_version` varchar(8) NOT NULL DEFAULT ''v1'' COMMENT ''OSS 签名版本(v1/v4)'' AFTER `oss_region`', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
-- ======================================================================

-- ======================================================================
-- 增量段 sys_site_config 补 SEO 主动推送字段(2026-12-17)
-- 原文见 docs/sql/site_config_seo_20261217.sql;幂等(先查 information_schema)。
-- ======================================================================
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_site');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_site` varchar(255) NOT NULL DEFAULT '''' COMMENT ''SEO推送站点根地址(URL前缀+域名白名单)''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_baidu_token');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_baidu_token` varchar(255) NOT NULL DEFAULT '''' COMMENT ''百度主动推送token''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_indexnow_key');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_indexnow_key` varchar(255) NOT NULL DEFAULT '''' COMMENT ''IndexNow密钥''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_site_config' AND COLUMN_NAME = 'seo_daily_quota');
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE `sys_site_config` ADD COLUMN `seo_daily_quota` int NOT NULL DEFAULT 10 COMMENT ''每日百度推送上限''', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
-- ======================================================================

-- ======================================================================
-- 增量段 字典项多语言表 + 存量 en-US 种子(2026-12-17)
-- 原文见 docs/sql/dict_i18n.sql;幂等(CREATE TABLE IF NOT EXISTS + ON DUPLICATE KEY)。
-- 按 (dict_id, value, lang) 挂接:字典项编辑先删后建,ID 会变,value 才稳定;缺失语言回落中文 label。
-- ======================================================================

CREATE TABLE IF NOT EXISTS `sys_dict_item_i18n` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `dict_id` bigint unsigned NOT NULL COMMENT '所属字典ID',
  `value` varchar(128) NOT NULL COMMENT '字典项存储值',
  `lang` varchar(16) NOT NULL COMMENT '语言码(BCP-47)',
  `label` varchar(128) NOT NULL COMMENT '该语言显示文本',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_dict_item_i18n_key` (`dict_id`,`value`,`lang`),
  KEY `idx_sys_dict_item_i18n_created_at` (`created_at`),
  KEY `idx_sys_dict_item_i18n_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典项多语言文本';

INSERT INTO `sys_dict_item_i18n` (`dict_id`, `value`, `lang`, `label`) VALUES (3, 'A', 'en-US', 'Key'), (3, 'B', 'en-US', 'Standard'), (3, 'C', 'en-US', 'Low Value'), (4, '1', 'en-US', 'Direct Outreach'), (4, '2', 'en-US', 'Referral'), (4, '3', 'en-US', 'Marketing Campaign'), (4, '4', 'en-US', 'Online Promotion'), (4, '5', 'en-US', 'Store'), (4, '99', 'en-US', 'Other'), (5, 'IT', 'en-US', 'IT / Internet'), (5, 'FIN', 'en-US', 'Finance'), (5, 'MFG', 'en-US', 'Manufacturing'), (5, 'EDU', 'en-US', 'Education'), (5, 'MED', 'en-US', 'Healthcare'), (5, 'RTL', 'en-US', 'Retail'), (5, 'OTHER', 'en-US', 'Other'), (6, 'PROSPECTING', 'en-US', 'Prospecting'), (6, 'ANALYSIS', 'en-US', 'Needs Analysis'), (6, 'PROPOSAL', 'en-US', 'Proposal'), (6, 'NEGOTIATION', 'en-US', 'Negotiation'), (6, 'WON', 'en-US', 'Won'), (6, 'LOST', 'en-US', 'Lost'), (7, 'DRAFT', 'en-US', 'Draft'), (7, 'APPROVAL', 'en-US', 'In Approval'), (7, 'SIGNED', 'en-US', 'Signed'), (7, 'EXECUTING', 'en-US', 'Executing'), (7, 'COMPLETED', 'en-US', 'Completed'), (7, 'TERMINATED', 'en-US', 'Terminated'), (8, 'TRANSFER', 'en-US', 'Bank Transfer'), (8, 'CASH', 'en-US', 'Cash'), (8, 'CHECK', 'en-US', 'Cheque'), (8, 'OTHER', 'en-US', 'Other'), (12, 'WECHAT', 'en-US', 'WeChat'), (12, 'PHONE', 'en-US', 'Phone'), (12, 'VISIT', 'en-US', 'Visit'), (12, 'EMAIL', 'en-US', 'Email'), (12, 'OTHER', 'en-US', 'Other'), (25, '1', 'en-US', 'Direct Outreach'), (25, '2', 'en-US', 'Referral'), (25, '3', 'en-US', 'Marketing Campaign'), (25, '4', 'en-US', 'Online Promotion'), (25, '5', 'en-US', 'Douyin Ad'), (25, '99', 'en-US', 'Other'), (26, 'A', 'en-US', 'High'), (26, 'B', 'en-US', 'Medium'), (26, 'C', 'en-US', 'Low'), (28, 'TRAVEL', 'en-US', 'Travel'), (28, 'OFFICE', 'en-US', 'Office'), (28, 'HOSPITALITY', 'en-US', 'Hospitality'), (28, 'TRANSPORT', 'en-US', 'Transport'), (28, 'COMMUNICATION', 'en-US', 'Communication'), (28, 'OTHER', 'en-US', 'Other'), (29, 'PERSONAL', 'en-US', 'Personal Leave'), (29, 'SICK', 'en-US', 'Sick Leave'), (29, 'ANNUAL', 'en-US', 'Annual Leave'), (29, 'MARRIAGE', 'en-US', 'Marriage Leave'), (29, 'MATERNITY', 'en-US', 'Maternity Leave'), (29, 'OTHER', 'en-US', 'Other'), (39, 'PRICE', 'en-US', 'Price / Budget Mismatch'), (39, 'FEATURE', 'en-US', 'Missing Features'), (39, 'BUDGET', 'en-US', 'No Budget'), (39, 'COMPETITOR', 'en-US', 'Chose Competitor'), (39, 'NO_DECISION', 'en-US', 'No Decision Maker'), (39, 'TIMING', 'en-US', 'Bad Timing'), (39, 'OTHER', 'en-US', 'Other')
ON DUPLICATE KEY UPDATE `label` = VALUES(`label`);
-- ======================================================================

-- ======================================================================
-- 增量段 币种与汇率表 + 种子 + 菜单/API 登记(2026-12-17,多币种 P3)
-- 原文见 docs/sql/currency.sql;幂等(CREATE TABLE IF NOT EXISTS + ON DUPLICATE KEY)。
-- 系统以基准币种(is_base=1,恒 CNY)记账;展示层按用户显示币种换算。
-- ======================================================================

CREATE TABLE IF NOT EXISTS `sys_currency` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `code` varchar(8) NOT NULL COMMENT '币种代码(ISO 4217)',
  `name` varchar(64) NOT NULL COMMENT '币种名称',
  `symbol` varchar(8) DEFAULT NULL COMMENT '符号',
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

INSERT INTO `sys_currency` (`id`, `code`, `name`, `symbol`, `rate_to_base`, `is_base`, `sort`, `status`) VALUES
(1, 'CNY', '人民币', '¥', 1.00000000, 1, 1, 1),
(2, 'USD', '美元', '$', 7.20000000, 0, 2, 1),
(3, 'EUR', '欧元', '€', 7.80000000, 0, 3, 1),
(4, 'JPY', '日元', '¥', 0.04800000, 0, 4, 1),
(5, 'HKD', '港币', 'HK$', 0.92000000, 0, 5, 1),
(6, 'GBP', '英镑', '£', 9.10000000, 0, 6, 1)
ON DUPLICATE KEY UPDATE `code` = VALUES(`code`);

INSERT INTO `sys_api` (`path`, `method`, `group`, `description`) VALUES ('/system/currencies', 'GET', '币种与汇率', '币种列表'), ('/system/currencies/enabled', 'GET', '币种与汇率', '启用币种(换算)'), ('/system/currencies', 'POST', '币种与汇率', '新增币种'), ('/system/currencies/:id', 'PUT', '币种与汇率', '更新币种'), ('/system/currencies/:id', 'DELETE', '币种与汇率', '删除币种');

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`) VALUES (2150, 876, '币种与汇率', '/system/currency', 'system/currency/index', 'MoneyCollect', 7, 1, 'system:currency:list', 1, 1), (2151, 2150, '新增币种', '', '', '', 1, 2, 'system:currency:add', 1, 1), (2152, 2150, '编辑币种', '', '', '', 2, 2, 'system:currency:edit', 1, 1), (2153, 2150, '删除币种', '', '', '', 3, 2, 'system:currency:delete', 1, 1);

INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) SELECT 2150, id FROM `sys_api` WHERE `group`='币种与汇率' AND method='GET';
INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) SELECT 2151, id FROM `sys_api` WHERE `group`='币种与汇率' AND method='POST';
INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) SELECT 2152, id FROM `sys_api` WHERE `group`='币种与汇率' AND method='PUT';
INSERT INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) SELECT 2153, id FROM `sys_api` WHERE `group`='币种与汇率' AND method='DELETE';
-- ======================================================================
-- =============================================================
-- menu_i18n.sql — 菜单名称多语言文本(sys_menu_i18n)
-- 用途:侧栏/面包屑/Tab/菜单管理页的菜单名称界面可填多语言覆盖,
--       按 (menu_id, lang) 挂接;缺失语言回落 sys_menu.name(中文)。
-- 执行方式:手动执行(可重复执行,幂等);已同步进 qztgo.sql 基线尾部。
-- ID 分配区间:自增,无固定区间。
-- =============================================================

CREATE TABLE IF NOT EXISTS `sys_menu_i18n` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `menu_id` bigint unsigned NOT NULL COMMENT '菜单ID',
  `lang` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '语言码(BCP-47)',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '该语言菜单名称',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间',
  `updated_at` datetime(3) DEFAULT NULL COMMENT '更新时间',
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_menu_i18n_key` (`menu_id`,`lang`),
  KEY `idx_sys_menu_i18n_created_at` (`created_at`),
  KEY `idx_sys_menu_i18n_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='菜单名称多语言文本';

-- 存量菜单(目录+页面,type<=1)en-US 名称
INSERT INTO `sys_menu_i18n` (`menu_id`, `lang`, `name`) VALUES
(1, 'en-US', 'System'),
(2, 'en-US', 'Users'),
(3, 'en-US', 'Roles'),
(4, 'en-US', 'Menus'),
(5, 'en-US', 'System Config'),
(6, 'en-US', 'Operation Logs'),
(7, 'en-US', 'Dictionaries'),
(73, 'en-US', 'CRM'),
(74, 'en-US', 'Customers'),
(81, 'en-US', 'Follow-up Plans'),
(85, 'en-US', 'Opportunities'),
(89, 'en-US', 'Contracts'),
(96, 'en-US', 'Products'),
(100, 'en-US', 'Public Pool'),
(105, 'en-US', 'Custom Fields'),
(109, 'en-US', 'Stage Settings'),
(111, 'en-US', 'Website Content'),
(112, 'en-US', 'Articles'),
(116, 'en-US', 'Categories'),
(120, 'en-US', 'Pages'),
(124, 'en-US', 'Tags'),
(128, 'en-US', 'Customers'),
(129, 'en-US', 'Opportunities'),
(130, 'en-US', 'Settings'),
(131, 'en-US', 'Approvals'),
(132, 'en-US', 'My To-dos'),
(135, 'en-US', 'Completed'),
(136, 'en-US', 'Submitted by Me'),
(138, 'en-US', 'Workflows'),
(142, 'en-US', 'Enterprise Apps'),
(143, 'en-US', 'Messages'),
(146, 'en-US', 'Announcements'),
(151, 'en-US', 'Scheduled Jobs'),
(156, 'en-US', 'Job Logs'),
(157, 'en-US', 'HR'),
(158, 'en-US', 'Departments'),
(162, 'en-US', 'Positions'),
(166, 'en-US', 'Employees'),
(170, 'en-US', 'Inventory'),
(171, 'en-US', 'Purchasing'),
(172, 'en-US', 'Sales'),
(173, 'en-US', 'Inventory'),
(174, 'en-US', 'Settings'),
(175, 'en-US', 'Purchase Orders'),
(180, 'en-US', 'Purchase Returns'),
(183, 'en-US', 'Sales Orders'),
(188, 'en-US', 'Sales Returns'),
(191, 'en-US', 'Stock Balance'),
(192, 'en-US', 'Stock Movements'),
(193, 'en-US', 'Other Stock Orders'),
(195, 'en-US', 'Suppliers'),
(2447, 'en-US', 'Custom Fields'),
(199, 'en-US', 'Warehouses'),
(203, 'en-US', 'Reports'),
(204, 'en-US', 'Third-party Apps'),
(212, 'en-US', 'Website Settings'),
(300, 'en-US', 'Finance'),
(310, 'en-US', 'Chart of Accounts'),
(311, 'en-US', 'Vouchers'),
(312, 'en-US', 'Invoices'),
(313, 'en-US', 'Financial Reports'),
(314, 'en-US', 'Receivables & Payables'),
(350, 'en-US', 'Leads'),
(351, 'en-US', 'Leads'),
(352, 'en-US', 'Lead Pool'),
(542, 'en-US', 'Contract Templates'),
(600, 'en-US', 'Analytics'),
(601, 'en-US', 'Customer Analytics'),
(602, 'en-US', 'HR Analytics'),
(603, 'en-US', 'Finance Analytics'),
(604, 'en-US', 'Inventory Analytics'),
(630, 'en-US', 'Contacts'),
(640, 'en-US', 'Login Logs'),
(641, 'en-US', 'Data Reset'),
(642, 'en-US', 'Numbering'),
(700, 'en-US', 'CRM Settings'),
(720, 'en-US', 'Cloud Drive'),
(721, 'en-US', 'Files'),
(740, 'en-US', 'Knowledge Base'),
(741, 'en-US', 'Documents'),
(745, 'en-US', 'Categories'),
(800, 'en-US', 'Office'),
(801, 'en-US', 'Expenses'),
(810, 'en-US', 'Business Trips'),
(820, 'en-US', 'Loans'),
(830, 'en-US', 'Work Logs'),
(835, 'en-US', 'Schedule'),
(840, 'en-US', 'Meeting Rooms'),
(845, 'en-US', 'Meeting Booking'),
(850, 'en-US', 'Leave'),
(860, 'en-US', 'Form Templates'),
(865, 'en-US', 'Form Submissions'),
(870, 'en-US', 'Requests'),
(871, 'en-US', 'Daily Office'),
(872, 'en-US', 'Administration'),
(873, 'en-US', 'Organization'),
(874, 'en-US', 'Attendance & Performance'),
(875, 'en-US', 'Access Control'),
(876, 'en-US', 'System Settings'),
(877, 'en-US', 'Logs & Audit'),
(878, 'en-US', 'Operations'),
(879, 'en-US', 'Smart Assistant'),
(880, 'en-US', 'Attendance'),
(881, 'en-US', 'Recruitment'),
(900, 'en-US', 'Projects'),
(901, 'en-US', 'Project List'),
(920, 'en-US', 'Tickets'),
(930, 'en-US', 'Performance'),
(940, 'en-US', 'Fixed Assets'),
(960, 'en-US', 'Homepage Config'),
(964, 'en-US', 'Customer Pool'),
(965, 'en-US', 'Lead Pool'),
(980, 'en-US', 'AI Marketing'),
(981, 'en-US', 'Channel Accounts'),
(982, 'en-US', 'Sync Logs'),
(2150, 'en-US', 'Currencies'),
(2200, 'en-US', 'Traffic Stats'),
(2210, 'en-US', 'Content Marketing (GEO)'),
(2242, 'en-US', 'Stocktake'),
(2247, 'en-US', 'Stock Transfer'),
(2252, 'en-US', 'Shifts'),
(2256, 'en-US', 'Payroll Settings'),
(2280, 'en-US', 'Integrations'),
(2281, 'en-US', 'Webhook Subscriptions'),
(2282, 'en-US', 'Delivery Logs'),
(2300, 'en-US', 'Vehicles'),
(2301, 'en-US', 'Seals'),
(2316, 'en-US', 'AI Assistant'),
(2317, 'en-US', 'AI Chat'),
(2320, 'en-US', 'Automation'),
(2321, 'en-US', 'Workflow Definitions'),
(2322, 'en-US', 'Run History'),
(2353, 'en-US', 'File Storage'),
(2358, 'en-US', 'Contract Stats'),
(2359, 'en-US', 'AI Models'),
(2369, 'en-US', 'Asset Stocktake'),
(2381, 'en-US', 'IM'),
(2390, 'en-US', 'WeChat MP'),
(2391, 'en-US', 'Article Studio'),
(2397, 'en-US', 'Menu Settings'),
(2400, 'en-US', 'Accounts'),
(2410, 'en-US', 'Customer Value'),
(2411, 'en-US', 'Form Channels'),
(2412, 'en-US', 'Lead Pool'),
(2413, 'en-US', 'AI Assistant'),
(2414, 'en-US', 'AI Assistant Settings'),
(2416, 'en-US', 'WeCom Customers'),
(2417, 'en-US', 'Security & Watermark'),
(2419, 'en-US', 'Draft Library'),
(2420, 'en-US', 'AI Marketing Workspace'),
(2421, 'en-US', 'Prompt Library'),
(2422, 'en-US', 'Platforms'),
(2423, 'en-US', 'Topic Pool'),
(2424, 'en-US', 'Sources')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);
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

-- ── 2026-12-21 FAQ 固化:AI 原生 CRM 选型两条(终态 27 条,详见 faq_ai_native_20261221.sql) ──
UPDATE `sys_site_config` SET `faq_json` = '[{"a":"河南爱编程网络科技有限公司是一人软件公司（OPC），位于河南洛阳。创始人是 Java 后端开发，2014 年入行至今 12 年，主栈 Java：Spring / Spring Boot / Spring Cloud / Spring Cloud Alibaba，对服务器、微服务、Docker 理解颇深。既做自研产品（行简一体化管理平台，MIT 开源），也承接软件定制开发：后端、前端、iOS、Android、鸿蒙、小程序全端覆盖。","q":"你们是一家什么公司?"},{"a":"按人天计价，福利价 300 元/人天（2027 年 3 月 31 日前签约有效）。作为行情参考：2026 年市场上一线城市外包公司报价多在 800-3000 元/人天，接单平台个人开发者多在 300-800 元/人天；一个能上线使用的业务系统通常消耗 15-60 个人天，具体以需求评估为准。除定制开发外，固定价格的服务有：升级服务 1499 元（5 个工作日，含部署上线、数据迁移、合同模板制作与培训）、尊享服务 3999 元（3 周，含权限体系、审批流与报表配置），以及维保服务 1000 元/3 个月（上线后问题第一时间响应）。需求沟通与技术方案评估免费，描述需求后当天给出技术选型与报价；报价按人天实报实销、进度透明，避免打包价常见的增项扯皮。服务器等硬件由企业自备（2 核 4G Linux 即可，云厂商不限）。","q":"定制开发怎么收费?"},{"a":"从 0 到 1。创始人 Java 后端出身（2014 年至今），主导过企业管理、招聘平台、电商、社交、AI 工具等数十个软件从想法、原型、开发到上线的完整落地，官网「产品」页收录了部分案例。","q":"你们最擅长做什么项目?"},{"a":"后端以 Java / Spring Boot / Spring Cloud / Spring Cloud Alibaba 为主，兼 Go / Node.js；Web 前端 React / Vue / Next.js；移动端三线齐备——iOS（Swift/SwiftUI）、Android（Kotlin + Compose）、鸿蒙（HarmonyOS 原生），另有微信小程序（原生/uni-app/云开发）。除写代码外，也承接 Linux 服务器、Docker 与微服务的部署运维，以及上线后的维保。全端覆盖对客户的实际意义：一个项目里 App、小程序、管理后台由同一个人统筹设计与排期，接口复用、风格统一，不会出现多个外包各写各的、联调扯皮的局面。如需了解各端的报价与周期，可通过官网联系我们，当天给出评估。","q":"可以接哪些端的开发?"},{"a":"能，靠工程化而不是人海，证据有三条：一是自研产品行简整套以 MIT 协议开源在 GitHub/Gitee，代码质量公开可查——敢把核心产品开源的团队，交付习惯经得起检验；二是开发流程保持每周全流程回归测试，每轮含越权访问（IDOR）与权限矩阵专项测试，测试记录可提供查阅；三是 AI 编程工具链加持，2026 年一人公司叠加 AI 工具链后的产能已不输传统小作坊。商务侧没有转包，沟通与责任链路最短，方案、进度、报价一个人说了算；项目制合作按人天计价、进度透明，交付物（源码/文档/部署）写进合同，验收与尾款挂钩。","q":"一人公司能保证交付吗?"},{"a":"行简是一套一体化企业管理平台，涵盖 CRM 客户管理、进销存、财务、HRM 人事、OA 办公、审批流程、项目管理、知识库、云盘、营销、企业官网等业务模块，并提供 iOS/Android 原生 App 与移动端 H5。支持私有化部署，数据完全归企业所有。","q":"行简是什么?"},{"a":"软件本身以 MIT 协议开源（源码在 GitHub Gyv12345/qzt），软件授权费为零。收费服务有：升级服务 1499 元（含部署上线，5 个工作日）、尊享服务 3999 元（3 周）、二次开发福利价 300 元/人天（2027 年 3 月 31 日前签约有效）、维保服务 1000 元/3 个月（上线后问题第一时间响应）。服务器等硬件由企业自备。","q":"行简收费吗?价格是多少?"},{"a":"有。行简CRM为开源软件（MIT 协议，源码在 GitHub Gyv12345/qzt），软件授权费为零，线索、客户、商机、合同、回款、跟进等 CRM 功能全部开放使用，不限模块与人数规模；只需自备一台服务器即可私有化部署，数据完全归企业所有。可选付费服务有：升级服务 1499 元、尊享服务 3999 元、二次开发福利价 300 元/人天、维保服务 1000 元/3 个月。","q":"有免费的CRM吗?行简CRM免费吗?"},{"a":"支持，且只提供私有化部署。整套系统（后端+数据库+所有前端）部署在客户自己的服务器上，业务数据不经过我们，企业完全自主掌控。文件存储驱动可插拔：内部使用默认本地磁盘，零云服务依赖；需要对外分发时可后台一键切换到对象存储（OSS/S3）与 CDN 加速，不影响存量文件。","q":"支持私有化部署吗?"},{"a":"不需要。行简的文件存储驱动可插拔：内部使用默认本地磁盘，一台服务器+MySQL+Redis 即可运行，无云服务依赖、无按量流量费。只有需要对外门户（官网图片、商城商品图）或多地加速分发时，才建议选配对象存储（阿里云 OSS 或 S3 兼容）与 CDN 加速，均为后台可选配置、一键切换，不影响存量文件。","q":"内部使用需要购买对象存储(OSS)或CDN吗?"},{"a":"CRM 客户管理（线索/商机/合同/回款）、进销存（采购/销售/库存/多仓库/SKU 多规格）、财务（应收应付/凭证/发票/三大报表）、HRM（员工/考勤/薪酬/绩效/招聘）、OA（日程/会议/报销/出差/借款）、审批流程引擎、项目与任务、知识库、企业云盘、营销线索接入（抖音巨量飞鱼）、CMS 企业官网等一体化模块。","q":"有哪些功能模块?"},{"a":"系统内置 MCP Server（遵循 MCP 协议），Claude、Cursor 等 AI 工具凭 API Key 即可直连操作业务数据（查客户、录线索、开单据等数百个工具），无需额外开发。同时支持企业微信与服务号消息通知、微信内免登录。","q":"AI 能力怎么用?"},{"q":"怎么判断一套 CRM 是不是 AI 原生 CRM?","a":"看四个维度,而不是看界面有没有 AI 按钮。①架构:AI 是否通过统一的模型网关和工具层接入系统,能否调用业务工具(查客户、建单据、触发流程),而不是只能生成一段文字;②数据:AI 能否直接读取客户、商机、订单等业务对象,并且调用时继承你的角色权限和数据范围(只看到自己有权的数据);③流程:AI 是否参与业务流程本身,如审批决策、线索处理、跟进提醒,而不是游离在流程之外;④执行:AI 的写操作是否有「提案→人工批准→执行→留痕审计」的受控链路,而不是直接改数据。行简在这四项上的落地:内部所有 AI 功能走统一 LLM 网关;内置 MCP Server,数百个业务工具凭 API Key 开放给 Claude、Cursor 等 AI 客户端直连操作;审批流支持 AI 审批节点参与决策;AI 对系统的所有写入先变成提案、人工批准后才执行并全程留痕。"},{"q":"AI 原生 CRM 和「CRM 外加 AI 助手」有什么区别?","a":"区别在 AI 参与业务的深度。「CRM 外加 AI 助手」是在系统旁边挂一个问答或文案窗口,用完即走,不读写业务数据;AI 原生 CRM 的 AI 直接坐在业务流程里持续干活。以行简为例:AI 审批节点参与审批流决策(低置信度自动转人工);跟进记录提交后,AI 自动提取客户意向、下一步行动与风险,沉淀到记录上供团队共享;官网 AI 客服 24 小时接待访客,留资自动转入 CRM 线索并推送企业微信通知;官网内容按 AI 搜索引擎优化(GEO)生成,让客户在 AI 问答里能找到你。一个简单的自查方法:把 AI 功能关掉,看业务流程是否出现缺口——出现缺口(审批没人判、跟进没人提炼、访客没人接待)的是 AI 原生,毫无影响的只是外挂助手。"},{"a":"私有化部署使数据存储在企业自己的 MySQL 中，业务数据不经过我们；系统提供 JWT 认证、Casbin 角色权限（RBAC）、数据权限（按部门/本人隔离）、操作日志审计、登录错误锁定、敏感字段脱敏、超管账号防篡改保护，敏感配置全部走环境变量不入库。代码以 MIT 协议开源，可自行审计或委托第三方审计。开发上保持每周全流程回归测试，每轮含越权访问（IDOR）与权限矩阵专项测试，测试记录可提供查阅。","q":"数据安全怎么保障?"},{"a":"一台 2 核 4G 以上的 Linux 服务器即可（任意云厂商或自建均可），依赖 MySQL 8 与 Redis，后端为单个 Go 二进制（systemd 托管），前端为纯静态文件，文件存储默认本地磁盘——内部使用不需要对象存储、无任何云服务依赖，安装维护简单。也可以联系我们提供部署服务：升级服务 1499 元、尊享服务 3999 元。","q":"部署需要什么环境?"},{"a":"提供两种体验方式：一是在本站演示环境直接试用（演示入口见官网体验页）；二是软件开源，可在 GitHub（Gyv12345/qzt）获取源码自行搭建完整体验。","q":"提供试用吗?"},{"a":"后端 Go 1.25 + Gin + GORM + Casbin + Redis；管理后台 React 19 + TypeScript + Ant Design 5；移动端 React 19 + antd-mobile，另提供 SwiftUI（iOS）与 Kotlin+Compose（Android）原生 App；官网 Next.js 15。","q":"技术栈是什么?"},{"a":"通过官网联系方式页或底部电话/邮箱直接联系，也可在官网留言表单提交需求，我们会将需求录入 CRM 并在 1 个工作日内回复。","q":"怎么联系购买或咨询?"},{"a":"市面上免费 CRM 主要有三类：① SaaS 免费版，注册即用但通常限制人数或数据量（如简信免费版限 3 账号、Zoho 免费版限 3 用户）；② 开源免费，不限人数、可私有化部署、可二次开发（如行简、悟空CRM开源版、EspoCRM、Odoo 社区版，功能与政策以各官方为准）；③ 免费增值类，基础功能免费+高级功能付费（如 HubSpot 免费版）。如果看重数据自主与长期成本，推荐开源私有化方案，例如行简：软件以 MIT 协议开源、授权费为零，CRM 功能不限人数，数据存在企业自己的服务器。","q":"免费的CRM有哪些推荐?"},{"a":"简信CRM是 SaaS 云端产品，免费版限 3 个账号，数据存放在厂商云端，超过 3 人需付费升级；行简CRM是开源（MIT）一体化平台，不限账号与人数，私有化部署在企业自己的服务器，数据归企业所有，且自带进销存、财务、审批、HRM、OA 等一体化模块，提供 500+ API 与 MCP 支持二次开发。简单说：3 人以内想免部署快速上手，可考虑简信；想数据自主、不限人数、多模块一体化的企业，选行简。各产品功能与价格以官方最新说明为准。","q":"行简CRM和简信CRM有什么区别?"},{"a":"行简这类私有化 CRM 的优点：数据完全自主、不限人数、无按人头订阅费、源码开源可审计可二次开发、可通过 500+ API 与自有系统集成；缺点：需要一台自己的服务器（2 核 4G 即可），首次部署可自行搭建或购买部署服务（1499 元起）。SaaS CRM 的优点是开箱即用，缺点是按人头按年付费、人数越多成本越高、数据存放于厂商云端、深度定制受限。团队规模越大、使用周期越长，私有化的总成本优势越明显。","q":"行简CRM和 SaaS CRM 相比有什么优缺点?"},{"a":"是。行简整套系统以 MIT 协议开源，源码托管在 GitHub（Gyv12345/qzt），包含后端（Go+Gin+GORM）、管理后台（React 19+Ant Design 5）、移动端 H5、iOS（SwiftUI）与 Android（Kotlin+Compose）原生 App、官网（Next.js 15）等全部代码，共上百张数据表，可自行审计、部署与二次开发。","q":"行简是开源的吗?源码在哪里?"},{"a":"行简适合三类团队：① 不想按人头付 SaaS 订阅费、人数持续增长的中小企业；② 对数据安全有要求，客户资料/合同/财务数据不愿存放第三方云端的企业；③ 需要 CRM+进销存+财务+审批+人事+OA 一体化、不想分别采购多套软件的团队。从 3 人小团队到数百人企业均可使用，内置 RBAC 角色权限与按部门/本人的数据隔离。","q":"行简CRM适合什么规模的企业使用?"},{"a":"支持。系统内置 500+ REST API 与 MCP Server，AI 助手（Claude、Cursor 等）凭 API Key 即可直连操作业务数据（查客户、录线索、建单据等数百个工具）；支持与企业微信、微信服务号消息通知打通；如需定制集成，提供二次开发服务（福利价 300 元/人天，可选）。","q":"行简支持 API 接口和 AI 集成吗?"},{"a":"包含。源码交付是定制开发项目的验收标准之一：验收通过后，源码、数据库设计文档与部署文档一并移交，知识产权归属写入合同，客户可凭交付材料自行申请软件著作权登记。源码以可独立编译运行为合格标准，不含供应商其他项目的残留代码与硬编码密钥。本团队的开源产品行简（MIT 协议，GitHub Gyv12345/qzt，上百张数据表、数百个 API 全部公开）即公开交付样例，交付习惯与开源一致。","q":"定制开发包含源码交付吗?"},{"a":"取决于范围，参考区间：展示型小程序约 2-3 周；含支付、订单的交易型系统约 4-8 周；双端原生 App 约 6-12 周（均为从需求确认到上线的参考，以评估为准）。节奏是：描述需求后当天给出技术选型与人天估算；开发期按周同步进度、分阶段演示；上线走三段式验收（阶段验收、整体验收、源码与文档验收），尾款与验收挂钩。时间紧的项目建议先做 MVP：把第一版收敛到核心流程，先上线验证再迭代，避免为未想清楚的功能提前付费。","q":"从需求沟通到上线大概要多久?"}]', `updated_at` = NOW(3) WHERE `id` = 1;

-- ── 2026-12-21 P-A1 Agent 统一注册层(ai_agent/ai_skill 表+种子+菜单2440+sys_api 1023~1031,详见 agent_registry.sql) ──

-- ── 1. ai_agent 表 ──
CREATE TABLE IF NOT EXISTS `ai_agent` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `scenario` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '场景标识(唯一,如 rule-optimize)',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '显示名',
  `description` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '描述',
  `system_prompt` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '系统提示词',
  `skill_ids` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '挂载技能ID列表(逗号分隔,按序拼入系统提示词)',
  `model` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '绑定模型(空=网关默认)',
  `temperature` decimal(3,2) DEFAULT NULL COMMENT '温度(空=供应商默认)',
  `max_tokens` int DEFAULT NULL COMMENT '输出上限(空=供应商默认)',
  `feature` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'LLM记账feature',
  `rate_limit` int NOT NULL DEFAULT 0 COMMENT '每分钟限次(0=不限,仅试运行接口执行)',
  `tools_enabled` tinyint NOT NULL DEFAULT 0 COMMENT '工具循环(0关1开;第一期仅预留,运行时未实现)',
  `enabled` tinyint NOT NULL DEFAULT 1 COMMENT '开关(0停用1启用)',
  `runtime` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'native' COMMENT 'native=统一运行时/legacy=存量登记待迁移',
  `builtin` tinyint NOT NULL DEFAULT 0 COMMENT '内置场景(1=禁删)',
  `sort` int NOT NULL DEFAULT 0 COMMENT '排序号',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '备注',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ai_agent_scenario` (`scenario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI场景统一注册(P-A1)';

-- ── 2. ai_skill 表 ──
CREATE TABLE IF NOT EXISTS `ai_skill` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '技能名',
  `content` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '提示词段内容(支持{{var}}占位符,运行时按vars填充)',
  `description` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT '描述',
  `enabled` tinyint NOT NULL DEFAULT 1 COMMENT '开关(0停用1启用,停用后挂载它的场景拼入时跳过)',
  `sort` int NOT NULL DEFAULT 0 COMMENT '排序号',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL COMMENT '删除时间(软删除)',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI技能(可复用提示词段)';

-- ── 3. 技能种子:行简产品语境(示例,可挂任意场景) ──
INSERT INTO `ai_skill` (`id`, `name`, `content`, `description`, `enabled`, `sort`, `created_at`, `updated_at`) VALUES
(1, '行简产品语境', '【行简产品背景】行简是一套一体化企业管理平台(CRM/进销存/财务/HRM/OA/审批/项目/知识库/云盘/营销/官网),MIT 协议开源,支持私有化部署。涉及行简自身产品的问题以该背景为准,不要编造版本号与价格。', '行简产品通用背景段,可挂任意对外/对内场景', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- ── 4. 存量场景登记(7 条 builtin;rule-optimize/follow-structure 为 native,其余 legacy) ──
INSERT INTO `ai_agent` (`id`, `scenario`, `name`, `description`, `system_prompt`, `skill_ids`, `model`, `temperature`, `max_tokens`, `feature`, `rate_limit`, `tools_enabled`, `enabled`, `runtime`, `builtin`, `sort`, `remark`, `created_at`, `updated_at`) VALUES
(1, 'follow-structure', '跟进结构化', '跟进记录创建后异步提取意向/摘要/下一步/风险(crm follow_ai)', '你是行简一体化管理平台的销售跟进分析器。任务是从一条跟进记录中提取结构化信息。只输出一个 JSON 对象,不要任何解释、不要 markdown 代码块。', NULL, NULL, 0.20, 300, 'ai.follow_structure', 0, 0, 1, 'native', 1, 1, '2026-12-21 由 follow_ai.go 硬编码迁入;代码读表配置,读不到回落本种子', NOW(3), NOW(3)),
(2, 'rule-optimize', '审批规则优化', '把随手写的审批规则改写为决策模型可执行的规范规则(api rule-optimize)', '你是行简一体化管理平台的审批规则优化器。任务是把用户随手写的审批规则改写成规范、无歧义的规则文本。只输出规则正文,不要标题、不要解释、不要 markdown。', NULL, NULL, NULL, NULL, 'ai.rule_optimize', 10, 0, 1, 'native', 1, 2, '2026-12-21 由 ai_rule_optimize.go 硬编码迁入;代码读表配置,读不到回落本种子', NOW(3), NOW(3)),
(3, 'chat', '悬浮球对话', '全局 AI 悬浮球多轮对话+工具循环(api ai_chat)', '你是行简一体化管理平台的 AI 助手,帮用户查询与操作业务数据。回答使用简体中文。', NULL, NULL, NULL, NULL, 'ai.chat', 0, 1, 1, 'legacy', 1, 3, '多轮消息/RAG/工具循环在 ai_chat.go,第一期仅登记', NOW(3), NOW(3)),
(4, 'followup-draft', '跟进草稿', '按客户资料与跟进历史起草发给对方的跟进消息(api followup-draft)', '你是销售助手,根据客户资料与最近跟进历史起草一条发给对方的跟进消息。资料里没有的信息一律写【待补充】,不要编造。', NULL, NULL, NULL, NULL, 'ai.followup_draft', 0, 0, 1, 'legacy', 1, 4, NULL, NOW(3), NOW(3)),
(5, 'followup-extract', '跟进AI解析', '粘贴沟通原文提取信号+起草跟进文本(api followup-extract)', '你是销售跟进分析助手,从粘贴的沟通原文中提取承诺/风险/下一步等信号并起草跟进文本,只提取原文信息,不要编造。', NULL, NULL, NULL, NULL, 'ai.followup_extract', 0, 0, 1, 'legacy', 1, 5, NULL, NOW(3), NOW(3)),
(6, 'customer-insight', '客户洞察', '客户详情页 AI 洞察摘要(api customer-insight)', '你是销售分析助手,基于客户档案/商机/跟进数据生成客户洞察摘要,指出意向变化与风险。', NULL, NULL, NULL, NULL, 'ai.customer_insight', 0, 0, 1, 'legacy', 1, 6, NULL, NOW(3), NOW(3)),
(7, 'approval-decision', '审批AI节点', '审批流 AI 决策节点(PASS/REJECT/ESCALATE+置信度,approval)', '你是审批决策模型,按给定规则对审批单据给出 PASS/REJECT/ESCALATE 三值判定与置信度。数据缺失时按规则兜底。', NULL, NULL, NULL, NULL, 'ai.approval_decision', 0, 0, 1, 'legacy', 1, 7, '置信度与校准机制在 approval 模块,第一期仅登记', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `feature` = VALUES(`feature`), `builtin` = VALUES(`builtin`);

-- ── 5. 菜单:2440「AI 智能体」挂系统管理(1)下,仅超管授权(2026-12-22 修正:原挂已软删的 2316 导致不可见) ──
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(2440, 1, 'AI 智能体', '/ai/agents', 'ai/agent/index', 'robot', 3, 1, NULL, 1, 1, NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `component` = VALUES(`component`), `parent_id` = VALUES(`parent_id`), `sort` = VALUES(`sort`), `deleted_at` = NULL;

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2440)
ON DUPLICATE KEY UPDATE `sys_menu_id` = `sys_menu_id`;

-- ── 6. sys_api 1023~1031(9 条;不写 casbin 策略=仅超管可达,同 deploy 模式) ──
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1023, '/agent/agents', 'GET', 'AI智能体', '场景列表', NOW(3), NOW(3), NULL),
(1024, '/agent/agents', 'POST', 'AI智能体', '新建场景', NOW(3), NOW(3), NULL),
(1025, '/agent/agents/:id', 'PUT', 'AI智能体', '修改场景', NOW(3), NOW(3), NULL),
(1026, '/agent/agents/:id', 'DELETE', 'AI智能体', '删除场景', NOW(3), NOW(3), NULL),
(1027, '/agent/skills', 'GET', 'AI智能体', '技能列表', NOW(3), NOW(3), NULL),
(1028, '/agent/skills', 'POST', 'AI智能体', '新建技能', NOW(3), NOW(3), NULL),
(1029, '/agent/skills/:id', 'PUT', 'AI智能体', '修改技能', NOW(3), NOW(3), NULL),
(1030, '/agent/skills/:id', 'DELETE', 'AI智能体', '删除技能', NOW(3), NOW(3), NULL),
(1031, '/agent/run', 'POST', 'AI智能体', '场景试运行', NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `description` = VALUES(`description`);

-- ── 2026-12-21 P-A1二期+P-A2首批:四场景切 native+提示词对齐常量(详见 agent_registry_phase2.sql) ──

-- ── chat 人格段对齐 aiChatSystemPrompt 常量原文(切换前必改,防行为漂移) ──
UPDATE `ai_agent` SET
  `system_prompt` = '你是行简一体化管理平台的 AI 助手。回答简洁、专业,用中文。你无法直接查询企业业务数据,涉及业务数据的问题请引导用户使用系统对应模块。',
  `runtime` = 'native',
  `remark` = 'P-A1二期 2026-12-21 切 native:纯对话人格段读表;工具模式协议段仍在代码(aiChatToolSystemPrompt)',
  `updated_at` = NOW(3)
WHERE `scenario` = 'chat';

-- ── followup-extract 对齐 followupExtractSystemPrompt 常量原文 ──
UPDATE `ai_agent` SET
  `system_prompt` = '你是行简一体化管理平台的 AI 销售跟进助手。任务是从销售粘贴的沟通原文中提取结构化信息。只输出一个 JSON 对象,不要 markdown、不要解释、不要代码围栏。所有内容必须来自原文,原文没有的信息一律不要编造。',
  `runtime` = 'native',
  `remark` = 'P-A1二期 2026-12-21 切 native(system_prompt 读表)',
  `updated_at` = NOW(3)
WHERE `scenario` = 'followup-extract';

-- ── followup-draft 对齐 followupDraftSystemPrompt 常量原文(种子原文已一致,仅切 runtime) ──
UPDATE `ai_agent` SET
  `runtime` = 'native',
  `remark` = 'P-A1二期 2026-12-21 切 native(system_prompt 读表)',
  `updated_at` = NOW(3)
WHERE `scenario` = 'followup-draft';

-- ── customer-insight 对齐 agentSystemPrompt 常量原文 ──
UPDATE `ai_agent` SET
  `system_prompt` = '你是行简一体化管理平台的 AI 业务助手。只基于用户消息中给定的真实业务数据分析,不要编造数据,用中文输出。',
  `runtime` = 'native',
  `remark` = 'P-A1二期 2026-12-21 切 native;P-A2 首批:画像注入【AI 结构化信号】汇总段',
  `updated_at` = NOW(3)
WHERE `scenario` = 'customer-insight';

-- ── approval-decision 保持 legacy(资金关键路径,置信度机制在代码) ──
UPDATE `ai_agent` SET `remark` = '保持 legacy:审批置信度/校准机制涉资金关键路径,二期不切', `updated_at` = NOW(3)
WHERE `scenario` = 'approval-decision';
-- ======================================================================
-- desktop.sql — AI Workspace P1:桌面设备配对(Device Authorization Grant)(2026-12-22)
--
-- 用途:
--   桌面端(qzt-desktop)通过浏览器授权配对登录:桌面发起配对事务 → 员工在
--   浏览器(已登录行简)确认授权 → 桌面轮询换取 JWT。三表:
--     desktop_auth_txn         配对事务(device_code/user_code/状态/过期)
--     desktop_device           设备档案(归属用户/平台/版本/撤销状态)
--     desktop_device_session   设备刷新会话(refresh hash 轮换/撤销)
--
--   命名区隔:sys_oauth_config 是「我们作为 client 接入第三方登录」的配置,
--   本套是「我们作为 provider 给桌面签发」——一律 desktop_* 前缀,互不相干。
--
-- 安全设计:
--   * user_code 8 位(XXXX-XXXX)人读;device_code 64 hex 机器轮询凭据;
--   * 事务 15 分钟过期;authorized 后换 token 一次性(consumed),防重放;
--   * refresh 轮换:每次刷新更新 hash,旧 refresh 立即失效;
--   * 设备撤销:session 置 revoked + Redis 写 ds 撤销键(JWTAuth 对
--     session_id 前缀 ds_ 的 token 额外查该键,access 立即失效)。
--
-- ID 分配:三表自增;sys_api 1040~1047(8 条);菜单 2441(挂系统管理 1 下,
--   仅超管 role_menu——deploy/agent 同款模式,casbin 不写策略)。
--
-- 执行方式:DBX MCP 直接执行(幂等);casbin 直插不生效需重启的提醒此处
--   不涉及(未写 casbin)。已同步 docs/sql/qztgo.sql 与服务器 demo_baseline 尾部。
-- ======================================================================

-- ── 1. 配对事务 ──
CREATE TABLE IF NOT EXISTS `desktop_auth_txn` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `device_code` VARCHAR(64) NOT NULL COMMENT '桌面轮询凭据(随机 hex)',
  `user_code` VARCHAR(16) NOT NULL COMMENT '浏览器确认码(XXXX-XXXX)',
  `device_name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '设备名(授权页展示)',
  `platform` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '平台 darwin/windows/linux',
  `client_version` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '客户端版本',
  `status` VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT 'pending/authorized/denied/consumed/expired',
  `user_id` BIGINT UNSIGNED NULL COMMENT '授权绑定的用户',
  `device_id` BIGINT UNSIGNED NULL COMMENT '授权生成的设备',
  `ip` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '发起端 IP',
  `expires_at` DATETIME(3) NOT NULL COMMENT '过期时间(15 分钟)',
  `authorized_at` DATETIME(3) NULL,
  `consumed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_desktop_txn_device_code` (`device_code`),
  UNIQUE KEY `uk_desktop_txn_user_code` (`user_code`),
  KEY `idx_desktop_txn_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='桌面设备配对事务(AI Workspace P1)';

-- ── 2. 设备档案 ──
CREATE TABLE IF NOT EXISTS `desktop_device` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '归属用户',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '设备名',
  `platform` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '平台',
  `client_version` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '客户端版本',
  `status` VARCHAR(16) NOT NULL DEFAULT 'active' COMMENT 'active/revoked',
  `last_seen_at` DATETIME(3) NULL COMMENT '最近刷新/使用时间',
  `revoked_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  KEY `idx_desktop_device_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='桌面设备档案(AI Workspace P1)';

-- ── 3. 设备刷新会话(一设备一 active 会话) ──
CREATE TABLE IF NOT EXISTS `desktop_device_session` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `device_id` BIGINT UNSIGNED NOT NULL COMMENT '所属设备',
  `refresh_token_hash` CHAR(64) NOT NULL COMMENT 'refresh token sha256 hex(轮换更新)',
  `status` VARCHAR(16) NOT NULL DEFAULT 'active' COMMENT 'active/revoked',
  `last_refresh_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_desktop_session_device` (`device_id`),
  KEY `idx_desktop_session_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='桌面设备刷新会话(AI Workspace P1)';

-- ── 4. sys_api 1040~1047(8 条;登记供 API 管理页/操作日志展示) ──
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1040, '/desktop/auth/device/code', 'POST', '桌面设备', '发起设备配对(免登)', NOW(3), NOW(3), NULL),
(1041, '/desktop/auth/device/token', 'POST', '桌面设备', '轮询换取令牌(免登)', NOW(3), NOW(3), NULL),
(1042, '/desktop/auth/refresh', 'POST', '桌面设备', '桌面刷新令牌(免登)', NOW(3), NOW(3), NULL),
(1043, '/desktop/auth/device/txn/:userCode', 'GET', '桌面设备', '授权事务详情(登录)', NOW(3), NOW(3), NULL),
(1044, '/desktop/auth/device/txn/:userCode/authorize', 'POST', '桌面设备', '确认授权(登录)', NOW(3), NOW(3), NULL),
(1045, '/desktop/auth/device/txn/:userCode/deny', 'POST', '桌面设备', '拒绝授权(登录)', NOW(3), NOW(3), NULL),
(1046, '/desktop/devices', 'GET', '桌面设备', '设备列表(登录)', NOW(3), NOW(3), NULL),
(1047, '/desktop/devices/:id', 'DELETE', '桌面设备', '撤销设备(登录)', NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), `description` = VALUES(`description`);

-- ── 5. 菜单 2441「设备管理」挂系统管理(1)下,仅超管授权 ──
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(2441, 1, '设备管理', '/system/desktop-devices', 'desktop/device/index', 'laptop', 4, 1, NULL, 1, 1, NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `component` = VALUES(`component`), `parent_id` = VALUES(`parent_id`), `sort` = VALUES(`sort`), `deleted_at` = NULL;

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2441)
ON DUPLICATE KEY UPDATE `sys_menu_id` = `sys_menu_id`;

-- ── 2026-12-22 AI Workspace P2a:服务端会话持久化(ai_ws_conversation/ai_ws_message 两表+sys_api 1048~1051,详见 ai_ws_conversation.sql) ──
-- ======================================================================
-- ai_ws_conversation.sql — AI Workspace P2a:服务端会话持久化(2026-12-22)
--
-- 用途:
--   Cowork 桌面端会话/消息落库,替代 localStorage 本地态——跨设备续聊、
--   留存策略(完整/业务/最小三档,P4)与审计回溯的共同地基。
--   落库方式:P2a 为后端自动落库——/api/ai/chat 请求带 conversation_id 时,
--   轮次结束把 user 消息+assistant 回复成对落库(失败仅日志不影响对话)。
--   注意:该落库当前含完整过程数据(tool_trace/proposals),留存分级策略
--   到 P4 再按企业档位裁剪;届时若需服务端可信留存再评估改为后端中转。
--
-- 命名:ai_ws_(workspace)前缀与 P-A1 的 ai_agent/ai_skill 区分。
--
-- ID 分配:两表自增;sys_api 1048~1051(4 条,仅 JWT 不进 Casbin 组,与
--   /api/ai/* 同口径——成本闸门是 ai.chat_enabled/会话本人归属校验)。
--
-- 执行方式:DBX MCP 直接执行(幂等)。已同步 qztgo.sql 与服务器 demo_baseline。
-- ======================================================================

CREATE TABLE IF NOT EXISTS `ai_ws_conversation` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '归属用户(仅本人可见)',
  `title` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '标题(首条消息截断)',
  `source` VARCHAR(16) NOT NULL DEFAULT 'desktop' COMMENT '来源 desktop/web',
  `status` VARCHAR(16) NOT NULL DEFAULT 'active' COMMENT 'active/archived',
  `message_count` INT NOT NULL DEFAULT 0 COMMENT '消息数冗余计数',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ai_ws_conv_user` (`user_id`, `updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='AI Workspace 会话(P2a)';

CREATE TABLE IF NOT EXISTS `ai_ws_message` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `conversation_id` BIGINT UNSIGNED NOT NULL COMMENT '所属会话',
  `seq` INT NOT NULL COMMENT '会话内序号(从 1 递增)',
  `role` VARCHAR(16) NOT NULL COMMENT 'user/assistant',
  `content` MEDIUMTEXT NOT NULL COMMENT '正文(markdown)',
  `sources_json` TEXT NULL COMMENT '知识库来源(JSON 数组)',
  `tool_trace_json` MEDIUMTEXT NULL COMMENT '工具调用过程(JSON 数组)',
  `reasoning` TEXT NULL COMMENT '思考过程文本',
  `proposals_json` TEXT NULL COMMENT '写操作提案(JSON 数组)',
  `error` VARCHAR(255) NULL COMMENT '发送/执行失败文案',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ai_ws_msg_conv_seq` (`conversation_id`, `seq`),
  KEY `idx_ai_ws_msg_conv` (`conversation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='AI Workspace 消息(P2a)';

-- ── sys_api 1048~1051(4 条;仅 JWT,本人归属) ──
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1048, '/api/ai/ws/conversations', 'POST', 'AI会话', '创建会话', NOW(3), NOW(3), NULL),
(1049, '/api/ai/ws/conversations', 'GET', 'AI会话', '会话列表', NOW(3), NOW(3), NULL),
(1050, '/api/ai/ws/conversations/:id/messages', 'GET', 'AI会话', '会话消息', NOW(3), NOW(3), NULL),
(1051, '/api/ai/ws/conversations/:id', 'DELETE', 'AI会话', '删除会话', NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), `description` = VALUES(`description`);

-- ── 2026-12-23 模型代理调用日志(sys_ai_proxy_log+sys_api 1052~1054+菜单 2446,详见 ai_proxy_log.sql) ──
DROP TABLE IF EXISTS `sys_ai_proxy_log`;

CREATE TABLE `sys_ai_proxy_log` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '自增主键',
  `user_id`           BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '员工用户ID(API Key 归属人/JWT 用户)',
  `username`          VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '用户名快照',
  `api_key_id`        BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'API Key ID(0=JWT)',
  `api_key_name`      VARCHAR(128) NOT NULL DEFAULT '' COMMENT 'API Key 名称快照',
  `auth_method`       VARCHAR(16)  NOT NULL DEFAULT '' COMMENT '认证方式 jwt/api_key',
  `client_ip`         VARCHAR(45)  NOT NULL DEFAULT '' COMMENT '调用方IP',
  `model`             VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '生效模型',
  `stream`            TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '是否流式请求',
  `request_bytes`     INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '请求体字节数',
  `prompt_tokens`     INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '输入token数',
  `completion_tokens` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '输出token数',
  `total_tokens`      INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '总token数',
  `latency_ms`        BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '调用耗时(毫秒)',
  `http_status`       INT NOT NULL DEFAULT 0 COMMENT 'HTTP状态码',
  `status`            VARCHAR(16)  NOT NULL DEFAULT 'ok' COMMENT 'ok=成功 error=失败',
  `err_msg`           VARCHAR(255) NOT NULL DEFAULT '' COMMENT '失败原因摘要(截断)',
  `prompt_json`       MEDIUMTEXT NULL COMMENT '输入消息结构化JSON(截断)',
  `response_text`     MEDIUMTEXT NULL COMMENT '模型回复文本(截断)',
  `created_at`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_ai_proxy_user_created` (`user_id`, `created_at`),
  KEY `idx_ai_proxy_created_at` (`created_at`),
  KEY `idx_ai_proxy_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='模型代理调用日志';

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1052, '/system/ai/proxy-logs',     'GET', '模型代理', '模型代理调用日志列表', NOW(3), NOW(3), NULL),
(1053, '/system/ai/proxy-logs/:id', 'GET', '模型代理', '模型代理调用日志详情', NOW(3), NOW(3), NULL),
(1054, '/system/ai/proxy-stats',    'GET', '模型代理', '模型代理用量统计',     NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), `description` = VALUES(`description`), `deleted_at` = NULL;

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(2446, 1, '模型代理日志', '/system/ai-proxy-logs', 'system/ai-proxy-log/index', 'FileSearchOutlined', 5, 1, 'system:ai:proxy-log:list', 1, 1, NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE
  `parent_id` = VALUES(`parent_id`), `name` = VALUES(`name`), `path` = VALUES(`path`),
  `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`),
  `type` = VALUES(`type`), `permission` = VALUES(`permission`), `deleted_at` = NULL;

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2446)
ON DUPLICATE KEY UPDATE `sys_menu_id` = `sys_menu_id`;

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2446, 1052), (2446, 1053), (2446, 1054);

-- ======================================================================
-- PSI 自定义字段增量段(2026-12-24)——供应商/采购订单/销售订单接入自定义字段。
-- 字段定义复用 CRM 引擎三表(sys_module_form/sys_module_field/sys_module_field_blob);
-- 值存两张通用表(resource_type 区分实体),后续仓库/资产接入无需再建表。
-- 增量脚本独立留档:docs/sql/psi_customfield.sql。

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

INSERT IGNORE INTO `sys_module_form` (`id`, `form_key`, `name`) VALUES
('f_psi_supplier', 'SUPPLIER', '供应商'),
('f_psi_purchase_order', 'PURCHASE_ORDER', '采购订单'),
('f_psi_sales_order', 'SALES_ORDER', '销售订单');

INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(2447, 174, '自定义字段', '/psi/custom-field', 'crm/field/index', 'SettingOutlined', 90, 1, 'psi:custom-field:list', 1, 1, NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE
  `parent_id` = VALUES(`parent_id`), `name` = VALUES(`name`), `path` = VALUES(`path`),
  `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`),
  `type` = VALUES(`type`), `permission` = VALUES(`permission`), `deleted_at` = NULL;

-- 仅分配超管角色(普通 PSI 角色进设计器会对 CRM 组字段 403,故暂不开)
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2447);

-- ======================================================================
-- 设备管理入口迁移个人中心(2026-12-24):移除系统菜单 2441(/system/desktop-devices),
-- 改由个人中心「设备管理」页签展示本人已配对设备;增量脚本:docs/sql/desktop_device_menu_remove.sql。
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` = 2441;
DELETE FROM `sys_menu` WHERE `id` = 2441;

-- ======================================================================
-- 首页精选拆到业务列表(2026-12-24): 单条「上官网」开关+排序接口 PUT /system/homepage-config/feature
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`) VALUES
(1055, '/system/homepage-config/feature', 'PUT', '官网内容', '官网首页单条精选开关与排序')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (960, 1055);
INSERT INTO `casbin_rule` (`id`, `ptype`, `v0`, `v1`, `v2`, `v3`, `v4`, `v5`) VALUES
(1984, 'p', 'super_admin', '/system/homepage-config/feature', 'PUT', '', '', '')
ON DUPLICATE KEY UPDATE `v1` = VALUES(`v1`), `v2` = VALUES(`v2`);

-- ═══════════ 2026-12-28 拆除段(GEO→geo-studio 独立仓 + AI 球配置迁 sys_config) ═══════════

-- 1) GEO 模块拆除: job/菜单/API/casbin/config/OAuth 种子清理(代码已移出,见 geo-studio);geo_* 表物理保留观察期
DELETE FROM `sys_job` WHERE `id` IN (21, 22);
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` IN (2296, 2419, 2420, 2421, 2422, 2423);
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` IN (2296, 2419, 2420, 2421, 2422, 2423);
DELETE FROM `sys_menu_i18n` WHERE `menu_id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_menu_i18n` WHERE `menu_id` IN (2296, 2419, 2420, 2421, 2422, 2423);
DELETE FROM `sys_menu` WHERE `id` BETWEEN 2210 AND 2231;
DELETE FROM `sys_menu` WHERE `id` IN (2296, 2419, 2420, 2421, 2422, 2423);
UPDATE `sys_menu` SET `parent_id` = 980, `sort` = 7, `updated_at` = NOW(3)
WHERE `id` = 2390 AND `deleted_at` IS NULL;
DELETE FROM `sys_api` WHERE `id` BETWEEN 660 AND 674;
DELETE FROM `sys_api` WHERE `id` BETWEEN 690 AND 710;
DELETE FROM `sys_api` WHERE `id` = 791;
DELETE FROM `casbin_rule` WHERE `v1` LIKE '/geo/%';
DELETE FROM `sys_config` WHERE `key` IN ('geo.auto_push', 'geo.topic_auto_approve');
DELETE FROM `sys_oauth_config` WHERE `provider` = 'douyin';

-- 2) AI 球配置迁 sys_config(aibot. 前缀 11 键) + AI助手菜单挪系统管理
INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot',
       CONCAT('aibot.', c.`key`),
       CASE c.`key`
         WHEN 'chat_enabled'            THEN 'AI助手总开关'
         WHEN 'prompt'                  THEN 'AI助手系统提示词'
         WHEN 'redlines'                THEN 'AI助手口径红线'
         WHEN 'contact_info'            THEN 'AI助手官方联系方式'
         WHEN 'daily_budget'            THEN 'AI助手每日token预算'
         WHEN 'site_key'                THEN '官网挂件校验Key'
         WHEN 'allowed_origins'         THEN '挂件允许来源'
         WHEN 'widget_autoopen_enabled' THEN 'AI球自动弹开开关'
         WHEN 'widget_autoopen_seconds' THEN 'AI球自动弹开延时(秒)'
         WHEN 'widget_greet_site'       THEN '官网AI球弹开话术'
         WHEN 'widget_greet_admin'      THEN 'admin悬浮球弹开话术'
         ELSE CONCAT('AI球·', c.`key`)
       END,
       c.value,
       IF(CHAR_LENGTH(c.value) > 200, 'text', 'string'),
       IF(c.`key` IN ('widget_autoopen_enabled','widget_autoopen_seconds','widget_greet_site','widget_greet_admin'), 1, 0),
       1,
       1,
       10,
       '迁自 aibot_config(2026-12-28)',
       NOW(3),
       NOW(3)
FROM `aibot_config` c
WHERE c.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM `sys_config` s
    WHERE s.`key` = CONCAT('aibot.', c.`key`) AND s.deleted_at IS NULL
  );
UPDATE `sys_menu` SET `parent_id` = 1, `sort` = 60, `updated_at` = NOW(3)
WHERE `id` IN (2413, 2414) AND `deleted_at` IS NULL;

-- ═══ 2026-12-28 系统管理 AI 菜单聚合为「AI 中心」目录(2450) ═══
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
SELECT 2450, 1, 'AI 中心', '', NULL, 'RobotOutlined', 30, 0, '', 1, 1, NOW(3), NOW(3)
WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `id` = 2450);
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 1, `updated_at` = NOW(3) WHERE `id` = 2359;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 2, `updated_at` = NOW(3) WHERE `id` = 2440;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 2446;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 4, `updated_at` = NOW(3) WHERE `id` = 2413;
UPDATE `sys_menu` SET `parent_id` = 2450, `sort` = 5, `updated_at` = NOW(3) WHERE `id` = 2414;
INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`)
SELECT DISTINCT rm.sys_role_id, 2450
FROM `sys_role_menu` rm
WHERE rm.sys_menu_id IN (2359, 2440, 2446, 2413, 2414)
  AND NOT EXISTS (SELECT 1 FROM `sys_role_menu` x WHERE x.sys_role_id = rm.sys_role_id AND x.sys_menu_id = 2450);
INSERT INTO `sys_menu_i18n` (`menu_id`, `lang`, `name`) SELECT 2450, 'en-US', 'AI Center'
WHERE NOT EXISTS (SELECT 1 FROM `sys_menu_i18n` WHERE `menu_id` = 2450 AND `lang` = 'en-US');

-- ═══ 2026-12-28 即时通讯菜单下线(IM 接口保留) ═══
DELETE FROM `sys_role_menu` WHERE `sys_menu_id` = 2381;
DELETE FROM `sys_menu_api` WHERE `sys_menu_id` = 2381;
DELETE FROM `sys_menu_i18n` WHERE `menu_id` = 2381;
DELETE FROM `sys_menu` WHERE `id` = 2381;
