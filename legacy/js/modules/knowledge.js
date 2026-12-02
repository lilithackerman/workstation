/* ============================================================
 * 像素工作台 · 知识库模块
 * 路由 id：knowledge
 * 左侧文档列表 + 右侧阅读 / 编辑面板
 * ============================================================ */
(function () {
  "use strict";

  var WS = window.WS;
  if (!WS || !WS.router || !WS.ui || !WS.store) return;

  var ui = WS.ui;
  var store = WS.store;

  var CATS = ["世界观", "设计规范", "产品", "制作", "团队"];
  var TONES = {
    "世界观": "violet",
    "设计规范": "info",
    "产品": "ok",
    "制作": "warn",
    "团队": "accent"
  };

  /* ---------- 模块内状态（编辑草稿，不持久化） ---------- */
  var editing = false;
  var draft = null;
  var draftId = null;
  var rootEl = null;
  var lastHash = null;

  /* ---------- 数据读取 ---------- */
  function state() { return store.state; }
  function uiState() { return store.state.ui || (store.state.ui = {}); }
  function docs() { return Array.isArray(store.state.docs) ? store.state.docs : []; }
  function canWrite() { return store.can("write"); }

  function findDoc(id) {
    if (!id) return null;
    var list = docs();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function normTags(v) {
    return String(v == null ? "" : v)
      .split(/[,，、]/)
      .map(function (s) { return String(s).trim(); })
      .filter(function (s) { return !!s; });
  }

  function plain(text) {
    return String(text == null ? "" : text)
      .replace(/^#+\s*/gm, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function excerptFrom(content) {
    var p = plain(content);
    if (!p) return "";
    return p.length > 64 ? p.slice(0, 64) + "…" : p;
  }

  function countWords(content) {
    return String(content == null ? "" : content).replace(/\s/g, "").length;
  }

  function searchText(d) {
    return [
      d.title || "",
      d.excerpt || "",
      d.category || "",
      (d.tags || []).join(" "),
      d.content || ""
    ].join("\n").toLowerCase();
  }

  function cmpDocs(a, b) {
    var pa = a.pinned ? 1 : 0;
    var pb = b.pinned ? 1 : 0;
    if (pa !== pb) return pb - pa;
    var ta = new Date(a.updatedAt || 0).getTime() || 0;
    var tb = new Date(b.updatedAt || 0).getTime() || 0;
    return tb - ta;
  }

  function allSorted() {
    return docs().filter(function (d) { return !!d; }).sort(cmpDocs);
  }

  function filtered() {
    var q = String(uiState().kbSearch || "").trim().toLowerCase();
    var cat = uiState().kbCategory || "全部";
    return docs().filter(function (d) {
      if (!d) return false;
      if (cat !== "全部" && d.category !== cat) return false;
      if (!q) return true;
      return searchText(d).indexOf(q) !== -1;
    }).sort(cmpDocs);
  }

  function ensureSelection() {
    var sel = findDoc(uiState().kbSelected);
    if (!sel) {
      var list = allSorted();
      sel = list[0] || null;
      uiState().kbSelected = sel ? sel.id : null;
      editing = false;
      draft = null;
      draftId = null;
    }
    return sel;
  }

  /* ---------- 片段与转义 ---------- */
  function option(value, label, selected) {
    return '<option value="' + ui.esc(value) + '"' + (selected ? " selected" : "") + '>' +
      ui.esc(label) + "</option>";
  }

  function catBadge(cat) {
    if (!cat) return "";
    var tone = TONES[cat];
    return '<span class="badge' + (tone ? " " + tone : "") + '">' + ui.esc(cat) + "</span>";
  }

  function planDot(plan) {
    if (!plan) return "";
    return '<span class="kb-plan"><i style="background:' + ui.esc(plan.color || "var(--accent)") + '"></i>' +
      ui.esc(plan.short || plan.name || "企划") + "</span>";
  }

  function contentHTML(content) {
    var text = String(content == null ? "" : content).trim();
    if (!text) {
      return '<p class="kb-content-empty">这篇文档还没有正文。切换右上角「编辑」开始撰写。</p>';
    }
    return text.split(/\n{2,}/).map(function (block) {
      var b = block.trim();
      if (!b) return "";
      if (/^###\s+/.test(b)) {
        return '<h4 class="kb-h4">' + ui.esc(b.replace(/^###\s+/, "")) + "</h4>";
      }
      if (/^##\s+/.test(b)) {
        return '<h3 class="kb-h3">' + ui.esc(b.replace(/^##\s+/, "")) + "</h3>";
      }
      if (/^#\s+/.test(b)) {
        return '<h3 class="kb-h3">' + ui.esc(b.replace(/^#\s+/, "")) + "</h3>";
      }
      if (/^[-*]\s+/.test(b)) {
        var items = b.split(/\n/).map(function (line) {
          var t = line.replace(/^[-*]\s+/, "");
          return "<li>" + ui.esc(t) + "</li>";
        });
        return "<ul class=\"kb-ul\">" + items.join("") + "</ul>";
      }
      return "<p>" + ui.esc(b).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  function isWorldRelated(d) {
    if (!d) return false;
    if (d.category === "世界观") return true;
    if (String(d.title || "").indexOf("世界观") !== -1) return true;
    var tags = d.tags || [];
    for (var i = 0; i < tags.length; i++) {
      if (String(tags[i]).indexOf("世界观") !== -1) return true;
    }
    return false;
  }

  /* ---------- 页面骨架 ---------- */
  function headHTML() {
    var count = docs().length;
    var actions = "";
    if (canWrite()) {
      actions += '<button type="button" class="btn primary" data-act="new-doc">' +
        ui.icon("plus") + "新建文档</button>";
    } else {
      actions += '<span class="badge" title="当前角色仅可阅读">只读</span>';
    }
    actions += '<button type="button" class="btn ghost" data-act="goto-mm">' +
      ui.icon("map") + "世界观图谱</button>";
    return '<header class="page-head">' +
      "<div>" +
        '<div class="eyebrow">KNOWLEDGE BASE</div>' +
        "<h1>" + ui.icon("book") + ' 知识库 <span class="badge accent">' + count + " 篇</span></h1>" +
        '<div class="sub">存放世界观设定、设计规范与团队文档，支持编辑与思维导图辅助。</div>' +
      "</div>" +
      '<div class="head-actions">' + actions + "</div>" +
    "</header>";
  }

  function sideHTML() {
    var q = uiState().kbSearch || "";
    return '<aside class="card kb-side" aria-label="文档列表">' +
      '<div class="kb-side-top">' +
        '<div class="search-box">' +
          ui.icon("search") +
          '<input id="kbSearch" type="search" placeholder="搜索标题、摘要、标签或正文" ' +
            'value="' + ui.esc(q) + '" aria-label="搜索文档">' +
          '<button type="button" class="clear" data-act="clear-search" aria-label="清空搜索"' +
            (q ? "" : " hidden") + ">" + ui.icon("x") + "</button>" +
        "</div>" +
        '<div class="chip-row kb-chips" id="kbChips" role="group" aria-label="按分类筛选"></div>' +
      "</div>" +
      '<div class="kb-list" id="kbList"></div>' +
    "</aside>";
  }

  function docItemHTML(d, active) {
    if (!d) return "";
    var plan = d.planId ? store.findPlan(d.planId) : null;
    var tags = (d.tags || []).slice(0, 2).map(function (t) {
      return '<span class="tag">' + ui.esc(t) + "</span>";
    }).join("");
    var excerpt = d.excerpt || excerptFrom(d.content);
    return '<button type="button" class="kb-doc' + (active ? " active" : "") + '"' +
      ' data-doc="' + ui.esc(d.id) + '" aria-current="' + (active ? "true" : "false") + '">' +
      '<span class="kb-doc-top">' +
        '<span class="kb-doc-title">' + ui.esc(d.title || "未命名文档") + "</span>" +
        (d.pinned ? '<span class="kb-pin" title="已置顶">' + ui.icon("pin") + "</span>" : "") +
      "</span>" +
      '<span class="kb-doc-excerpt">' + ui.esc(excerpt || "暂无摘要") + "</span>" +
      '<span class="kb-doc-foot">' +
        catBadge(d.category) + tags + planDot(plan) +
        '<span class="kb-doc-time">' + ui.esc(ui.timeAgo(d.updatedAt)) + "</span>" +
      "</span>" +
    "</button>";
  }

  /* ---------- 右侧：阅读态 ---------- */
  function readHTML(d) {
    var plan = d.planId ? store.findPlan(d.planId) : null;
    var tags = (d.tags || []).map(function (t) {
      return '<span class="tag">' + ui.esc(t) + "</span>";
    }).join("");
    var related = isWorldRelated(d);
    var actions = "";
    if (canWrite()) {
      actions += '<button type="button" class="btn sm" data-act="edit">' + ui.icon("edit") + "编辑</button>";
      actions += '<button type="button" class="btn sm ghost" data-act="pin" aria-pressed="' + (!!d.pinned) + '">' +
        ui.icon("pin") + (d.pinned ? "取消置顶" : "置顶") + "</button>";
      actions += '<button type="button" class="btn sm ghost" data-act="copy-link">' + ui.icon("link") + "复制链接</button>";
      actions += '<button type="button" class="btn sm danger" data-act="del">' + ui.icon("trash") + "删除</button>";
    } else {
      actions += '<span class="badge" title="当前角色仅可阅读">只读</span>';
      actions += '<button type="button" class="btn sm ghost" data-act="copy-link">' + ui.icon("link") + "复制链接</button>";
    }

    return '<article class="kb-read">' +
      '<div class="kb-read-bar">' +
        '<div class="row wrap kb-read-flags">' +
          catBadge(d.category) +
          (d.pinned ? '<span class="badge warn dot">置顶</span>' : "") +
          (related
            ? '<button type="button" class="btn xs" data-act="goto-mm">' + ui.icon("map") + "在思维导图中查看</button>"
            : "") +
        "</div>" +
        '<div class="kb-read-actions">' + actions + "</div>" +
      "</div>" +
      '<header class="kb-read-head">' +
        '<h2 class="kb-title">' + ui.esc(d.title || "未命名文档") + "</h2>" +
        '<div class="kb-meta">' +
          '<span class="kb-author">' + ui.avatar(d.author || "未署名") +
            "<span>" + ui.esc(d.author || "未署名") + "</span></span>" +
          '<span class="icon-text">' + ui.icon("clock") +
            "更新于 " + ui.esc(ui.timeAgo(d.updatedAt)) + "</span>" +
          (plan ? planDot(plan) : "") +
          (tags ? '<span class="kb-tags">' + tags + "</span>" : "") +
        "</div>" +
      "</header>" +
      '<div class="kb-content">' + contentHTML(d.content) + "</div>" +
      '<footer class="kb-read-foot">' + ui.icon("history") +
        "最后编辑：" + ui.esc(ui.fmtDate(d.updatedAt)) +
        (d.author ? " · " + ui.esc(d.author) : "") +
        (d.words ? " · 约 " + ui.num(d.words) + " 字" : "") +
      "</footer>" +
    "</article>";
  }

  /* ---------- 右侧：编辑态 ---------- */
  function docDraft(d) {
    return {
      title: d.title || "",
      category: d.category || "设计规范",
      tags: (d.tags || []).join(", "),
      planId: d.planId || "",
      content: d.content || "",
      pinned: !!d.pinned
    };
  }

  function editHTML(d) {
    var vals = docDraft(d);
    if (draft && draftId === d.id) {
      vals = draft;
    } else {
      draft = docDraft(d);
      draftId = d.id;
    }

    var cats = CATS.slice();
    if (vals.category && cats.indexOf(vals.category) === -1) cats.push(vals.category);
    var plans = Array.isArray(state().plans) ? state().plans : [];

    var catOptions = cats.map(function (c) {
      return option(c, c, vals.category === c);
    }).join("");
    var planOptions = option("", "不关联", !vals.planId) + plans.map(function (p) {
      return option(p.id, p.name || p.short || "未命名企划", vals.planId === p.id);
    }).join("");

    return '<div class="kb-edit">' +
      '<div class="kb-edit-head">' +
        "<div>" +
          '<div class="eyebrow">EDITING</div>' +
          '<h2 class="kb-edit-title">编辑文档</h2>' +
        "</div>" +
        '<span class="text-xs faint">未保存的修改不会写入本地数据</span>' +
      "</div>" +
      '<div class="form-grid">' +
        '<div class="field full">' +
          '<label for="kbEditTitle">标题</label>' +
          '<input id="kbEditTitle" class="input" data-f="title" value="' + ui.esc(vals.title) + '" ' +
            'placeholder="文档标题">' +
        "</div>" +
        '<div class="field">' +
          '<label for="kbEditCat">分类</label>' +
          '<select id="kbEditCat" class="select" data-f="category">' + catOptions + "</select>" +
        "</div>" +
        '<div class="field">' +
          '<label for="kbEditPlan">关联企划</label>' +
          '<select id="kbEditPlan" class="select" data-f="planId">' + planOptions + "</select>" +
        "</div>" +
        '<div class="field full">' +
          '<label for="kbEditTags">标签</label>' +
          '<input id="kbEditTags" class="input" data-f="tags" value="' + ui.esc(vals.tags) + '" ' +
            'placeholder="用逗号分隔，例如：核心设定, 公开">' +
          '<span class="hint">多个标签用逗号分隔</span>' +
        "</div>" +
        '<div class="field full">' +
          '<label for="kbEditContent">正文</label>' +
          '<textarea id="kbEditContent" class="textarea kb-edit-textarea" data-f="content" ' +
            'placeholder="支持用空行分段；以 ## 开头的一行会渲染为小标题。">' + ui.esc(vals.content) + "</textarea>" +
        "</div>" +
        '<label class="checkbox kb-edit-pin">' +
          '<input type="checkbox" data-f="pinned"' + (vals.pinned ? " checked" : "") + "> 置顶到列表顶部" +
        "</label>" +
      "</div>" +
      '<div class="kb-edit-actions">' +
        '<span class="kb-edit-hint">Esc 取消 · Ctrl + Enter 保存</span>' +
        '<div class="row" style="gap:8px">' +
          '<button type="button" class="btn ghost" data-act="cancel-edit">取消</button>' +
          '<button type="button" class="btn primary" data-act="save">' + ui.icon("save") + "保存</button>" +
        "</div>" +
      "</div>" +
    "</div>";
  }

  /* ---------- 主渲染 ---------- */
  /* ------------------------------ 服务端模式：只读文章 ------------------------------ */
  var srvList = null;
  var srvSlug = null;
  var srvLoading = false;

  function isServer() { return !!(WS.api && WS.api.mode === "server"); }

  function srvQuery() {
    var u = uiState();
    return {
      q: String(u.kbServerQ || "").trim().toLowerCase(),
      cat: u.kbServerCat || "全部"
    };
  }

  function srvFiltered() {
    var st = srvQuery();
    var list = srvList || [];
    return list.filter(function (a) {
      if (!a) return false;
      if (st.cat !== "全部" && (a.category || "") !== st.cat) return false;
      if (!st.q) return true;
      var hay = [a.title || "", a.summary || "", a.category || "", (a.tags || []).join(" ")].join(" ").toLowerCase();
      return hay.indexOf(st.q) !== -1;
    });
  }

  function srvHead() {
    return '<header class="page-head">' +
      "<div>" +
        '<div class="eyebrow">KNOWLEDGE BASE · SERVER</div>' +
        "<h1>" + ui.icon("book") + ' 知识库 <span class="badge accent">' +
          ((srvList && srvList.length) || 0) + " 篇</span></h1>" +
        '<div class="sub">文章由本地服务端读取 <span class="mono">content/articles</span> 后渲染返回；浏览器不保存原文，在这里新建或编辑会直接写入 <span class="mono">.md</span> 文件。</div>' +
      "</div>" +
      '<div class="head-actions">' +
        '<span class="badge info">服务端模式</span>' +
        '<button type="button" class="btn primary" data-srv-new>' + ui.icon("plus") + "新建文章</button>" +
        '<button type="button" class="btn ghost" data-srv-refresh>' + ui.icon("refresh") + "重新读取</button>" +
        '<button type="button" class="btn ghost" data-act="goto-mm">' + ui.icon("map") + "世界观图谱</button>" +
      "</div>" +
    "</header>";
  }

  function srvSide() {
    var st = srvQuery();
    var cats = ["全部"];
    (srvList || []).forEach(function (a) {
      var c = a && a.category;
      if (c && cats.indexOf(c) === -1) cats.push(c);
    });
    var chips = cats.map(function (c) {
      var n = c === "全部" ? (srvList || []).length : (srvList || []).filter(function (a) { return a && a.category === c; }).length;
      return '<button type="button" class="chip' + (c === st.cat ? " active" : "") + '" data-srv-cat="' + ui.esc(c) + '">' +
        ui.esc(c) + '<span class="count">' + n + "</span></button>";
    }).join("");
    return '<aside class="card kb-side" aria-label="文章列表">' +
      '<div class="kb-side-top">' +
        '<div class="search-box">' + ui.icon("search") +
          '<input id="srvSearch" type="search" placeholder="搜索标题、摘要、标签" value="' + ui.esc(st.q) + '" aria-label="搜索文章">' +
        "</div>" +
        '<div class="chip-row kb-chips" id="srvChips">' + chips + "</div>" +
      "</div>" +
      '<div class="kb-list" id="srvList"></div>' +
    "</aside>";
  }

  function srvItemHTML(a, active) {
    var tags = (a.tags || []).slice(0, 2).map(function (t) { return '<span class="tag">' + ui.esc(t) + "</span>"; }).join("");
    return '<button type="button" class="kb-doc' + (active ? " active" : "") + '" data-srv-doc="' + ui.esc(a.slug) + '">' +
      '<span class="kb-doc-top"><span class="kb-doc-title">' + ui.esc(a.title || a.slug) + "</span>" +
        (a.visibility === "private" ? '<span class="badge">私有</span>' : "") + "</span>" +
      '<span class="kb-doc-excerpt">' + ui.esc(a.summary || "（无摘要）") + "</span>" +
      '<span class="kb-doc-foot">' + (a.category ? '<span class="badge">' + ui.esc(a.category) + "</span>" : "") + tags +
        '<span class="kb-doc-time">' + ui.esc(a.updated || "") + "</span></span>" +
    "</button>";
  }

  function paintSrvList(view) {
    var host = view.querySelector("#srvList");
    if (!host) return;
    var list = srvFiltered();
    if (!list.length) {
      host.innerHTML = ui.empty({ icon: "file-text", size: "sm", title: "没有匹配的文章",
        desc: "把 .md 文件放进 content/articles 后点「重新读取」，或在左侧换一个分类/关键词" });
      return;
    }
    host.innerHTML = list.map(function (a) { return srvItemHTML(a, a.slug === srvSlug); }).join("");
  }

  function paintSrvEmpty(view) {
    var main = view.querySelector("#kbMain");
    if (!main) return;
    main.innerHTML = ui.empty({
      icon: "book", title: "还没有服务端文章",
      desc: "在项目的 content/articles 文件夹里放 Markdown（带 front-matter）后点右上角「重新读取」。文件路径与格式见 ARCHITECTURE.md 第 4 章。"
    });
    paintSrvList(view);
  }

  function openSrvDoc(view, slug) {
    if (!slug) return;
    srvSlug = slug;
    var main = view.querySelector("#kbMain");
    if (main) main.innerHTML = '<div class="card-body"><p class="faint">正在从服务端读取…</p></div>';
    paintSrvList(view);
    srvLoading = true;
    WS.api.article(slug).then(function (doc) {
      srvLoading = false;
      if (!view.isConnected) return;
      var a = null;
      (srvList || []).forEach(function (x) { if (x && x.slug === slug) a = x; });
      var meta = doc || a || {};
      main.innerHTML = '<article class="kb-read kb-read-srv">' +
        '<div class="kb-read-bar"><div class="row wrap kb-read-flags">' +
          (meta.category ? '<span class="badge">' + ui.esc(meta.category) + "</span>" : "") +
          (meta.visibility === "private" ? '<span class="badge">私有</span>' : "") +
          '<span class="badge ok">服务端渲染 · no-store</span>' +
        "</div><div class=\"kb-read-actions\">" +
          '<button type="button" class="btn sm ghost" data-srv-edit="' + ui.esc(slug) + '">' + ui.icon("edit") + "编辑</button>" +
          '<button type="button" class="btn sm ghost danger" data-srv-del="' + ui.esc(slug) + '">' + ui.icon("trash") + "删除</button>" +
          '<button type="button" class="btn sm ghost" data-srv-refresh>' + ui.icon("refresh") + "重新读取</button>" +
        "</div></div>" +
        '<header class="kb-read-head"><h2 class="kb-title">' + ui.esc(doc.title || slug) + "</h2>" +
          '<div class="kb-meta"><span class="icon-text">' + ui.icon("clock") + "更新于 " + ui.esc(doc.updated || "—") + "</span>" +
          (doc.words ? '<span class="icon-text">' + ui.icon("file-text") + "约 " + ui.num(doc.words) + " 字 · " + (doc.readingMinutes || 1) + " 分钟" : "") +
          (doc.author ? '<span class="icon-text">' + ui.icon("user") + ui.esc(doc.author) + "</span>" : "") +
        "</div></header>" +
        '<div class="kb-content">' + (doc.html || "<p class='faint'>（空文档）</p>") + "</div>" +
        '<footer class="kb-read-foot">' + ui.icon("shield") + "内容由服务端读取并渲染，响应头 Cache-Control: no-store，浏览器不保存原文</footer>" +
      "</article>";
    }).catch(function () {
      srvLoading = false;
      if (!view.isConnected) return;
      main.innerHTML = ui.empty({ icon: "alert-circle", error: true, title: "文章读取失败",
        desc: "请确认本地服务端（node server/index.js）正在运行，或该文章没有公开权限" });
    });
  }

  function planOptions(selected) {
    var plans = (store.state && store.state.plans) || [];
    var opts = '<option value="">不关联企划</option>';
    plans.forEach(function (p) {
      if (!p) return;
      opts += '<option value="' + ui.esc(p.id) + '"' + (p.id === selected ? " selected" : "") + ">" +
        ui.esc(p.short || p.name || p.id) + "</option>";
    });
    return opts;
  }

  function openSrvEditor(view, slug) {
    if (slug) {
      WS.api.article(slug).then(function (doc) {
        if (!view.isConnected) return;
        buildSrvEditor(view, doc || { slug: slug });
      }).catch(function (err) {
        ui.toast("读取文章失败：" + ((err && err.message) || "未知错误"), "error");
      });
      return;
    }
    buildSrvEditor(view, null);
  }

  function buildSrvEditor(view, doc) {
    var isEdit = !!(doc && doc.slug);
    var meta = doc || {};
    var tags = Array.isArray(meta.tags) ? meta.tags.join(", ") : (meta.tags || "");
    var body = [
      '<form id="srvArticleForm" class="form-grid" autocomplete="off">',
      '  <label class="field span-2"><span class="label">标题 *</span><input class="input" id="saTitle" maxlength="120" value="' + ui.esc(meta.title || "") + '" placeholder="例如：雾海纪年 · 世界观总纲"></label>',
      '  <label class="field"><span class="label">slug（地址用，可留空自动生成）</span><input class="input" id="saSlug" ' + (isEdit ? "disabled" : "") + ' value="' + ui.esc(meta.slug || "") + '" placeholder="world-wuhai"></label>',
      '  <label class="field"><span class="label">分类</span><input class="input" id="saCat" maxlength="20" value="' + ui.esc(meta.category || "") + '" placeholder="设定 / 剧情 / 规范"></label>',
      '  <label class="field"><span class="label">标签（逗号分隔）</span><input class="input" id="saTags" value="' + ui.esc(tags) + '" placeholder="设定, 灵感"></label>',
      '  <label class="field"><span class="label">可见性</span><select class="select" id="saVis">' +
        '<option value="private"' + ((meta.visibility || "private") === "private" ? " selected" : "") + '>私有（仅登录可见）</option>' +
        '<option value="public"' + (meta.visibility === "public" ? " selected" : "") + '>公开（访客可见）</option>' +
      '</select></label>',
      '  <label class="field span-2"><span class="label">关联企划（可选）</span><select class="select" id="saPlan">' + planOptions(meta.planId || "") + '</select></label>',
      '  <label class="field span-2"><span class="label">摘要</span><input class="input" id="saSummary" maxlength="200" value="' + ui.esc(meta.summary || "") + '" placeholder="列表里显示的一句话"></label>',
      '  <label class="field span-2"><span class="label">正文（Markdown）</span><textarea class="textarea" id="saBody" rows="16" placeholder="# 标题&#10;&#10;正文用 Markdown 写，保存后由服务端渲染">' + ui.esc(meta.body || "") + '</textarea></label>',
      "</form>",
      '<p class="hint">保存后写入 <span class="mono">content/articles/&lt;slug&gt;.md</span>，front-matter 由服务端自动生成（author / updated / order）。</p>'
    ].join("\n");

    var m = ui.modal({
      title: isEdit ? "编辑文章" : "新建文章",
      sub: isEdit ? "修改后会直接写回 .md 文件" : "保存后会直接生成 .md 文件",
      size: "wide",
      body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: isEdit ? "保存修改" : "创建文章",
          kind: "primary",
          close: false,
          onClick: function (close) {
            var val = function (sel, raw) {
              var el = m.body.querySelector(sel);
              if (!el) return "";
              return raw ? el.value : el.value.trim();
            };
            var title = val("#saTitle");
            if (!title) { ui.toast("标题不能为空", "warn"); return; }
            var payload = {
              title: title,
              category: val("#saCat"),
              tags: val("#saTags"),
              visibility: val("#saVis"),
              summary: val("#saSummary"),
              plan: val("#saPlan"),
              body: val("#saBody", true)
            };
            if (!isEdit) payload.slug = val("#saSlug");
            var p = isEdit ? WS.api.articleUpdate(doc.slug, payload) : WS.api.articleCreate(payload);
            p.then(function (res) {
              var art = res && (res.article || res) || {};
              var newSlug = art.slug || (doc && doc.slug) || payload.slug || "";
              ui.toast(isEdit ? "文章已更新" : "文章已创建", "ok");
              close();
              if (newSlug) uiState().kbServerSlug = newSlug;
              if (view.isConnected) WS.router.render(true);
            }).catch(function (err) {
              ui.toast((err && err.message) || "保存失败", "error");
            });
          }
        }
      ]
    });
    var first = m.body.querySelector("#saTitle");
    if (first) { try { first.focus(); } catch (e) {} }
  }

  function deleteSrvArticle(view, slug) {
    ui.confirm({
      title: "删除这篇文章？",
      message: "会同时删除服务端 content/articles 里对应的 .md 文件，无法撤销。",
      okText: "删除",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      WS.api.articleDelete(slug).then(function () {
        ui.toast("文章已删除", "ok");
        if (uiState().kbServerSlug === slug) uiState().kbServerSlug = "";
        if (view.isConnected) WS.router.render(true);
      }).catch(function (err) {
        ui.toast((err && err.message) || "删除失败", "error");
      });
    });
  }

  function renderServer(view) {
    view.innerHTML = '<div class="page kb-page">' + srvHead() +
      '<div class="kb-layout">' + srvSide() + '<section class="card kb-main" id="kbMain"><div class="card-body"><p class="faint">正在从服务端读取文章…</p></div></section></div></div>';

    ui.delegate(view, "[data-srv-refresh]", "click", function () {
      WS.router.render(true);
    });
    ui.delegate(view, "[data-srv-new]", "click", function () {
      openSrvEditor(view, null);
    });
    ui.delegate(view, "[data-srv-edit]", "click", function (e, el) {
      openSrvEditor(view, el.getAttribute("data-srv-edit"));
    });
    ui.delegate(view, "[data-srv-del]", "click", function (e, el) {
      deleteSrvArticle(view, el.getAttribute("data-srv-del"));
    });
    ui.delegate(view, "[data-srv-doc]", "click", function (e, el) {
      openSrvDoc(view, el.getAttribute("data-srv-doc"));
    });
    ui.delegate(view, "[data-srv-cat]", "click", function (e, el) {
      uiState().kbServerCat = el.getAttribute("data-srv-cat");
      paintChipsServer(view);
      paintSrvList(view);
    });
    ui.delegate(view, "#srvSearch", "input", function (e, el) {
      uiState().kbServerQ = el.value;
      paintSrvList(view);
    });

    if (!isServer()) {
      view.querySelector("#kbMain").innerHTML = ui.empty({ icon: "alert-circle", title: "当前是本地模式",
        desc: "服务端模式才能读取服务端文章" });
      return;
    }
    WS.api.articles().then(function (res) {
      srvList = (res && (res.articles || res.items)) || [];
      paintChipsServer(view);
      if (!srvList.length) { paintSrvEmpty(view); return; }
      paintSrvList(view);
      var want = uiState().kbServerSlug || srvList[0].slug;
      if (!srvList.some(function (a) { return a && a.slug === want; })) want = srvList[0].slug;
      uiState().kbServerSlug = want;
      openSrvDoc(view, want);
    }).catch(function (err) {
      var main = view.querySelector("#kbMain");
      if (main) main.innerHTML = ui.empty({ icon: "wifi-off", error: true, title: "无法连接服务端",
        desc: "请确认已运行 node server/index.js，并在浏览器打开 http://127.0.0.1:8787/" + (err && err.message ? "（" + err.message + "）" : "") });
    });
  }

  function paintChipsServer(view) {
    var host = view.querySelector("#srvChips");
    if (!host) return;
    var st = srvQuery();
    var cats = ["全部"];
    (srvList || []).forEach(function (a) {
      var c = a && a.category;
      if (c && cats.indexOf(c) === -1) cats.push(c);
    });
    host.innerHTML = cats.map(function (c) {
      var n = c === "全部" ? (srvList || []).length : (srvList || []).filter(function (a) { return a && a.category === c; }).length;
      return '<button type="button" class="chip' + (c === st.cat ? " active" : "") + '" data-srv-cat="' + ui.esc(c) + '">' +
        ui.esc(c) + '<span class="count">' + n + "</span></button>";
    }).join("");
  }

  function render(view) {
    rootEl = view;
    if (isServer()) { renderServer(view); return; }
    applyQuery();
    ensureSelection();

    view.innerHTML =
      '<div class="page kb-page">' +
        headHTML() +
        '<div class="kb-layout">' +
          sideHTML() +
          '<section class="card kb-main" id="kbMain"></section>' +
        "</div>" +
      "</div>";

    var page = view.firstElementChild;
    if (!page) return;
    bind(page);
    paintChips(page);
    paintList(page);
    paintDetail(page);
  }

  function applyQuery() {
    var hash = location.hash || "";
    if (hash === lastHash) return;
    lastHash = hash;
    var q = null;
    try { q = WS.router.query ? WS.router.query() : null; } catch (e) { q = null; }
    if (q && q.doc && findDoc(q.doc)) {
      uiState().kbSelected = q.doc;
      editing = false;
      draft = null;
      draftId = null;
    }
  }

  function paintChips(page) {
    var host = page.querySelector("#kbChips");
    if (!host) return;
    var all = docs().filter(function (d) { return !!d; });
    var order = ["全部"];
    CATS.forEach(function (c) {
      for (var i = 0; i < all.length; i++) {
        if (all[i] && all[i].category === c) { order.push(c); break; }
      }
    });
    all.forEach(function (d) {
      if (!d) return;
      var c = d.category;
      if (c && order.indexOf(c) === -1) order.push(c);
    });

    var active = uiState().kbCategory || "全部";
    if (order.indexOf(active) === -1) {
      active = "全部";
      uiState().kbCategory = "全部";
    }

    host.innerHTML = order.map(function (cat) {
      var n = cat === "全部" ? all.length : all.filter(function (d) {
        return d.category === cat;
      }).length;
      return '<button type="button" class="chip' + (cat === active ? " active" : "") + '"' +
        ' data-cat="' + ui.esc(cat) + '" aria-pressed="' + (cat === active) + '">' +
        ui.esc(cat) + '<span class="count">' + n + "</span></button>";
    }).join("");
  }

  function paintList(page) {
    var host = page.querySelector("#kbList");
    if (!host) return;
    var list = filtered();
    if (!docs().length) {
      host.innerHTML = ui.empty({
        icon: "book",
        title: "还没有文档",
        desc: "新建第一篇文档，开始沉淀世界观、设计规范与团队约定。",
        action: canWrite() ? "新建文档" : ""
      });
      return;
    }
    if (!list.length) {
      host.innerHTML = ui.empty({
        icon: "search",
        size: "sm",
        title: "没有匹配的文档",
        desc: "换个关键词或分类试试。"
      });
      return;
    }
    var sel = uiState().kbSelected;
    host.innerHTML = list.map(function (d) {
      return docItemHTML(d, d.id === sel);
    }).join("");
  }

  function paintDetail(page) {
    var host = page.querySelector("#kbMain");
    if (!host) return;
    var doc = findDoc(uiState().kbSelected);

    if (!doc) {
      editing = false;
      draft = null;
      draftId = null;
      var hasDocs = docs().length > 0;
      host.innerHTML = '<div class="kb-empty-wrap">' + ui.empty({
        icon: hasDocs ? "file-text" : "book",
        title: hasDocs ? "选择一篇文档" : "知识库还是空的",
        desc: hasDocs ? "从左侧列表选择文档，开始阅读或编辑。" : "点击「新建文档」，写下第一条设定或规范。",
        action: (!hasDocs && canWrite()) ? "新建文档" : ""
      }) + "</div>";
      return;
    }

    if (editing) {
      host.innerHTML = editHTML(doc);
      return;
    }
    host.innerHTML = readHTML(doc);
  }

  /* ---------- 事件 ---------- */
  function bind(page) {
    page.addEventListener("click", onClick);
    page.addEventListener("input", onInput);
    page.addEventListener("change", onChange);
    page.addEventListener("keydown", onKeydown);
  }

  function onClick(e) {
    var page = e.currentTarget;
    var t = e.target;

    var docBtn = t.closest ? t.closest("[data-doc]") : null;
    if (docBtn) {
      selectDoc(page, docBtn.getAttribute("data-doc"));
      return;
    }
    var catBtn = t.closest ? t.closest("[data-cat]") : null;
    if (catBtn) {
      uiState().kbCategory = catBtn.getAttribute("data-cat");
      store.saveSoon();
      paintChips(page);
      paintList(page);
      return;
    }
    var emptyBtn = t.closest ? t.closest("[data-empty-action]") : null;
    if (emptyBtn) {
      openNewDoc();
      return;
    }
    var actBtn = t.closest ? t.closest("[data-act]") : null;
    if (!actBtn) return;

    switch (actBtn.getAttribute("data-act")) {
      case "new-doc":
        openNewDoc();
        break;
      case "goto-mm":
        gotoMindmap();
        break;
      case "clear-search":
        uiState().kbSearch = "";
        var input = page.querySelector("#kbSearch");
        if (input) {
          input.value = "";
          input.focus();
        }
        actBtn.hidden = true;
        store.saveSoon();
        paintList(page);
        break;
      case "edit":
        startEdit(page);
        break;
      case "cancel-edit":
        editing = false;
        draft = null;
        draftId = null;
        paintDetail(page);
        break;
      case "save":
        saveDoc(page);
        break;
      case "pin":
        togglePin();
        break;
      case "copy-link":
        copyLink();
        break;
      case "del":
        deleteDoc();
        break;
      default:
        break;
    }
  }

  function onInput(e) {
    var page = e.currentTarget;
    var t = e.target;
    if (t.id === "kbSearch") {
      uiState().kbSearch = t.value;
      store.saveSoon();
      var clear = page.querySelector('[data-act="clear-search"]');
      if (clear) clear.hidden = !t.value;
      paintList(page);
      return;
    }
    if (editing && t.hasAttribute && t.hasAttribute("data-f")) {
      if (!draft) draft = docDraft(findDoc(uiState().kbSelected) || {});
      var f = t.getAttribute("data-f");
      if (f === "pinned") draft.pinned = t.checked;
      else draft[f] = t.value;
    }
  }

  function onChange(e) {
    var t = e.target;
    if (!editing || !t.hasAttribute || !t.hasAttribute("data-f")) return;
    var doc = findDoc(uiState().kbSelected);
    if (!doc) return;
    if (!draft || draftId !== doc.id) draft = docDraft(doc);
    var f = t.getAttribute("data-f");
    if (f === "pinned") draft.pinned = t.checked;
    else draft[f] = t.value;
  }

  function onKeydown(e) {
    var page = e.currentTarget;
    if (editing && e.key === "Escape") {
      e.preventDefault();
      editing = false;
      draft = null;
      draftId = null;
      paintDetail(page);
      return;
    }
    if (editing && (e.ctrlKey || e.metaKey) && (e.key === "Enter" || e.keyCode === 13)) {
      e.preventDefault();
      saveDoc(page);
      return;
    }
    var tag = e.target && e.target.tagName ? e.target.tagName : "";
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) {
      var input = page.querySelector("#kbSearch");
      if (input) {
        e.preventDefault();
        input.focus();
      }
    }
  }

  /* ---------- 行为 ---------- */
  function selectDoc(page, id) {
    if (!findDoc(id)) return;
    uiState().kbSelected = id;
    editing = false;
    draft = null;
    draftId = null;
    store.saveSoon();
    paintList(page);
    paintDetail(page);
  }

  function startEdit(page) {
    var doc = findDoc(uiState().kbSelected);
    if (!doc) return;
    editing = true;
    draft = docDraft(doc);
    draftId = doc.id;
    paintDetail(page);
    var input = page.querySelector("#kbEditTitle");
    if (input) {
      input.focus();
      if (input.setSelectionRange) input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  function readForm(page) {
    var form = page.querySelector(".kb-edit");
    if (!form) return null;
    function val(name) {
      var el = form.querySelector('[data-f="' + name + '"]');
      return el ? el.value : "";
    }
    var pin = form.querySelector('[data-f="pinned"]');
    return {
      title: String(val("title")).trim(),
      category: val("category"),
      tags: val("tags"),
      planId: val("planId"),
      content: val("content"),
      pinned: !!(pin && pin.checked),
      form: form
    };
  }

  function saveDoc(page) {
    var doc = findDoc(uiState().kbSelected);
    if (!doc) return;
    var v = readForm(page);
    if (!v) return;
    if (!v.title) {
      ui.toast("请填写文档标题", "warn");
      var titleInput = v.form.querySelector('[data-f="title"]');
      if (titleInput) titleInput.focus();
      return;
    }
    doc.title = v.title;
    doc.category = v.category || "设计规范";
    doc.tags = normTags(v.tags);
    doc.planId = v.planId || null;
    doc.content = v.content;
    doc.pinned = !!v.pinned;
    var excerpt = excerptFrom(v.content);
    if (excerpt) doc.excerpt = excerpt;
    doc.updatedAt = new Date().toISOString();
    doc.words = countWords(v.content);

    store.addAudit("更新文档", doc.title, "update");
    editing = false;
    draft = null;
    draftId = null;
    store.commit("kb-save");
    /* Ctrl+Enter 保存时焦点仍在 textarea 内，app.js 会跳过重渲染，
       这里主动刷新一次，保证一定回到阅读态。 */
    if (page && page.parentNode) {
      paintList(page);
      paintDetail(page);
    }
    ui.toast("文档已保存", "ok");
  }

  function togglePin() {
    var doc = findDoc(uiState().kbSelected);
    if (!doc) return;
    doc.pinned = !doc.pinned;
    store.addAudit(doc.pinned ? "置顶文档" : "取消置顶", doc.title, "update");
    store.commit("kb-pin");
    ui.toast(doc.pinned ? "已置顶到列表顶部" : "已取消置顶", "ok");
  }

  function deleteDoc() {
    var doc = findDoc(uiState().kbSelected);
    if (!doc) return;
    var title = doc.title || "未命名文档";
    ui.confirm({
      title: "删除文档",
      message: "确定删除《" + title + "》？删除后不可恢复。",
      okText: "删除",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      var list = filtered();
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === doc.id) { idx = i; break; }
      }
      var next = list[idx + 1] || list[idx - 1] || null;
      var arr = docs();
      for (var j = 0; j < arr.length; j++) {
        if (arr[j].id === doc.id) { arr.splice(j, 1); break; }
      }
      uiState().kbSelected = next ? next.id : null;
      editing = false;
      draft = null;
      draftId = null;
      store.addAudit("删除文档", title, "delete");
      store.commit("kb-delete");
      ui.toast("文档已删除", "ok");
    });
  }

  function copyLink() {
    var doc = findDoc(uiState().kbSelected);
    if (!doc) return;
    var base = String(location.href || "").split("#")[0];
    ui.copy(base + "#/knowledge?doc=" + encodeURIComponent(doc.id), "文档链接已复制");
  }

  function gotoMindmap() {
    var doc = findDoc(uiState().kbSelected);
    var list = Array.isArray(state().worldview) ? state().worldview : [];
    if (doc && list.length) {
      var target = null;
      var title = String(doc.title || "");
      list.forEach(function (n) {
        if (target) return;
        var nt = String(n.title || "");
        if (nt && title && (title.indexOf(nt) !== -1 || nt.indexOf(title) !== -1)) target = n.id;
      });
      if (!target) {
        var tags = doc.tags || [];
        list.forEach(function (n) {
          if (target) return;
          for (var i = 0; i < tags.length; i++) {
            var tg = String(tags[i] || "");
            var nt = String(n.title || "");
            if (tg && nt && tg.indexOf(nt) !== -1) { target = n.id; break; }
          }
        });
      }
      if (target) uiState().mmSelected = target;
    }
    WS.router.go("mindmap");
  }

  function openNewDoc() {
    if (!canWrite()) return;
    var plans = Array.isArray(state().plans) ? state().plans : [];
    var catOptions = CATS.map(function (c) {
      return option(c, c, c === "设计规范");
    }).join("");
    var planOptions = option("", "不关联", true) + plans.map(function (p) {
      return option(p.id, p.name || p.short || "未命名企划", false);
    }).join("");

    var body = '<div class="form-grid kb-new-form">' +
      '<div class="field full">' +
        '<label for="kbNewTitle">标题</label>' +
        '<input id="kbNewTitle" class="input" data-nf="title" placeholder="例如：第 4 章 · 回潮后的城邦">' +
      "</div>" +
      '<div class="field">' +
        '<label for="kbNewCat">分类</label>' +
        '<select id="kbNewCat" class="select" data-nf="category">' + catOptions + "</select>" +
      "</div>" +
      '<div class="field">' +
        '<label for="kbNewPlan">关联企划</label>' +
        '<select id="kbNewPlan" class="select" data-nf="planId">' + planOptions + "</select>" +
      "</div>" +
      '<div class="field full">' +
        '<label for="kbNewTags">标签</label>' +
        '<input id="kbNewTags" class="input" data-nf="tags" placeholder="用逗号分隔，例如：世界观, 待评审">' +
      "</div>" +
      '<div class="field full">' +
        '<label for="kbNewContent">正文</label>' +
        '<textarea id="kbNewContent" class="textarea kb-new-content" data-nf="content" ' +
          'placeholder="支持空行分段；以 ## 开头的一行会渲染为小标题。"></textarea>' +
      "</div>" +
      '<label class="checkbox"><input type="checkbox" data-nf="pinned"> 创建后置顶</label>' +
    "</div>";

    ui.modal({
      title: "新建文档",
      sub: "文档会保存在本地工作区，创建后可继续编辑正文",
      size: "wide",
      body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: "创建文档",
          kind: "primary",
          icon: "plus",
          onClick: function (close, mask) {
            var titleInput = mask.querySelector('[data-nf="title"]');
            var title = titleInput ? titleInput.value.trim() : "";
            if (!title) {
              ui.toast("请填写文档标题", "warn");
              if (titleInput) titleInput.focus();
              return false;
            }
            var contentEl = mask.querySelector('[data-nf="content"]');
            var content = contentEl ? contentEl.value : "";
            var planEl = mask.querySelector('[data-nf="planId"]');
            var catEl = mask.querySelector('[data-nf="category"]');
            var tagsEl = mask.querySelector('[data-nf="tags"]');
            var pinEl = mask.querySelector('[data-nf="pinned"]');

            var doc = {
              id: store.uid("d"),
              title: title,
              category: (catEl && catEl.value) || "设计规范",
              tags: normTags(tagsEl ? tagsEl.value : ""),
              planId: (planEl && planEl.value) || null,
              excerpt: excerptFrom(content),
              content: content,
              author: (state().user && state().user.name) || "未署名",
              updatedAt: new Date().toISOString(),
              pinned: !!(pinEl && pinEl.checked),
              words: countWords(content)
            };
            docs().unshift(doc);
            uiState().kbSelected = doc.id;
            editing = false;
            draft = null;
            draftId = null;
            store.addAudit("新建文档", doc.title, "create");
            store.commit("kb-new");
            ui.toast("文档已创建", "ok");
          }
        }
      ]
    });
  }

  /* ---------- 注册 ---------- */
  WS.router.register("knowledge", {
    title: "知识库",
    icon: "book",
    group: "执行",
    desc: "世界观设定、设计规范与团队文档，支持编辑与思维导图辅助。",
    render: render
  });

  /* 命令面板「新建文档」：app.js 在本模块之后加载，WS.actions 此时还没定义，
     因此等 DOMContentLoaded（所有 classic script 执行完）再注册。 */
  function registerActions() {
    if (!WS.actions || typeof WS.actions.register !== "function") return false;
    WS.actions.register("doc:new", function () {
      if (WS.router.current && WS.router.current() !== "knowledge") {
        WS.router.go("knowledge");
      }
      openNewDoc();
    });
    return true;
  }

  if (!registerActions()) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        if (!registerActions()) setTimeout(registerActions, 0);
      });
    } else {
      setTimeout(registerActions, 0);
    }
  }
})();
