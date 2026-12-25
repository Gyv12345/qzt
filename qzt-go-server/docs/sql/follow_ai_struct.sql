-- ======================================================================
-- follow_ai_struct.sql — 跟进记录 AI 结构化(创建后自动解析 + 历史回填)
--
-- 用途:
--   follow_up_record 加 ai_struct 列。跟进记录创建成功后异步调用 LLM 解析,
--   沉淀结构化 JSON(意向/摘要/下一步/风险)到记录本身,形成可展示、可聚合
--   的客户跟进资产;存量记录经 POST /crm/followup/ai-backfill(仅超管)批量回填。
--
-- JSON 结构(ai_struct 内):
--   {"intent":"高|中|低|无意向|未知","summary":"≤40字摘要",
--    "next_action":"≤60字下一步","risk":"≤40字风险(可空)"}
--
-- 配套代码(本文件执行后部署新版后端生效):
--   - internal/module/crm/service/follow_ai.go(解析/异步/回填,开关复用 ai.chat_enabled)
--   - POST /crm/followup/ai-backfill(挂 RBAC 组,不登记 sys_api → 仅超管)
--   - LLM 记账 feature=ai.follow_structure
--
-- 执行方式:
--   本文件只含一条幂等 ALTER,DBX MCP 可直接执行(走 information_schema 判重)。
--
-- ID 分配:无新 ID;不新增 sys_config/sys_job/菜单。
-- 幂等性:ALTER 走 information_schema 列存在判断。
-- ======================================================================

-- ── follow_up_record 加 ai_struct 列(AI 结构化 JSON,空=未解析/解析未成功) ──
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'follow_up_record' AND COLUMN_NAME = 'ai_struct'
);
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `follow_up_record` ADD COLUMN `ai_struct` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT ''AI结构化(JSON:intent/summary/next_action/risk;空=未解析)'' AFTER `plan_id`',
  'SELECT ''ai_struct 列已存在,跳过'' AS msg');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
