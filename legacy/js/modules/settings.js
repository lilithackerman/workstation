/* ============================================================
 * 设置 · 布局 / 外观 / 权限 / 数据源 / 审计 / 数据管理
 * ============================================================ */
(function () {
  "use strict";
  var WS = window.WS;
  var ui = WS.ui;
  var store = WS.store;

  var TABS = [
    { id: "general", label: "概览", icon: "sliders" },
    { id: "layout", label: "布局", icon: "columns" },
    { id: "appearance", label: "外观", icon: "palette" },
    { id: "ai", label: "AI 接入", icon: "sparkles" },
    { id: "datasource", label: "数据源", icon: "database" },
    { id: "audit", label: "审计日志", icon: "history" },
    { id: "data", label: "数据管理", icon: "archive" }
  ];
  var WIDGETS = [
    { id: "kpi", name: "核心指标", desc: "进行中企划、逾期任务、待评审与本周完成" },
    { id: "plans", name: "企划进度面板", desc: "多个企划案的进度、健康度与下一节点" },
    { id: "daily", name: "每日任务", desc: "今天的清单与习惯打卡，直接在首屏勾选" },
    { id: "tasks", name: "待办队列", desc: "按紧急度与截止时间排序的待办" },
    { id: "calendar", name: "近期日程", desc: "本周会议、截止节点与排期" },
    { id: "activity", name: "最近动态", desc: "提交、上传、评审与系统事件" },
    { id: "quick", name: "快捷入口", desc: "高频操作、收藏与最近访问" }
  ];
  /* 头像：有图片用图片，否则用文字头像（配色可自定义） */
  function meAvatar(s) {
    var tone = s.user.avatarTone || "a1";
    if (s.user.avatar) {
      return '<span class="avatar lg has-img ' + tone + '"><img src="' + esc(s.user.avatar) + '" alt="" /></span>';
    }
    return '<span class="avatar lg ' + tone + '">' + esc(s.user.initials || String(s.user.name || "IA").slice(0, 2)) + "</span>";
  }
  var SOURCES = [
    { id: "gitlab", name: "GitLab", desc: "仓库、分支、Merge Request", icon: "git-branch" },    { id: "jenkins", name: "Jenkins", desc: "CI 流水线与构建日志", icon: "play" },
    { id: "figma", name: "Figma", desc: "设计稿与版本对比", icon: "palette" },
    { id: "oss", name: "对象存储", desc: "素材归档与 CDN 回源", icon: "database" },
    { id: "imagebed", name: "图床", desc: "图片上传与外链生成", icon: "image" },
    { id: "calendar", name: "团队日历", desc: "会议、截止与排期同步", icon: "calendar" }
  ];
  var TYPE_LABEL = { create: "新建", update: "更新", delete: "删除", settings: "设置", system: "系统" };
  var AUDIT_FILTERS = [{ id: "all", label: "全部" }, { id: "create", label: "新建" }, { id: "update", label: "更新" }, { id: "delete", label: "删除" }, { id: "settings", label: "设置" }];

  function esc(v) { return ui.esc(v); }
  /* 开关组件：与 components.css 的 .switch 结构保持一致 */
  function sw(attrs, checked) {
    return '<span class="switch"><input type="checkbox" ' + attrs + (checked ? " checked" : "") +
      ' aria-label="切换"><span class="track"></span><span class="thumb"></span></span>';
  }
  function save(reason, msg) {
    store.save();
    if (msg) ui.toast(msg, "ok");
    void reason;
  }

  /* ------------------------------ 概览 ------------------------------ */
  function generalHtml(s) {
    return '<div class="settings-grid">' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("user") + " 账户与身份</h3></div><div class=\"card-body\">" +
      '<div class="profile-row">' + meAvatar(s) +
      '<div class="profile-main"><strong>' + esc(s.user.name) + '</strong><span class="muted">' + esc(s.user.title) + " · 单人工作空间</span>" +
      '<span class="faint">' + esc(s.workspace.name) + " / " + esc(s.workspace.env) + " 环境</span></div>" +
      '<div class="spacer"></div>' +
      '<button type="button" class="btn sm ghost" data-profile-edit>' + ui.icon("edit") + " 编辑资料</button>" +
      '</div>' +
      '</div>' +
      '<div class="kv-list">' +
      '<div class="kv"><span>工作空间</span><b>' + esc(s.workspace.name) + "</b></div>" +
      '<div class="kv"><span>套餐</span><b>' + esc(s.workspace.plan) + "</b></div>" +
      '<div class="kv"><span>工作模式</span><b>单人 · 本地存储</b></div>' +
      '<div class="kv"><span>数据版本</span><b class="tabular">v' + store.VERSION + "</b></div>" +
      "</div></div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("globe") + " 环境与工作空间</h3></div><div class=\"card-body\">" +
      '<label class="field"><span class="label">当前工作空间</span><select class="select" data-ws>' + s.workspaces.map(function (w) {
        return '<option value="' + w.id + '"' + (w.id === s.workspace.id ? " selected" : "") + ">" + esc(w.name) + "</option>";
      }).join("") + "</select></label>" +
      '<p class="muted" style="font-size:11.5px;line-height:1.6">每个空间的数据独立存储、互不影响；新建、重命名或删除空间，请点侧栏顶部的工作空间名打开菜单操作。</p>' +
      '<label class="field"><span class="label">部署环境</span><select class="select" data-env>' +
      [["prod", "生产环境"], ["test", "测试环境"], ["dev", "开发环境"]].map(function (e) {
        return '<option value="' + e[0] + '"' + (s.workspace.env === e[0] ? " selected" : "") + ">" + e[1] + "</option>";
      }).join("") + "</select></label>" +
      '<div class="callout warn">' + ui.icon("alert-triangle") + "<div>切换环境会改变顶部标签与告警规则，演示数据在本机保存，不会影响真实服务。</div></div>" +
      "</div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("archive") + " 本机数据</h3></div><div class=\"card-body\">" +
      '<div class="callout ok">' + ui.icon("shield") + "<div>所有数据只保存在这台设备的浏览器里（localStorage）：没有云端账号、没有协作者，也没有权限分级。</div></div>" +
      '<div class="kv-list" style="margin-top:12px">' +
      '<div class="kv"><span>存储键</span><b class="tabular">pixel-workstation.state.v1</b></div>' +
      '<div class="kv"><span>自动保存</span><b>已开启 · 改动即时写入</b></div>' +
      '</div><button type="button" class="btn sm ghost" data-jump="data" style="margin-top:12px">' + ui.icon("download") + "备份 / 导入数据</button></div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("zap") + " 快速跳转</h3></div><div class=\"card-body\">" +
      '<div class="quick-grid">' +
      '<button type="button" class="quick-item tone-accent" data-jump="layout"><span class="quick-ic">' + ui.icon("columns") + "</span><span>调整首屏布局</span></button>" +
      '<button type="button" class="quick-item tone-ok" data-jump="datasource"><span class="quick-ic">' + ui.icon("database") + "</span><span>配置数据源</span></button>" +
      '<button type="button" class="quick-item tone-warn" data-jump="audit"><span class="quick-ic">' + ui.icon("history") + "</span><span>查看审计日志</span></button>" +
      '<button type="button" class="quick-item tone-violet" data-jump="data"><span class="quick-ic">' + ui.icon("archive") + "</span><span>导入导出数据</span></button>" +
      "</div></div></section></div>";
  }

  /* ------------------------------ 布局 ------------------------------ */
  function layoutHtml(s) {
    return '<div class="settings-panel">' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("columns") + " 首屏模块</h3><div class=\"spacer\"></div><span class=\"faint\">勾选显示 · 箭头排序</span></div><div class=\"card-body\">" +
      '<p class="muted" style="font-size:12px;margin-bottom:12px">模块顺序即首屏视觉优先级；隐藏模块后仍可通过侧边导航访问对应页面。</p>' +
      '<div class="widget-config">' + s.settings.dashboardWidgets.map(function (key, i) {
        var w = WIDGETS.filter(function (x) { return x.id === key; })[0] || { name: key, desc: "" };
        var hidden = s.settings.hiddenWidgets.indexOf(key) >= 0;
        return '<div class="wc-item' + (hidden ? " off" : "") + '">' +
          '<label class="wc-check"><input type="checkbox" data-wc-toggle="' + key + '"' + (hidden ? "" : " checked") + "><span class=\"wc-name\">" + esc(w.name) + "</span></label>" +
          '<span class="wc-desc">' + esc(w.desc) + "</span>" +
          '<span class="wc-move"><button type="button" class="icon-btn" data-wc-up="' + i + '" aria-label="上移"' + (i === 0 ? " disabled" : "") + ">" + ui.icon("arrow-up-right") + "</button>" +
          '<button type="button" class="icon-btn" data-wc-down="' + i + '" aria-label="下移"' + (i === s.settings.dashboardWidgets.length - 1 ? " disabled" : "") + ">" + ui.icon("arrow-right") + "</button></span></div>";
      }).join("") + "</div>" +
      '<div class="row" style="margin-top:14px;gap:8px"><button type="button" class="btn sm ghost" data-layout-reset>' + ui.icon("refresh") + "恢复默认布局</button>" +
      '<button type="button" class="btn sm ghost" data-jump="appearance">调整密度 / 尺寸</button></div></div></section>' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("target") + " 首屏优先级建议</h3></div><div class=\"card-body\">" +
      '<div class="callout info">' + ui.icon("info") + "<div>建议保持「核心指标 → 企划进度 → 待办队列」为前三块：先看状态、再看风险、最后直接处理。</div></div>" +
      '<div class="kv-list"><div class="kv"><span>当前模块数</span><b>' + s.settings.dashboardWidgets.filter(function (k) { return s.settings.hiddenWidgets.indexOf(k) < 0; }).length + " / " + s.settings.dashboardWidgets.length + "</b></div>" +
      '<div class="kv"><span>布局保存方式</span><b>本机 localStorage 自动保存</b></div></div></div></section></div>';
  }

  /* ------------------------------ 外观 ------------------------------ */
  function appearanceHtml(s) {
    return '<div class="settings-grid">' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("palette") + " 主题</h3></div><div class=\"card-body\">" +
      '<div class="theme-options">' +
      '<button type="button" class="theme-opt' + (s.settings.theme !== "light" ? " active" : "") + '" data-theme-opt="dark"><span class="theme-swatch dark"></span><b>深色</b><span class="faint">默认，适合长时间工作</span></button>' +
      '<button type="button" class="theme-opt' + (s.settings.theme === "light" ? " active" : "") + '" data-theme-opt="light"><span class="theme-swatch light"></span><b>浅色</b><span class="faint">高对比，适合明亮环境</span></button>' +
      "</div></div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("layers") + " 密度与尺寸</h3></div><div class=\"card-body\">" +
      '<label class="toggle-row"><span><b>紧凑模式</b><span class="faint">缩小间距，单屏显示更多内容</span></span>' + sw("data-density", s.settings.density === "compact") + "</label>" +
      '<label class="toggle-row"><span><b>紧凑侧栏</b><span class="faint">仅保留图标，悬停显示名称</span></span>' + sw("data-compact-sidebar", s.settings.compactSidebar) + "</label>" +
      '<label class="toggle-row"><span><b>指标趋势线</b><span class="faint">在 KPI 卡片上展示迷你折线</span></span>' + sw("data-sparks", s.settings.showSparks) + "</label>" +
      "</div></section></div>";
  }

  /* ------------------------------ AI 接入 ------------------------------ */
  function aiHtml(s) {
    var c = (s.settings.ai || {});
    var configured = !!(c.enabled && c.apiKey && c.baseUrl && c.model);
    return '<div class="settings-grid">' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("sparkles") + " 模型接入</h3><div class=\"spacer\"></div>" +
      (configured ? '<span class="badge ok dot">已启用</span>' : '<span class="badge dot">未启用</span>') +
      "</div><div class=\"card-body\">" +
      '<label class="toggle-row"><span><b>启用 AI 助手</b><span class="faint">在顶栏与侧边栏打开「AI 助手」，可用自然语言管理任务与企划</span></span>' + sw("data-ai-toggle=\"enabled\"", c.enabled) + "</label>" +
      '<label class="field" style="margin-top:12px"><span class="label">接口地址（OpenAI 兼容）</span>' +
      '<input class="input" type="text" data-ai-field="baseUrl" value="' + esc(c.baseUrl || "") + '" placeholder="https://api.openai.com/v1" spellcheck="false"></label>' +
      '<label class="field"><span class="label">API Key</span>' +
      '<input class="input" type="password" data-ai-field="apiKey" value="' + esc(c.apiKey || "") + '" placeholder="sk-..." autocomplete="off" spellcheck="false"></label>' +
      '<label class="field"><span class="label">模型名称</span>' +
      '<input class="input" type="text" data-ai-field="model" value="' + esc(c.model || "") + '" placeholder="gpt-4o-mini" spellcheck="false"></label>' +
      '<div class="form-grid">' +
      '<label class="field"><span class="label">温度（0-1，越低越稳定）</span><input class="input" type="number" min="0" max="1" step="0.1" data-ai-field="temperature" value="' + esc(c.temperature) + '"></label>' +
      '<label class="field"><span class="label">最大回复长度（tokens）</span><input class="input" type="number" min="128" max="8000" step="64" data-ai-field="maxTokens" value="' + esc(c.maxTokens) + '"></label>' +
      "</div>" +
      '<div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">' +
      '<button type="button" class="btn sm primary" data-ai-test>' + ui.icon("zap") + "测试连接</button>" +
      '<button type="button" class="btn sm ghost" data-ai-go>' + ui.icon("message") + "打开 AI 助手</button>" +
      '<button type="button" class="btn sm ghost" data-ai-clear-key>' + ui.icon("trash") + "清除密钥</button>" +
      "</div>" +
      '<div class="callout warn" style="margin-top:12px">' + ui.icon("alert-triangle") + "<div>API Key 以明文保存在本机 localStorage，仅用于直接向上面填写的地址发起请求。请使用个人或受限权限的 Key。</div></div>" +
      "</div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("shield") + " 行为与边界</h3></div><div class=\"card-body\">" +
      '<label class="toggle-row"><span><b>允许直接修改数据</b><span class="faint">关闭后助手只给建议，不写回任务与企划</span></span>' + sw("data-ai-toggle=\"allowWrite\"", c.allowWrite) + "</label>" +
      '<label class="field" style="margin-top:12px"><span class="label">附加系统提示（可选）</span>' +
      '<textarea class="textarea" rows="4" data-ai-field="systemPrompt" placeholder="例如：回答尽量短，优先提醒逾期任务；称呼我为站长。">' + esc(c.systemPrompt || "") + "</textarea></label>" +
      '<div class="kv-list" style="margin-top:10px">' +
      '<div class="kv"><span>当前模型</span><b class="tabular">' + esc(c.model || "未设置") + "</b></div>" +
      '<div class="kv"><span>请求方式</span><b>浏览器直连 /chat/completions</b></div>' +
      '<div class="kv"><span>对话记录</span><b>' + s.chat.length + " 条 · 仅本机</b></div>" +
      "</div></div></section>" +
      '<section class="card span-2"><div class="card-head"><h3>' + ui.icon("info") + " 接入说明</h3></div><div class=\"card-body\">" +
      '<div class="callout info">' + ui.icon("info") + "<div>兼容任何 OpenAI 格式的服务（OpenAI、DeepSeek、通义、Kimi、本地 Ollama 等），接口地址填到 /v1 这一级。<br>若服务商未开放浏览器跨域（CORS），请求会被浏览器拦截，可在控制台允许来源或改用同域反向代理。<br>未配置时仍可用本地指令：新建任务 / 完成 / 改进度 / 速记，不会发起网络请求。</div></div>" +
      "</div></section></div>";
  }

  /* ------------------------------ 数据源 ------------------------------ */
  function datasourceHtml(s) {
    var th = s.settings.alertThresholds;
    return '<div class="settings-grid">' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("database") + " 数据接入</h3><div class=\"spacer\"></div><span class=\"faint\">开启后参与自动刷新</span></div><div class=\"card-body\">" +
      SOURCES.map(function (src) {
        var on = !!s.settings.dataSources[src.id];
        var st = (s.integrations.filter(function (i) { return i.id === src.id; })[0] || {}).status;
        return '<label class="source-row"><span class="source-ic">' + ui.icon(src.icon) + "</span>" +
          '<span class="source-main"><b>' + esc(src.name) + '</b><span class="faint">' + esc(src.desc) + "</span></span>" +
          (st ? '<span class="badge ' + (st === "connected" ? "ok" : st === "off" ? "" : "warn") + '">' + (st === "connected" ? "已连接" : st === "off" ? "未连接" : "降级") + "</span>" : "") +
          sw('data-source="' + src.id + '"', on) + "</label>";
      }).join("") + "</div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("refresh") + " 刷新策略</h3></div><div class=\"card-body\">" +
      '<label class="toggle-row"><span><b>自动刷新</b><span class="faint">按周期拉取指标与状态，失败时保留缓存</span></span>' + sw("data-auto-refresh", s.settings.autoRefresh) + "</label>" +
      '<label class="field"><span class="label">刷新周期</span><select class="select" data-interval>' + [[15, "15 秒"], [30, "30 秒"], [60, "1 分钟"], [300, "5 分钟"]].map(function (o) {
        return '<option value="' + o[0] + '"' + (s.settings.refreshInterval === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select></label>" +
      '<div class="kv-list"><div class="kv"><span>上次刷新</span><b>' + (s.metrics.lastRefresh ? ui.timeAgo(s.metrics.lastRefresh) : "尚未刷新") + "</b></div></div>" +
      '<button type="button" class="btn sm ghost" data-manual-refresh style="margin-top:10px">' + ui.icon("refresh") + "立即刷新全部</button></div></section>" +
      '<section class="card span-2"><div class="card-head"><h3>' + ui.icon("alert-triangle") + " 告警阈值</h3><div class=\"spacer\"></div><span class=\"faint\">超过阈值会进入异常预警</span></div><div class=\"card-body\">" +
      '<div class="form-grid">' +
      '<label class="field"><span class="label">CPU 占用上限（%）</span><input class="input" type="number" min="1" max="100" data-th="cpu" value="' + th.cpu + '"></label>' +
      '<label class="field"><span class="label">内存占用上限（%）</span><input class="input" type="number" min="1" max="100" data-th="memory" value="' + th.memory + '"></label>' +
      '<label class="field"><span class="label">存储占用上限（%）</span><input class="input" type="number" min="1" max="100" data-th="storage" value="' + th.storage + '"></label>' +
      '<label class="field"><span class="label">接口延迟上限（ms）</span><input class="input" type="number" min="50" max="5000" data-th="latency" value="' + th.latency + '"></label>' +
      "</div>" +
      '<div class="callout warn" style="margin-top:12px">' + ui.icon("info") + "<div>阈值修改后立即生效，下次刷新会重新计算健康状态与预警列表。</div></div></div></section></div>";
  }

  /* ------------------------------ 审计 ------------------------------ */
  function auditHtml(s) {
    var f = s.ui.auditFilter || "all";
    var list = s.audit.filter(function (a) { return f === "all" || a.type === f; });
    return '<div class="settings-panel"><section class="card"><div class="card-head"><h3>' + ui.icon("history") + " 操作与变更记录</h3><div class=\"spacer\"></div><span class=\"faint\">" + s.audit.length + " 条记录</span></div><div class=\"card-body\">" +
      '<div class="filter-bar" style="margin-bottom:12px"><div class="chips">' + AUDIT_FILTERS.map(function (x) {
        return '<button type="button" class="chip' + (f === x.id ? " active" : "") + '" data-audit-filter="' + x.id + '">' + x.label + "</button>";
      }).join("") + "</div></div>" +
      (list.length ? '<div class="audit-list">' + list.map(function (a) {
        return '<div class="audit-item"><span class="audit-dot ' + esc(a.type) + '"></span>' +
          '<span class="audit-main"><span class="audit-action"><b>' + esc(a.who) + "</b> " + esc(a.action) + '</span><span class="audit-target">' + esc(a.target) + "</span></span>" +
          '<span class="badge">' + esc(TYPE_LABEL[a.type] || a.type) + "</span>" +
          '<span class="faint nowrap" style="font-size:10.5px">' + ui.timeAgo(a.time) + "</span></div>";
      }).join("") + "</div>" : ui.empty({ icon: "history", title: "没有该类型的记录", desc: "切换筛选条件查看其它操作", size: "sm" })) +
      '<div class="callout info" style="margin-top:14px">' + ui.icon("shield") + "<div>审计日志记录创建、编辑、删除与设置变更，用于回溯工作台内的关键操作。</div></div>" +
      "</div></section></div>";
  }

  /* ------------------------------ 数据管理 ------------------------------ */
  function dataHtml(s) {
    var bytes = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        bytes += (k + (localStorage.getItem(k) || "")).length;
      }
    } catch (e) { bytes = 0; }
    var kb = (bytes / 1024).toFixed(1);
    return '<div class="settings-grid">' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("download") + " 导出</h3></div><div class=\"card-body\">" +
      '<p class="muted" style="font-size:12px">导出当前全部数据（企划、任务、知识库、素材索引、设置与审计）为 JSON 备份。</p>' +
      '<button type="button" class="btn primary" data-export>' + ui.icon("download") + "导出全部数据</button>" +
      '<div class="kv-list" style="margin-top:12px"><div class="kv"><span>本地占用</span><b class="tabular">' + kb + " KB</b></div>" +
      '<div class="kv"><span>数据版本</span><b>v' + store.VERSION + "</b></div></div></div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("upload") + " 导入</h3></div><div class=\"card-body\">" +
      '<p class="muted" style="font-size:12px">选择此前导出的 JSON 文件，将覆盖当前本机数据。</p>' +
      '<label class="btn ghost" style="cursor:pointer">' + ui.icon("upload") + '选择备份文件<input type="file" accept="application/json,.json" data-import hidden></label>' +
      '<div class="callout warn" style="margin-top:12px">' + ui.icon("alert-triangle") + "<div>导入会覆盖现有数据，建议先导出备份。</div></div></div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("trash") + ' 文件清理</h3></div><div class="card-body">' +
      '<p class="muted" style="font-size:12px">服务端模式下，若素材只删了索引，uploads/ 里可能留下孤儿文件。这里扫描目录并删除没有被素材库引用的文件。</p>' +
      '<button type="button" class="btn ghost" data-orphan-clean>' + ui.icon("refresh") + ' 清理孤儿文件</button>' +
      '<div class="kv-list" style="margin-top:12px"><div class="kv"><span>适用范围</span><b>仅服务端模式</b></div></div></div></section>' +
      '<section class="card span-2 danger-zone"><div class="card-head"><h3>' + ui.icon("trash") + " 重置</h3></div><div class=\"card-body\">" +
      '<p class="muted" style="font-size:12px">恢复演示种子数据，清除你在本机做出的一切修改。</p>' +
      '<button type="button" class="btn danger" data-reset>' + ui.icon("refresh") + "恢复默认数据</button>" +
      '<div class="kv-list" style="margin-top:12px"><div class="kv"><span>存储位置</span><b>浏览器 localStorage</b></div>' +
      '<div class="kv"><span>自动保存</span><b>修改后即时保存</b></div></div></div></section></div>';
  }

  /* ------------------------------ 绑定 ------------------------------ */
  function bind(view, s) {
    ui.delegate(view, "[data-tab]", "click", function (e, el) {
      store.state.ui.settingsTab = el.getAttribute("data-tab");
      store.save();
      render(view);
    });
    ui.delegate(view, "[data-jump]", "click", function (e, el) {
      store.state.ui.settingsTab = el.getAttribute("data-jump");
      store.save();
      render(view);
    });
    ui.delegate(view, "[data-profile-edit]", "click", function () {
      if (WS.app && WS.app.openProfile) WS.app.openProfile();
    });
    ui.delegate(view, "[data-theme-opt]", "click", function (e, el) {
      var t = el.getAttribute("data-theme-opt");
      s.settings.theme = t;
      document.documentElement.setAttribute("data-theme", t);
      store.addAudit("切换主题", t === "light" ? "浅色" : "深色", "settings");
      save("theme", "主题已切换为" + (t === "light" ? "浅色" : "深色"));
      render(view);
    });
      ui.delegate(view, "[data-layout-reset]", "click", function () {
      s.settings.dashboardWidgets = ["kpi", "plans", "daily", "tasks", "calendar", "activity", "quick"];
      s.settings.hiddenWidgets = [];
      store.addAudit("恢复默认布局", "工作台首屏", "settings");
      save("layout", "已恢复默认布局");
      render(view);
    });
    ui.delegate(view, "[data-audit-filter]", "click", function (e, el) {
      store.state.ui.auditFilter = el.getAttribute("data-audit-filter");
      store.save();
      render(view);
    });
    /* AI 接入配置 */
  function aiFieldSet(el) {
    var c = store.state.settings.ai;
    var key = el.getAttribute("data-ai-field");
    var v = el.value;
    if (key === "temperature" || key === "maxTokens") v = Number(v);
    c[key] = v;
    store.addAudit("更新 AI 配置", key, "settings");
    save("ai", key === "apiKey" ? "API Key 已保存到本机" : "已保存 " + key);
    render(view);
  }
  ui.delegate(view, "[data-ai-field]", "change", function (e, el) { aiFieldSet(el); });
  ui.delegate(view, "[data-ai-toggle]", "change", function (e, el) {
    var key = el.getAttribute("data-ai-toggle");
    store.state.settings.ai[key] = el.checked;
    store.addAudit("切换 AI 设置", key + " → " + el.checked, "settings");
    save("ai", "");
    render(view);
  });
  ui.delegate(view, "[data-ai-test]", "click", function () {
    var c = store.state.settings.ai;
    if (!c.apiKey) { ui.toast("先填写 API Key", "warn"); return; }
    if (!WS.ai) { ui.toast("助手模块尚未加载", "error"); return; }
    ui.toast("正在测试连接…", "info", 1500);
    WS.ai.testConnection().then(function () {
      ui.toast("连接成功 · " + c.model, "ok");
    }).catch(function (err) {
      ui.toast("连接失败：" + err.message, "error", 5200);
    });
  });
  ui.delegate(view, "[data-ai-clear-key]", "click", function () {
    store.state.settings.ai.apiKey = "";
    save("ai", "已清除本机 API Key");
    render(view);
  });
  ui.delegate(view, "[data-ai-go]", "click", function () { WS.router.go("assistant"); });

  ui.delegate(view, "[data-manual-refresh]", "click", function () {
      store.refresh(false);
      ui.toast("已刷新全部数据源", "ok");
    });
    ui.delegate(view, "[data-export]", "click", function () {
      try {
        var text = store.exportData();
        var blob = new Blob([text], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "pixel-workstation-" + ui.fmtDate(new Date()) + ".json";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        store.addAudit("导出数据", "全部工作台数据", "settings");
        ui.toast("备份文件已开始下载", "ok");
      } catch (err) {
        ui.toast("导出失败：" + err.message, "error");
      }
    });
    view.addEventListener("change", function (e) {
      var t = e.target;
      if (t.matches("[data-wc-toggle]")) {
        var key = t.getAttribute("data-wc-toggle");
        s.settings.hiddenWidgets = s.settings.hiddenWidgets.filter(function (x) { return x !== key; });
        if (!t.checked) s.settings.hiddenWidgets.push(key);
        store.addAudit(t.checked ? "启用首屏模块" : "隐藏首屏模块", key, "settings");
        save("layout");
        render(view);
      } else if (t.matches("[data-ws]")) {
        var w = s.workspaces.filter(function (x) { return x.id === t.value; })[0];
        if (w && w.id !== s.workspace.id) { store.switchSpace(w.id); save("ws", "已切换到「" + w.name + "」"); WS.router.go("dashboard"); }
      } else if (t.matches("[data-env]")) {
        s.workspace.env = t.value;
        store.addAudit("切换部署环境", t.value, "settings");
        save("env", "环境已切换");
        render(view);
      } else if (t.matches("[data-density]")) {
        s.settings.density = t.checked ? "compact" : "comfortable";
        document.documentElement.setAttribute("data-density", s.settings.density);
        store.addAudit("调整界面密度", s.settings.density, "settings");
        save("density");
        render(view);
      } else if (t.matches("[data-compact-sidebar]")) {
        s.settings.compactSidebar = t.checked;
        document.body.classList.toggle("compact-sidebar", t.checked);
        s.compactSidebar = t.checked;
        save("sidebar");
      } else if (t.matches("[data-sparks]")) {
        s.settings.showSparks = t.checked;
        store.addAudit("切换指标趋势线", t.checked ? "开启" : "关闭", "settings");
        save("sparks");
      } else if (t.matches("[data-source]")) {
        var sid = t.getAttribute("data-source");
        s.settings.dataSources[sid] = t.checked;
        store.addAudit(t.checked ? "接入数据源" : "断开数据源", sid, "settings");
        save("source", (t.checked ? "已接入 " : "已断开 ") + sid);
      } else if (t.matches("[data-auto-refresh]")) {
        s.settings.autoRefresh = t.checked;
        store.addAudit("自动刷新", t.checked ? "开启" : "暂停", "settings");
        save("auto-refresh", t.checked ? "自动刷新已开启" : "自动刷新已暂停");
      } else if (t.matches("[data-interval]")) {
        s.settings.refreshInterval = parseInt(t.value, 10) || 30;
        store.addAudit("刷新周期", s.settings.refreshInterval + "s", "settings");
        save("interval", "刷新周期已更新");
      } else if (t.matches("[data-th]")) {
        var k = t.getAttribute("data-th");
        s.settings.alertThresholds[k] = ui.clamp(parseInt(t.value, 10) || 1, 1, 5000);
        store.addAudit("调整告警阈值", k + " = " + s.settings.alertThresholds[k], "settings");
        save("threshold", "阈值已更新");
      } else if (t.matches("[data-import]") && t.files && t.files[0]) {
        var file = t.files[0];
        var reader = new FileReader();
        reader.onload = function () {
          try {
            store.importData(String(reader.result));
            ui.toast("数据已导入，正在重新加载", "ok");
            setTimeout(function () { WS.router.render(true); }, 260);
          } catch (err) {
            ui.toast("导入失败：文件格式不正确", "error");
          }
        };
        reader.readAsText(file);
      }
    });
    ui.delegate(view, "[data-wc-up]", "click", function (e, el) {
      var i = +el.getAttribute("data-wc-up");
      if (i > 0) { var a = s.settings.dashboardWidgets; var t = a[i - 1]; a[i - 1] = a[i]; a[i] = t; save("order"); render(view); }
    });
    ui.delegate(view, "[data-wc-down]", "click", function (e, el) {
      var i = +el.getAttribute("data-wc-down");
      var a = s.settings.dashboardWidgets;
      if (i < a.length - 1) { var t = a[i + 1]; a[i + 1] = a[i]; a[i] = t; save("order"); render(view); }
    });
    ui.delegate(view, "[data-orphan-clean]", "click", function () {
      if (!(WS.api && WS.api.mode === "server")) { ui.toast("仅在服务端模式下可清理文件", "warn"); return; }
      ui.confirm({
        title: "清理孤儿文件",
        message: "将扫描 uploads/ 并删除没有被素材库引用的文件，是否继续？",
        okText: "开始清理",
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        WS.api.mediaCleanup().then(function (r) {
          var n = (r && r.deleted) || 0;
          var kb = Math.max(0, Math.round(((r && r.freed) || 0) / 1024));
          ui.toast("清理完成：删除 " + n + " 个文件，释放 " + kb + " KB", n ? "ok" : "info");
        }).catch(function (err) {
          ui.toast("清理失败：" + (err && err.message ? err.message : err), "error");
        });
      });
    });
    ui.delegate(view, "[data-reset]", "click", function () {
      ui.confirm({ title: "恢复默认数据", message: "所有修改（企划、任务、知识库、设置）都会被清除，恢复为初始演示数据。此操作不可撤销。", okText: "恢复默认", danger: true }).then(function (ok) {
        if (!ok) return;
        store.reset();
        ui.toast("已恢复默认数据", "ok");
        WS.router.render(true);
      });
    });
  }

  /* ------------------------------ 渲染 ------------------------------ */
  function render(view) {
    var s = store.state;
    var tab = s.ui.settingsTab || "general";
    var content = tab === "layout" ? layoutHtml(s) : tab === "appearance" ? appearanceHtml(s) : tab === "ai" ? aiHtml(s) :
      tab === "datasource" ? datasourceHtml(s) : tab === "audit" ? auditHtml(s) : tab === "data" ? dataHtml(s) : generalHtml(s);
    view.innerHTML = '<div class="page settings-page">' +
      '<header class="page-head"><div><div class="eyebrow">CONFIG · 设置与审计</div><h1>设置</h1>' +
      '<div class="sub">工作台的可配置层：布局、外观、权限隔离、数据源与审计追溯。</div></div>' +
      '<div class="head-actions"><button type="button" class="btn sm ghost" data-jump="data">' + ui.icon("archive") + "数据备份</button></div></header>" +
      '<div class="tabs settings-tabs" role="tablist">' + TABS.map(function (t) {
        return '<button type="button" class="tab' + (tab === t.id ? " active" : "") + '" role="tab" aria-selected="' + (tab === t.id) + '" data-tab="' + t.id + '">' + ui.icon(t.icon) + t.label + "</button>";
      }).join("") + "</div>" +
      '<div class="settings-body">' + content + "</div></div>";
    bind(view, s);
  }

  WS.router.register("settings", {
    title: "设置", icon: "settings", group: "管理",
    desc: "布局、权限、数据源与审计",
    render: render
  });
})();
