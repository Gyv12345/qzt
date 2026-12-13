-- ai_model_kind.sql AI 模型配置收敛:ai_model 加 kind 列(chat聊天/embedding嵌入)——
-- 聊天模型与嵌入模型在同一控制台分开配置,各自单条 is_default 生效、各自热切换。
-- 嵌入模型表驱动优先,表无生效档案时回落 config yaml+KB_EMBEDDING_API_KEY(env 兜底,零破坏)。
-- 幂等:可重复执行(information_schema 守卫加列 + NOT EXISTS 修正存量)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < ai_model_kind.sql。
-- 无新 sys_api/sys_menu(复用 ai_model 控制台既有 871-876/2359-2363);casbin/菜单零改动。

-- ======================================================================
-- 1. ai_model 加列 kind(chat/embedding;存量行默认 chat 天然归聊天)
-- ======================================================================

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_model' AND COLUMN_NAME = 'kind');
SET @ddl := IF(@col = 0, 'ALTER TABLE ai_model ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT ''chat'' COMMENT ''模型类型:chat聊天/embedding嵌入'' AFTER model', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 存量脏值归一(理论上不存在,防御性)
UPDATE `ai_model` SET `kind` = 'chat' WHERE `kind` NOT IN ('chat', 'embedding');
