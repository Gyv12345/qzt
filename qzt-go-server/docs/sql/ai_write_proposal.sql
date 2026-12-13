-- ai_write_proposal.sql — AI 悬浮球写操作人审提案:建表 + 提案执行/拒绝接口登记
-- 用途:悬浮球工具循环把「写操作」(perm_map 口径 method != GET 的工具)从 LLM 直接执行
--   改为「AI 提案 → 用户在悬浮球确认卡批准 → 后端按提案取参执行 → 审计落表」。
--   见 internal/module/api/service/ai_write_proposal.go 与 ai_chat_tools.go 拦截逻辑。
-- ID 分配区间(执行前请先复核生产库 MAX(id)):
--   sys_api 1000(POST /api/ai/proposals/:id/execute)/ 1001(POST /api/ai/proposals/:id/reject)
--   ——900~999 段已被 qztgo.sql 基线占满,从 1000 起新开区间。
--   建表 ai_write_proposal(幂等 CREATE TABLE IF NOT EXISTS,无固定 ID 数据)。
-- 授权口径:同 POST /api/ai/chat 的「仅 JWT 不进 RBAC 组」特例(docs/sql/ai_chat.sql sys_api 817),
--   实际越权防护 = 提案归属校验(user_id) + 执行时重走 CallChatTool 的 demo 角色/Casbin/数据权限链。
-- 幂等:CREATE TABLE IF NOT EXISTS + 固定 ID ON DUPLICATE KEY UPDATE。
-- 执行方式:DBX MCP 执行(database=qztgo)或手动 mysql。casbin 插库运行期不生效,须重启 qzt-server。

-- ======================================================================
-- 1. 建表 ai_write_proposal
-- ======================================================================
CREATE TABLE IF NOT EXISTS `ai_write_proposal` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL COMMENT '发起对话的用户ID(批准执行同身份)',
  `tool` varchar(100) NOT NULL COMMENT '待执行工具名',
  `args_json` text COMMENT '完整入参JSON(执行时以此为准)',
  `status` varchar(20) NOT NULL DEFAULT 'pending' COMMENT 'pending/executed/failed/rejected',
  `result_summary` varchar(500) DEFAULT NULL COMMENT '执行结果摘要',
  `created_at` datetime(3) DEFAULT NULL COMMENT '创建时间(过期判定基准)',
  `decided_at` datetime(3) DEFAULT NULL COMMENT '用户决定时间(CAS 执行权占用标记)',
  `executed_at` datetime(3) DEFAULT NULL COMMENT '执行完成时间',
  PRIMARY KEY (`id`),
  KEY `idx_user_status` (`user_id`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='AI悬浮球写操作提案(提案→人批准→执行→审计)';

-- ======================================================================
-- 2. sys_api 1000/1001:提案执行/拒绝接口登记(RBAC 管理页可见;实际鉴权仅 JWT)
-- ======================================================================
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
  (1000, '/api/ai/proposals/:id/execute', 'POST', 'AI', 'AI 写操作提案执行(人批准后)', NOW(3), NOW(3), NULL),
  (1001, '/api/ai/proposals/:id/reject', 'POST', 'AI', 'AI 写操作提案拒绝', NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `description`=VALUES(`description`), `updated_at`=NOW(3);
