-- =============================================================
-- menu_api_patch_20261215.sql 菜单「关联API」口径归一补关联(2026-12-15)
-- 用途:全量菜单审计发现页面专属接口未挂 sys_menu_api,历史上靠角色自定义API兜底;
--       导致新建角色只勾菜单时这些页面全 403。本批挂到对应页面菜单,勾菜单即授接口。
-- 范围说明:商城(菜单1000)与 IM(2381)已退役(占位页),其接口不补关联。
-- 执行:幂等(INSERT IGNORE),可重复执行;存量角色 casbin 策略不受影响(已授权的保留)。
-- 执行方式:DBX MCP 或手动 mysql 对 qztgo 库执行;已同步追加进 docs/sql/qztgo.sql 基线尾部。
-- =============================================================

-- 菜单 2242 库存盘点:7 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2242, 723),(2242, 724),(2242, 725),(2242, 726),(2242, 727),(2242, 728),(2242, 729);

-- 菜单 2247 库存调拨:6 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2247, 730),(2247, 731),(2247, 732),(2247, 733),(2247, 734),(2247, 735);

-- 菜单 2252 排班管理:3 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2252, 748),(2252, 749),(2252, 750);

-- 菜单 2256 薪酬设置(含班次/节假日/考勤组/社保/工资项):20 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2256, 736),(2256, 737),(2256, 738),(2256, 739),(2256, 740),(2256, 741),(2256, 742),(2256, 743),(2256, 744),(2256, 745),(2256, 746),(2256, 747),(2256, 751),(2256, 752),(2256, 753),(2256, 754),(2256, 755),(2256, 756),(2256, 757),(2256, 758);

-- 菜单 2416 企微客户+外呼:9 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2416, 941),(2416, 942),(2416, 943),(2416, 944),(2416, 945),(2416, 947),(2416, 946),(2416, 948),(2416, 949);

-- 菜单 2410 客户价值分析:3 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2410, 921),(2410, 922),(2410, 923);

-- 菜单 2419 稿件库(质检+多账号发布):2 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2419, 791),(2419, 1011);

-- 菜单 2420 监测看板(轮次详情):1 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (2420, 670);

-- 菜单 965 线索公海(评分重算):1 个接口
INSERT IGNORE INTO sys_menu_api (sys_menu_id, sys_api_id) VALUES (965, 920);
