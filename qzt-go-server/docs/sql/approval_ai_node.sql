-- approval_ai_node.sql — AI 审批节点(approval × JEV 决策模型)地基。
--
-- 用途:
--   1. approval_node_ai 建表(node_type=AI_APPROVER 节点的 AI 配置,PK 与 approval_node 共享主键);
--   2. sys_user 虚拟审批人「AI 智能体」(id=999,停用账号仅作审批留痕身份,不可登录);
--   3. ai_model kind=decision 决策档案(百炼 decision-model,systemone 协议;
--      api_key 留空=运行时回落 chat 生效档案的 key,同 DashScope 账号);
--   4. sys_config 全局开关 approval.ai_enabled(默认 0 关闭,关闭时 AI 节点一律降级转人工)。
--
-- 后端接线:internal/pkg/llm/decision.go(systemone 客户端)+ llmboot.InitDecision
-- + internal/module/approval/service/ai_node.go(runAINode)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」database=qztgo,或 mysql qztgo < approval_ai_node.sql。
-- 幂等:全部语句可重复执行。无新 sys_api/sys_menu/casbin(设计保存复用既有
-- PUT /approval/flows/:id/design 权限;模型管理复用 ai_model 控制台)。
--
-- base_url 中的 workspace 段(llm-j0rs5pqj36i0fc1h)为本租户专属,私有化部署按
-- 客户自己的百炼业务空间 apiHost 修改;查询方法:
-- aliyun modelstudio GET /modelstudio/workspaces --force --endpoint modelstudio.cn-beijing.aliyuncs.com

-- ======================================================================
-- 1. approval_node_ai 建表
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

-- ======================================================================
-- 2. sys_user AI 虚拟审批人(id=999;固定主键,ON DUPLICATE 不覆盖现有行)
-- password 为一段固定 bcrypt 哈希(对应密码不存在,登录校验恒失败);status=0 禁用双保险。
-- ======================================================================
INSERT INTO `sys_user`
  (`id`, `username`, `password`, `nickname`, `dept_id`, `status`, `remark`, `created_at`, `updated_at`)
VALUES
  (999, 'ai-approver', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'AI 智能体', NULL, 0,
   '系统AI账号(审批留痕身份,勿登录勿删勿改密)', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE `updated_at` = `updated_at`;

-- ======================================================================
-- 3. ai_model 决策档案(kind=decision;固定 id=5 避开 1/3/4 存量,重放只补缺不覆盖)
-- ======================================================================
INSERT INTO `ai_model`
  (`id`, `name`, `base_url`, `api_key`, `model`, `kind`, `is_default`, `enabled`, `remark`, `created_at`, `updated_at`)
VALUES
  (5, '决策模型(decision-model)',
   'https://llm-j0rs5pqj36i0fc1h.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
   '', 'decision-model', 'decision', 1, 1,
   'AI审批节点决策模型(systemone协议);api_key留空=运行时回落chat生效档案key;base_url按部署租户的百炼workspace apiHost调整', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE `updated_at` = `updated_at`;

-- ======================================================================
-- 4. sys_config 全局开关(默认关:关闭时 AI 节点一律降级转人工)
-- ======================================================================
INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`)
SELECT 'approval', 'approval.ai_enabled', 'AI 审批节点开关', '0', 'bool', 0, 1, 1, 2,
       '开启后审批流中 AI_APPROVER 节点调用决策模型自动通过/拒绝(置信度达标才自动,不达标按节点降级策略);默认关闭控风险,改后无需重启即时生效'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_config` WHERE `key` = 'approval.ai_enabled');
