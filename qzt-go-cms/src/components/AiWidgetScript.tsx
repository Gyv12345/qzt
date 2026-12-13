"use client";

import { useEffect } from "react";

/**
 * 官网 AI 球挂件注入(服务端 go:embed 挂件脚本,/prod-api/aibot/public/widget.js)。
 * 同源加载(官网主域 /prod-api 反代后端),脚本自建 shadow DOM 悬浮球,
 * 行为(延迟弹球/留资话术)由后台「AI助手设置-话术与开关」页配置、挂件运行时拉取。
 *
 * React 的 dangerouslySetInnerHTML 里的 <script> 不会执行,必须手动重建 script 节点
 * (参照 Analytics.tsx 先例);defer 保证不阻塞首屏。
 */
export function AiWidgetScript() {
  useEffect(() => {
    if (document.getElementById("aibot-widget-script")) return;
    const s = document.createElement("script");
    s.id = "aibot-widget-script";
    s.src = "/prod-api/aibot/public/widget.js";
    s.defer = true;
    document.body.appendChild(s);
  }, []);

  return null;
}
