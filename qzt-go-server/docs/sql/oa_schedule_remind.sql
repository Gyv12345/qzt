-- oa_schedule_remind.sql OA 日程提醒落地(此前 RemindType 只存不推的半成品补齐):
-- oa_schedule 加 reminded_at 防重复列 + sys_job 37 后新增 oa.schedule.remind 每分钟任务。
-- 幂等:可重复执行(守卫加列 + WHERE NOT EXISTS)。
-- 执行方式:DBX MCP 连接「我的阿里云数据库」,database=qztgo,或手动 mysql qztgo < oa_schedule_remind.sql。
-- ID 区间:sys_job 38(当前最大 37)。

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'oa_schedule' AND COLUMN_NAME = 'reminded_at');
SET @ddl := IF(@col = 0, 'ALTER TABLE oa_schedule ADD COLUMN reminded_at BIGINT NOT NULL DEFAULT 0 COMMENT ''已提醒时间(unix秒)'' AFTER remind_type', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT INTO `sys_job` (`job_name`, `job_group`, `cron_expression`, `bean_class`, `status`, `remark`, `created_at`, `updated_at`)
SELECT '日程提醒', 'OA', '0 * * * * *', 'oa.schedule.remind', 1, '每分钟扫描已设提醒且未提醒的日程,到提醒时刻 notify 双发(站内信+企微);RemindedAt 防重复', NOW(3), NOW(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `sys_job` WHERE `bean_class` = 'oa.schedule.remind');
