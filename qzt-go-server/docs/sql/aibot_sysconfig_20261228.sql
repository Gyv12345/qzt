-- ======================================================================
-- aibot_sysconfig_20261228.sql — AI 球配置迁入 sys_config(2026-12-28)
--
-- 用途:
--   1. aibot_config 11 键(含 widget_* 4 键)迁入 sys_config(group='aibot', key 带
--      aibot. 前缀)。当初 aibot 绕开 sys_config 为躲演示冻结与每周重置清场,
--      两机制均已退役,理由失效;迁入后「参数配置」页原生可管,AI助手设置页接口
--      签名不变、内部读链路切 setting。
--   2. 菜单归位: AI助手(2413)/AI助手设置(2414) 从营销(980)挪到系统管理(1),
--      与 AI 模型(2359)/AI 智能体(2440)并列; GEO 目录拆除后营销只剩公众号运营。
--
-- 执行方式: DBX MCP(database=qztgo)。幂等(NOT EXISTS),可重复执行。
-- 需重启 qzt-server: 是(读链路切换随本 SQL 同版发布)。
-- 基线同步: qztgo.sql 追加本文件等价段(aibot_sysconfig 段)。
-- ======================================================================

-- 1. aibot_config -> sys_config (aibot. 前缀; NOT EXISTS 幂等,不覆盖已存在值)
INSERT INTO `sys_config` (`group`, `key`, `name`, `value`, `type`, `is_public`, `editable`, `builtin`, `sort`, `remark`, `created_at`, `updated_at`)
SELECT 'aibot',
       CONCAT('aibot.', c.`key`),
       CASE c.`key`
         WHEN 'chat_enabled'            THEN 'AI助手总开关'
         WHEN 'prompt'                  THEN 'AI助手系统提示词'
         WHEN 'redlines'                THEN 'AI助手口径红线'
         WHEN 'contact_info'            THEN 'AI助手官方联系方式'
         WHEN 'daily_budget'            THEN 'AI助手每日token预算'
         WHEN 'site_key'                THEN '官网挂件校验Key'
         WHEN 'allowed_origins'         THEN '挂件允许来源'
         WHEN 'widget_autoopen_enabled' THEN 'AI球自动弹开开关'
         WHEN 'widget_autoopen_seconds' THEN 'AI球自动弹开延时(秒)'
         WHEN 'widget_greet_site'       THEN '官网AI球弹开话术'
         WHEN 'widget_greet_admin'      THEN 'admin悬浮球弹开话术'
         ELSE CONCAT('AI球·', c.`key`)
       END,
       c.value,
       IF(CHAR_LENGTH(c.value) > 200, 'text', 'string'),
       IF(c.`key` IN ('widget_autoopen_enabled','widget_autoopen_seconds','widget_greet_site','widget_greet_admin'), 1, 0),
       1,
       1,
       10,
       '迁自 aibot_config(2026-12-28)',
       NOW(3),
       NOW(3)
FROM `aibot_config` c
WHERE c.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM `sys_config` s
    WHERE s.`key` = CONCAT('aibot.', c.`key`) AND s.deleted_at IS NULL
  );

-- 2. 菜单归位: AI助手/AI助手设置 -> 系统管理(1)
UPDATE `sys_menu` SET `parent_id` = 1, `sort` = 60, `updated_at` = NOW(3)
WHERE `id` IN (2413, 2414) AND `deleted_at` IS NULL;
