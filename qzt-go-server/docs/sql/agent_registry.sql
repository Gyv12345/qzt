-- ======================================================================
-- agent_registry.sql — P-A1 Agent 统一注册层地基（路线图 P-A1，2026-12-21）
--
-- 用途:
--   1. ai_agent 表:AI 场景统一注册(场景标识/系统提示词/绑定模型/温度/限次/
--      记账 feature/开关);runtime 列区分 native(走统一运行时 aiagent.Run,
--      提示词配置化生效)与 legacy(存量场景登记元数据,内部实现暂不切换)。
--   2. ai_skill 表:可复用提示词段({{var}} 占位符),按 ai_agent.skill_ids
--      顺序拼入系统提示词。
--   3. 种子:7 条 builtin 存量场景登记(chat/rule-optimize/follow-structure/
--      followup-draft/followup-extract/customer-insight/approval-decision),
--      其中 rule-optimize 与 follow-structure 为 native(代码已切读表配置,
--      读不到回落硬编码默认,行为不变);skill 示例 1 条(行简产品语境)。
--   4. 菜单 2440「AI 智能体」挂系统管理(1)下,仅超管授权;sys_api 1023~1031(9 条);
--      授权仅超管(role_menu role_id=1;casbin 超管内存短路,普通角色无策略
--      天然不可达,同 deploy 模块模式)。
--
-- 配套代码(部署后生效):
--   - internal/pkg/aiagent(统一运行时 Run:配置→Skill组装→llm 网关)
--   - internal/module/agent(/agent 前缀:CRUD + POST /agent/run 试运行)
--   - api/service.RunRuleOptimize 与 crm/service.follow_ai 读表配置化
--
-- ID 分配:ai_agent/ai_skill 自增(种子固定 ID 1~8);菜单 2440;sys_api 1023~1031。
-- 执行方式:DBX MCP 直接执行(幂等:CREATE TABLE IF NOT EXISTS + 种子 WHERE NOT EXISTS
-- /固定 ID ON DUPLICATE KEY UPDATE)。
-- ======================================================================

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

-- ── 5. 菜单:2440「AI 智能体」挂系统管理(1)下,仅超管授权 ──
-- 2026-12-22 修正:原挂 AI 助手(2316),而 2316 已于 2026-12-14(auth_2fa.sql)软删,
-- 挂软删父节点导致菜单不可见(BuildMenuTree 从 0 递归找不到父);改挂系统管理(1),与 AI 模型(2359)并列。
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
