-- ======================================================================
-- agent_registry_phase2.sql — P-A1 二期 + P-A2 首批(2026-12-21)
--
-- 用途:
--   1. 四个 legacy 场景切 native(代码已改读 ai_agent 表 system_prompt,读表
--      生效):chat / followup-draft / followup-extract / customer-insight。
--   2. 四场景 system_prompt 对齐代码常量原文(**行为不变的关键**:切换瞬间
--      读到的表值必须与硬编码常量逐字一致,否则即行为漂移)。
--   3. approval-decision 保持 legacy(审批置信度机制涉资金关键路径,二期不动)。
--
-- 配套代码(部署后生效):
--   - aiagent.SystemPrompt helper(读表配置化统一入口)
--   - ai_chat.chatPersonaPrompt(纯对话人格段读表;工具协议段不开放配置)
--   - RunFollowupDraft/RunFollowupExtract/RunCustomerInsight 读表
--   - P-A2:follow-structure 注入【客户背景】(近5条跟进含 ai_struct+开放商机);
--     customer-insight 注入【AI 结构化信号】汇总段
--
-- 执行方式:DBX MCP 直接执行(UPDATE 幂等)。
-- 同步:已追加至 docs/sql/qztgo.sql 与服务器 /opt/qzt-server/bin/demo_baseline.sql 尾部。
-- ======================================================================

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
