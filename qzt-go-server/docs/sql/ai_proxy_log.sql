-- ============================================================
-- ai_proxy_log.sql — 模型代理调用日志（sys_ai_proxy_log）
-- 用途：/open/v1/ai/chat/completions（供 DSH 插件等外部客户端使用的 OpenAI
--       兼容代理）逐次记录发起员工、token 流量、输入提示词与模型回复，供后台
--       「模型代理日志」页按员工统计与审计查看。纯日志表：只插入不更新/不软删，
--       无种子数据，ID 自增；内容字段截断后落库。
-- ID 分配：sys_api 1052~1054（3 条）；sys_menu 2446（页面，挂系统管理 1 下）。
-- 执行方式：DBX MCP（连接「我的阿里云数据库」，database=qztgo）或手动 mysql 执行；
--       幂等（CREATE TABLE IF NOT EXISTS + ON DUPLICATE KEY UPDATE），可重复执行。
-- ============================================================

CREATE TABLE IF NOT EXISTS `sys_ai_proxy_log` (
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

-- ── sys_api 1052~1054（只读查询，进系统管理 Casbin 组；仅超管默认可达） ──
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1052, '/system/ai/proxy-logs',     'GET', '模型代理', '模型代理调用日志列表', NOW(3), NOW(3), NULL),
(1053, '/system/ai/proxy-logs/:id', 'GET', '模型代理', '模型代理调用日志详情', NOW(3), NOW(3), NULL),
(1054, '/system/ai/proxy-stats',    'GET', '模型代理', '模型代理用量统计',     NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), `description` = VALUES(`description`), `deleted_at` = NULL;

-- ── 菜单 2446「模型代理日志」挂系统管理(1)下，仅超管授权 ──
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
