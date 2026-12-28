-- brand_cleanup_20261219.sql 旧品牌词「企智通」残留清理(2026-12-19 拍板:全站不再保留旧称)。
-- 用途: 清理生产库里仍含旧称的三处数据 —— 官网 FAQ 消歧条目、产品库两条记录的名称/描述。
-- 幂等: FAQ 用 JSON_SEARCH 定位含旧称的条目再 JSON_REMOVE(无命中即 0 行,可重复执行);
--       JSON_SEARCH 返回的是值所在路径(如 "$[17].a"),须用 SUBSTRING_INDEX 截到父路径 "$[17]"
--       再删除——直接删会只去掉 q/a 键,留下残缺条目。含旧称条目多于一条时每次删一条,重复执行至 0 行。
--       产品库按 LIKE 过滤后 REPLACE。
-- 说明: 基线 qztgo.sql / qztgo_pg.sql / portfolio_projects_202610.sql / site_config_faq.sql 已同步清理,
--       新环境与 PostgreSQL 环境无需执行本文件(本文件为 MySQL 方言)。
-- 执行方式: DBX MCP 或手动 mysql;改 FAQ 后需重发布官网静态站才生效。

UPDATE `sys_site_config`
SET `faq_json` = JSON_REMOVE(
  `faq_json`,
  SUBSTRING_INDEX(JSON_UNQUOTE(JSON_SEARCH(`faq_json`, 'one', '%企智通%', NULL, '$[*]')), '.', 1)
)
WHERE `id` = 1
  AND JSON_VALID(`faq_json`)
  AND JSON_SEARCH(`faq_json`, 'one', '%企智通%', NULL, '$[*]') IS NOT NULL;

UPDATE `crm_product`
SET `name` = REPLACE(`name`, '企智通', '行简')
WHERE `name` LIKE '%企智通%';

UPDATE `crm_product`
SET `description` = REPLACE(`description`, '行简/企智通企业管理平台', '行简企业管理平台')
WHERE `description` LIKE '%企智通%';
