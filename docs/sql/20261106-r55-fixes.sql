-- ============================================================
-- R55 回归修复记录（2026-11-06，点点测试员按建议修复）
-- 用途：R55 全流程回归（docs/qa/2026-11-06-第五十五轮-回归测试用例.md）发现项的
--       数据层修复存档；本文件为幂等记录，生产已通过 MCP 应用层/DBX 执行。
-- 执行方式：已执行（存档）；如在全新环境重放，按序执行即可。
-- ============================================================

-- ------------------------------------------------------------
-- 修复 2：仓库双默认清理（R55 观察⑦）
-- 背景：psi_warehouse 存在双 is_default=1（行 1「默认仓库」与行 4「九寨沟酒店双人床」），
--       mall 桥接 GetOne 取最低 id 的默认行（=仓 1），双默认属历史配置脏数据。
-- 修复：仓 4 取消默认标记，恢复「唯一默认仓库=仓 1」。
-- ------------------------------------------------------------
UPDATE psi_warehouse SET is_default = 0 WHERE id = 4 AND code = '1100九寨沟酒店双人床' AND is_default = 1;

-- ------------------------------------------------------------
-- 修复 3：purchaser（采购专员，sys_role id=7）补齐 P15 盘点/调拨端点授权（R55 观察⑨）
-- 背景：P15 新端点上线时仅授权了 sales_director 与 super_admin（casbin 各 13 条），
--       purchaser 缺失 → zhouba 访问 403。
-- 修复：经 PUT /system/roles/7/apis（应用层，触发 casbin LoadPolicy）补 13 条规则，
--       与 sales_director 同款。以下 INSERT 为等价幂等存档。
-- ------------------------------------------------------------
INSERT INTO casbin_rule (ptype, v0, v1, v2)
SELECT 'p', 'purchaser', t.path, t.method FROM (
  SELECT '/psi/stocktake-orders' path, 'GET' method UNION ALL
  SELECT '/psi/stocktake-orders', 'POST' UNION ALL
  SELECT '/psi/stocktake-orders/:id', 'GET' UNION ALL
  SELECT '/psi/stocktake-orders/:id', 'PUT' UNION ALL
  SELECT '/psi/stocktake-orders/:id', 'DELETE' UNION ALL
  SELECT '/psi/stocktake-orders/:id/confirm', 'POST' UNION ALL
  SELECT '/psi/stocktake-orders/:id/cancel', 'PUT' UNION ALL
  SELECT '/psi/stock-transfer-orders', 'GET' UNION ALL
  SELECT '/psi/stock-transfer-orders', 'POST' UNION ALL
  SELECT '/psi/stock-transfer-orders/:id', 'GET' UNION ALL
  SELECT '/psi/stock-transfer-orders/:id', 'DELETE' UNION ALL
  SELECT '/psi/stock-transfer-orders/:id/execute', 'POST' UNION ALL
  SELECT '/psi/stock-transfer-orders/:id/cancel', 'PUT'
) t
WHERE NOT EXISTS (
  SELECT 1 FROM casbin_rule c
  WHERE c.ptype='p' AND c.v0='purchaser' AND c.v1=t.path AND c.v2=t.method
);

-- ------------------------------------------------------------
-- 修复 1（无 SQL，环境处置）：本地 go run ./cmd/server 实例经 .env 指向生产 RDS qztgo 库，
-- 11-04 22:00 起致全部定时任务双发（跟进提醒 10 条/日）。已于 2026-11-06 08:46 停止本机进程，
-- 09:00 批次验证单发。此条仅作记录，无 DDL/DML。
-- ------------------------------------------------------------
