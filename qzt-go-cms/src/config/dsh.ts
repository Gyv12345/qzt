/**
 * DeepSeek Harness (DSH) 插件「行简 CRM 工作台」的官网展示内容。
 * 内容与 dsh-xingjian-crm/README.md 及插件文档保持一致(功能口径变化时同步更新)。
 */

/** 当前发布状态(npm 已发布 v0.2.0) */
export const DSH_STATUS = "已发布 · v0.2.0 · npm 可直接安装";

/** npm 包信息与安装命令(与发布文章/插件 README 保持一致) */
export const DSH_NPM_PACKAGE = "@shichenyang89/dsh-xingjian-crm";
export const DSH_NPM_VERSION = "0.2.0";
export const DSH_INSTALL_CMD = `dsh plugin --profile desktop add ${DSH_NPM_PACKAGE}@${DSH_NPM_VERSION}`;
export const DSH_NPM_URL = "https://www.npmjs.com/package/@shichenyang89/dsh-xingjian-crm";

/** 安装步骤(已发布后) */
export const DSH_INSTALL_STEPS: { step: string; desc: string }[] = [
  {
    step: "执行安装命令",
    desc: "在已安装 DeepSeek Harness 的机器上，终端执行上面的命令（面向 DSH 0.3.0-rc.4）。",
  },
  {
    step: "重启 DSH",
    desc: "装好后重启 DSH 或新建一个会话，侧边栏会出现「行简 CRM」入口。",
  },
  {
    step: "选预设并填设置",
    desc: "选「行简 CRM 工作台」预设；侧边栏「行简 CRM」→「设置」填行简服务地址（默认 https://devlovecode.com/prod-api）与 qzt_ API Key。",
  },
  {
    step: "直接开口",
    desc: "在对话框里问「我的客户一共有多少？」或「给我做一张客户经营看板」，Agent 自动调工具作答。",
  },
];

/** 首页 DSH 区块要点(短句) */
export const DSH_HOME_BULLETS = [
  "模型路由 xingjian：直接复用行简后台的模型配置",
  "行简 MCP 接入：客户 / 合同 / 回款 / 审批等工具直进 Agent",
  "7 面板工作台：工作流、快捷指令、定时任务、运行历史、技能与审计",
  "工作流一键运行：选模板在新会话执行，运行状态实时可查",
  "安全护栏内建：写操作先审批，L1/L2/L3 权限分级与审计留痕",
];

/** 核心能力 */
export const DSH_HIGHLIGHTS: { title: string; desc: string }[] = [
  {
    title: "不用再装一个客户端",
    desc: "在已有的 DeepSeek Harness 工作台里多一个「行简 CRM」入口：一句话查客户、跑流程，模型、MCP、审批、定时任务都在身边。",
  },
  {
    title: "模型直接用行简的配置",
    desc: "插件带一条 xingjian 模型路由，指向行简后端的 OpenAI 兼容代理 /open/v1/ai/chat/completions；在行简后台启用哪个模型，这里就用哪个，只需一个行简 API Key。",
  },
  {
    title: "CRM 数据就在手边",
    desc: "通过行简 MCP（Streamable HTTP）把客户、线索、商机、合同、回款、工单、审批等工具接进 Agent，同一套数据也显示在工作台面板里。",
  },
  {
    title: "工作流与技能开箱即用",
    desc: "CRM 预设内置工作流、子代理与定时任务技能；工作流模板覆盖客户跟进、逾期回款催办、审批跟催与经营周报，选好模板可一键在新会话运行并查看实时状态。",
  },
];

/** 工作台 7 个面板 */
export const DSH_PANELS: { name: string; desc: string }[] = [
  { name: "工作流", desc: "CRM 长任务模板；选好模板可一键在新会话运行并实时看状态，也支持自定义工作流与并行子代理执行。" },
  { name: "快捷指令", desc: "常用查询与操作一键发送到输入框，支持自定义快捷指令。" },
  { name: "定时任务", desc: "把复盘、催办、报表等任务交给定时调度，按计划自动触发。" },
  { name: "运行历史", desc: "查看每次工作流与任务的执行记录与结果，随时回溯。" },
  { name: "插件技能", desc: "直接查看、编辑 xingjian-crm-workflows 等 SKILL.md；修改存 DSH profile 覆盖层，不改插件包，升级不丢。" },
  { name: "能力与审计", desc: "查看 MCP 能力清单、风险等级与调用审计；参数变化时提示重新确认。" },
  { name: "设置", desc: "配置行简服务地址与 API Key，保存后模型路由与 MCP 连接自动重载。" },
];

/** 插件内置技能 */
export const DSH_SKILLS: { name: string; desc: string }[] = [
  {
    name: "xingjian-crm-workflows",
    desc: "CRM 长工作流执行协议：按阶段取数、按 schema 返回结构化结果、并行子代理执行；写操作先经用户确认。",
  },
  {
    name: "xingjian-crm-dashboard",
    desc: "用真实 CRM 数据生成单文件 HTML 经营看板与 16:9 幻灯片：只读不写、不编造数字，图表结论先行。",
  },
];

/** 安全护栏 */
export const DSH_SECURITY: { title: string; desc: string }[] = [
  { title: "写操作先审批", desc: "所有创建 / 修改 / 删除先确认，记录字段级 before / after 快照。" },
  { title: "L1 / L2 / L3 权限分级", desc: "按工具风险分级授权，高等级操作需要显式确认。" },
  { title: "schema 漂移写拦截", desc: "能力参数变化自动标记 stale，需人工重新审核后才能写入。" },
  { title: "本地审计与设备授权", desc: "调用全程留痕本地审计日志，OAuth2 设备授权保护凭据。" },
];

/** 使用方式(装好插件之后) */
export const DSH_STEPS: { step: string; desc: string }[] = [
  { step: "选预设", desc: "在 DSH 对话框选择「行简 CRM 工作台」预设，Agent 自动加载行简技能。" },
  { step: "直接问", desc: "问一句「我的客户一共多少、其中 A 级客户多少」，Agent 调用行简 MCP 返回真实答案。" },
  { step: "确认后执行", desc: "写操作生成确认卡片，确认后才执行并写入审计日志。" },
];

/** 截图素材(public/dsh/*.png, 由营销素材压缩而来) */
export const DSH_SHOTS = {
  workbench: {
    src: "/dsh/workbench.png",
    alt: "行简 CRM 工作台 DSH 插件界面：左侧行简 CRM 面板与 7 个功能面板",
    caption: "插件界面：DSH 侧边栏里的「行简 CRM」，7 个面板覆盖工作流、快捷指令、定时任务、运行历史、插件技能、能力与审计与设置。",
  },
  usage: {
    src: "/dsh/usage.png",
    alt: "在行简 CRM 工作台预设下用自然语言查询客户数据",
    caption: "使用插件：选「行简 CRM 工作台」预设，问一句「我的客户一共多少」，Agent 自动加载技能并调用行简 MCP 作答。",
  },
  skills: {
    src: "/dsh/skills.png",
    alt: "插件技能页：直接编辑行简 CRM 工作流的 SKILL.md",
    caption: "插件技能页：行简的 xingjian-crm-workflows 技能可直接查看、编辑，改完存在 DSH profile 覆盖层里。",
  },
  installed: {
    src: "/dsh/installed.png",
    alt: "行简 CRM 工作台在 DSH 插件页中作为已安装插件",
    caption: "行简 CRM 工作台在 DSH 的「插件」页里，就是一个普通的已安装插件。",
  },
};
