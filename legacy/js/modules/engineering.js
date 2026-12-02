/* ============================================================
 * 像素工作台 · 工程研发模块
 * 仓库 / 流水线 / 部署记录 / 服务器资源监控 / 集成入口
 * 纯前端 classic script，仅依赖 WS.store、WS.ui、WS.chart、WS.router
 * ============================================================ */
(function () {
  "use strict";

  var WS = window.WS;
  if (!WS || !WS.store || !WS.ui || !WS.router) {
    console.warn("[engineering] 核心依赖缺失，模块未注册");
    return;
  }

  var store = WS.store;
  var ui = WS.ui;
  var chart = WS.chart || {};

  /* ------------------------------ 常量 ------------------------------ */
  var BUILD_LIMIT = 8;
  var DEPLOY_LIMIT = 8;
  var CHART_LABELS = ["-9", "", "-7", "", "-5", "", "-3", "", "-1", "现在"];

  /* 只允许 index.html sprite 中存在的图标名，避免 use 引用失效 */
  var ICONS = [
    "code", "git-branch", "server", "cpu", "activity", "database", "play", "refresh",
    "check", "x", "alert-triangle", "alert-circle", "clock", "external", "arrow-right",
    "arrow-up-right", "box", "layers", "globe", "shield", "history", "file-text",
    "download", "eye", "more", "rocket", "link", "copy", "zap", "trending", "target",
    "palette", "settings", "list", "wifi-off", "users", "user", "filter", "star", "pin"
  ];

  var BUILD_STATUS = {
    passed: { text: "通过", cls: "ok" },
    failed: { text: "失败", cls: "danger" },
    running: { text: "进行中", cls: "info", pulse: true },
    queued: { text: "排队中", cls: "info" },
    canceled: { text: "已取消", cls: "warn" },
    skipped: { text: "已跳过", cls: "" }
  };

  var SERVER_STATUS = {
    healthy: { text: "运行正常", cls: "ok" },
    busy: { text: "负载较高", cls: "warn" },
    offline: { text: "离线", cls: "danger" },
    maintenance: { text: "维护中", cls: "info" }
  };

  var INTEGRATION_STATUS = {
    connected: { text: "已连接", cls: "ok", tone: "var(--ok)", soft: "var(--ok-soft)" },
    degraded: { text: "降级", cls: "danger", tone: "var(--danger)", soft: "var(--danger-soft)" },
    warning: { text: "告警", cls: "warn", tone: "var(--warn)", soft: "var(--warn-soft)" },
    off: { text: "未连接", cls: "", tone: "var(--muted)", soft: "var(--line-soft)" }
  };

  /* ------------------------------ 小工具 ------------------------------ */
  function arr(v) { return Array.isArray(v) ? v : []; }

  function num(v, dft) {
    return typeof v === "number" && isFinite(v) ? v : (typeof dft === "number" ? dft : 0);
  }

  function pct(v) {
    var n = Math.round(num(v, 0));
    return Math.max(0, Math.min(100, n));
  }

  function ico(name, cls) {
    var n = (typeof name === "string" && ICONS.indexOf(name) !== -1) ? name : "box";
    return ui.icon(n, cls);
  }

  function badge(text, tone, extra) {
    extra = extra || {};
    var cls = "badge" + (tone ? " " + tone : "") + (extra.dot ? " dot" : "") + (extra.pulse ? " eng-pulse" : "");
    var title = extra.title ? ' title="' + ui.esc(extra.title) + '"' : "";
    return '<span class="' + cls + '"' + title + ">" + ui.esc(text) + "</span>";
  }

  function timeValue(v) {
    if (!v) return 0;
    var t = new Date(v).getTime();
    return isFinite(t) ? t : 0;
  }

  function newestFirst(a, b) {
    return timeValue(b && b.time) - timeValue(a && a.time);
  }

  function fmtAgo(iso) { return iso ? ui.timeAgo(iso) : "—"; }
  function fmtStamp(iso) { return iso ? ui.fmtDate(iso) + " " + ui.fmtTime(iso) : "—"; }

  function shortName(name) {
    var s = String(name == null ? "" : name);
    var parts = s.split("/");
    return parts[parts.length - 1] || s;
  }

  function buildNo(b) {
    var id = String((b && b.id) || "");
    var m = id.match(/(\d+)$/);
    if (m) return m[1];
    return id || "—";
  }

  function thresholds() {
    var s = (store.state.settings || {}).alertThresholds || {};
    return {
      cpu: num(s.cpu, 85),
      memory: num(s.memory, 80),
      storage: num(s.storage, 80),
      latency: num(s.latency, 400)
    };
  }

  function metricTone(v, limit) {
    if (!limit || limit <= 0) return "";
    if (v >= limit) return "danger";
    if (v >= limit * 0.9) return "warn";
    return "";
  }

  function covClass(v) {
    if (v >= 80) return "ok";
    if (v >= 60) return "warn";
    return "danger";
  }

  function buildBadge(status) {
    var m = BUILD_STATUS[status] || { text: "状态未知", cls: "" };
    return badge(m.text, m.cls, { dot: true, pulse: m.pulse });
  }

  function serverBadge(status) {
    var m = SERVER_STATUS[status] || { text: "状态未知", cls: "" };
    return badge(m.text, m.cls, { dot: true });
  }

  function deployBadge(status) {
    if (status === "rollback") return badge("已回滚", "warn", { dot: true });
    if (status === "success") return badge("部署成功", "ok", { dot: true });
    if (status === "failed") return badge("部署失败", "danger", { dot: true });
    return badge("状态未知", "", { dot: true });
  }

  function envBadge(env) {
    var raw = String(env == null ? "" : env);
    var key = raw.toLowerCase();
    if (raw === "生产" || key === "prod" || key === "production") return badge("生产", "warn");
    if (raw === "预发" || key === "staging" || key === "pre" || key === "stage") return badge("预发", "info");
    if (raw === "开发" || key === "dev" || key === "development") return badge("开发", "violet");
    return badge(raw || "未知环境", "");
  }

  function sectionHead(iconName, title, hint, right) {
    return '<div class="section-head">' +
      '<div class="titles"><h2>' + ico(iconName) + " " + ui.esc(title) + "</h2>" +
      (hint ? '<span class="hint">' + ui.esc(hint) + "</span>" : "") +
      "</div>" +
      (right || "") +
      "</div>";
  }

  /* ------------------------------ 页面头部 ------------------------------ */
  function healthChip() {
    var s = store.state || {};
    var th = thresholds();
    var failed = arr(s.builds).filter(function (b) { return b && b.status === "failed"; }).length;
    var hot = arr(s.servers).filter(function (sv) {
      return sv && (num(sv.cpu) >= th.cpu || num(sv.mem) >= th.memory || num(sv.disk) >= th.storage);
    }).length;
    if (failed) return badge(failed + " 条流水线失败", "warn", { dot: true, title: "存在失败的流水线构建，请查看构建日志" });
    if (hot) return badge(hot + " 台服务器超阈值", "warn", { dot: true, title: "服务器指标已超过告警阈值" });
    return badge("生产环境正常", "ok", { dot: true, title: "流水线与资源监控均无异常" });
  }

  function renderHead() {
    var s = store.state || {};
    var canWrite = store.can("write");
    var last = s.metrics && s.metrics.lastRefresh;
    return '<header class="page-head">' +
      "<div>" +
        '<div class="eyebrow">ENGINEERING</div>' +
        "<h1>" + ico("code") + " 工程研发 " + healthChip() + "</h1>" +
        '<div class="sub">仓库、流水线、部署与服务器资源的统一视图。' +
          (last ? ' <span class="faint">· 上次采样 ' + ui.esc(fmtAgo(last)) + "</span>" : "") +
        "</div>" +
      "</div>" +
      '<div class="head-actions">' +
        '<button type="button" class="btn ghost" data-eng="refresh">' + ico("refresh") + "刷新</button>" +
        '<button type="button" class="btn ghost" data-eng="integrations">' + ico("link") + "查看集成</button>" +
        '<button type="button" class="btn primary" data-eng="trigger"' +
          (canWrite ? "" : ' disabled title="只读模式 · 无写入权限"') + ">" +
          ico("play") + "触发构建</button>" +
      "</div>" +
    "</header>";
  }

  /* ------------------------------ 指标条 ------------------------------ */
  function statCard(iconName, tone, label, value, unit, sub) {
    return '<div class="eng-stat" style="--eng-tone:' + tone + '">' +
      '<div class="eng-stat-top">' + ico(iconName) + "<span>" + ui.esc(label) + "</span></div>" +
      '<div class="eng-stat-value"><b>' + ui.esc(value) + "</b>" +
        (unit ? '<span class="unit">' + ui.esc(unit) + "</span>" : "") + "</div>" +
      '<div class="eng-stat-sub">' + ui.esc(sub) + "</div>" +
    "</div>";
  }

  function renderStats() {
    var s = store.state || {};
    var repos = arr(s.repos);
    var builds = arr(s.builds);
    var running = 0, failed = 0, prs = 0, covSum = 0, passing = 0;

    builds.forEach(function (b) {
      if (!b) return;
      if (b.status === "running") running += 1;
      if (b.status === "failed") failed += 1;
    });
    repos.forEach(function (r) {
      if (!r) return;
      prs += num(r.prs, 0);
      covSum += pct(r.coverage);
      if (r.ci === "passing") passing += 1;
    });

    var avg = repos.length ? Math.round(covSum / repos.length) : null;
    var prRepos = repos.filter(function (r) { return r && num(r.prs, 0) > 0; }).length;

    return '<div class="eng-stats">' +
      statCard("code", "var(--accent)", "仓库总数", repos.length, "个", passing + " 个 CI 通过") +
      statCard("activity", "var(--info)", "进行中构建", running, "条",
        "共 " + builds.length + " 条记录 · " + failed + " 条失败") +
      statCard("git-branch", "var(--violet)", "待合并 PR", prs, "个",
        prRepos ? prRepos + " 个仓库有待合并请求" : "暂无待合并请求") +
      statCard("target", "var(--ok)", "平均覆盖率", avg == null ? "—" : avg,
        avg == null ? "" : "%", repos.length ? "基于 " + repos.length + " 个仓库" : "暂无仓库数据") +
    "</div>";
  }

  /* ------------------------------ 仓库 ------------------------------ */
  function ciBadge(ci) {
    var map = {
      passing: { text: "CI 通过", cls: "ok" },
      failing: { text: "CI 失败", cls: "danger" },
      running: { text: "构建中", cls: "info", pulse: true },
      queued: { text: "排队中", cls: "info" }
    };
    var m = map[ci] || { text: "CI 未知", cls: "" };
    return badge(m.text, m.cls, { dot: true, pulse: m.pulse });
  }

  function repoCard(repo) {
    var r = repo || {};
    var name = r.name || "未命名仓库";
    var cov = pct(r.coverage);
    var prs = num(r.prs, 0);
    var branch = r.branch || "—";
    return '<article class="card hover eng-repo" role="button" tabindex="0"' +
      ' data-eng="repo" data-id="' + ui.esc(r.id || name) + '"' +
      ' aria-label="打开仓库 ' + ui.esc(name) + ' 详情">' +
      '<div class="eng-repo-head">' +
        '<span class="eng-repo-ic" aria-hidden="true">' + ico("code") + "</span>" +
        '<div class="eng-repo-title">' +
          '<div class="eng-repo-name mono">' + ui.esc(name) + "</div>" +
          '<div class="eng-repo-desc">' + (r.desc ? ui.esc(r.desc) : '<span class="faint">暂无描述</span>') + "</div>" +
        "</div>" +
        ciBadge(r.ci) +
      "</div>" +
      '<div class="eng-repo-meta">' +
        '<span class="badge violet">' + ui.esc(r.lang || "未知语言") + "</span>" +
        '<span class="icon-text">' + ico("git-branch") + "<code>" + ui.esc(branch) + "</code></span>" +
        '<span class="icon-text" title="待合并合并请求">' + ico("arrow-up-right") +
          "<span>" + prs + " 个 PR</span></span>" +
      "</div>" +
      '<div class="eng-repo-cov">' +
        '<div class="eng-cov-label"><span>覆盖率</span><b>' + cov + "%</b></div>" +
        '<div class="progress sm ' + covClass(cov) + '"><i style="width:' + cov + '%"></i></div>' +
      "</div>" +
      '<div class="eng-repo-foot">' +
        '<span class="eng-time" title="' + ui.esc(fmtStamp(r.updatedAt)) + '">' +
          ico("clock") + ui.esc(fmtAgo(r.updatedAt)) + "</span>" +
        '<span class="eng-open">详情' + ico("arrow-right") + "</span>" +
      "</div>" +
    "</article>";
  }

  function renderRepos() {
    var repos = arr(store.state.repos);
    var prs = repos.reduce(function (a, r) { return a + num(r && r.prs, 0); }, 0);
    var body;
    if (!repos.length) {
      body = '<div class="card pad">' + ui.empty({
        icon: "code",
        title: "还没有接入仓库",
        desc: "在「设置 · 数据源」中连接 GitLab 后，这里会展示仓库的 CI 状态、覆盖率与合并请求。",
        action: store.can("write") ? "触发首次构建" : ""
      }) + "</div>";
    } else {
      body = '<div class="eng-repo-grid">' + repos.map(repoCard).join("") + "</div>";
    }
    return '<section class="section">' +
      sectionHead("code", "仓库", repos.length ? repos.length + " 个仓库 · " + prs + " 个待合并 PR" : "尚未接入仓库") +
      body +
    "</section>";
  }

  /* ------------------------------ 流水线构建 ------------------------------ */
  function buildRow(b) {
    var s = b || {};
    var tests = s.tests || {};
    var passed = num(tests.passed);
    var failed = num(tests.failed);
    var skipped = num(tests.skipped);
    var canWrite = store.can("write");
    var running = s.status === "running";
    var no = buildNo(s);
    var retryDisabled = !canWrite || running;
    var retryTitle = !canWrite ? "只读模式 · 无写入权限" : (running ? "构建进行中，暂不可重试" : "重新运行该构建");

    return "<tr>" +
      '<td><span class="mono strong" title="' + ui.esc("commit " + (s.commit || "—")) + '">#' + ui.esc(no) + "</span></td>" +
      '<td><span class="cell-title mono">' + ui.esc(s.repo || "—") + "</span></td>" +
      '<td><span class="mono muted">' + ui.esc(s.branch || "—") + "</span></td>" +
      "<td>" + buildBadge(s.status) + "</td>" +
      '<td class="muted tabular">' + ui.esc(s.duration || "—") + "</td>" +
      '<td><span class="eng-tests" title="' +
        ui.esc("通过 " + passed + " · 失败 " + failed + " · 跳过 " + skipped) + '">' +
        '<span class="text-ok">' + passed + "</span><span class=\"sep\">/</span>" +
        '<span class="' + (failed ? "text-danger" : "muted") + '">' + failed + "</span>" +
        '<span class="sep">/</span><span class="muted">' + skipped + "</span>" +
      "</span></td>" +
      '<td class="muted" title="' + ui.esc(fmtStamp(s.time)) + '">' + ui.esc(fmtAgo(s.time)) + "</td>" +
      '<td><div class="eng-row-actions">' +
        '<button type="button" class="btn xs ghost" data-eng="build-log" data-id="' + ui.esc(s.id || "") + '"' +
          ' aria-label="查看构建 #' + ui.esc(no) + ' 的日志">' + ico("file-text") + "日志</button>" +
        '<button type="button" class="btn xs ghost" data-eng="retry" data-id="' + ui.esc(s.id || "") + '"' +
          (retryDisabled ? " disabled" : "") + ' title="' + ui.esc(retryTitle) + '">' +
          ico("refresh") + "重试</button>" +
      "</div></td>" +
    "</tr>";
  }

  function renderBuilds() {
    var all = arr(store.state.builds);
    var list = all.slice().sort(newestFirst).slice(0, BUILD_LIMIT);
    var failed = all.filter(function (b) { return b && b.status === "failed"; }).length;
    var head = sectionHead("activity", "流水线构建",
      all.length ? "最近 " + list.length + " 条 · 共 " + all.length + " 条" : "暂无构建记录",
      failed ? badge(failed + " 条失败", "danger", { dot: true }) : "");

    var thead = "<thead><tr>" +
      '<th scope="col">构建号</th>' +
      '<th scope="col">仓库</th>' +
      '<th scope="col">分支</th>' +
      '<th scope="col">状态</th>' +
      '<th scope="col">耗时</th>' +
      '<th scope="col" title="通过 / 失败 / 跳过">测试（通过/失败/跳过）</th>' +
      '<th scope="col">时间</th>' +
      '<th scope="col">操作</th>' +
    "</tr></thead>";

    var tbody;
    if (list.length) {
      tbody = "<tbody>" + list.map(buildRow).join("") + "</tbody>";
    } else {
      tbody = '<tbody><tr><td colspan="8">' + ui.empty({
        icon: "activity",
        title: "暂无构建记录",
        desc: "触发一次构建后，构建号、状态与测试结果会显示在这里。",
        size: "sm"
      }) + "</td></tr></tbody>";
    }

    return '<section class="section">' + head +
      '<div class="card"><div class="card-body flush"><div class="table-wrap">' +
        '<table class="table eng-build-table">' +
          '<caption class="sr-only">最近的流水线构建记录</caption>' +
          thead + tbody +
        "</table>" +
      "</div></div></div>" +
    "</section>";
  }

  /* ------------------------------ 部署时间线 ------------------------------ */
  function deployItem(d) {
    var dep = d || {};
    var by = dep.by || "系统";
    var dotCls = dep.status === "success" ? "ok" : (dep.status === "rollback" ? "warn" : "danger");
    return '<li class="eng-tl-item">' +
      '<span class="eng-tl-dot ' + dotCls + '" aria-hidden="true"></span>' +
      '<div class="eng-tl-main">' +
        envBadge(dep.env) +
        '<span class="eng-tl-repo mono">' + ui.esc(dep.repo || "—") + "</span>" +
        '<span class="eng-tl-ver mono">' + ui.esc(dep.version || "—") + "</span>" +
        '<span class="spacer"></span>' +
        deployBadge(dep.status) +
      "</div>" +
      '<div class="eng-tl-meta">' +
        ui.avatar(by, "sm") +
        "<span>" + ui.esc(by) + '</span><span class="faint">·</span>' +
        '<span title="' + ui.esc(fmtStamp(dep.time)) + '">' + ui.esc(fmtAgo(dep.time)) + "</span>" +
      "</div>" +
    "</li>";
  }

  function renderDeploys() {
    var all = arr(store.state.deploys);
    var list = all.slice().sort(newestFirst).slice(0, DEPLOY_LIMIT);
    var head = sectionHead("rocket", "部署记录",
      all.length ? "最近 " + list.length + " 次发布与回滚" : "暂无部署记录",
      badge("生产 / 预发", "", {}));
    var body;
    if (list.length) {
      body = '<div class="card"><div class="card-body">' +
        '<ol class="eng-timeline">' + list.map(deployItem).join("") + "</ol>" +
      "</div></div>";
    } else {
      body = '<div class="card pad">' + ui.empty({
        icon: "rocket",
        title: "暂无部署记录",
        desc: "发布或回滚记录会按时间线展示在这里。"
      }) + "</div>";
    }
    return '<section class="section">' + head + body + "</section>";
  }

  /* ------------------------------ 资源监控 ------------------------------ */
  function metricRow(m) {
    var v = pct(m.value);
    var tone = metricTone(v, m.limit);
    var progCls = "progress sm" + (tone ? " " + tone : "");
    var valCls = tone === "danger" ? "danger" : (tone === "warn" ? "warn" : "");
    var tip = m.label + " 使用率" + (m.limit ? " · 阈值 " + m.limit + "%" : "");
    return '<div class="eng-metric" title="' + ui.esc(tip) + '">' +
      '<div class="eng-metric-top">' +
        '<span class="eng-metric-label">' + ico(m.icon) + ui.esc(m.label) + "</span>" +
        '<b class="' + valCls + '">' + v + "%</b>" +
      "</div>" +
      '<div class="' + progCls + '"><i style="width:' + v + '%"></i></div>' +
    "</div>";
  }

  function serverCard(srv) {
    var s = srv || {};
    var th = thresholds();
    var metrics = [
      { icon: "cpu", label: "CPU", value: num(s.cpu), limit: th.cpu },
      { icon: "layers", label: "内存", value: num(s.mem), limit: th.memory },
      { icon: "activity", label: "网络", value: num(s.net), limit: 0 },
      { icon: "database", label: "磁盘", value: num(s.disk), limit: th.storage }
    ];
    return '<div class="card eng-srv">' +
      '<div class="card-head">' +
        '<h3><span class="eng-srv-ic" aria-hidden="true">' + ico("server") + "</span>" +
          '<span class="mono">' + ui.esc(s.name || "未命名服务器") + "</span></h3>" +
        '<span class="spacer"></span>' +
        badge(s.region || "未知区域", "", { dot: false, title: "服务器区域" }) +
        serverBadge(s.status) +
      "</div>" +
      '<div class="card-body">' + metrics.map(metricRow).join("") + "</div>" +
    "</div>";
  }

  function lineOrEmpty(opts) {
    if (chart && typeof chart.line === "function") {
      try { return chart.line(opts); } catch (e) {
        console.warn("[engineering] 趋势图渲染失败", e);
      }
    }
    return ui.empty({ icon: "activity", title: "图表暂不可用", desc: "监控数据源未就绪。", size: "sm" });
  }

  function chartCard(iconName, title, hint, bodyHtml) {
    return '<div class="card eng-chart">' +
      '<div class="card-head"><h3>' + ico(iconName) + " " + ui.esc(title) + "</h3>" +
        '<span class="spacer"></span>' +
        (hint ? '<span class="text-xs faint">' + ui.esc(hint) + "</span>" : "") +
      "</div>" +
      '<div class="card-body">' + bodyHtml + "</div>" +
    "</div>";
  }

  function qualityRow(label, value, cls) {
    return '<div class="eng-q-row"><span>' + ui.esc(label) + "</span>" +
      '<b class="' + cls + '">' + ui.esc(value) + "</b></div>";
  }

  function qualityCard() {
    var t = store.state.tests || {};
    var passed = num(t.passed);
    var failed = num(t.failed);
    var skipped = num(t.skipped);
    var cov = pct(t.coverage);
    var color = cov >= 80 ? "var(--ok)" : (cov >= 60 ? "var(--warn)" : "var(--danger)");
    var ringHtml = "";
    if (chart && typeof chart.ring === "function") {
      try { ringHtml = chart.ring(cov, { size: 96, stroke: 9, color: color }); } catch (e) { ringHtml = ""; }
    }
    if (!ringHtml) ringHtml = '<b class="eng-ring-fallback">' + cov + "%</b>";

    return '<div class="card eng-chart eng-quality">' +
      '<div class="card-head"><h3>' + ico("shield") + " 测试与覆盖率</h3>" +
        '<span class="spacer"></span><span class="text-xs faint">最近一次全量</span></div>' +
      '<div class="card-body eng-quality-body">' +
        '<div class="eng-quality-list">' +
          qualityRow("通过", passed, "text-ok") +
          qualityRow("失败", failed, failed ? "text-danger" : "") +
          qualityRow("跳过", skipped, "muted") +
          '<div class="eng-q-footer">覆盖率目标 80% · ' + (cov >= 80 ? "已达标" : "待提升") + "</div>" +
        "</div>" +
        '<div class="eng-ring">' + ringHtml + "<span>整体覆盖率</span></div>" +
      "</div>" +
    "</div>";
  }

  function renderMonitor() {
    var s = store.state || {};
    var servers = arr(s.servers);
    var m = s.metrics || {};
    var th = thresholds();
    var head = sectionHead("server", "资源监控",
      "阈值：CPU " + th.cpu + "% · 内存 " + th.memory + "% · 存储 " + th.storage + "%",
      servers.length ? badge(servers.length + " 台服务器", "", {}) : "");

    var srvHtml = servers.length
      ? '<div class="eng-mon-grid">' + servers.map(serverCard).join("") + "</div>"
      : '<div class="card pad">' + ui.empty({
          icon: "server",
          title: "暂无服务器数据",
          desc: "接入监控数据源后，这里会展示 CPU、内存、磁盘与网络使用率。"
        }) + "</div>";

    var cpuChart = lineOrEmpty({
      series: [{ name: "CPU", color: "var(--accent)", values: arr(m.cpuHistory), area: true }],
      labels: CHART_LABELS, h: 150, legend: true, aria: "CPU 使用率趋势"
    });
    var latencyChart = lineOrEmpty({
      series: [{ name: "延迟", color: "var(--info)", values: arr(m.latencyHistory), area: true }],
      labels: CHART_LABELS, h: 150, legend: true, aria: "请求延迟趋势"
    });

    var charts = '<div class="eng-chart-grid">' +
      chartCard("activity", "CPU 趋势", "近 10 次采样", cpuChart) +
      chartCard("trending", "请求延迟", "P95 · 毫秒", latencyChart) +
      qualityCard() +
    "</div>";

    return '<section class="section">' + head + srvHtml + charts + "</section>";
  }

  /* ------------------------------ 集成入口 ------------------------------ */
  function integrationCard(item) {
    var it = item || {};
    var st = INTEGRATION_STATUS[it.status] || {
      text: "状态未知", cls: "", tone: "var(--muted)", soft: "var(--line-soft)"
    };
    var isOff = it.status === "off";
    var right = isOff
      ? '<span class="eng-int-go">去配置' + ico("arrow-right") + "</span>"
      : badge(st.text, st.cls, { dot: true });
    return '<div class="card eng-int" role="button" tabindex="0"' +
      ' data-eng="integration" data-id="' + ui.esc(it.id || it.name || "") + '"' +
      ' aria-label="打开集成 ' + ui.esc(it.name || "未命名集成") + '">' +
      '<span class="eng-int-ic" style="--eng-tone:' + st.tone + ";--eng-tone-soft:" + st.soft + '" aria-hidden="true">' +
        ico(it.icon) + "</span>" +
      '<span class="eng-int-meta">' +
        "<strong>" + ui.esc(it.name || "未命名集成") + "</strong>" +
        "<span>" + ui.esc(it.desc || (isOff ? "未连接，点击前往配置" : "暂无描述")) + "</span>" +
      "</span>" +
      right +
    "</div>";
  }

  function renderIntegrations() {
    var list = arr(store.state.integrations);
    var body = list.length
      ? '<div class="eng-int-grid">' + list.map(integrationCard).join("") + "</div>"
      : '<div class="card pad">' + ui.empty({
          icon: "link",
          title: "暂无集成",
          desc: "在「设置 · 数据源」中连接 GitLab、Jenkins、Figma 等服务。"
        }) + "</div>";
    return '<section class="section" id="eng-integrations">' +
      sectionHead("link", "集成", "外部服务与数据源", '<span class="text-xs faint">点击查看（演示）</span>') +
      body +
    "</section>";
  }

  /* ------------------------------ 仓库抽屉 ------------------------------ */
  function findRepo(id) {
    var list = arr(store.state.repos);
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r && String(r.id || r.name) === String(id)) return r;
    }
    return null;
  }

  function kv(label, valueHtml) {
    return "<div><span>" + ui.esc(label) + "</span><b>" + valueHtml + "</b></div>";
  }

  function miniBuildRow(b) {
    return '<div class="eng-mini-row">' +
      '<span class="mono">#' + ui.esc(buildNo(b)) + "</span>" +
      buildBadge(b && b.status) +
      '<span class="mono faint">' + ui.esc((b && b.branch) || "—") + "</span>" +
      '<span class="spacer"></span>' +
      '<span class="faint">' + ui.esc((b && b.duration) || "—") + "</span>" +
      '<span class="faint">' + ui.esc(fmtAgo(b && b.time)) + "</span>" +
    "</div>";
  }

  function miniDeployRow(d) {
    return '<div class="eng-mini-row">' +
      envBadge(d && d.env) +
      '<span class="mono">' + ui.esc((d && d.repo) || "—") + "</span>" +
      '<span class="mono faint">' + ui.esc((d && d.version) || "—") + "</span>" +
      '<span class="spacer"></span>' +
      deployBadge(d && d.status) +
      '<span class="faint">' + ui.esc(fmtAgo(d && d.time)) + "</span>" +
    "</div>";
  }

  function repoDrawerBody(repo) {
    var name = repo.name || "未命名仓库";
    var cov = pct(repo.coverage);
    var short = shortName(name);
    var builds = arr(store.state.builds).filter(function (b) {
      return b && String(b.repo) === String(name);
    }).sort(newestFirst).slice(0, 3);
    var deploys = arr(store.state.deploys).filter(function (d) {
      if (!d) return false;
      var repoName = String(d.repo);
      return repoName === String(name) || repoName === short;
    }).sort(newestFirst).slice(0, 3);

    var html = '<div class="eng-kv">' +
      kv("默认分支", '<code class="mono">' + ui.esc(repo.branch || "—") + "</code>") +
      kv("语言", ui.esc(repo.lang || "未知")) +
      kv("待合并 PR", ui.esc(num(repo.prs, 0)) + " 个") +
      kv("最近更新", ui.esc(fmtStamp(repo.updatedAt))) +
    "</div>";

    html += '<div class="eng-dsec">' +
      '<div class="eng-dsec-head"><span>覆盖率</span><b>' + cov + "%</b></div>" +
      '<div class="progress ' + covClass(cov) + '"><i style="width:' + cov + '%"></i></div>' +
      '<div class="eng-q-footer">' + (cov >= 80 ? "已达到 80% 覆盖率目标" : "低于 80% 覆盖率目标") + "</div>" +
    "</div>";

    html += '<div class="eng-dsec">' +
      '<div class="eng-dsec-head"><span>最近构建</span><span class="faint">' + builds.length + " 条</span></div>" +
      (builds.length
        ? '<div class="eng-mini-list">' + builds.map(miniBuildRow).join("") + "</div>"
        : ui.empty({ icon: "activity", title: "该仓库暂无构建记录", size: "sm" })) +
    "</div>";

    html += '<div class="eng-dsec">' +
      '<div class="eng-dsec-head"><span>部署记录</span><span class="faint">' + deploys.length + " 条</span></div>" +
      (deploys.length
        ? '<div class="eng-mini-list">' + deploys.map(miniDeployRow).join("") + "</div>"
        : ui.empty({ icon: "rocket", title: "该仓库暂无部署记录", size: "sm" })) +
    "</div>";

    return html;
  }

  function cloneUrl(repo) {
    return "git@gitlab.example.com:" + String((repo && repo.name) || "repo") + ".git";
  }

  function openRepo(id) {
    var repo = findRepo(id);
    if (!repo) { ui.toast("仓库信息不存在或已被移除", "warn"); return; }
    var canWrite = store.can("write");
    var name = repo.name || "仓库详情";
    var sub = [repo.lang || "未知语言", repo.branch ? "分支 " + repo.branch : "",
      "覆盖率 " + pct(repo.coverage) + "%"].filter(Boolean).join(" · ");

    ui.drawer({
      title: name,
      sub: sub,
      wide: true,
      body: repoDrawerBody(repo),
      footer: '<button type="button" class="btn ghost" data-dr="open">' + ico("external") + "打开仓库</button>" +
        '<button type="button" class="btn ghost" data-dr="clone">' + ico("copy") + "复制 clone 地址</button>" +
        '<span class="spacer"></span>' +
        '<button type="button" class="btn primary" data-dr="build"' +
          (canWrite ? "" : ' disabled title="只读模式 · 无写入权限"') + ">" +
          ico("play") + "触发构建</button>",
      onMount: function (body, close, mask) {
        ui.delegate(mask, "[data-dr]", "click", function (e, btn) {
          var act = btn.getAttribute("data-dr");
          if (act === "open") {
            ui.toast("已在演示环境打开 GitLab · " + name, "ok");
          } else if (act === "clone") {
            ui.copy(cloneUrl(repo), "已复制 clone 地址");
          } else if (act === "build") {
            if (!store.can("write")) { ui.toast("只读模式：当前角色无法触发构建", "warn"); return; }
            ui.toast("已为 " + shortName(name) + " 触发构建（演示）", "ok");
          }
        });
      }
    });
  }

  /* ------------------------------ 构建日志 ------------------------------ */
  function findBuild(id) {
    var list = arr(store.state.builds);
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].id) === String(id)) return list[i];
    }
    return null;
  }

  function buildLogLines(b) {
    var build = b || {};
    var time = build.time ? ui.fmtTime(build.time) : "09:00";
    var tests = build.tests || {};
    var passed = num(tests.passed);
    var failed = num(tests.failed);
    var skipped = num(tests.skipped);
    var repo = build.repo || "—";
    var status = build.status || "unknown";
    var lines = [];

    lines.push({ cls: "dim", text: "[" + time + "] 开始构建 " + (build.id || "build") + " · " + repo });
    lines.push({ cls: "", text: "  → 分支 " + (build.branch || "main") + " · commit " + (build.commit || "—") });
    lines.push({ cls: "", text: "[info] 拉取基础镜像 node:20-alpine" });
    lines.push({ cls: "", text: "[info] 安装依赖 pnpm install --frozen-lockfile" });
    lines.push({ cls: "ok", text: "  ✓ 342 个依赖安装完成" });
    lines.push({ cls: "", text: "[info] 运行 lint 检查" });
    lines.push({ cls: "ok", text: "  ✓ eslint 0 error · 0 warning" });
    lines.push({ cls: "", text: "[info] 运行单元测试" });

    if (failed > 0) {
      lines.push({ cls: "err", text: "  ✕ " + failed + " 个用例失败：" });
      lines.push({ cls: "err", text: "    › charts/tooltip.spec.ts › 浮层定位偏移超出视口" });
      lines.push({ cls: "err", text: "    › dashboard/kpi.spec.ts › 负值格式化异常" });
      lines.push({ cls: "err", text: "    › router/guard.spec.ts › 只读角色误触发跳转" });
    }
    lines.push({
      cls: failed > 0 ? "err" : "ok",
      text: "  " + (failed > 0 ? "✕" : "✓") + " " + passed + " 通过 · " + failed + " 失败 · " + skipped + " 跳过"
    });

    if (status === "running") {
      lines.push({ cls: "", text: "[info] 打包产物 dist/ …" });
      lines.push({ cls: "dim", text: "… 构建仍在进行中，剩余日志将在完成后输出" });
    } else if (status === "failed") {
      lines.push({ cls: "err", text: "[error] 构建失败，未生成可部署产物" });
      lines.push({ cls: "dim", text: "[info] 已通知 #dev-alerts 频道，并保留工作区用于排查" });
    } else {
      lines.push({ cls: "", text: "[info] 打包产物 dist/" });
      lines.push({ cls: "ok", text: "  ✓ 产物已推送 registry.example.com/" + shortName(repo) + ":" + (build.commit || "latest") });
      lines.push({ cls: "dim", text: "[done] 构建成功 · 用时 " + (build.duration || "—") });
    }
    return lines;
  }

  function openBuildLog(id) {
    var build = findBuild(id);
    if (!build) { ui.toast("构建记录不存在或已被清理", "warn"); return; }

    var lines = buildLogLines(build);
    var plain = lines.map(function (l) { return l.text; }).join("\n");
    var logHtml = lines.map(function (l) {
      return '<span class="' + l.cls + '">' + ui.esc(l.text) + "</span>";
    }).join("\n");

    var tests = build.tests || {};
    var canWrite = store.can("write");
    var running = build.status === "running";
    var info = '<div class="eng-kv">' +
      kv("状态", buildBadge(build.status)) +
      kv("分支", '<code class="mono">' + ui.esc(build.branch || "—") + "</code>") +
      kv("耗时", ui.esc(build.duration || "—")) +
      kv("测试", ui.esc(num(tests.passed) + " 通过 / " + num(tests.failed) + " 失败 / " + num(tests.skipped) + " 跳过")) +
    "</div>";

    var body = info +
      '<div class="eng-dsec">' +
        '<div class="eng-dsec-head"><span>构建日志</span><span class="faint">演示数据</span></div>' +
        '<pre class="eng-log">' + logHtml + "</pre>" +
      "</div>";

    ui.drawer({
      title: "构建 #" + buildNo(build),
      sub: (build.repo || "—") + " · " + (build.branch || "—") + " · " + fmtStamp(build.time),
      wide: true,
      body: body,
      footer: '<button type="button" class="btn ghost" data-log="copy">' + ico("copy") + "复制日志</button>" +
        '<span class="spacer"></span>' +
        '<button type="button" class="btn ghost" data-log="close">关闭</button>' +
        '<button type="button" class="btn primary" data-log="retry"' +
          (!canWrite || running ? " disabled" : "") +
          ' title="' + ui.esc(!canWrite ? "只读模式 · 无写入权限" : (running ? "构建进行中" : "重新运行该构建")) + '">' +
          ico("refresh") + "重试</button>",
      onMount: function (drawerBody, close, mask) {
        ui.delegate(mask, "[data-log]", "click", function (e, btn) {
          var act = btn.getAttribute("data-log");
          if (act === "copy") ui.copy(plain, "构建日志已复制");
          else if (act === "close") close();
          else if (act === "retry") retryBuild(build.id);
        });
      }
    });
  }

  /* ------------------------------ 集成入口交互 ------------------------------ */
  function openIntegration(id) {
    var list = arr(store.state.integrations);
    var it = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].id || list[i].name) === String(id)) { it = list[i]; break; }
    }
    if (!it) { ui.toast("该集成已不存在", "warn"); return; }
    if (it.status === "off") {
      ui.toast("「" + (it.name || "该集成") + "」尚未连接，请到「设置 · 数据源」中配置", "warn");
      return;
    }
    ui.toast("正在打开 " + (it.name || "集成") + "（演示环境）", "ok");
  }

  function scrollToIntegrations() {
    var target = document.getElementById("eng-integrations");
    if (!target) return;
    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  /* ------------------------------ 写操作 ------------------------------ */
  function nextBuildNumber(builds) {
    var max = 2841;
    arr(builds).forEach(function (b) {
      var m = String((b && b.id) || "").match(/(\d+)/);
      if (m) max = Math.max(max, parseInt(m[1], 10) || 0);
    });
    return max + 1;
  }

  function commitHash() {
    var hex = "0123456789abcdef";
    var out = "";
    for (var i = 0; i < 6; i++) out += hex.charAt(Math.floor(Math.random() * 16));
    return out;
  }

  function scheduleBuildFinish(buildId) {
    setTimeout(function () {
      var list = arr(store.state.builds);
      var build = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i] && String(list[i].id) === String(buildId)) { build = list[i]; break; }
      }
      if (!build) return;
      build.status = "passed";
      build.duration = "1m 52s";
      build.tests = { passed: 256, failed: 0, skipped: 1 };
      store.addAudit("构建完成", (build.repo || "仓库") + " #" + buildNo(build), "run");
      if (WS.router.current() === "engineering") {
        store.commit("eng-build-done");
      } else {
        // 不在工程页时避免整视图重渲染，仅持久化并给一条全局提示
        store.saveSoon();
        ui.toast("构建 #" + buildNo(build) + " 已完成", "ok");
      }
    }, 3000);
  }

  function triggerBuild() {
    if (!store.can("write")) {
      ui.toast("只读模式：当前角色没有触发构建的权限", "warn");
      return;
    }
    var repos = arr(store.state.repos);
    if (!repos.length) {
      ui.toast("暂无仓库，无法触发构建", "warn");
      return;
    }
    var repo = repos[0] || {};
    var builds = arr(store.state.builds);
    var no = nextBuildNumber(builds);
    var build = {
      id: "b-" + no,
      repo: repo.name || "未命名仓库",
      status: "running",
      branch: repo.branch || "main",
      duration: "0m 12s",
      time: new Date().toISOString(),
      commit: commitHash(),
      tests: { passed: 0, failed: 0, skipped: 0 }
    };
    store.state.builds = [build].concat(builds);
    store.addAudit("触发构建", build.repo + " #" + no, "run");
    store.commit("eng-build-trigger");
    ui.toast("已触发构建 #" + no + "，预计 2 分钟内完成", "ok");
    scheduleBuildFinish(build.id);
  }

  function retryBuild(id) {
    if (!store.can("write")) {
      ui.toast("只读模式：当前角色无法重试构建", "warn");
      return;
    }
    var build = findBuild(id);
    if (!build) { ui.toast("构建记录不存在或已被清理", "warn"); return; }
    if (build.status === "running") { ui.toast("该构建仍在进行中，请稍后再试", "warn"); return; }
    ui.toast("已重新排队构建 #" + buildNo(build) + "（演示环境）", "ok");
  }

  function refreshData() {
    var before = typeof WS.router.lastRenderedAt === "function" ? WS.router.lastRenderedAt() : 0;
    try {
      store.refresh();
      ui.toast("已刷新工程数据", "ok");
    } catch (e) {
      console.warn("[engineering] 刷新失败", e);
      ui.toast("刷新失败，正在使用本地缓存数据", "warn");
    }
    // 宿主若未监听 refresh 事件，兜底重渲染一次当前视图
    if (WS.router.current() === "engineering") {
      setTimeout(function () {
        var after = typeof WS.router.lastRenderedAt === "function" ? WS.router.lastRenderedAt() : 0;
        if (WS.router.current() === "engineering" && after === before) {
          try { WS.router.refresh(); } catch (e) { /* 忽略重渲染异常 */ }
        }
      }, 40);
    }
  }

  /* ------------------------------ 事件绑定 ------------------------------ */
  function runAction(act, id) {
    if (act === "repo") openRepo(id);
    else if (act === "build-log") openBuildLog(id);
    else if (act === "retry") retryBuild(id);
    else if (act === "trigger") triggerBuild();
    else if (act === "refresh") refreshData();
    else if (act === "integrations") scrollToIntegrations();
    else if (act === "integration") openIntegration(id);
  }

  function onViewClick(e) {
    var root = e.currentTarget;
    if (!root || WS.router.current() !== "engineering") return;
    var target = e.target;
    if (!target || typeof target.closest !== "function") return;

    var emptyBtn = target.closest("[data-empty-action]");
    if (emptyBtn && root.contains(emptyBtn)) { triggerBuild(); return; }

    var node = target.closest("[data-eng]");
    if (!node || !root.contains(node)) return;
    runAction(node.getAttribute("data-eng"), node.getAttribute("data-id"));
  }

  function onViewKeydown(e) {
    var key = e.key;
    if (key !== "Enter" && key !== " " && key !== "Spacebar") return;
    var root = e.currentTarget;
    if (!root || WS.router.current() !== "engineering") return;
    var target = e.target;
    if (!target || typeof target.closest !== "function") return;
    var node = target.closest('[data-eng][role="button"]');
    if (!node || !root.contains(node)) return;
    if (e.preventDefault) e.preventDefault();
    runAction(node.getAttribute("data-eng"), node.getAttribute("data-id"));
  }

  function bind(view) {
    if (!view || view.__engBound) return;
    view.__engBound = true;
    view.addEventListener("click", onViewClick);
    view.addEventListener("keydown", onViewKeydown);
  }

  /* ------------------------------ 渲染 ------------------------------ */
  function render(view) {
    if (!view) return;
    var readOnly = store.can("write") ? "" :
      '<div class="callout warn">' + ico("shield") +
        "<div><strong>只读模式</strong> · 当前角色没有写入权限，触发构建、重试等操作已禁用。" +
        "可在「设置 · 成员与权限」中调整。</div></div>";

    view.innerHTML = '<div class="page">' +
      renderHead() +
      readOnly +
      renderStats() +
      renderRepos() +
      renderBuilds() +
      renderDeploys() +
      renderMonitor() +
      renderIntegrations() +
    "</div>";

    bind(view);
  }

  WS.router.register("engineering", {
    title: "工程研发",
    icon: "code",
    group: "资源",
    desc: "仓库、流水线、部署与资源监控",
    render: render,
    mount: bind
  });
})();
