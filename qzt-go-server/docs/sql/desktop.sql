-- ======================================================================
-- desktop.sql — AI Workspace P1:桌面设备配对(Device Authorization Grant)(2026-12-22)
--
-- 用途:
--   桌面端(qzt-desktop)通过浏览器授权配对登录:桌面发起配对事务 → 员工在
--   浏览器(已登录行简)确认授权 → 桌面轮询换取 JWT。三表:
--     desktop_auth_txn         配对事务(device_code/user_code/状态/过期)
--     desktop_device           设备档案(归属用户/平台/版本/撤销状态)
--     desktop_device_session   设备刷新会话(refresh hash 轮换/撤销)
--
--   命名区隔:sys_oauth_config 是「我们作为 client 接入第三方登录」的配置,
--   本套是「我们作为 provider 给桌面签发」——一律 desktop_* 前缀,互不相干。
--
-- 安全设计:
--   * user_code 8 位(XXXX-XXXX)人读;device_code 64 hex 机器轮询凭据;
--   * 事务 15 分钟过期;authorized 后换 token 一次性(consumed),防重放;
--   * refresh 轮换:每次刷新更新 hash,旧 refresh 立即失效;
--   * 设备撤销:session 置 revoked + Redis 写 ds 撤销键(JWTAuth 对
--     session_id 前缀 ds_ 的 token 额外查该键,access 立即失效)。
--
-- ID 分配:三表自增;sys_api 1040~1047(8 条);菜单 2441(挂系统管理 1 下,
--   仅超管 role_menu——deploy/agent 同款模式,casbin 不写策略)。
--
-- 执行方式:DBX MCP 直接执行(幂等);casbin 直插不生效需重启的提醒此处
--   不涉及(未写 casbin)。已同步 docs/sql/qztgo.sql 与服务器 demo_baseline 尾部。
-- ======================================================================

-- ── 1. 配对事务 ──
CREATE TABLE IF NOT EXISTS `desktop_auth_txn` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `device_code` VARCHAR(64) NOT NULL COMMENT '桌面轮询凭据(随机 hex)',
  `user_code` VARCHAR(16) NOT NULL COMMENT '浏览器确认码(XXXX-XXXX)',
  `device_name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '设备名(授权页展示)',
  `platform` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '平台 darwin/windows/linux',
  `client_version` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '客户端版本',
  `status` VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT 'pending/authorized/denied/consumed/expired',
  `user_id` BIGINT UNSIGNED NULL COMMENT '授权绑定的用户',
  `device_id` BIGINT UNSIGNED NULL COMMENT '授权生成的设备',
  `ip` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '发起端 IP',
  `expires_at` DATETIME(3) NOT NULL COMMENT '过期时间(15 分钟)',
  `authorized_at` DATETIME(3) NULL,
  `consumed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_desktop_txn_device_code` (`device_code`),
  UNIQUE KEY `uk_desktop_txn_user_code` (`user_code`),
  KEY `idx_desktop_txn_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='桌面设备配对事务(AI Workspace P1)';

-- ── 2. 设备档案 ──
CREATE TABLE IF NOT EXISTS `desktop_device` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '归属用户',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '设备名',
  `platform` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '平台',
  `client_version` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '客户端版本',
  `status` VARCHAR(16) NOT NULL DEFAULT 'active' COMMENT 'active/revoked',
  `last_seen_at` DATETIME(3) NULL COMMENT '最近刷新/使用时间',
  `revoked_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  KEY `idx_desktop_device_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='桌面设备档案(AI Workspace P1)';

-- ── 3. 设备刷新会话(一设备一 active 会话) ──
CREATE TABLE IF NOT EXISTS `desktop_device_session` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `device_id` BIGINT UNSIGNED NOT NULL COMMENT '所属设备',
  `refresh_token_hash` CHAR(64) NOT NULL COMMENT 'refresh token sha256 hex(轮换更新)',
  `status` VARCHAR(16) NOT NULL DEFAULT 'active' COMMENT 'active/revoked',
  `last_refresh_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_desktop_session_device` (`device_id`),
  KEY `idx_desktop_session_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='桌面设备刷新会话(AI Workspace P1)';

-- ── 4. sys_api 1040~1047(8 条;登记供 API 管理页/操作日志展示) ──
INSERT INTO `sys_api` (`id`, `path`, `method`, `group`, `description`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1040, '/desktop/auth/device/code', 'POST', '桌面设备', '发起设备配对(免登)', NOW(3), NOW(3), NULL),
(1041, '/desktop/auth/device/token', 'POST', '桌面设备', '轮询换取令牌(免登)', NOW(3), NOW(3), NULL),
(1042, '/desktop/auth/refresh', 'POST', '桌面设备', '桌面刷新令牌(免登)', NOW(3), NOW(3), NULL),
(1043, '/desktop/auth/device/txn/:userCode', 'GET', '桌面设备', '授权事务详情(登录)', NOW(3), NOW(3), NULL),
(1044, '/desktop/auth/device/txn/:userCode/authorize', 'POST', '桌面设备', '确认授权(登录)', NOW(3), NOW(3), NULL),
(1045, '/desktop/auth/device/txn/:userCode/deny', 'POST', '桌面设备', '拒绝授权(登录)', NOW(3), NOW(3), NULL),
(1046, '/desktop/devices', 'GET', '桌面设备', '设备列表(登录)', NOW(3), NOW(3), NULL),
(1047, '/desktop/devices/:id', 'DELETE', '桌面设备', '撤销设备(登录)', NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `group` = VALUES(`group`), `description` = VALUES(`description`);

-- ── 5. 菜单 2441「设备管理」挂系统管理(1)下,仅超管授权 ──
INSERT INTO `sys_menu` (`id`, `parent_id`, `name`, `path`, `component`, `icon`, `sort`, `type`, `permission`, `visible`, `status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(2441, 1, '设备管理', '/system/desktop-devices', 'desktop/device/index', 'laptop', 4, 1, NULL, 1, 1, NOW(3), NOW(3), NULL)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `component` = VALUES(`component`), `parent_id` = VALUES(`parent_id`), `sort` = VALUES(`sort`), `deleted_at` = NULL;

INSERT INTO `sys_role_menu` (`sys_role_id`, `sys_menu_id`) VALUES (1, 2441)
ON DUPLICATE KEY UPDATE `sys_menu_id` = `sys_menu_id`;
