# 零引用字典退役备份(2026-12-16)

全工作区代码复扫(admin/mobile/server/cms/mall/ios/android/docs,排除基线 SQL)零引用的 22 个字典。
执行方式为软删(`deleted_at`),恢复只需把 `deleted_at` 置回 NULL。

| id | code | name | items |
| --- | --- | --- | --- |
| 1 | customer_status | 客户状态 | 1=潜在客户 2=正式客户 3=流失客户 |
| 2 | common_status | 通用状态 | 1=启用 0=禁用 |
| 9 | PRODUCT_CATEGORY | 商品分类 | SOFTWARE=软件 HARDWARE=硬件 SERVICE=服务 OTHER=其他(已被 crm_product_category 树表取代) |
| 10 | PRODUCT_STATUS | 商品状态 | 1=上架 2=下架 |
| 13 | CUSTOMER_POOL_REASON | 公海原因 | GIVE_UP=主动放弃 NO_DEMAND=客户无需求 UNREACHABLE=联系不上 AUTO_RECYCLE=自动回收 |
| 14 | EMPLOYEE_STATUS | 员工状态 | 1=在职 2=试用 3=离职 |
| 15 | GENDER | 性别 | 0=未知 1=男 2=女 |
| 16 | POSITION_CHANGE_TYPE | 变更类型 | HIRE=入职 DEPT_MOVE=调部门 TRANSFER=调岗 RESIGN=离职 |
| 17 | PSI_COMMON_STATUS | PSI通用状态 | 1=启用 2=停用 |
| 18 | PURCHASE_ORDER_STATUS | 采购单状态 | 1=待入库 2=已入库 3=已关闭 |
| 19 | SALES_ORDER_STATUS | 销售单状态 | 1=待出库 2=已出库 3=已关闭 |
| 20 | RETURN_STATUS | 退货状态 | 1=待处理 2=已完成 |
| 21 | STOCK_MOVEMENT_TYPE | 库存流水类型 | PURCHASE_IN=采购入库 SALES_OUT=销售出库 PURCHASE_RETURN_OUT=采购退货出库 SALES_RETURN_IN=销售退货入库 STOCK_IN=其他入库 STOCK_OUT=其他出库 INIT=期初 |
| 22 | STOCK_IN_TYPE | 其他入库类型 | INIT=期初 PROFIT=盘盈 GIFT=赠品 OTHER=其他 |
| 23 | STOCK_OUT_TYPE | 其他出库类型 | LOSS=盘亏 SCRAP=报损 USE=领用 OTHER=其他 |
| 24 | LEAD_STATUS | 线索状态 | 1=新建 2=跟进中 3=已转化 4=无效 |
| 27 | LEAD_POOL_REASON | 线索公海原因 | GIVE_UP=主动放弃 UNREACHABLE=联系不上 NO_DEMAND=需求不匹配 AUTO_RECYCLE=自动回收 |
| 30 | LOG_TYPE | 日志类型 | DAILY=日报 WEEKLY=周报 MONTHLY=月报 |
| 31 | SCHEDULE_TYPE | 日程类型 | MEETING=会议 TASK=任务 REMINDER=提醒 OUT=外出 OTHER=其他 |
| 32 | SCHEDULE_REMIND | 日程提醒 | NONE=不提醒 MIN5=提前5分钟 MIN15=提前15分钟 HOUR1=提前1小时 DAY1=提前1天 |
| 33 | SCHEDULE_STATUS | 日程状态 | PENDING=待处理 DONE=已完成 CANCELED=已取消 |
| 34 | MEETING_ROOM_STATUS | 会议室状态 | ENABLED=可用 DISABLED=停用 MAINTENANCE=维护中 |

## 未清理项(需要先拍板)

- 按钮 2100-2103(请假审批/加班审批/报销打款/借款还清):permission 为空,但被 sys_role_menu(1~2 行/个)与 sys_menu_api(1 行/个)引用,直接删可能撤销审批接口授权。
- 9 张半成品表、69 条未绑菜单 API、76 张表单列 created_at 索引、docs/sql 历史脚本归档。
