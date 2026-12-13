-- 定时任务处理器下拉 + 桶概览 接口权限(幂等;id 自增规避多环境 id 体系差异)
-- 应用 patch 后执行一次: mysql qztgo < docs/sql/job-bucket-api-perm.sql
INSERT INTO sys_api (path, method, `group`, description)
SELECT '/enterprise/jobs/handlers', 'GET', '定时任务', '已注册处理器列表' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_api WHERE path='/enterprise/jobs/handlers' AND method='GET' AND deleted_at IS NULL) t);

INSERT INTO sys_api (path, method, `group`, description)
SELECT '/system/storage/bucket-info', 'GET', '文件存储', '桶概览(对象数/用量/地域)' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_api WHERE path='/system/storage/bucket-info' AND method='GET' AND deleted_at IS NULL) t);

INSERT INTO sys_menu_api (sys_menu_id, sys_api_id)
SELECT m.id, a.id FROM sys_menu m JOIN sys_api a ON a.path='/enterprise/jobs/handlers' AND a.method='GET'
WHERE m.path='/enterprise/job' AND m.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_menu_api x JOIN sys_api a2 ON a2.id=x.sys_api_id WHERE a2.path='/enterprise/jobs/handlers') t2);

INSERT INTO sys_menu_api (sys_menu_id, sys_api_id)
SELECT m.id, a.id FROM sys_menu m JOIN sys_api a ON a.path='/system/storage/bucket-info' AND a.method='GET'
WHERE m.path='/system/storage' AND m.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sys_menu_api x JOIN sys_api a2 ON a2.id=x.sys_api_id WHERE a2.path='/system/storage/bucket-info') t2);

