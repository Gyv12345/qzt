/*!
 * aibot 官网聊天挂件 v1(qzt 内置版)
 * 嵌入方式(客户官网后台贴一行):
 *   <script src="https://你的域名/prod-api/aibot/public/widget.js" data-key="SITEKEY" defer></script>
 * 安全:服务端响应一律 textContent 渲染,不执行任何 HTML;对话接口非流式(前端打字机动画)。
 */
(function () {
  "use strict";
  if (window.__aibotWidget) return; // 防重复注入
  window.__aibotWidget = true;

  var script = document.currentScript || (function () {
    var ss = document.getElementsByTagName("script");
    return ss[ss.length - 1];
  })();
  // BASE = 脚本 URL 去掉 widget.js 尾部(即 /prod-api/aibot/public)
  var BASE = (script && script.src || "").replace(/\/widget\.js.*$/, "");
  var SITE_KEY = (script && script.getAttribute("data-key")) || "";
  // 访客标识:localStorage 持久化(服务器靠它串起同一个人的对话上下文;
  // 清浏览器数据=以新访客身份重新开始,旧记录仍在服务器)
  var VID = "";
  try { VID = localStorage.getItem("aibot_vid") || ""; } catch (e) {}
  if (!/^[0-9a-f]{32}$/.test(VID)) {
    VID = (function () {
      var h = "";
      for (var i = 0; i < 32; i++) h += "0123456789abcdef"[Math.floor(Math.random() * 16)];
      return h;
    })();
    try { localStorage.setItem("aibot_vid", VID); } catch (e) {}
  }

  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box;font-family:system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif}",
    ".fab{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:50%;background:#2563eb;color:#fff;border:0;cursor:pointer;box-shadow:0 4px 16px rgba(37,99,235,.4);font-size:24px;z-index:2147483000;transition:transform .15s}",
    ".fab:hover{transform:scale(1.08)}",
    "@media (prefers-reduced-motion: reduce){.fab,.m,.panel{transition:none!important;animation:none!important}}",
    ".panel{position:fixed;right:20px;bottom:88px;width:360px;max-width:calc(100vw - 24px);height:480px;max-height:calc(100vh - 120px);background:#fff;border-radius:14px;box-shadow:0 8px 40px rgba(0,0,0,.18);display:none;flex-direction:column;overflow:hidden;z-index:2147483001}",
    ".panel.open{display:flex}",
    ".head{background:#2563eb;color:#fff;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;flex:none}",
    ".head b{font-size:15px}",
    ".head span{font-size:12px;opacity:.85;display:block}",
    ".close{background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer;padding:0 2px}",
    ".msgs{flex:1;overflow-y:auto;padding:12px;background:#f5f6f7;display:flex;flex-direction:column;gap:6px}",
    ".m{max-width:82%;padding:8px 12px;border-radius:12px;font-size:14px;line-height:1.55;white-space:pre-wrap;word-break:break-word}",
    ".m.bot{background:#fff;border:1px solid #e5e7eb;align-self:flex-start;border-top-left-radius:4px}",
    ".m.me{background:#2563eb;color:#fff;align-self:flex-end;border-top-right-radius:4px}",
    ".m.typing::after{content:'…';animation:blink 1s infinite}",
    // markdown 渲染态:结构标签布局(白空格关闭,换行交给 <p>/<li>)
    ".m.bot.md{white-space:normal}",
    ".m.bot.md h5{margin:6px 0 3px;font-size:13px}",
    ".m.bot.md p{margin:0 0 4px}",
    ".m.bot.md p:last-child{margin-bottom:0}",
    ".m.bot.md ul,.m.bot.md ol{margin:0 0 4px;padding-left:18px}",
    ".m.bot.md li{margin:0 0 2px}",
    ".m.bot.md code{background:#eef1f4;padding:0 4px;border-radius:4px;font-size:12px}",
    ".m.bot.md a{color:#2563eb}",
    "@keyframes blink{50%{opacity:.3}}",
    ".quick{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px;flex:none}",
    ".quick button{font-size:12px;padding:4px 10px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#374151;cursor:pointer}",
    ".quick button:hover{border-color:#2563eb;color:#2563eb}",
    ".inputbar{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #e5e7eb;background:#fff;flex:none}",
    ".inputbar textarea{flex:1;resize:none;border:1px solid #d1d5db;border-radius:10px;padding:8px 10px;font-size:14px;max-height:90px;outline:none}",
    ".inputbar textarea:focus{border-color:#2563eb}",
    ".inputbar button{border:0;border-radius:10px;background:#2563eb;color:#fff;padding:0 16px;font-size:14px;cursor:pointer;flex:none}",
    ".inputbar button:disabled{background:#93c5fd;cursor:default}",
    ".foot{font-size:11px;color:#9ca3af;text-align:center;padding:0 0 6px;background:#fff;flex:none}",
    ".leadform{display:flex;flex-direction:column;gap:6px}",
    ".leadform input{border:1px solid #d1d5db;border-radius:8px;padding:7px 10px;font-size:13px;outline:none}",
    ".leadform input:focus{border-color:#2563eb}",
    ".leadform button{border:0;border-radius:8px;background:#2563eb;color:#fff;padding:7px 0;font-size:13px;cursor:pointer}",
    ".leadform button:disabled{background:#93c5fd;cursor:default}",
    ".leadform .lf-err{font-size:12px;color:#dc2626;display:none}"
  ].join("\n");

  var QUICK = ["你们是做什么的？", "怎么收费？", "怎么联系你们？", "有没有成功案例"];

  var host = document.createElement("div");
  host.id = "aibot-widget-host";
  var shadow = host.attachShadow({ mode: "open" });
  var style = document.createElement("style");
  style.textContent = CSS;
  shadow.appendChild(style);

  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:26px;height:26px;display:block;margin:0 auto"><path d="M8 10.5h8M8 14h5"/><path d="M20.5 12a8.5 8.5 0 1 0-16.2 3.6L3 21l5.4-1.3A8.5 8.5 0 0 0 20.5 12z"/></svg>';
  var ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:18px;height:18px;display:block;margin:0 auto"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var fab = document.createElement("button");
  fab.className = "fab";
  fab.setAttribute("aria-label", "在线咨询");
  fab.innerHTML = ICON_CHAT;

  var panel = document.createElement("div");
  panel.className = "panel";
  panel.innerHTML =
    '<div class="head"><div><b>在线咨询</b><span>有问必答</span></div><button class="close" aria-label="收起">×</button></div>' +
    '<div class="msgs"></div>' +
    '<div class="quick"></div>' +
    '<div class="inputbar"><textarea rows="1" placeholder="输入问题…"></textarea><button>发送</button></div>' +
    '<div class="foot">由 AI 自动回答</div>';
  shadow.appendChild(panel);
  shadow.appendChild(fab);
  document.body.appendChild(host);

  var msgs = panel.querySelector(".msgs");
  var input = panel.querySelector("textarea");
  var sendBtn = panel.querySelector(".inputbar button");
  var quickBox = panel.querySelector(".quick");
  var closeBtn = panel.querySelector(".close");
  closeBtn.innerHTML = ICON_CLOSE;
  closeBtn.setAttribute("aria-label", "收起");

  function addMsg(role, text) {
    var el = document.createElement("div");
    el.className = "m " + (role === "me" ? "me" : "bot");
    el.textContent = text || ""; // 先纯文本(打字机逐字期);AI 回复在 typeOut 结束后切换 md 渲染
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  // ── 极简安全 Markdown 渲染:先整体 HTML 转义,再只生成受控标签 ──
  // 支持标题(#~######)/无序与有序列表(含中文顿号序号)/**加粗**/`行内代码`/http(s) 链接;
  // 链接仅放行 http(s) 协议,其余一律不生成 <a>,杜绝 javascript: 注入。
  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function mdInline(s) {
    return s
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer nofollow">$1</a>');
  }
  function mdToSafeHtml(text) {
    var lines = escapeHtml(text).split(/\r?\n/);
    var out = [];
    var list = null; // null | "ul" | "ol"
    function closeList() {
      if (list) { out.push("</" + list + ">"); list = null; }
    }
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var hm = l.match(/^#{1,6}\s+(.*)$/);
      if (hm) { closeList(); out.push("<h5>" + mdInline(hm[1]) + "</h5>"); continue; }
      var ul = l.match(/^\s*[-*]\s+(.*)$/);
      if (ul) {
        if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; }
        out.push("<li>" + mdInline(ul[1]) + "</li>");
        continue;
      }
      var ol = l.match(/^\s*\d+[.、]\s+(.*)$/);
      if (ol) {
        if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; }
        out.push("<li>" + mdInline(ol[1]) + "</li>");
        continue;
      }
      closeList();
      if (l.trim() === "") continue;
      out.push("<p>" + mdInline(l) + "</p>");
    }
    closeList();
    return out.join("");
  }

  QUICK.forEach(function (q) {
    var b = document.createElement("button");
    b.textContent = q;
    b.addEventListener("click", function () { ask(q); });
    quickBox.appendChild(b);
  });

  function toggle() {
    var open = panel.classList.toggle("open");
    fab.innerHTML = open ? ICON_CLOSE : ICON_CHAT;
    if (open) {
      if (!msgs.children.length) {
        addMsg("bot", "您好!很高兴见到您~ 您想了解什么?可以直接输入问题,或点下面的快捷提问。");
      }
      input.focus();
    }
  }
  fab.addEventListener("click", toggle);
  closeBtn.addEventListener("click", toggle);

  input.addEventListener("input", function () {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 90) + "px";
  });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask();
    }
  });
  sendBtn.addEventListener("click", function () { ask(); });

  var busy = false;

  function ask(text) {
    var q = (text || input.value).trim();
    if (!q || busy) return;
    input.value = "";
    input.style.height = "auto";
    addMsg("me", q);
    busy = true;
    sendBtn.disabled = true;
    var typing = addMsg("bot", "");
    typing.classList.add("typing");

    var xhr = new XMLHttpRequest();
    xhr.open("POST", BASE + "/chat", true);
    xhr.setRequestHeader("Content-Type", "application/json");
    if (SITE_KEY) xhr.setRequestHeader("X-Site-Key", SITE_KEY);
    xhr.timeout = 70000;
    xhr.onload = function () {
      typing.classList.remove("typing");
      var reply = "";
      if (xhr.status === 200) {
        try {
          var data = JSON.parse(xhr.responseText).data || {};
          reply = data.reply || "";
          if (data.vid && /^[0-9a-f]{32}$/.test(data.vid)) {
            VID = data.vid;
            try { localStorage.setItem("aibot_vid", VID); } catch (e) {}
          }
        } catch (e) {}
      } else if (xhr.status === 429) {
        reply = "您的问题有点多,休息几秒再问我吧~";
      } else if (xhr.status !== 204) {
        reply = "网络好像开小差了,请稍后再试~";
      }
      if (reply) typeOut(typing, reply);
      else typing.textContent = "网络好像开小差了,请稍后再试~";
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    };
    xhr.onerror = function () {
      typing.classList.remove("typing");
      typing.textContent = "网络好像开小差了,请稍后再试~";
      busy = false;
      sendBtn.disabled = false;
    };
    xhr.send(JSON.stringify({ message: q, vid: VID }));
  }

  // typeOut 打字机动画:整段回复逐字显示(服务端非流式,观感对齐);
  // 打完切换 markdown 渲染(先全量转义再生成受控结构标签,见 mdToSafeHtml)。
  function typeOut(el, text) {
    var chars = Array.from(text);
    var i = 0;
    var timer = setInterval(function () {
      var step = Math.max(1, Math.ceil(chars.length / 60)); // 约 60 帧显示完
      el.textContent += chars.slice(i, i + step).join("");
      i += step;
      msgs.scrollTop = msgs.scrollHeight;
      if (i >= chars.length) {
        clearInterval(timer);
        el.classList.add("md");
        el.innerHTML = mdToSafeHtml(text);
      }
    }, 24);
  }

  // ── 自动弹开与留资(后台「渠道与话术」页可配;aibot_config 经 widget-config 下发) ──
  var AUTO_CFG = { enabled: true, seconds: 30, greet: "" };
  var LS_AUTO = "aibot_autoopen_at"; // 上次自动弹开时间戳(7 天内不重复弹)
  var LS_LEADED = "aibot_leaded_at"; // 上次留资时间戳(留过 7 天内不再弹)

  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function withinDays(ts, days) {
    var n = parseInt(ts, 10);
    return n > 0 && Date.now() - n < days * 86400000;
  }

  function openPanel() {
    if (!panel.classList.contains("open")) {
      panel.classList.add("open");
      fab.innerHTML = ICON_CLOSE;
    }
    if (!msgs.children.length) {
      addMsg("bot", "您好!很高兴见到您~ 您想了解什么?可以直接输入问题,或点下面的快捷提问。");
    }
    input.focus();
  }

  // 留资表单块(静态骨架 innerHTML,动态值一律 textContent,不信任任何 HTML)
  function addLeadForm() {
    var wrap = document.createElement("div");
    wrap.className = "m bot leadform";
    wrap.innerHTML =
      '<input class="lf-name" maxlength="20" placeholder="怎么称呼您(选填)"></input>' +
      '<input class="lf-phone" maxlength="11" inputmode="numeric" placeholder="手机号(必填)"></input>' +
      '<button class="lf-submit">提交,让顾问联系我</button>' +
      '<span class="lf-err"></span>';
    var nameEl = wrap.querySelector(".lf-name");
    var phoneEl = wrap.querySelector(".lf-phone");
    var btnEl = wrap.querySelector(".lf-submit");
    var errEl = wrap.querySelector(".lf-err");
    btnEl.addEventListener("click", function () {
      var phone = phoneEl.value.replace(/\D/g, "");
      errEl.style.display = "none";
      if (!/^1\d{10}$/.test(phone)) {
        errEl.textContent = "请输入 11 位手机号";
        errEl.style.display = "block";
        return;
      }
      btnEl.disabled = true;
      btnEl.textContent = "提交中…";
      // CONTACT_URL = BASE(/prod-api/aibot/public) 换算到 /prod-api/crm/public/contact
      var contactURL = BASE.replace(/\/aibot\/public$/, "") + "/crm/public/contact";
      var xhr = new XMLHttpRequest();
      xhr.open("POST", contactURL, true);
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.timeout = 20000;
      xhr.onload = function () {
        if (xhr.status === 200) {
          lsSet(LS_LEADED, String(Date.now()));
          wrap.innerHTML = "";
          var okEl = document.createElement("div");
          okEl.textContent = "✅ 已收到,顾问会尽快联系您。您也可以继续问我别的~";
          wrap.appendChild(okEl);
        } else {
          btnEl.disabled = false;
          btnEl.textContent = "提交,让顾问联系我";
          errEl.textContent = "提交失败,请稍后再试,或直接在官网底部留言~";
          errEl.style.display = "block";
        }
      };
      xhr.onerror = function () {
        btnEl.disabled = false;
        btnEl.textContent = "提交,让顾问联系我";
        errEl.textContent = "网络开小差了,请稍后再试~";
        errEl.style.display = "block";
      };
      xhr.send(JSON.stringify({
        name: nameEl.value.trim() || "官网访客",
        phone: phone,
        message: "(来自官网 AI 助手留资卡)",
        source: "官网AI助手"
      }));
    });
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
  }

  // 自动弹开:配置开关+秒数,7 天窗口内每人只弹一次;留过资不再弹
  try {
    var cfgXhr = new XMLHttpRequest();
    cfgXhr.open("GET", BASE + "/widget-config", true);
    cfgXhr.timeout = 5000;
    cfgXhr.onload = function () {
      try {
        var d = JSON.parse(cfgXhr.responseText).data || {};
        if (d.autoopen_enabled === false) return;
        AUTO_CFG.seconds = parseInt(d.autoopen_seconds, 10) || 30;
        AUTO_CFG.greet = d.greet_site || "";
      } catch (e) {}
      setTimeout(autoOpen, Math.max(3, AUTO_CFG.seconds) * 1000);
    };
    cfgXhr.onerror = function () { setTimeout(autoOpen, 30000); };
    cfgXhr.send();
  } catch (e) {}

  function autoOpen() {
    if (panel.classList.contains("open")) return;
    if (withinDays(lsGet(LS_LEADED), 7)) return; // 留过资不弹
    if (withinDays(lsGet(LS_AUTO), 7)) return;   // 7 天内弹过不弹
    lsSet(LS_AUTO, String(Date.now()));
    openPanel();
    var greet = AUTO_CFG.greet || "您已经浏览了一小会儿啦 😊 方便留个电话吗?我好安排顾问跟您对接~";
    typeOut(addMsg("bot", ""), greet);
    setTimeout(function () {
      if (!withinDays(lsGet(LS_LEADED), 7)) addLeadForm();
    }, Math.max(600, greet.length * 24));
  }
})();
