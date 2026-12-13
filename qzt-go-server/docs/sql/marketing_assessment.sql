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
