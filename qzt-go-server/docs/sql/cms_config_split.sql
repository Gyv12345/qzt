-- cms_config_split.sql
-- CMS 官网配置拆分: 官网设置(步进) / 官网首页(步进+精选) / 常见问题 / SEO与统计
-- 执行方式: 通过 DBX MCP 或 mysql 手动执行; 幂等, 可重复执行。
-- ID 分配: 菜单 2442-2445 (写文件时 sys_menu max(id)=2441)
-- 影响表: sys_menu / sys_role_menu / sys_menu_api

-- ── 1. 现有菜单调整 ──
-- 官网设置(212) 保持 /cms/site, 排到首位
UPDATE `sys_menu` SET `name` = '官网设置', `sort` = 0, `updated_at` = NOW(3) WHERE `id` = 212;
-- 960 原「官网配置(/cms/homepage-config)」升级为「官网首页」, 指向新的分步表单页(内容 + 精选板块合一)
UPDATE `sys_menu` SET `name` = '官网首页', `path` = '/cms/homepage', `component` = 'cms/homepage/index',
  `icon` = 'DesktopOutlined', `sort` = 1, `permission` = 'system:homepage:list', `updated_at` = NOW(3)
  WHERE `id` = 960;
-- 其余子菜单按业务顺序重排: 常见问题 2 / 文章 3 / 分类 4 / 单页 5 / 标签 6 / SEO与统计 7 / 访问统计 8
UPDATE `sys_menu` SET `sort` = 3, `updated_at` = NOW(3) WHERE `id` = 112;
UPDATE `sys_menu` SET `sort` = 4, `updated_at` = NOW(3) WHERE `id` = 116;
UPDATE `sys_menu` SET `sort` = 5, `updated_at` = NOW(3) WHERE `id` = 120;
UPDATE `sys_menu` SET `sort` = 6, `updated_at` = NOW(3) WHERE `id` = 124;
UPDATE `sys_menu` SET `sort` = 8, `updated_at` = NOW(3) WHERE `id` = 2200;

-- ── 2. 新增菜单: 常见问题(2442 + 保存按钮 2443) / SEO与统计(2444 + 保存按钮 2445) ──
INSERT INTO `sys_menu`
  (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`)
VALUES
  (2442, 111, '常见问题', '/cms/faq', 'cms/faq/index', 'QuestionCircleOutlined', 2, 1, 'cms:faq:list', 1, 1, NOW(3), NOW(3)),
  (2443, 2442, '保存常见问题', NULL, NULL, NULL, 1, 2, 'cms:faq:save', 1, 1, NOW(3), NOW(3)),
  (2444, 111, 'SEO与统计', '/cms/seo', 'cms/seo/index', 'SearchOutlined', 7, 1, 'cms:seo:list', 1, 1, NOW(3), NOW(3)),
  (2445, 2444, '保存SEO配置', NULL, NULL, NULL, 1, 2, 'cms:seo:save', 1, 1, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE
  `parent_id` = VALUES(`parent_id`), `name` = VALUES(`name`), `path` = VALUES(`path`),
  `component` = VALUES(`component`), `icon` = VALUES(`icon`), `sort` = VALUES(`sort`),
  `type` = VALUES(`type`), `permission` = VALUES(`permission`), `updated_at` = NOW(3);

-- ── 3. 超管角色(role_id=1) 菜单授权 ──
INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES
  (1, 2442), (1, 2443), (1, 2444), (1, 2445);

-- ── 4. 菜单-API 绑定(Casbin): /system/site-config GET=245, PUT=246 ──
-- 新页面与「官网首页」保存首屏/优势/号召都走 site-config 接口, 补齐菜单绑定
INSERT IGNORE INTO `sys_menu_api` (`sys_menu_id`, `sys_api_id`) VALUES
  (2442, 245), (2443, 246),
  (2444, 245), (2445, 246),
  (960, 245), (960, 246);
