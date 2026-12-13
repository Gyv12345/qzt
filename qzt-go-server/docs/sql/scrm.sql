-- scrm.sql SCRM 客户同步:企微外部联系人镜像表 + 管理接口登记 + 同步任务。
-- 用途:企微「客户联系」外部联系人定时同步进 qzt,与 CRM 客户/联系人建立映射
--       (企微侧 AI 总结归户的地基:qzt 知道企微每个客户对应哪个 CRM 客户)。
-- ID 分配区间:sys_api 941~945,sys_job 39,sys_menu 2416。
-- 执行方式:DBX MCP「我的阿里云数据库」(database=qztgo) 手动执行;幂等(ON DUPLICATE KEY / WHERE NOT EXISTS)。
-- 凭证:corpid 复用 sys_oauth_config provider=wecom 行;客户联系 secret 走 .env WECOM_EXTERNAL_SECRET。

-- 1) 镜像表
CREATE TABLE IF NOT EXISTS `scrm_external_contact` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `external_userid` varchar(64) NOT NULL COMMENT '企微外部联系人ID(wo开头)',
  `name` varchar(128) DEFAULT '' COMMENT '客户昵称',
  `type` tinyint DEFAULT 1 COMMENT '1微信用户 2企业微信用户',
  `position` varchar(64) DEFAULT '' COMMENT '职位',
  `corp_name` varchar(128) DEFAULT '' COMMENT '外部企业简称',
  `remark` varchar(128) DEFAULT '' COMMENT '主跟进员工备注',
  `remark_corp_name` varchar(128) DEFAULT '' COMMENT '备注企业名称',
  `remark_phones` varchar(255) DEFAULT '' COMMENT '备注手机号(逗号分隔)',
  `add_way` tinyint DEFAULT 0 COMMENT '添加来源',
  `follow_userid` varchar(64) DEFAULT '' COMMENT '主跟进企微员工userid',
  `follow_userids` varchar(512) DEFAULT '' COMMENT '全部跟进员工userid(逗号分隔)',
  `add_time` bigint DEFAULT 0 COMMENT '企微侧添加时间(秒)',
  `bind_status` tinyint DEFAULT 0 COMMENT '0未绑定 1自动 2手动',
  `bind_reason` varchar(64) DEFAULT '' COMMENT '绑定依据',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联CRM客户',
  `contact_id` bigint unsigned DEFAULT NULL COMMENT '关联CRM联系人',
  `last_sync_at` bigint DEFAULT 0 COMMENT '最近同步时间(秒)',
  `sync_enabled` tinyint DEFAULT 1 COMMENT '0人工删除不再同步 1正常同步',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ext_uid` (`external_userid`),
  KEY `idx_follow_userid` (`follow_userid`),
  KEY `idx_bind_status` (`bind_status`),
  KEY `idx_customer_id` (`customer_id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SCRM企微外部联系人镜像';

-- 2) 同步任务(每日 03:40,错开 03:10 RFM / 03:30 合同到期)
INSERT INTO `sys_job` (`id`,`job_name`,`job_group`,`cron_expression`,`bean_class`,`status`,`remark`)
VALUES (39, '企微外部联系人同步', 'scrm', '0 40 3 * * *', 'scrm.external_contact.sync', 1,
        '拉取企微客户联系外部联系人入 scrm_external_contact 并手机号撞库自动绑定;未配置 WECOM_EXTERNAL_SECRET 时自动跳过')
ON DUPLICATE KEY UPDATE `job_name`=VALUES(`job_name`), `cron_expression`=VALUES(`cron_expression`), `bean_class`=VALUES(`bean_class`), `remark`=VALUES(`remark`);

-- 3) sys_api 登记(941~944)
INSERT INTO `sys_api` (`id`,`path`,`method`,`group`,`description`) VALUES
(941, '/scrm/external-contacts',            'GET',  'scrm', 'SCRM企微客户分页'),
(942, '/scrm/external-contacts/sync',       'POST', 'scrm', 'SCRM同步手动触发'),
(943, '/scrm/external-contacts/:id/bind',   'POST', 'scrm', 'SCRM企微客户绑定'),
(944, '/scrm/external-contacts/:id/unbind', 'POST', 'scrm', 'SCRM企微客户解绑'),
(945, '/scrm/external-contacts/:id/delete', 'POST', 'scrm', 'SCRM企微客户删除')
ON DUPLICATE KEY UPDATE `path`=VALUES(`path`), `method`=VALUES(`method`), `group`=VALUES(`group`), `description`=VALUES(`description`);

-- 4) casbin 授权(super_admin + sales_director;注意 INSERT 必须带全 ptype,v0,v1,v2)
DELETE FROM `casbin_rule` WHERE `ptype`='p' AND `v1` IN (
  '/scrm/external-contacts', '/scrm/external-contacts/sync',
  '/scrm/external-contacts/:id/bind', '/scrm/external-contacts/:id/unbind',
  '/scrm/external-contacts/:id/delete');
INSERT INTO `casbin_rule` (`ptype`,`v0`,`v1`,`v2`) VALUES
('p','super_admin','/scrm/external-contacts','GET'),
('p','super_admin','/scrm/external-contacts/sync','POST'),
('p','super_admin','/scrm/external-contacts/:id/bind','POST'),
('p','super_admin','/scrm/external-contacts/:id/unbind','POST'),
('p','super_admin','/scrm/external-contacts/:id/delete','POST'),
('p','sales_director','/scrm/external-contacts','GET'),
('p','sales_director','/scrm/external-contacts/sync','POST'),
('p','sales_director','/scrm/external-contacts/:id/bind','POST'),
('p','sales_director','/scrm/external-contacts/:id/unbind','POST'),
('p','sales_director','/scrm/external-contacts/:id/delete','POST');

-- 5) 菜单(挂在 CRM 目录 128 下)+ 授权
INSERT INTO `sys_menu` (`id`,`parent_id`,`name`,`path`,`component`,`icon`,`sort`,`type`,`permission`,`status`,`visible`)
VALUES (2416, 128, '企微客户', '/scrm/external', 'scrm/external/index', 'TeamOutlined', 40, 1, 'scrm:external:list', 1, 1)
ON DUPLICATE KEY UPDATE `parent_id`=VALUES(`parent_id`), `name`=VALUES(`name`), `path`=VALUES(`path`),
  `component`=VALUES(`component`), `icon`=VALUES(`icon`), `sort`=VALUES(`sort`), `type`=VALUES(`type`),
  `permission`=VALUES(`permission`), `status`=VALUES(`status`), `visible`=VALUES(`visible`);

INSERT IGNORE INTO `sys_role_menu` (`sys_role_id`,`sys_menu_id`) VALUES (1, 2416), (9, 2416);
