-- =====================================================================
-- regression-api-key.sql — 点点测试员每日回归专用 MCP API Key（非超管账号）
--
-- 用途：每日全流程回归（docs/testing/regression/testcases.md）T4.5「MCP 正向
--       工具调用」使用的固定 API Key。归属 testuser01（id=9，销售角色，非 demo），
--       数据范围=销售本人；demo 角色被禁止调用 MCP，故须用非 demo 正式账号。
-- 明文 Key 不入 git：存于 gitignored 的 docs/secrets.local.md「回归测试 MCP Key」
--       一节；回归脚本从 docs/testing/regression/.mcp_key（同样 gitignored）读取。
-- ID 分配区间：900001（固定值，避开业务自增段）。
-- 执行方式：DBX MCP（连接「我的阿里云数据库」，库 qztgo）或手动 mysql 执行；幂等可重复。
-- =====================================================================

INSERT INTO sys_api_key (id, user_id, name, key_prefix, key_hash, status, toolsets, expires_at, created_at, updated_at)
VALUES (900001, 9, '点点每日回归专用-非超管', 'qzt_', '80cdf96fec78478bd0d6e65e937eb30c170679b359a433024cc826a15e217e1c', 1, '', NULL, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), name = VALUES(name), key_hash = VALUES(key_hash), status = 1, toolsets = '', expires_at = NULL, deleted_at = NULL, updated_at = NOW(3);
