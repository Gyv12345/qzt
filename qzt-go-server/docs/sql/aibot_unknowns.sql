-- aibot_unknowns.sql aibot 二期:未知问题挖掘——aibot_message 加两个信号列,
-- 记录「机器人没答好」的轮次(模板降级=unknown,RAG 检索无命中=rag_missed),
-- 供后台聚类视图自动发现知识库缺口(对标 ChatWiki 未知问题聚类)。
-- 幂等:可重复执行(information_schema 守卫加列)。无新 sys_api(复用 aibot 管理面)。

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aibot_message' AND COLUMN_NAME = 'unknown');
SET @ddl := IF(@col = 0, 'ALTER TABLE aibot_message ADD COLUMN unknown TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''未知问题轮(模板降级/需确认后答复)'' AFTER channel', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aibot_message' AND COLUMN_NAME = 'rag_missed');
SET @ddl := IF(@col = 0, 'ALTER TABLE aibot_message ADD COLUMN rag_missed TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''本轮RAG检索无命中'' AFTER unknown', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;


-- ── aibot 二期:未知问题挖掘/检索测试 sys_api 934-936(2026-12-05) ──

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES
  (934, '/aibot/unknowns', 'GET', 'aibot', 'AI助手未知问题分页'),
  (935, '/aibot/unknowns/clusters', 'GET', 'aibot', 'AI助手未知问题聚类读取'),
  (936, '/aibot/retrieval-test', 'POST', 'aibot', 'AI助手知识库检索测试')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES (2413, 934), (2413, 935), (2414, 936);


-- ── aibot 二期 casbin(未知问题/检索测试) ──
DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v0` = 'super_admin' AND `v1` IN ('/aibot/unknowns', '/aibot/unknowns/clusters', '/aibot/unknowns/cluster', '/aibot/retrieval-test');
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/aibot/unknowns', 'GET'),
  ('p', 'super_admin', '/aibot/unknowns/clusters', 'GET'),
  ('p', 'super_admin', '/aibot/unknowns/cluster', 'POST'),
  ('p', 'super_admin', '/aibot/retrieval-test', 'POST');
