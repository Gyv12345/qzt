-- scrm_callout.sql 云外呼回拨:通话记录表 + 接口登记(二期骨架,mock 全流程验证)。
-- 用途:CRM 客户详情发起回拨(线路先呼销售手机再呼客户),通话清单+录音落库,完成自动写跟进记录。
-- 供应商:sys_config 键 scrm.callout.provider(mock 默认 / aliyun 资质开通后切换);
--        阿里云 AK 走 .env(ALIYUN_VMS_AK/ALIYUN_VMS_SK/ALIYUN_VMS_SHOW_NUMBER)。
-- ID 分配区间:sys_api 946~949(无菜单,入口在客户详情)。
-- 执行方式:DBX MCP「我的阿里云数据库」(database=qztgo) 手动执行;幂等。

-- 1) 通话记录表
CREATE TABLE IF NOT EXISTS `scrm_call_record` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `call_no` varchar(64) DEFAULT '' COMMENT '通话编号(DH+日期+序号)',
  `owner_id` bigint unsigned DEFAULT NULL COMMENT '发起销售',
  `customer_id` bigint unsigned DEFAULT NULL COMMENT '关联CRM客户',
  `contact_id` bigint unsigned DEFAULT NULL COMMENT '关联CRM联系人',
  `sales_phone` varchar(20) DEFAULT '' COMMENT '销售侧手机号',
  `customer_phone` varchar(20) DEFAULT '' COMMENT '客户侧手机号',
  `status` tinyint DEFAULT 1 COMMENT '1呼叫中 2已接通 3已完成 4未接通',
  `duration` int DEFAULT 0 COMMENT '通话时长(秒)',
  `record_url` varchar(500) DEFAULT '' COMMENT '录音地址(OSS转存后填)',
  `provider` varchar(16) DEFAULT 'mock' COMMENT '供应商(mock/aliyun)',
  `provider_call_id` varchar(128) DEFAULT '' COMMENT '供应商通话ID',
  `started_at` datetime DEFAULT NULL COMMENT '发起时间',
  `ended_at` datetime DEFAULT NULL COMMENT '结束时间',
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_call_no` (`call_no`),
  KEY `idx_owner_id` (`owner_id`),
  KEY `idx_customer_id` (`customer_id`),
  KEY `idx_status` (`status`),
  KEY `idx_provider_call_id` (`provider_call_id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SCRM通话记录';

-- 2) sys_api 登记(946~949;回调 /scrm/public/* 免鉴权不登记,与 aibot 口径一致)
INSERT INTO `sys_api` (`id`,`path`,`method`,`group`,`description`) VALUES
(946, '/scrm/calls/dial',           'GET',  'scrm', 'SCRM发起回拨'),
(947, '/scrm/calls',                'GET',  'scrm', 'SCRM通话清单'),
(948, '/scrm/calls/:id/mock-finish','POST', 'scrm', 'SCRM模拟通话完成'),
(949, '/scrm/calls/mock-finish',    'POST', 'scrm', 'SCRM模拟通话完成(路径登记备用)')
ON DUPLICATE KEY UPDATE `path`=VALUES(`path`), `method`=VALUES(`method`), `group`=VALUES(`group`), `description`=VALUES(`description`);

-- 3) casbin 授权(注意 INSERT 必须带全 ptype,v0,v1,v2)
DELETE FROM `casbin_rule` WHERE `ptype`='p' AND `v1` IN (
  '/scrm/calls/dial', '/scrm/calls', '/scrm/calls/:id/mock-finish');
INSERT INTO `casbin_rule` (`ptype`,`v0`,`v1`,`v2`) VALUES
('p','super_admin','/scrm/calls/dial','POST'),
('p','super_admin','/scrm/calls','GET'),
('p','super_admin','/scrm/calls/:id/mock-finish','POST'),
('p','sales_director','/scrm/calls/dial','POST'),
('p','sales_director','/scrm/calls','GET'),
('p','sales_director','/scrm/calls/:id/mock-finish','POST'),
('p','sale','/scrm/calls/dial','POST'),
('p','sale','/scrm/calls','GET'),
('p','sale','/scrm/calls/:id/mock-finish','POST');
