/* ============================================================
 * 像素工作台 · 素材库（媒体资源）模块
 * 依赖：window.WS.store / WS.ui / WS.router
 * 纯前端 classic script，无框架、无构建、无网络请求
 * ============================================================ */
(function () {
  "use strict";

  var WS = window.WS || {};
  var ui = WS.ui;
  var store = WS.store;
  var router = WS.router;
  if (!ui || !store || !router) {
    console.warn("[media] 核心依赖缺失，素材库模块未注册");
    return;
  }

  /* ------------------------------ 常量 ------------------------------ */
  var MAX_EDGE = 1600;            // 压缩最长边
  var QUALITY = 0.82;             // 首轮 JPEG 质量
  var QUALITY_LOW = 0.6;          // 超过 700KB 后的降质质量
  var MAX_DATAURL = 700 * 1024;   // dataURL 字符上限（约 700KB）
  var WARN_CHARS = 3000000;       // 本地缓存接近上限的提示阈值（字符）
  var INTEGRATION_IDS = ["oss", "imagebed", "figma", "gitlab"];

  var PALETTE = [
    ["#1b2a44", "#7c8cff"],
    ["#1f3a3a", "#35d0ba"],
    ["#2b1f3a", "#b18cfa"],
    ["#122c33", "#56b8f5"],
    ["#2f1f33", "#f2637e"],
    ["#2a2620", "#f5b759"],
    ["#1c2740", "#8ea1ff"],
    ["#23301f", "#7ee0b8"]
  ];

  var STATUS = {
    connected: { label: "已连接", cls: "connected" },
    degraded: { label: "降级", cls: "degraded" },
    warning: { label: "告警", cls: "warning" },
    off: { label: "未连接", cls: "off" }
  };

  var ctx = { view: null, root: null, items: {} };
  var warnedSize = false;

  /* ------------------------------ 基础工具 ------------------------------ */
  function st() { return store.state || {}; }
  function uiState() {
    var s = st();
    if (!s.ui || typeof s.ui !== "object") s.ui = {};
    return s.ui;
  }
  function media() {
    var list = st().media;
    if (!Array.isArray(list)) return [];
    return list.filter(function (it) { return it && it.id; });
  }
  function plans() {
    var list = st().plans;
    if (!Array.isArray(list)) return [];
    return list.filter(function (p) { return p && p.id; });
  }
  function integrations() {
    var list = st().integrations;
    if (!Array.isArray(list)) return [];
    return list.filter(function (it) { return it && it.id; });
  }
  function canWrite() {
    try { return !!store.can("write"); } catch (e) { return false; }
  }
  function findPlan(id) {
    if (!id) return null;
    try { return store.findPlan(id); } catch (e) { return null; }
  }
  function esc(v) { return ui.esc(v); }

  function fmtSize(bytes) {
    var b = Number(bytes) || 0;
    if (b < 1024) return (b > 0 ? Math.round(b) : 0) + " B";
    if (b < 1048576) return (b < 10240 ? (b / 1024).toFixed(1) : Math.round(b / 1024)) + " KB";
    if (b < 1073741824) return (b / 1048576).toFixed(1) + " MB";
    return (b / 1073741824).toFixed(1) + " GB";
  }

  function parseSize(v) {
    if (typeof v === "number") return v;
    var m = /([\d.]+)\s*(B|KB|MB|GB|TB)/i.exec(String(v || ""));
    if (!m) return 0;
    var n = parseFloat(m[1]) || 0;
    var unit = String(m[2]).toUpperCase();
    var mul = unit === "B" ? 1 : unit === "KB" ? 1024 : unit === "MB" ? 1048576 :
      unit === "GB" ? 1073741824 : 1099511627776;
    return n * mul;
  }

  /* 真实占用：素材 dataURL（UTF-16）+ 索引元数据的大小，上限取浏览器 localStorage 配额。
     不再写死「18.6GB / 30GB」这类演示数字。 */
  function localBytes() {
    var total = 0;
    media().forEach(function (it) {
      if (!it) return;
      if (it.dataUrl) total += String(it.dataUrl).length * 2;
      total += JSON.stringify({ t: it.title, g: it.tags, u: it.url, n: it.note }).length * 2;
    });
    return total;
  }
  function capBytes() { return (store.STORAGE_CAP || 5 * 1024 * 1024); }
  function usedPct(bytes) {
    return Math.min(100, Math.round(((Number(bytes) || 0) / capBytes()) * 1000) / 10);
  }

  function inMonth(iso, offset) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return false;
    var now = new Date();
    var target = new Date(now.getFullYear(), now.getMonth() + (offset || 0), 1);
    return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
  }
  function monthCount(list, offset) {
    return list.filter(function (it) { return inMonth(it && it.time, offset); }).length;
  }

  function byTimeDesc(a, b) {
    var ta = new Date(a && a.time).getTime() || 0;
    var tb = new Date(b && b.time).getTime() || 0;
    return tb - ta;
  }

  function extLabel(it) {
    var ext = String((it && it.ext) || "").trim();
    if (ext) return ext.toUpperCase();
    return it && it.type === "image" ? "IMG" : "FILE";
  }

  function currentFilter() {
    var u = uiState();
    var raw = String(u.mediaSearch || "");
    return { raw: raw, term: raw.trim().toLowerCase(), type: u.mediaFilter || "all", tag: u.mediaTag || "all" };
  }

  function matches(it, term, type, tag) {
    if (!it) return false;
    if (type !== "all" && it.type !== type) return false;
    if (tag !== "all" && (it.tags || []).indexOf(tag) === -1) return false;
    if (term) {
      var hay = ((it.title || "") + " " + (it.tags || []).join(" ") + " " + (it.ext || "")).toLowerCase();
      if (hay.indexOf(term) === -1) return false;
    }
    return true;
  }

  function tagStats(list) {
    var map = Object.create(null);
    var order = [];
    list.forEach(function (it) {
      (it && it.tags ? it.tags : []).forEach(function (t) {
        var tag = String(t || "").trim();
        if (!tag) return;
        if (!map[tag]) { map[tag] = 0; order.push(tag); }
        map[tag] += 1;
      });
    });
    return order.map(function (t) { return { tag: t, count: map[t] }; })
      .sort(function (a, b) { return b.count - a.count || a.tag.localeCompare(b.tag, "zh"); });
  }

  function syncInfo() {
    var list = integrations().filter(function (it) { return INTEGRATION_IDS.indexOf(it.id) !== -1; });
    var connected = list.filter(function (it) { return it.status === "connected"; }).length;
    var bad = list.filter(function (it) { return it.status === "degraded" || it.status === "warning"; }).length;
    if (!list.length) return { value: "未接入", sub: "接入 OSS 或图床后自动同步素材" };
    if (bad) return { value: "待关注", sub: bad + " 项告警 · " + connected + "/" + list.length + " 已连接" };
    if (connected === list.length) return { value: "正常", sub: "图床与对象存储同步正常" };
    return { value: "部分可用", sub: connected + "/" + list.length + " 已连接" };
  }

  function scrollTo(sel) {
    var node = ctx.root && ctx.root.querySelector(sel);
    if (node && node.scrollIntoView) node.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* ------------------------------ 视图渲染 ------------------------------ */
  function render(view) {
    ctx.view = view;
    ctx.items = {};
    var list = media();
    list.forEach(function (it) { if (it && it.id) ctx.items[it.id] = it; });

    var w = canWrite();
    var total = list.length;
    var images = list.filter(function (it) { return it && it.type === "image"; }).length;
    var files = total - images;
    var bytes = localBytes();
    var tags = tagStats(list);
    var f = currentFilter();

    var page = '<div class="page media-page">';

    /* 页头 */
    page += '<header class="page-head"><div>';
    page += '<div class="eyebrow">ASSET LIBRARY</div>';
    page += '<h1>' + ui.icon("image") + " 素材库 " +
      '<span class="badge accent">' + total + " 项</span>" +
      (w ? "" : '<span class="badge warn dot">只读模式</span>') + "</h1>";
    page += '<div class="sub">图床索引、设计素材与文件预览，支持上传、预览与链接复制。</div>';
    page += '</div><div class="head-actions">';
    if (total) page += '<button type="button" class="btn ghost" data-act="copy-all">' + ui.icon("link") + "复制全部链接</button>";
    if (w) page += '<button type="button" class="btn primary" data-act="upload">' + ui.icon("upload") + "上传素材</button>";
    page += "</div></header>";

    /* 统计条 */
    page += statsHtml({
      total: total, images: images, files: files, bytes: bytes,
      thisMonth: monthCount(list, 0), lastMonth: monthCount(list, -1), sync: syncInfo()
    });

    /* 主体 + 侧栏 */
    page += '<div class="media-layout"><div class="media-main">';
    if (total) page += toolbarHtml(tags, f);
    page += '<div class="section-head media-grid-head">' +
      '<div class="titles"><h2>' + ui.icon("layers") + '<span id="mediaListTitle">全部素材</span></h2>' +
      '<span class="hint" id="mediaCountLabel">共 ' + total + " 项</span></div>" +
      '<span class="hint" id="mediaFilterHint">按上传时间倒序</span>' +
      "</div>";
    page += '<div class="media-grid" id="mediaGrid">' + cardsHtml(list) + "</div>";
    page += '<div class="media-empty" id="mediaNoMatch" hidden>' + ui.empty({
      icon: "search", title: "没有匹配的素材",
      desc: "试试其它关键词或清除筛选", action: "清除筛选"
    }) + "</div>";
    page += '<div class="media-empty" id="mediaNoData"' + (total ? " hidden" : "") + ">" + ui.empty({
      icon: "image",
      title: "素材库还是空的",
      desc: w ? "上传第一张图片或文件，开始建立团队的素材索引" : "当前为只读模式，素材由负责人上传",
      action: w ? "上传素材" : ""
    }) + "</div>";
    page += "</div>";

    page += '<aside class="media-side">' + integrationsHtml() + recentHtml() + quotaHtml(bytes) + "</aside>";
    page += "</div></div>";

    view.innerHTML = page;
    var root = view.querySelector(".media-page");
    ctx.root = root;
    if (!root) return;
    bind(root);
    applyFilters();
    hydrateThumbs(root);
  }

  /* ------------------------------ 片段：统计条 ------------------------------ */
  function statCard(opt) {
    return '<button type="button" class="media-stat" data-act="stat" data-stat="' + opt.key + '">' +
      '<span class="media-stat-top">' + ui.icon(opt.icon) + "<span>" + esc(opt.label) + "</span></span>" +
      '<span class="media-stat-value' + (opt.text ? " is-text" : "") + '">' + esc(opt.value) +
      (opt.unit ? '<span class="unit">' + esc(opt.unit) + "</span>" : "") + "</span>" +
      '<span class="media-stat-sub">' + esc(opt.sub) + "</span>" +
      "</button>";
  }

  function statsHtml(info) {
    var delta = info.thisMonth - info.lastMonth;
    var deltaText = delta === 0 ? "与上月持平" : (delta > 0 ? "较上月 +" + delta : "较上月 " + delta);
    var pct = usedPct(info.bytes);
    return '<div class="media-stats">' +
      statCard({
        key: "total", icon: "image", label: "素材总数", value: String(info.total), unit: "项",
        sub: "图片 " + info.images + " · 文件 " + info.files
      }) +
      statCard({
        key: "month", icon: "plus", label: "本月新增", value: String(info.thisMonth), unit: "项",
        sub: deltaText
      }) +
      statCard({
        key: "storage", icon: "database", label: "本机占用", value: fmtSize(info.bytes), unit: "",
        sub: "索引 " + info.total + " 项 · 上限 " + fmtSize(capBytes()) + " · 已用 " + pct + "%"
      }) +
      statCard({
        key: "sync", icon: "globe", label: "图床 / OSS 同步", value: info.sync.value,
        text: true, unit: "", sub: info.sync.sub
      }) +
      "</div>";
  }

  /* ------------------------------ 片段：工具条 ------------------------------ */
  function toolbarHtml(tags, f) {
    var chips = '<button type="button" class="chip' + (f.tag === "all" ? " active" : "") + '" data-act="tag" data-tag="all">全部标签</button>';
    chips += tags.map(function (t) {
      return '<button type="button" class="chip' + (f.tag === t.tag ? " active" : "") + '" data-act="tag" data-tag="' + esc(t.tag) + '">' +
        esc(t.tag) + '<span class="count">' + t.count + "</span></button>";
    }).join("");

    var segs = [
      { id: "all", label: "全部", icon: "layers" },
      { id: "image", label: "图片", icon: "image" },
      { id: "file", label: "文件", icon: "file-text" }
    ].map(function (s) {
      return '<button type="button" class="' + (f.type === s.id ? "active" : "") + '" data-act="filter" data-filter="' + s.id + '">' +
        ui.icon(s.icon) + esc(s.label) + "</button>";
    }).join("");

    return '<div class="card tight media-toolbar">' +
      '<div class="search-box media-search">' + ui.icon("search") +
      '<input id="mediaSearchInput" type="text" placeholder="搜索素材标题、标签或格式…" autocomplete="off" aria-label="搜索素材" value="' + esc(uiState().mediaSearch || "") + '" />' +
      '<button type="button" class="clear" data-act="clear-search" aria-label="清除搜索">' + ui.icon("x") + "</button>" +
      "</div>" +
      '<div class="segmented" role="group" aria-label="按类型筛选">' + segs + "</div>" +
      "</div>" +
      '<div class="media-tagrow"><span class="media-tagrow-label">标签</span><div class="chip-row">' + chips + "</div></div>";
  }

  /* ------------------------------ 片段：画廊 ------------------------------ */
  function cardsHtml(list) {
    var sorted = list.slice().sort(byTimeDesc);
    return sorted.map(cardHtml).join("");
  }

  function actionsHtml(it, w) {
    var id = esc(it.id);
    var html = '<button type="button" class="media-act" data-act="preview" data-id="' + id + '" title="预览" aria-label="预览">' + ui.icon("eye") + "</button>" +
      '<button type="button" class="media-act" data-act="copy" data-id="' + id + '" title="复制链接" aria-label="复制链接">' + ui.icon("link") + "</button>" +
      '<button type="button" class="media-act" data-act="download" data-id="' + id + '" title="下载" aria-label="下载">' + ui.icon("download") + "</button>";
    if (w) html += '<button type="button" class="media-act danger" data-act="delete" data-id="' + id + '" title="删除" aria-label="删除">' + ui.icon("trash") + "</button>";
    return html;
  }

  function cardHtml(it) {
    if (!it) return "";
    var w = canWrite();
    var plan = findPlan(it.planId);
    var allTags = Array.isArray(it.tags) ? it.tags : [];
    var tags = allTags.slice(0, 3);
    var extra = allTags.length - tags.length;
    var c1 = it.c1 || "#1b2a44";
    var c2 = it.c2 || "#7c8cff";

    var html = '<article class="media-card card hover" data-media-id="' + esc(it.id) + '" tabindex="0" aria-label="预览 ' + esc(it.title || "素材") + '">';
    html += '<div class="media-thumb" style="--m-c1:' + esc(c1) + ";--m-c2:" + esc(c2) + '">';
    if (hasImage(it)) html += '<img class="media-img" alt="" data-thumb="' + esc(it.id) + '" />';
    html += '<span class="media-tex" aria-hidden="true"></span>';
    html += '<span class="media-glyph" aria-hidden="true">' + ui.icon(it.icon || (it.type === "image" ? "image" : "file-text")) + "</span>";
    html += '<span class="badge media-ext">' + esc(extLabel(it)) + "</span>";
    html += '<div class="media-actions">' + actionsHtml(it, w) + "</div>";
    html += "</div>";
    html += '<div class="media-body">';
    html += '<h3 class="media-title" title="' + esc(it.title || "未命名素材") + '">' + esc(it.title || "未命名素材") + "</h3>";
    html += '<div class="media-meta">' +
      '<span class="num">' + esc(it.size || "—") + "</span>" +
      '<span class="dot-sep" aria-hidden="true">·</span>' +
      "<span>" + esc(ui.timeAgo(it.time)) + "</span>" +
      (plan ? '<span class="media-plan" title="' + esc(plan.name) + '">' + ui.planDot(plan.color) +
        "<span>" + esc(plan.short || plan.name) + "</span></span>" : "") +
      "</div>";
    if (tags.length || extra > 0) {
      html += '<div class="media-tags">' + tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") +
        (extra > 0 ? '<span class="tag">+' + extra + "</span>" : "") + "</div>";
    }
    html += "</div></article>";
    return html;
  }

  /* ------------------------------ 片段：侧栏 ------------------------------ */
  function intRow(it) {
    var stt = STATUS[it.status] || STATUS.off;
    return '<div class="media-int">' +
      '<span class="media-int-ic">' + ui.icon(it.icon || "globe") + "</span>" +
      '<div class="media-int-main">' +
      '<div class="media-int-title"><strong>' + esc(it.name || it.id) + "</strong>" +
      '<span class="media-int-status"><i class="media-dot ' + stt.cls + '"></i>' + esc(stt.label) + "</span></div>" +
      '<div class="media-int-desc" title="' + esc(it.desc || "") + '">' + esc(it.desc || "—") + "</div>" +
      "</div>" +
      '<button type="button" class="btn xs ghost media-int-open" data-act="open-int" data-int="' + esc(it.id) + '" title="打开 ' + esc(it.name || "") + '">' +
      ui.icon("external") + "打开</button>" +
      "</div>";
  }

  function integrationsHtml() {
    var list = integrations().filter(function (it) { return INTEGRATION_IDS.indexOf(it.id) !== -1; });
    var body = list.length ? list.map(intRow).join("") : ui.empty({
      icon: "globe", title: "尚未接入外部存储",
      desc: "连接 OSS、图床或设计工具后，素材索引会自动同步", size: "sm"
    });
    return '<section class="card media-side-card" id="mediaIntegrations">' +
      '<div class="card-head"><h3>' + ui.icon("globe") + "外部集成</h3><span class=\"spacer\"></span>" +
      '<span class="badge">' + list.length + " 个</span></div>" +
      '<div class="card-body media-int-list">' + body + "</div></section>";
  }

  function recentHtml() {
    var list = media().slice().sort(byTimeDesc).slice(0, 4);
    var body = list.length ? list.map(function (it) {
      var c1 = it.c1 || "#1b2a44";
      var c2 = it.c2 || "#7c8cff";
      return '<button type="button" class="media-recent" data-act="preview" data-id="' + esc(it.id) + '">' +
        '<span class="media-recent-thumb" style="--m-c1:' + esc(c1) + ";--m-c2:" + esc(c2) + '">' +
        (hasImage(it) ? '<img alt="" data-thumb="' + esc(it.id) + '" />' : "") +
        '<span class="media-recent-glyph" aria-hidden="true">' + ui.icon(it.icon || "image") + "</span>" +
        "</span>" +
        '<span class="media-recent-main"><strong>' + esc(it.title || "未命名素材") + "</strong>" +
        "<span>" + esc(ui.timeAgo(it.time)) + " · " + esc(it.size || "—") + "</span></span>" +
        ui.icon("chevron-right") +
        "</button>";
    }).join("") : ui.empty({ icon: "clock", title: "还没有上传记录", desc: "上传素材后会在这里显示最近 4 项", size: "sm" });
    return '<section class="card media-side-card">' +
      '<div class="card-head"><h3>' + ui.icon("clock") + "最近上传</h3><span class=\"spacer\"></span>" +
      '<span class="badge">' + Math.min(4, media().length) + "</span></div>" +
      '<div class="card-body media-recent-list">' + body + "</div></section>";
  }

  function quotaHtml(bytes) {
    var pct = usedPct(bytes);
    var used = fmtSize(bytes);
    var cap = fmtSize(capBytes());
    var hint = pct >= 80
      ? "接近浏览器本机存储上限，建议先下载备份、或清理不再使用的素材。"
      : (isServer() ? "素材文件保存在服务端 uploads/ 目录，浏览器只保留索引与路径。"
        : "素材以 dataURL 形式保存在本机浏览器里，换设备前请先在设置页导出备份。");
    return '<section class="card media-side-card" id="mediaQuota">' +
      '<div class="card-head"><h3>' + ui.icon("database") + "本机存储</h3><span class=\"spacer\"></span>" +
      '<span class="badge' + (pct >= 80 ? " warn" : "") + '">' + pct + "%</span></div>" +
      '<div class="card-body">' +
      '<div class="progress' + (pct >= 80 ? " warn" : "") + '"><i style="width:' + Math.max(1, pct) + '%"></i></div>' +
      '<div class="media-quota-row"><span class="num">' + used + " / " + cap + "</span>" +
      '<span class="muted">素材索引 ' + media().length + " 项</span></div>" +
      '<p class="media-quota-hint">' + esc(hint) + "</p>" +
      '<button type="button" class="btn sm block" data-act="quota-help">' + ui.icon("settings") + "存储与备份</button>" +
      "</div></section>";
  }

  /* ------------------------------ 局部筛选 ------------------------------ */
  function applyFilters() {
    var root = ctx.root;
    if (!root) return;
    var f = currentFilter();
    var cards = ui.$$(".media-card", root);
    var visible = 0;
    cards.forEach(function (card) {
      var it = ctx.items[card.getAttribute("data-media-id")];
      var ok = matches(it, f.term, f.type, f.tag);
      if (ok) { card.hidden = false; visible += 1; } else { card.hidden = true; }
    });

    var total = media().length;
    ui.$$('[data-act="filter"]', root).forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-filter") === f.type);
    });
    ui.$$('[data-act="tag"]', root).forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-tag") === f.tag);
    });

    var label = root.querySelector("#mediaCountLabel");
    if (label) {
      label.textContent = (f.term || f.type !== "all" || f.tag !== "all")
        ? "筛选出 " + visible + " / " + total + " 项"
        : "共 " + total + " 项";
    }
    var title = root.querySelector("#mediaListTitle");
    if (title) title.textContent = f.type === "image" ? "图片素材" : f.type === "file" ? "文件素材" : "全部素材";

    var hint = root.querySelector("#mediaFilterHint");
    if (hint) {
      var parts = [];
      if (f.raw.trim()) parts.push("关键词「" + f.raw.trim() + "」");
      if (f.type !== "all") parts.push(f.type === "image" ? "仅图片" : "仅文件");
      if (f.tag !== "all") parts.push("标签「" + f.tag + "」");
      hint.textContent = parts.length ? parts.join(" · ") : "按上传时间倒序";
    }

    var grid = root.querySelector("#mediaGrid");
    if (grid) grid.hidden = visible === 0;
    var noMatch = root.querySelector("#mediaNoMatch");
    if (noMatch) noMatch.hidden = !(total > 0 && visible === 0);
    var noData = root.querySelector("#mediaNoData");
    if (noData) noData.hidden = total > 0;
  }

  function hydrateThumbs(root) {
    ui.$$("img[data-thumb]", root).forEach(function (img) {
      var it = ctx.items[img.getAttribute("data-thumb")];
      if (!it) return;
      var src = imgSrc(it);
      if (!src) { img.remove(); return; }
      img.addEventListener("load", function () { img.classList.add("is-loaded"); });
      img.addEventListener("error", function () { img.remove(); });
      img.src = src;
    });
  }

  /* ------------------------------ 事件绑定 ------------------------------ */
  function bind(root) {
    root.addEventListener("click", onRootClick);
    root.addEventListener("input", onRootInput);
    root.addEventListener("keydown", onRootKeydown);
  }

  function onRootClick(e) {
    var emptyBtn = e.target.closest("[data-empty-action]");
    if (emptyBtn && ctx.root && ctx.root.contains(emptyBtn)) {
      e.preventDefault();
      var inNoMatch = emptyBtn.closest("#mediaNoMatch");
      if (inNoMatch) {
        clearFilters();
      } else if (canWrite()) {
        openUpload();
      } else {
        clearFilters();
      }
      return;
    }

    var actEl = e.target.closest("[data-act]");
    if (actEl && ctx.root && ctx.root.contains(actEl)) {
      e.preventDefault();
      handleAction(actEl);
      return;
    }

    var card = e.target.closest(".media-card");
    if (card && ctx.root && ctx.root.contains(card)) {
      var it = ctx.items[card.getAttribute("data-media-id")];
      if (it) openPreview(it);
    }
  }

  function onRootInput(e) {
    var input = e.target.closest("#mediaSearchInput");
    if (!input) return;
    uiState().mediaSearch = input.value;
    applyFilters();
    store.saveSoon();
  }

  function onRootKeydown(e) {
    if (e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
    var card = e.target.closest(".media-card");
    if (!card || e.target !== card) return;
    e.preventDefault();
    var it = ctx.items[card.getAttribute("data-media-id")];
    if (it) openPreview(it);
  }

  function handleAction(el) {
    var act = el.getAttribute("data-act");
    var id = el.getAttribute("data-id");
    var it = id ? (ctx.items[id] || store.findMedia(id)) : null;
    switch (act) {
      case "upload": openUpload(); break;
      case "copy-all": copyAllLinks(); break;
      case "clear-search": clearSearch(); break;
      case "clear-filters": clearFilters(); break;
      case "preview": if (it) openPreview(it); break;
      case "copy": if (it) copyLink(it); break;
      case "download": if (it) downloadItem(it); break;
      case "delete": if (it) askDelete(it); break;
      case "filter": setType(el.getAttribute("data-filter")); break;
      case "tag": setTag(el.getAttribute("data-tag") || "all"); break;
      case "stat": statClick(el.getAttribute("data-stat")); break;
      case "open-int": openIntegration(el.getAttribute("data-int")); break;
      case "quota-help": ui.toast("配额与清理入口位于「设置与审计 · 存储」（演示）", "info"); break;
    }
  }

  function setType(value) {
    if (["all", "image", "file"].indexOf(value) === -1) return;
    uiState().mediaFilter = value;
    applyFilters();
    store.saveSoon();
  }

  function setTag(value) {
    uiState().mediaTag = value || "all";
    applyFilters();
    store.saveSoon();
  }

  function clearSearch() {
    uiState().mediaSearch = "";
    var input = ctx.root && ctx.root.querySelector("#mediaSearchInput");
    if (input) { input.value = ""; input.focus(); }
    applyFilters();
    store.saveSoon();
  }

  function clearFilters() {
    var u = uiState();
    u.mediaSearch = "";
    u.mediaFilter = "all";
    u.mediaTag = "all";
    var input = ctx.root && ctx.root.querySelector("#mediaSearchInput");
    if (input) input.value = "";
    applyFilters();
    store.saveSoon();
  }

  function statClick(key) {
    if (key === "total") {
      clearFilters();
      scrollTo("#mediaGrid");
    } else if (key === "month") {
      ui.toast("本月新增 " + monthCount(media(), 0) + " 项素材", "info");
    } else if (key === "storage") {
      scrollTo("#mediaQuota");
        ui.toast("已用 " + fmtSize(localBytes()) + " / " + fmtSize(capBytes()) + "（浏览器本机存储）", "info");
    } else if (key === "sync") {
      scrollTo("#mediaIntegrations");
    }
  }

  function openIntegration(id) {
    var it = integrations().filter(function (x) { return x.id === id; })[0];
    var name = it ? it.name : id;
    if (id === "imagebed") {
      ui.copy("https://img.example.com", "图床地址已复制：https://img.example.com");
      return;
    }
    ui.toast("正在打开 " + name + "（演示环境不会真正跳转）", "info");
  }

  /* ------------------------------ 复制 / 下载 / 删除 ------------------------------ */
  function copyLink(it) {
    if (!it) return;
    var url = (isServerItem(it) ? location.origin : "") + (it.url || ("local://" + it.id));
    ui.copy(url, "链接已复制");
  }

  function copyAllLinks() {
    var f = currentFilter();
    var list = media().filter(function (it) { return matches(it, f.term, f.type, f.tag); });
    if (!list.length) { ui.toast("当前筛选下没有可复制的素材", "warn"); return; }
    var text = list.map(function (it) { return (isServerItem(it) ? location.origin : "") + (it.url || ("local://" + it.id)); }).join("\n");
    ui.copy(text, "已复制 " + list.length + " 条素材链接");
  }

  function safeName(title) {
    var name = String(title || "素材").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
    return (name || "素材").slice(0, 60);
  }

  function downloadItem(it) {
    if (!it) return;
    var src = imgSrc(it);
    if (src) {
      var a = document.createElement("a");
      a.href = src;
      a.download = safeName(it.title) + "." + String(it.ext || "jpg").toLowerCase();
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      a.remove();
      ui.toast("已开始下载「" + safeName(it.title) + "」", "ok");
    } else {
      ui.toast("演示数据无实体文件", "warn");
    }
  }

  function askDelete(it) {
    if (!canWrite()) { ui.toast("只读模式下无法删除素材", "warn"); return; }
    if (!it) return;
    var serverItem = isServer() && /^\/uploads\//.test(String(it.url || ""));
    ui.confirm({
      title: "删除素材",
      message: "确认删除「" + (it.title || "未命名素材") + "」？" +
        (serverItem ? "记录会从数据库删除，服务端 uploads/ 里的文件也会一并删除。" : "删除后不可恢复，本地缓存的文件也会一并移除。"),
      okText: "删除",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      var s = st();
      if (!Array.isArray(s.media)) return;
      var idx = -1;
      for (var i = 0; i < s.media.length; i++) {
        if (s.media[i] && s.media[i].id === it.id) { idx = i; break; }
      }
      if (idx === -1) return;
      s.media.splice(idx, 1);
      try {
        store.addAudit("删除素材", it.title || it.id, "delete");
        store.commit("media-change");
      } catch (err) {
        ui.toast("保存失败：浏览器本地存储空间不足", "error");
      }
      ui.toast("已删除「" + (it.title || "素材") + "」", "ok");
      if (serverItem) {
        WS.api.mediaDelete(it.url).then(function (r) {
          if (r && r.freed) ui.toast("已释放服务端文件空间 " + Math.max(1, Math.round(r.freed / 1024)) + " KB", "info");
        }).catch(function (err) {
          ui.toast("记录已删除，但服务端文件删除失败：" + (err && err.message ? err.message : err), "warn");
        });
      }
    });
  }

  /* ------------------------------ 预览 ------------------------------ */
  function openPreview(it) {
    if (!it) return;
    var plan = findPlan(it.planId);
    var tags = Array.isArray(it.tags) ? it.tags : [];
    var c1 = it.c1 || "#1b2a44";
    var c2 = it.c2 || "#7c8cff";
    var timeText = ui.fmtDate(it.time) + " " + ui.fmtTime(it.time);

    var stage = '<div class="media-preview-stage" style="--m-c1:' + esc(c1) + ";--m-c2:" + esc(c2) + '">' +
      '<span class="media-tex" aria-hidden="true"></span>' +
      '<span class="media-glyph lg" aria-hidden="true">' + ui.icon(it.icon || (it.type === "image" ? "image" : "file-text")) + "</span>" +
      (hasImage(it) ? '<img class="media-preview-img" alt="" />' : "") +
      "</div>";

    var rows = [
      ["格式", extLabel(it)],
      ["大小", it.size || "—"],
      ["类型", it.type === "image" ? "图片素材" : "文件"],
      ["上传时间", timeText],
      ["关联企划", plan ? plan.name : "未关联企划"]
    ];

    var srcBadge;
    if (it.dataUrl) srcBadge = '<span class="badge ok dot">本地文件</span>';
    else if (isServerItem(it)) srcBadge = '<span class="badge ok dot">服务端文件</span>';
    else if (/^https?:/i.test(String(it.url || ""))) srcBadge = '<span class="badge">链接素材</span>';
    else srcBadge = '<span class="badge">仅元数据</span>';

    var side = '<div class="media-preview-side">' +
      '<div class="row wrap media-preview-badges">' +
      '<span class="badge accent">' + esc(extLabel(it)) + "</span>" +
      '<span class="badge">' + esc(it.size || "—") + "</span>" +
      srcBadge +
      "</div>" +
      '<h2 class="media-preview-title">' + esc(it.title || "未命名素材") + "</h2>" +
      '<div class="media-kv">' + rows.map(function (r) {
        return '<div class="media-kv-row"><span>' + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></div>";
      }).join("") + "</div>" +
      (tags.length ? '<div class="media-preview-tags"><span class="media-preview-label">标签</span><div class="chip-row">' +
        tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") + "</div></div>" : "") +
      '<div class="media-preview-url"><span class="media-preview-label">外链</span>' +
      '<div class="media-url"><code title="' + esc(it.url || "") + '">' + esc(it.url || "未生成外链") + "</code>" +
      '<button type="button" class="icon-btn" data-preview-copy aria-label="复制链接">' + ui.icon("copy") + "</button></div></div>" +
      "</div>";

    var modal = ui.modal({
      title: "素材预览",
      sub: esc(extLabel(it)) + " · " + esc(it.size || "—"),
      size: "wide",
      body: '<div class="media-preview">' + stage + side + "</div>",
      actions: [
        { label: "复制链接", icon: "link", kind: "ghost", close: false, onClick: function () { copyLink(it); } },
        { label: "下载", icon: "download", kind: "ghost", close: false, onClick: function () { downloadItem(it); } },
        { label: "关闭", kind: "primary" }
      ]
    });

    var copyBtn = modal.el.querySelector("[data-preview-copy]");
    if (copyBtn) copyBtn.addEventListener("click", function () { copyLink(it); });

    var img = modal.el.querySelector(".media-preview-img");
    if (img) {
      var psrc = imgSrc(it);
      if (!psrc) { img.remove(); }
      else {
        img.addEventListener("load", function () { img.classList.add("is-loaded"); });
        img.addEventListener("error", function () { img.remove(); });
        img.src = psrc;
      }
    }
  }

  /* ------------------------------ 上传 ------------------------------ */
  /* ------------------------------ 服务端素材（落盘 uploads/，state 只存路径） ------------------------------ */
  function isServer() { return !!(WS.api && WS.api.mode === "server"); }

  function isServerItem(it) { return !!(it && /^\/uploads\//.test(String(it.url || ""))); }

  function imgSrc(it) { return (it && (it.dataUrl || it.url)) || ""; }

  function hasImage(it) {
    var src = imgSrc(it);
    return !!src && String(src).indexOf("local://") !== 0;
  }

  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl).split(",");
    var mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/jpeg";
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function uploadFileName(base, ext) {
    var safe = String(base || "file").replace(/[\\/:*?"<>|]+/g, "-").trim().slice(0, 48) || "file";
    return safe + ext;
  }

  function isImageFile(file) {
    var type = String((file && file.type) || "");
    if (type.indexOf("image/") === 0) return true;
    return /\.(png|jpe?g|gif|webp|bmp|avif|svg|heic|heif)$/i.test(String(file && file.name));
  }

  function fileExt(file) {
    var name = String((file && file.name) || "");
    var m = /\.([a-z0-9]{1,6})$/i.exec(name);
    if (m) return m[1].toUpperCase();
    var type = String((file && file.type) || "");
    if (type.indexOf("image/") === 0) return type.slice(6).toUpperCase().replace("JPEG", "JPG");
    return "FILE";
  }

  function baseName(name) {
    var n = String(name || "").replace(/\.[^./\\]+$/, "").trim();
    if (!n) n = "未命名素材";
    return n.slice(0, 80);
  }

  function dataUrlBytes(dataUrl) {
    var str = String(dataUrl || "");
    var comma = str.indexOf(",");
    var body = comma >= 0 ? str.slice(comma + 1) : str;
    return Math.round(body.length * 0.75);
  }

  function parseTags(value) {
    var out = [];
    var seen = Object.create(null);
    String(value || "").split(/[,，、;；\s]+/).forEach(function (t) {
      var tag = t.trim();
      if (!tag) return;
      var key = tag.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      if (out.length < 6) out.push(tag.slice(0, 12));
    });
    return out;
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("文件读取失败")); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("图片无法解析")); };
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            if (!w || !h) { reject(new Error("图片尺寸异常")); return; }
            var scale = Math.min(1, MAX_EDGE / Math.max(w, h));
            var tw = Math.max(1, Math.round(w * scale));
            var th = Math.max(1, Math.round(h * scale));
            var canvas = document.createElement("canvas");
            canvas.width = tw;
            canvas.height = th;
            var c2d = canvas.getContext("2d");
            if (!c2d) { reject(new Error("无法创建画布")); return; }
            c2d.fillStyle = "#ffffff";
            c2d.fillRect(0, 0, tw, th);
            c2d.imageSmoothingEnabled = true;
            c2d.imageSmoothingQuality = "high";
            c2d.drawImage(img, 0, 0, tw, th);

            var dataUrl = canvas.toDataURL("image/jpeg", QUALITY);
            var reduced = false;
            if (dataUrl.length > MAX_DATAURL) {
              dataUrl = canvas.toDataURL("image/jpeg", QUALITY_LOW);
              reduced = true;
            }
            resolve({
              dataUrl: dataUrl,
              width: tw,
              height: th,
              reduced: reduced,
              tooLarge: dataUrl.length > MAX_DATAURL,
              bytes: dataUrlBytes(dataUrl)
            });
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function buildItem(file, dataUrl, tags, planId, bytes, remote) {
    var id = store.uid("m");
    var palette = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    remote = remote || {};
    var isImg = !!(dataUrl || remote.image);
    return {
      id: id,
      title: baseName(file && file.name),
      type: isImg ? "image" : "file",
      ext: fileExt(file),
      size: fmtSize(bytes || (file && file.size) || 0),
      tags: tags.slice(),
      time: new Date().toISOString(),
      c1: palette[0],
      c2: palette[1],
      icon: isImg ? "image" : "file-text",
      url: remote.url || ("local://" + id),
      path: remote.path || undefined,
      planId: planId || null,
      dataUrl: dataUrl || undefined
    };
  }

  function addItem(item) {
    var s = st();
    if (!Array.isArray(s.media)) s.media = [];
    s.media.unshift(item);
    try {
      store.addAudit("上传素材", item.title || item.id, "upload");
      store.commit("media-change");
    } catch (err) {
      ui.toast("本地存储写入失败（可能超出浏览器配额），素材仅保留在内存中", "error");
    }
    if (item.dataUrl && !warnedSize) {
      try {
        if (JSON.stringify(st()).length > WARN_CHARS) {
          warnedSize = true;
          ui.toast("本地存储接近上限，后续上传可能无法保存，请清理过期素材", "warn");
        }
      } catch (e) { /* 序列化失败不影响主流程 */ }
    }
  }

  function openUpload() {
    if (!canWrite()) { ui.toast("只读模式下无法上传素材", "warn"); return; }

    var planOptions = '<option value="">不关联企划</option>' + plans().map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.name) + "</option>";
    }).join("");

    var body = ui.el(
      '<div class="media-upload">' +
      '<div class="media-drop" id="mediaDrop" tabindex="0" role="button" aria-label="选择或拖拽文件">' +
      ui.icon("upload") +
      "<strong>拖拽文件到此处，或点击选择</strong>" +
      "<span>图片会自动压缩至最长边 1600px（JPEG 质量 0.82，超出 700KB 再降质 0.6）；" + (isServer() ? "PDF、ZIP 等文件原样保存到服务端 uploads/" : "PDF、ZIP 等文件仅登记元数据") + "</span>" +
      "</div>" +
      '<input type="file" id="mediaFileInput" multiple accept="image/*,.pdf,.zip,.md,.txt,.psd,.ai,.fig,.bin" hidden />' +
      '<div class="media-upload-opts">' +
      '<div class="field"><label for="mediaUploadTags">标签</label>' +
      '<input class="input" id="mediaUploadTags" type="text" placeholder="用逗号分隔，例如 品牌, KV" autocomplete="off" />' +
      '<span class="hint">最多 6 个，用于后续筛选</span></div>' +
      '<div class="field"><label for="mediaUploadPlan">关联企划</label>' +
      '<select class="select" id="mediaUploadPlan">' + planOptions + "</select>" +
      '<span class="hint">用于归档与卡片着色</span></div>' +
      "</div>" +
      '<div class="media-upload-list" id="mediaUploadList" aria-live="polite"></div>' +
      "</div>"
    );

    var modal = ui.modal({
      title: "上传素材",
      sub: isServer() ? "图片压缩后上传到服务端 uploads/ 目录；其它文件也原样保存到服务端" : "图片压缩后保存在本地缓存（localStorage）；其它文件只记录元数据",
      size: "wide",
      body: body,
      actions: [
        { label: "选择文件", icon: "upload", kind: "ghost", close: false, onClick: function () { pickFiles(); } },
        { label: "完成", kind: "primary" }
      ]
    });

    var input = modal.el.querySelector("#mediaFileInput");
    var drop = modal.el.querySelector("#mediaDrop");
    var listBox = modal.el.querySelector("#mediaUploadList");
    var chain = Promise.resolve();

    function pickFiles() { if (input) input.click(); }

    if (drop) {
      drop.addEventListener("click", pickFiles);
      drop.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
          e.preventDefault();
          pickFiles();
        }
      });
      ["dragenter", "dragover"].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
          e.preventDefault();
          drop.classList.add("is-over");
        });
      });
      ["dragleave", "dragend"].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
          if (ev === "dragleave" && e.relatedTarget && drop.contains(e.relatedTarget)) return;
          drop.classList.remove("is-over");
        });
      });
      drop.addEventListener("drop", function (e) {
        e.preventDefault();
        drop.classList.remove("is-over");
        if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
      });
    }
    if (input) {
      input.addEventListener("change", function () {
        handleFiles(input.files);
        input.value = "";
      });
    }

    function handleFiles(fileList) {
      var files = Array.prototype.slice.call(fileList || []).filter(function (f) { return f && f.size != null; });
      if (!files.length) { ui.toast("没有可上传的文件", "warn"); return; }
      var tags = parseTags(modal.el.querySelector("#mediaUploadTags") ? modal.el.querySelector("#mediaUploadTags").value : "");
      var planEl = modal.el.querySelector("#mediaUploadPlan");
      var planId = planEl && planEl.value ? planEl.value : null;
      files.forEach(function (file) { queueFile(file, tags, planId); });
    }

    function queueFile(file, tags, planId) {
      var row = document.createElement("div");
      row.className = "media-up-item";
      row.innerHTML = '<span class="media-up-ic">' + ui.icon(isImageFile(file) ? "image" : "file-text") + "</span>" +
        '<span class="media-up-name" title="' + esc(file.name) + '">' + esc(file.name) + "</span>" +
        '<span class="media-up-size">' + esc(fmtSize(file.size)) + "</span>" +
        '<span class="media-up-status">处理中…</span>';
      listBox.appendChild(row);
      listBox.scrollTop = listBox.scrollHeight;
      var statusEl = row.querySelector(".media-up-status");

      chain = chain.then(function () {
        return importFile(file, tags, planId, row, statusEl);
      }).catch(function (err) {
        row.classList.add("error");
        if (statusEl) statusEl.textContent = "处理失败";
        console.error("[media] 上传处理异常", err);
      });
    }
  }

  function importFile(file, tags, planId, row, statusEl) {
    var server = isServer();

    /* 非图片：服务端模式原样上传到 uploads/，本地模式只登记元数据 */
    if (!isImageFile(file)) {
      if (!server) {
        addItem(buildItem(file, null, tags, planId, file.size));
        row.classList.add("done");
        if (statusEl) statusEl.textContent = "已登记元数据（本地模式）";
        ui.toast("「" + baseName(file.name) + "」只登记了元数据；服务端模式会保存原文件", "warn");
        return Promise.resolve();
      }
      if (statusEl) statusEl.textContent = "上传中…";
      return WS.api.uploadMedia(file).then(function (up) {
        addItem(buildItem(file, null, tags, planId, up.size, { url: up.url, path: up.path, image: false }));
        row.classList.add("done");
        if (statusEl) statusEl.textContent = "已保存到服务端 · " + fmtSize(up.size);
        ui.toast("「" + baseName(file.name) + "」已保存到服务端 uploads/", "ok");
      }).catch(function (err) {
        row.classList.add("error");
        if (statusEl) statusEl.textContent = "上传失败";
        ui.toast("「" + baseName(file.name) + "」上传失败：" + ((err && err.message) || "未知错误"), "error");
      });
    }

    if (statusEl) statusEl.textContent = "压缩中…";
    return compressImage(file).then(function (res) {
      if (res.tooLarge) {
        row.classList.add("error");
        if (statusEl) statusEl.textContent = "超过 700KB，已拒绝";
        ui.toast("「" + baseName(file.name) + "」压缩后仍超过 700KB，请先裁剪", "warn");
        return;
      }
      if (!server) {
        addItem(buildItem(file, res.dataUrl, tags, planId, res.bytes));
        row.classList.add("done");
        if (statusEl) statusEl.textContent = "已保存 · " + fmtSize(res.bytes) + (res.reduced ? "（已降质）" : "");
        if (res.reduced) ui.toast("「" + baseName(file.name) + "」已降质到 0.6 质量压缩", "warn");
        ui.toast("「" + baseName(file.name) + "」已上传", "ok");
        return;
      }
      if (statusEl) statusEl.textContent = "上传到服务端…";
      var blob = dataUrlToBlob(res.dataUrl);
      var payload = new File([blob], uploadFileName(baseName(file.name), ".jpg"), { type: "image/jpeg" });
      return WS.api.uploadMedia(payload).then(function (up) {
        addItem(buildItem(file, null, tags, planId, up.size, { url: up.url, path: up.path, image: true }));
        row.classList.add("done");
        if (statusEl) statusEl.textContent = "已保存到服务端 · " + fmtSize(up.size);
        ui.toast("「" + baseName(file.name) + "」已保存到服务端 uploads/", "ok");
      });
    }).catch(function (err) {
      row.classList.add("error");
      if (statusEl) statusEl.textContent = "上传失败";
      ui.toast("「" + baseName(file.name) + "」上传失败：" + ((err && err.message) || "未知错误"), "error");
    });
  }

  /* ------------------------------ 注册视图 ------------------------------ */
  router.register("media", {
    title: "素材库",
    icon: "image",
    group: "资源",
    desc: "图床索引、图集与文件预览",
    render: render
  });
})();
