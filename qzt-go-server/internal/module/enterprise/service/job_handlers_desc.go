package service

// job_handlers_desc.go 定时任务处理器中文名映射(管理端「处理器」下拉展示用)。
// 与 JobHandlerRegistry 的注册名一一对应;未配置描述的处理器回退显示注册名。
// 新增处理器时请同步在此登记中文名。

// JobHandlerDesc 处理器注册名 → 中文名。
var JobHandlerDesc = map[string]string{
	"approvalTimeoutRemind":    "审批超时提醒",
	"asset.depreciate.monthly": "资产折旧计提(月度)",
	"cms.scheduling.push":      "官网内容定时推送",
	"cms.seo.push":             "官网 SEO 每日推送",
	"contact.sync.dingtalk":    "钉钉通讯录同步",
	"contact.sync.feishu":      "飞书通讯录同步",
	"contractExpireRemind":     "合同到期提醒",
	"crm.followup.reminder":    "跟进逾期提醒",
	"crm.pool.auto_recycle":    "公海自动回收",
	"demoWeeklyReset":          "演示数据每周重置",
	"geo.monitor.run":          "GEO 监测(每周一轮)",
	"geo.source.run":           "GEO 信源每日产线",
	"hrm.wecom.clock_sync":     "企微打卡数据同步",
	"mall.order.auto_confirm":  "商城订单自动确认收货",
	"mall.order.close_expired": "商城订单超时自动关闭",
	"marketing.feiyu.pull":     "营销线索拉取(抖音/飞书)",
	"open.webhook.dispatch":    "Webhook 事件投递",
	"open.webhook.cleanup":     "Webhook 日志清理",
	"sys.joblog.cleanup":       "任务日志清理",
}

// JobHandlerLabel 取处理器中文名,未登记回退注册名。
func JobHandlerLabel(name string) string {
	if desc, ok := JobHandlerDesc[name]; ok && desc != "" {
		return desc
	}
	return name
}
