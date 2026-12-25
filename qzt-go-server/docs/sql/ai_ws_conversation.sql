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
