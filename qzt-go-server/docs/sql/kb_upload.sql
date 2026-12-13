-- kb_upload.sql kb 知识库文件上传:kb_document 加两列(解析状态+原文件名追溯),
-- 支持 .docx/.pdf/.txt/.md/.html 上传解析入库(此前只能手动录入文本)。
-- 幂等:可重复执行(守卫加列)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < kb_upload.sql。
-- ID 区间:sys_api 939(kb/documents/upload POST;kb auth 组 CasbinRBAC 内)+casbin super_admin。
-- 依赖:生产服务器需安装 poppler-utils(pdftotext;白皮书合规扫描已确认在装)。

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kb_document' AND COLUMN_NAME = 'ingest_status');
SET @ddl := IF(@col = 0, 'ALTER TABLE kb_document ADD COLUMN ingest_status VARCHAR(20) NOT NULL DEFAULT ''done'' COMMENT ''解析状态:done手动/processing解析中/done成功/failed失败'' AFTER status', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kb_document' AND COLUMN_NAME = 'source_file');
SET @ddl := IF(@col = 0, 'ALTER TABLE kb_document ADD COLUMN source_file VARCHAR(255) NOT NULL DEFAULT '''' COMMENT ''来源文件名(上传追溯;手动录入为空)'' AFTER ingest_status', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`)
VALUES (939, '/kb/documents/upload', 'POST', 'kb', 'kb 知识库文档上传解析')
ON DUPLICATE KEY UPDATE `path` = VALUES(`path`), `method` = VALUES(`method`), `group` = VALUES(`group`), `description` = VALUES(`description`);

DELETE FROM `casbin_rule` WHERE `ptype` = 'p' AND `v0` = 'super_admin' AND `v1` = '/kb/documents/upload';
INSERT INTO `casbin_rule` (`ptype`, `v0`, `v1`, `v2`) VALUES
  ('p', 'super_admin', '/kb/documents/upload', 'POST');

INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`)
SELECT m.id, 939 FROM `sys_menu` m WHERE m.component = 'kb/document/index' AND m.deleted_at IS NULL
LIMIT 1;
