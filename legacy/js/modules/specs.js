/* 规格手册：左侧分类树 + 右侧阅读区
   数据层见 store.js「规格手册操作」段：store.state.specs 为扁平数组，
   节点 { id, kind:"category"|"entry", name, icon, parentId, content, tags, order, updatedAt }。
   本模块只负责展示与编辑，所有写操作都走 store 的 spec* API（自带审计与持久化）。 */
(function () {
  var WS = window.WS;
  if (!WS || !WS.router || !WS.ui || !WS.store) return;
  var store = WS.store, ui = WS.ui;

  /* 分类可选图标：全部取自 index.html 图标精灵 */
  var ICONS = ["folder", "file-text", "palette", "code", "server", "box", "shield", "compass", "layers", "target"];
  var ICON_SET = {};
  ICONS.forEach(function (n) { ICON_SET[n] = true; });

  var pageEl = null;        // .spec-page
  var stamp = 0;            // 整页重渲染计数：用于判断 setUi 之后是否已被上层重绘
  var treeScroll = 0;       // 左栏滚动位置（整页重绘后恢复，避免点一下跳回顶部）
  var searchDebounced = null;

  /* ------------------------------ 视图状态 ------------------------------ */
  function uiState() {
    var st = store.state;
    return st.ui || (st.ui = {});
  }
  function query() { return String(uiState().spQ || "").trim(); }
  function selectedId() { return uiState().spSel || null; }
  function selectedNode() {
    var id = selectedId();
    return id ? store.findSpec(id) : null;
  }
  function isSelected(id) { return selectedId() === id; }
  /* spOpen 为 null 时视为全部展开 */
  function isExpanded(id) {
    var list = uiState().spOpen;
    if (!Array.isArray(list)) return true;
    return list.indexOf(id) !== -1;
  }

  /* 写 UI 状态：走 store.set 让状态有机会按统一路径落盘；
     如果上层订阅因为「输入框正在输入」跳过了整页重绘，就在这里自己局部重绘。 */
  function setUi(mutate) {
    var before = stamp;
    store.set(function (state) {
      var u = state.ui || (state.ui = {});
      mutate(u);
    });
    if (stamp === before) paint();
  }

  function refocus(selector) {
    if (!pageEl) return;
    var t = pageEl.querySelector(selector);
    if (t && t.focus) t.focus();
  }

  /* ------------------------------ 数据小工具 ------------------------------ */
  function childList(parentId) {
    var kids = store.specChildren(parentId);
    var cats = [], entries = [];
    kids.forEach(function (n) { (n.kind === "category" ? cats : entries).push(n); });
    return cats.concat(entries);
  }
  function entryCount(id) {
    var n = 0;
    store.specDescendants(id).forEach(function (x) { if (x.kind === "entry") n++; });
    return n;
  }
  function pathNames(id) {
    var path = store.specPath(id);
    path.pop();
    return path.map(function (p) { return p.name; });
  }
  function iconOf(node) {
    if (node.kind !== "category") return "file-text";
    return ICON_SET[node.icon] ? node.icon : "folder";
  }
  function parseTags(raw) {
    var seen = {}, out = [];
    String(raw || "").split(/[,，;；、]/).forEach(function (t) {
      var v = t.trim();
      if (!v || seen[v]) return;
      seen[v] = true;
      if (out.length < 8) out.push(v);
    });
    return out;
  }
  function markText(text, q) {
    var t = String(text == null ? "" : text);
    if (!q) return ui.esc(t);
    var lower = t.toLowerCase(), ql = q.toLowerCase();
    if (!ql) return ui.esc(t);
    var out = "", i = 0, idx;
    while ((idx = lower.indexOf(ql, i)) !== -1) {
      out += ui.esc(t.slice(i, idx)) + '<mark class="spec-mark">' + ui.esc(t.slice(idx, idx + ql.length)) + "</mark>";
      i = idx + ql.length;
    }
    return out + ui.esc(t.slice(i));
  }
  function excerpt(text, max) {
    var t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!t) return "";
    return t.length > max ? t.slice(0, max) + "…" : t;
  }

  /* ------------------------------ 页面骨架 ------------------------------ */
  function statsHTML() {
    var st = store.specStats();
    return "<span><b>" + st.categories + '</b> 个分类</span>' +
      '<span class="spec-stats-sep" aria-hidden="true">·</span>' +
      "<span><b>" + st.entries + "</b> 个条目</span>";
  }

  function headHTML() {
    return '<header class="page-head">' +
      "<div>" +
        '<div class="eyebrow">SPEC HANDBOOK</div>' +
        "<h1>" + ui.icon("file-text") + " 规格手册</h1>" +
        '<div class="sub">按大类存放的硬性规范 / 参数 / 命名 / 输出要求 / 禁用规则，没有执行顺序，随时查阅</div>' +
      "</div>" +
      '<div class="head-actions">' +
        '<div class="spec-stats" id="specStats">' + statsHTML() + "</div>" +
        '<button type="button" class="btn primary" data-spec-act="new-cat">' + ui.icon("plus") + "新建分类</button>" +
      "</div>" +
    "</header>";
  }

  function searchBoxHTML() {
    var q = query();
    return '<div class="search-box spec-search">' +
      ui.icon("search") +
      '<input id="specSearch" type="search" autocomplete="off" placeholder="搜索名称、正文或标签" ' +
        'value="' + ui.esc(q) + '" aria-label="搜索规格条目">' +
      '<button type="button" class="clear" data-spec-act="clear-q" aria-label="清空搜索"' +
        (q ? "" : " hidden") + ">" + ui.icon("x") + "</button>" +
    "</div>";
  }

  function render(view) {
    stamp++;
    var u = uiState();
    if (u.spSel && !store.findSpec(u.spSel)) u.spSel = null;

    view.innerHTML =
      '<div class="page spec-page">' +
        headHTML() +
        '<div class="spec-layout">' +
          '<aside class="card spec-side" aria-label="规格分类树">' +
            '<div class="spec-side-top">' + searchBoxHTML() + "</div>" +
            '<div class="spec-tree" id="specTree"></div>' +
          "</aside>" +
          '<section class="card spec-main" id="specMain" aria-live="polite"></section>' +
        "</div>" +
      "</div>";

    pageEl = view.firstElementChild;
    if (!pageEl) return;
    bind(view);
    paintTree();
    paintMain();
  }

  function paint() {
    if (!pageEl || !pageEl.isConnected) return;
    var host = pageEl.querySelector("#specStats");
    if (host) host.innerHTML = statsHTML();
    paintTree();
    paintMain();
  }

  /* ------------------------------ 左栏：树 ------------------------------ */
  function paintTree() {
    var host = pageEl && pageEl.querySelector("#specTree");
    if (!host) return;
    var q = query();
    if (q) {
      host.innerHTML = searchResultsHTML(q);
      host.scrollTop = 0;
      return;
    }
    var roots = store.specRoots();
    if (!roots.length) {
      host.innerHTML = ui.empty({
        icon: "folder",
        title: "还没有分类",
        desc: "先建一个大类，比如「美术规范」，再往里放具体条目。",
        actionHtml: '<button type="button" class="btn sm primary" data-spec-act="new-cat">' +
          ui.icon("plus") + "新建分类</button>"
      });
      host.scrollTop = 0;
      return;
    }
    host.innerHTML = roots.map(function (n) { return nodeHTML(n, 0); }).join("");
    host.scrollTop = treeScroll;
  }

  function nodeHTML(node, depth) {
    return node.kind === "category" ? catRowHTML(node, depth) : entryRowHTML(node, depth);
  }

  function catRowHTML(node, depth) {
    var open = isExpanded(node.id);
    var kids = childList(node.id);
    var n = entryCount(node.id);
    var html = '<div class="spec-row">' +
      '<div class="spec-row-main' + (isSelected(node.id) ? " active" : "") + '"' +
        ' role="button" tabindex="0" data-spec-cat="' + ui.esc(node.id) + '"' +
        ' aria-expanded="' + (open ? "true" : "false") + '" style="--sp-depth:' + depth + '">' +
        '<span class="spec-caret' + (open ? " open" : "") + '" data-spec-act="toggle" data-spec-id="' + ui.esc(node.id) + '"' +
          ' title="' + (open ? "折叠" : "展开") + '" aria-hidden="true">' +
          ui.icon(open ? "chevron-down" : "chevron-right") + "</span>" +
        '<span class="spec-ic">' + ui.icon(iconOf(node)) + "</span>" +
        '<span class="spec-name">' + ui.esc(node.name) + "</span>" +
        (n ? '<span class="spec-count" title="' + n + ' 个条目">' + n + "</span>" : "") +
      "</div>" +
      '<div class="spec-acts">' + actsHTML(node) + "</div>" +
    "</div>";
    if (open && kids.length) {
      html += '<div class="spec-children">' +
        kids.map(function (k) { return nodeHTML(k, depth + 1); }).join("") +
      "</div>";
    }
    return html;
  }

  function entryRowHTML(node, depth) {
    return '<div class="spec-row spec-row-entry">' +
      '<div class="spec-row-main' + (isSelected(node.id) ? " active" : "") + '"' +
        ' role="button" tabindex="0" data-spec-entry="' + ui.esc(node.id) + '"' +
        ' style="--sp-depth:' + depth + '">' +
        '<span class="spec-caret spec-caret-ghost" aria-hidden="true"></span>' +
        '<span class="spec-ic">' + ui.icon("file-text") + "</span>" +
        '<span class="spec-name">' + ui.esc(node.name) + "</span>" +
      "</div>" +
      '<div class="spec-acts">' +
        '<button type="button" class="spec-act" data-spec-act="edit" data-spec-id="' + ui.esc(node.id) + '"' +
          ' title="编辑" aria-label="编辑条目「' + ui.esc(node.name) + '」">' + ui.icon("edit") + "</button>" +
        '<button type="button" class="spec-act" data-spec-act="del" data-spec-id="' + ui.esc(node.id) + '"' +
          ' title="删除" aria-label="删除条目「' + ui.esc(node.name) + '」">' + ui.icon("trash") + "</button>" +
      "</div>" +
    "</div>";
  }

  function actsHTML(node) {
    var id = ui.esc(node.id), name = ui.esc(node.name);
    return '<button type="button" class="spec-act" data-spec-act="new-cat" data-spec-id="' + id + '"' +
        ' title="新增子分类" aria-label="在「' + name + '」下新增子分类">' + ui.icon("folder") + "</button>" +
      '<button type="button" class="spec-act" data-spec-act="new-entry" data-spec-id="' + id + '"' +
        ' title="新增条目" aria-label="在「' + name + '」下新增条目">' + ui.icon("plus") + "</button>" +
      '<button type="button" class="spec-act" data-spec-act="edit" data-spec-id="' + id + '"' +
        ' title="编辑分类" aria-label="编辑分类「' + name + '」">' + ui.icon("edit") + "</button>" +
      '<button type="button" class="spec-act" data-spec-act="del" data-spec-id="' + id + '"' +
        ' title="删除分类" aria-label="删除分类「' + name + '」">' + ui.icon("trash") + "</button>";
  }

  /* ------------------------------ 左栏：搜索结果 ------------------------------ */
  function searchResultsHTML(q) {
    var hits = searchHits(q);
    if (!hits.length) {
      return ui.empty({
        icon: "search",
        size: "sm",
        title: "没有匹配的规格",
        desc: "换个关键词试试，搜索会匹配名称、正文与标签。"
      });
    }
    return '<div class="spec-hits">' +
      '<div class="spec-hits-head">找到 ' + hits.length + " 项</div>" +
      hits.map(function (n) { return hitHTML(n, q); }).join("") +
    "</div>";
  }

  function searchHits(q) {
    var ql = q.toLowerCase();
    var hits = store.specNodes().filter(function (n) {
      var hay = [n.name || "", n.content || "", (n.tags || []).join(" ")].join(" ").toLowerCase();
      return hay.indexOf(ql) !== -1;
    });
    hits.sort(function (a, b) {
      var da = store.specPath(a.id).length, db = store.specPath(b.id).length;
      if (da !== db) return da - db;
      if (a.kind !== b.kind) return a.kind === "category" ? -1 : 1;
      return String(a.name).localeCompare(String(b.name));
    });
    return hits;
  }

  function hitHTML(node, q) {
    var attr = node.kind === "category" ? "data-spec-cat" : "data-spec-entry";
    var names = pathNames(node.id);
    var path = names.length ? names.join(" / ") : "顶级分类";
    return '<button type="button" class="spec-hit" ' + attr + '="' + ui.esc(node.id) + '">' +
      '<span class="spec-hit-ic">' + ui.icon(iconOf(node)) + "</span>" +
      '<span class="spec-hit-body">' +
        '<span class="spec-hit-name">' + markText(node.name, q) + "</span>" +
        '<span class="spec-hit-path">' + markText(path, q) + "</span>" +
      "</span>" +
    "</button>";
  }

  /* ------------------------------ 右栏 ------------------------------ */
  function paintMain() {
    var host = pageEl && pageEl.querySelector("#specMain");
    if (!host) return;
    var node = selectedNode();
    if (!node) host.innerHTML = welcomeHTML();
    else if (node.kind === "category") host.innerHTML = categoryHTML(node);
    else host.innerHTML = entryHTML(node);
  }

  function welcomeHTML() {
    var roots = store.specRoots();
    var chips = roots.length
      ? '<div class="spec-welcome-cats">' + roots.map(function (n) {
          return '<button type="button" class="chip spec-welcome-chip" data-spec-cat="' + ui.esc(n.id) + '">' +
            ui.icon(iconOf(n)) + ui.esc(n.name) + "</button>";
        }).join("") + "</div>"
      : "";
    return '<div class="spec-welcome">' +
      ui.empty({
        icon: "file-text",
        title: "随时查阅的规格手册",
        desc: "按大类存放硬性规范、参数、命名、输出要求与禁用规则，没有执行顺序。" +
          "默认五个大类：美术 / 脚本 / 企划 / 基建 / 交付，需要时随手翻一翻。",
        actionHtml: '<button type="button" class="btn sm primary" data-spec-act="new-cat">' +
          ui.icon("plus") + "新建分类</button>"
      }) +
      chips +
    "</div>";
  }

  function crumbsHTML(id) {
    var path = store.specPath(id);
    var parts = ['<button type="button" class="spec-crumb" data-spec-act="home">' +
      ui.icon("file-text") + "规格手册</button>"];
    path.forEach(function (p, i) {
      var last = i === path.length - 1;
      parts.push('<span class="spec-crumb-sep" aria-hidden="true">' + ui.icon("chevron-right") + "</span>");
      if (last) {
        parts.push('<span class="spec-crumb-cur" aria-current="page">' + ui.esc(p.name) + "</span>");
      } else if (p.kind === "category") {
        parts.push('<button type="button" class="spec-crumb" data-spec-cat="' + ui.esc(p.id) + '">' +
          ui.esc(p.name) + "</button>");
      } else {
        parts.push('<button type="button" class="spec-crumb" data-spec-entry="' + ui.esc(p.id) + '">' +
          ui.esc(p.name) + "</button>");
      }
    });
    return '<nav class="spec-crumbs" aria-label="所在位置">' + parts.join("") + "</nav>";
  }

  function categoryHTML(node) {
    var kids = childList(node.id);
    var body;
    if (kids.length) {
      body = '<div class="spec-grid">' + kids.map(cardHTML).join("") + "</div>";
    } else {
      body = ui.empty({
        icon: "layers",
        title: "这个分类还是空的",
        desc: "先建一个子分类，或直接放入第一条硬性规范。",
        actionHtml: '<div class="spec-empty-acts">' +
          '<button type="button" class="btn sm primary" data-spec-act="new-entry" data-spec-id="' + ui.esc(node.id) + '">' +
            ui.icon("plus") + "新增条目</button>" +
          '<button type="button" class="btn sm" data-spec-act="new-cat" data-spec-id="' + ui.esc(node.id) + '">' +
            ui.icon("folder") + "新增子分类</button>" +
        "</div>"
      });
    }
    return '<article class="spec-read">' +
      crumbsHTML(node.id) +
      '<header class="spec-head">' +
        '<div class="spec-hero">' + ui.icon(iconOf(node)) + "</div>" +
        '<div class="spec-head-main">' +
          '<h2 class="spec-title">' + ui.esc(node.name) + "</h2>" +
          '<div class="spec-meta">' +
            '<span class="icon-text">' + ui.icon("clock") + "更新于 " + ui.esc(ui.timeAgo(node.updatedAt)) + "</span>" +
            '<span class="icon-text">' + ui.icon("list") + entryCount(node.id) + " 个条目</span>" +
          "</div>" +
        "</div>" +
        '<div class="spec-head-acts">' +
          '<button type="button" class="btn sm primary" data-spec-act="new-entry" data-spec-id="' + ui.esc(node.id) + '">' +
            ui.icon("plus") + "新增条目</button>" +
          '<button type="button" class="btn sm" data-spec-act="new-cat" data-spec-id="' + ui.esc(node.id) + '">' +
            ui.icon("folder") + "新增子分类</button>" +
          '<button type="button" class="btn sm ghost" data-spec-act="edit" data-spec-id="' + ui.esc(node.id) + '">' +
            ui.icon("edit") + "编辑</button>" +
          '<button type="button" class="btn sm danger" data-spec-act="del" data-spec-id="' + ui.esc(node.id) + '">' +
            ui.icon("trash") + "删除</button>" +
        "</div>" +
      "</header>" +
      body +
    "</article>";
  }

  function cardHTML(node) {
    if (node.kind === "category") {
      var kids = childList(node.id);
      var cats = kids.filter(function (n) { return n.kind === "category"; }).length;
      var sub = cats + " 个子分类 · " + entryCount(node.id) + " 个条目";
      return '<button type="button" class="spec-card" data-spec-cat="' + ui.esc(node.id) + '">' +
        '<span class="spec-card-ic">' + ui.icon(iconOf(node)) + "</span>" +
        '<span class="spec-card-body">' +
          '<span class="spec-card-name">' + ui.esc(node.name) + "</span>" +
          '<span class="spec-card-sub">' + sub + "</span>" +
        "</span>" +
        '<span class="spec-card-go" aria-hidden="true">' + ui.icon("arrow-right") + "</span>" +
      "</button>";
    }
    var text = excerpt(node.content, 56);
    return '<button type="button" class="spec-card spec-card-entry" data-spec-entry="' + ui.esc(node.id) + '">' +
      '<span class="spec-card-ic entry">' + ui.icon("file-text") + "</span>" +
      '<span class="spec-card-body">' +
        '<span class="spec-card-name">' + ui.esc(node.name) + "</span>" +
        '<span class="spec-card-sub">' + ui.esc(text || "暂无正文，点开补充") + "</span>" +
      "</span>" +
      '<span class="spec-card-go" aria-hidden="true">' + ui.icon("arrow-right") + "</span>" +
    "</button>";
  }

  function entryHTML(node) {
    var tags = (node.tags || []).map(function (t) {
      return '<span class="tag">' + ui.esc(t) + "</span>";
    }).join("");
    return '<article class="spec-read">' +
      crumbsHTML(node.id) +
      '<header class="spec-head">' +
        '<div class="spec-hero">' + ui.icon("file-text") + "</div>" +
        '<div class="spec-head-main">' +
          '<h2 class="spec-title">' + ui.esc(node.name) + "</h2>" +
          '<div class="spec-meta">' +
            '<span class="icon-text">' + ui.icon("clock") + "更新于 " + ui.esc(ui.timeAgo(node.updatedAt)) + "</span>" +
            (tags ? '<span class="spec-tags">' + tags + "</span>" : "") +
          "</div>" +
        "</div>" +
      "</header>" +
      '<div class="spec-content">' + contentHTML(node.content) + "</div>" +
      '<footer class="spec-foot">' +
        '<button type="button" class="btn sm primary" data-spec-act="edit" data-spec-id="' + ui.esc(node.id) + '">' +
          ui.icon("edit") + "编辑</button>" +
        '<button type="button" class="btn sm" data-spec-act="move" data-spec-id="' + ui.esc(node.id) + '">' +
          ui.icon("arrow-right") + "移动到…</button>" +
        '<button type="button" class="btn sm danger" data-spec-act="del" data-spec-id="' + ui.esc(node.id) + '">' +
          ui.icon("trash") + "删除</button>" +
        '<span class="spec-foot-note">最后编辑：' + ui.esc(ui.fmtDate(node.updatedAt)) + "</span>" +
      "</footer>" +
    "</article>";
  }

  /* 正文：纯文本按空行分块，块内保留换行；整块都是「- 」开头的行渲染成列表 */
  function contentHTML(raw) {
    var text = String(raw == null ? "" : raw).replace(/\r\n?/g, "\n").replace(/^\n+|\n+$/g, "");
    if (!text.trim()) {
      return '<p class="spec-content-empty">还没有正文内容。点下方「编辑」补充硬性要求、参数取值与示例。</p>';
    }
    var blocks = text.split(/\n{2,}/);
    var out = [];
    blocks.forEach(function (block) {
      var b = block.replace(/\n+$/, "");
      if (!b.trim()) return;
      var lines = b.split("\n");
      var bullets = lines.filter(function (l) { return /^\s*[-*]\s+/.test(l); });
      var filled = lines.filter(function (l) { return !!l.trim(); });
      if (bullets.length && bullets.length === filled.length) {
        out.push('<ul class="spec-list">' + bullets.map(function (l) {
          return "<li>" + ui.esc(l.replace(/^\s*[-*]\s+/, "")) + "</li>";
        }).join("") + "</ul>");
        return;
      }
      out.push('<p class="spec-p">' + ui.esc(b) + "</p>");
    });
    return out.join("");
  }

  /* ------------------------------ 行为 ------------------------------ */
  function selectNode(id) {
    var node = id ? store.findSpec(id) : null;
    if (!node) { clearSelection(); return; }
    var path = store.specPath(id);
    setUi(function (u) {
      u.spSel = id;
      if (!Array.isArray(u.spOpen)) return;
      var opened = u.spOpen;
      path.forEach(function (p) {
        if (p.kind === "category" && opened.indexOf(p.id) === -1) opened.push(p.id);
      });
    });
    var row = pageEl && pageEl.querySelector('[data-spec-' + (node.kind === "category" ? "cat" : "entry") + '="' + id + '"]');
    if (row && row.scrollIntoView) row.scrollIntoView({ block: "nearest" });
  }

  function clearSelection() {
    if (!uiState().spSel) return;
    setUi(function (u) { u.spSel = null; });
  }

  function toggleOpen(id) {
    var node = store.findSpec(id);
    if (!node || node.kind !== "category") return;
    setUi(function (u) {
      if (!Array.isArray(u.spOpen)) {
        u.spOpen = store.specNodes().filter(function (n) { return n.kind === "category"; })
          .map(function (n) { return n.id; });
      }
      var i = u.spOpen.indexOf(id);
      if (i === -1) u.spOpen.push(id);
      else u.spOpen.splice(i, 1);
    });
  }

  function focusOn(id) {
    var node = store.findSpec(id);
    if (!node) return;
    var path = store.specPath(id);
    setUi(function (u) {
      u.spSel = id;
      if (!Array.isArray(u.spOpen)) return;
      var opened = u.spOpen;
      path.forEach(function (p) {
        if (p.kind === "category" && opened.indexOf(p.id) === -1) opened.push(p.id);
      });
    });
    var row = pageEl && pageEl.querySelector('[data-spec-' + (node.kind === "category" ? "cat" : "entry") + '="' + id + '"]');
    if (row && row.scrollIntoView) row.scrollIntoView({ block: "nearest" });
  }

  function clearQuery() {
    var input = pageEl && pageEl.querySelector("#specSearch");
    if (input) input.value = "";
    var btn = pageEl && pageEl.querySelector('[data-spec-act="clear-q"]');
    if (btn) btn.hidden = true;
    treeScroll = 0;
    setUi(function (u) { u.spQ = ""; });
    refocus("#specSearch");
  }

  function editNode(id) {
    var node = id ? store.findSpec(id) : null;
    if (!node) return;
    if (node.kind === "category") openCategoryForm(node, node.parentId || null);
    else openEntryForm(node, node.parentId || null);
  }

  function askDelete(id) {
    var node = id ? store.findSpec(id) : null;
    if (!node) return;
    var isCat = node.kind === "category";
    var kids = isCat ? store.specDescendants(id) : [];
    var message = kids.length
      ? "「" + node.name + "」将连同 " + kids.length + " 个下级一起删除，删除后无法恢复。"
      : "「" + node.name + "」删除后无法恢复。";
    ui.confirm({
      title: isCat ? "删除分类" : "删除条目",
      message: message,
      okText: "删除",
      cancelText: "取消",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      var doomed = [id].concat(kids.map(function (n) { return n.id; }));
      var parentId = node.parentId || null;
      var u = uiState();
      if (doomed.indexOf(u.spSel) !== -1) u.spSel = doomed.indexOf(parentId) === -1 ? parentId : null;
      if (Array.isArray(u.spOpen)) {
        u.spOpen = u.spOpen.filter(function (x) { return doomed.indexOf(x) === -1; });
      }
      store.saveSoon();
      var total = store.deleteSpecNode(id);
      ui.toast(total > 1 ? "已删除 " + total + " 项" : "已删除", "ok");
    });
  }

  /* ------------------------------ 弹窗：分类 ------------------------------ */
  function openCategoryForm(node, parentId) {
    var isEdit = !!node;
    var cur = node || { name: "", icon: "folder" };
    var picked = ICON_SET[cur.icon] ? cur.icon : "folder";
    var parent = parentId ? store.findSpec(parentId) : null;
    var sub = isEdit
      ? "分类只保存名称与图标，具体规范写在条目里。"
      : (parent ? "将建立在「" + parent.name + "」下。" : "建立一个大类，之后可以继续嵌套子分类。");
    var body = '<div class="spec-form">' +
      '<div class="field">' +
        '<label for="specCatName">分类名称</label>' +
        '<input class="input" id="specCatName" type="text" maxlength="40" autocomplete="off" ' +
          'placeholder="例如：美术规范 / UI 配色" value="' + ui.esc(cur.name) + '">' +
        '<div class="hint">必填，最多 40 个字符。</div>' +
      "</div>" +
      '<div class="field">' +
        "<label>图标</label>" +
        '<div class="spec-icon-pick" role="group" aria-label="选择分类图标">' +
          ICONS.map(function (name) {
            var on = name === picked;
            return '<button type="button" class="spec-icon-opt' + (on ? " active" : "") + '"' +
              ' data-spec-icon="' + name + '" title="' + name + '" aria-label="图标 ' + name + '"' +
              ' aria-pressed="' + (on ? "true" : "false") + '">' + ui.icon(name) + "</button>";
          }).join("") +
        "</div>" +
      "</div>" +
    "</div>";

    var m = ui.modal({
      title: isEdit ? "编辑分类" : "新建分类",
      sub: sub,
      body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: isEdit ? "保存" : "创建",
          kind: "primary",
          onClick: function () {
            var input = m.body.querySelector("#specCatName");
            var name = String(input ? input.value : "").trim();
            if (!name) {
              ui.toast("请填写分类名称", "warn");
              if (input) input.focus();
              return false;
            }
            if (isEdit) {
              store.updateSpecNode(node.id, { name: name, icon: picked });
              ui.toast("分类已更新", "ok");
              return true;
            }
            var created = store.addSpecNode({
              parentId: parentId || null,
              kind: "category",
              name: name,
              icon: picked
            });
            if (!created) {
              ui.toast("创建失败：上级分类不可用", "error");
              return false;
            }
            focusOn(created.id);
            ui.toast("已创建分类「" + created.name + "」", "ok");
            return true;
          }
        }
      ]
    });

    ui.delegate(m.el, "[data-spec-icon]", "click", function (e, btn) {
      picked = btn.getAttribute("data-spec-icon") || "folder";
      var opts = m.body.querySelectorAll("[data-spec-icon]");
      for (var i = 0; i < opts.length; i++) {
        var on = opts[i] === btn;
        opts[i].classList.toggle("active", on);
        opts[i].setAttribute("aria-pressed", on ? "true" : "false");
      }
    });
  }

  /* ------------------------------ 弹窗：条目 ------------------------------ */
  function openEntryForm(node, parentId) {
    var isEdit = !!node;
    var cur = node || { name: "", tags: [], content: "" };
    var host = parentId ? store.findSpec(parentId) : null;
    var parentName = host
      ? store.specPath(host.id).map(function (p) { return p.name; }).join(" / ")
      : "（根目录）";
    var body = '<div class="spec-form">' +
      '<div class="spec-note">' + ui.icon("folder") + "所属分类：" + ui.esc(parentName) + "</div>" +
      '<div class="field">' +
        '<label for="specEntryName">条目名称</label>' +
        '<input class="input" id="specEntryName" type="text" maxlength="60" autocomplete="off" ' +
          'placeholder="例如：UI 圆角统一 6px" value="' + ui.esc(cur.name) + '">' +
        '<div class="hint">必填，最多 60 个字符。</div>' +
      "</div>" +
      '<div class="field">' +
        '<label for="specEntryTags">标签</label>' +
        '<input class="input" id="specEntryTags" type="text" autocomplete="off" ' +
          'placeholder="用逗号分隔，例如：颜色, 间距, 禁用" value="' + ui.esc((cur.tags || []).join(", ")) + '">' +
        '<div class="hint">可选，逗号分隔，最多保存 8 个。</div>' +
      "</div>" +
      '<div class="field">' +
        '<label for="specEntryContent">正文</label>' +
        '<textarea class="textarea" id="specEntryContent" rows="14" ' +
          'placeholder="写清硬性要求、参数取值与示例。">' + ui.esc(cur.content) + "</textarea>" +
        '<div class="hint">纯文本即可，保存后原样显示；以「- 」开头的行会显示成列表。</div>' +
      "</div>" +
    "</div>";

    var m = ui.modal({
      title: isEdit ? "编辑条目" : "新增条目",
      sub: isEdit ? "保存后立即写入当地缓存并留痕。" : "条目是叶子节点，正文写在这里。",
      size: "wide",
      body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: isEdit ? "保存" : "创建",
          kind: "primary",
          onClick: function () {
            var nameEl = m.body.querySelector("#specEntryName");
            var name = String(nameEl ? nameEl.value : "").trim();
            if (!name) {
              ui.toast("请填写条目名称", "warn");
              if (nameEl) nameEl.focus();
              return false;
            }
            var tagEl = m.body.querySelector("#specEntryTags");
            var contentEl = m.body.querySelector("#specEntryContent");
            var tags = parseTags(tagEl ? tagEl.value : "");
            var content = contentEl ? contentEl.value : "";
            if (isEdit) {
              store.updateSpecNode(node.id, { name: name, content: content, tags: tags });
              ui.toast("条目已更新", "ok");
              return true;
            }
            var created = store.addSpecNode({
              parentId: parentId || null,
              kind: "entry",
              name: name,
              content: content,
              tags: tags
            });
            if (!created) {
              ui.toast("创建失败：上级分类不可用", "error");
              return false;
            }
            focusOn(created.id);
            ui.toast("已新增条目「" + created.name + "」", "ok");
            return true;
          }
        }
      ]
    });
  }

  /* ------------------------------ 弹窗：移动 ------------------------------ */
  function openMoveForm(id) {
    var node = id ? store.findSpec(id) : null;
    if (!node) return;
    var blocked = {};
    blocked[id] = true;
    store.specDescendants(id).forEach(function (n) { blocked[n.id] = true; });

    var options = ['<option value="">（根目录）</option>'];
    (function walk(parentId, depth) {
      store.specChildren(parentId).forEach(function (n) {
        if (n.kind !== "category" || blocked[n.id]) return;
        var indent = "";
        for (var i = 0; i < depth; i++) indent += "　";
        options.push('<option value="' + ui.esc(n.id) + '"' +
          ((node.parentId || null) === n.id ? " selected" : "") + ">" +
          indent + ui.esc(n.name) + "</option>");
        walk(n.id, depth + 1);
      });
    })(null, 0);

    var body = '<div class="spec-form">' +
      '<div class="field">' +
        '<label for="specMoveTarget">目标分类</label>' +
        '<select class="select" id="specMoveTarget">' + options.join("") + "</select>" +
        '<div class="hint">只能移到分类下，不能移到自身或自己的子分类里。</div>' +
      "</div>" +
    "</div>";

    var m = ui.modal({
      title: "移动节点",
      sub: "「" + node.name + "」",
      size: "narrow",
      body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: "移动",
          kind: "primary",
          onClick: function () {
            var sel = m.body.querySelector("#specMoveTarget");
            if (!sel) return false;
            var target = sel.value || null;
            if ((node.parentId || null) === target) {
              ui.toast("它已经在这个分类下了", "info");
              return true;
            }
            if (!store.moveSpecNode(id, target)) {
              ui.toast("移动失败：目标分类不合法", "error");
              return false;
            }
            ui.toast("已移动到新位置", "ok");
            return true;
          }
        }
      ]
    });
  }

  /* ------------------------------ 事件 ------------------------------ */
  function bind(view) {
    if (view.__specsBound) return;
    view.__specsBound = true;

    searchDebounced = ui.debounce(function (value) {
      setUi(function (u) { u.spQ = value; });
    }, 220);

    view.addEventListener("scroll", onViewScroll, true);
    ui.delegate(view, "[data-spec-act]", "click", onAct);
    ui.delegate(view, "[data-spec-cat]", "click", onPick);
    ui.delegate(view, "[data-spec-entry]", "click", onPick);
    ui.delegate(view, "[data-spec-cat], [data-spec-entry]", "keydown", onRowKey);
    ui.delegate(view, "#specSearch", "input", onSearchInput);
    ui.delegate(view, "#specSearch", "keydown", onSearchKey);
  }

  function onViewScroll(e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains("spec-tree")) treeScroll = t.scrollTop;
  }

  function onAct(e, el) {
    var act = el.getAttribute("data-spec-act") || "";
    var id = el.getAttribute("data-spec-id") || null;
    if (act === "toggle") {
      if (id) toggleOpen(id);
    } else if (act === "new-cat") {
      openCategoryForm(null, id);
    } else if (act === "new-entry") {
      if (id && !store.findSpec(id)) { ui.toast("上级分类已不存在", "warn"); return; }
      openEntryForm(null, id);
    } else if (act === "edit") {
      if (id) editNode(id);
    } else if (act === "del") {
      if (id) askDelete(id);
    } else if (act === "move") {
      if (id) openMoveForm(id);
    } else if (act === "clear-q") {
      clearQuery();
    } else if (act === "home") {
      clearSelection();
    }
  }

  function onPick(e, el) {
    if (e.target && e.target.closest && e.target.closest("[data-spec-act]")) return;
    var id = el.getAttribute("data-spec-cat") || el.getAttribute("data-spec-entry");
    if (id) selectNode(id);
  }

  function onRowKey(e, el) {
    if (e.target !== el) return;
    var isCat = el.hasAttribute("data-spec-cat");
    var id = el.getAttribute(isCat ? "data-spec-cat" : "data-spec-entry");
    if (!id) return;
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      selectNode(id);
      refocus('[data-spec-' + (isCat ? "cat" : "entry") + '="' + id + '"]');
      return;
    }
    if (!isCat) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (!isExpanded(id)) toggleOpen(id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (isExpanded(id)) toggleOpen(id);
    }
  }

  function onSearchInput(e, el) {
    var clear = pageEl && pageEl.querySelector('[data-spec-act="clear-q"]');
    if (clear) clear.hidden = !el.value;
    if (searchDebounced) searchDebounced(el.value);
  }

  function onSearchKey(e, el) {
    if (e.key !== "Escape" || !el.value) return;
    e.preventDefault();
    el.value = "";
    var clear = pageEl && pageEl.querySelector('[data-spec-act="clear-q"]');
    if (clear) clear.hidden = true;
    treeScroll = 0;
    setUi(function (u) { u.spQ = ""; });
    refocus("#specSearch");
  }

  WS.router.register("specs", {
    title: "规格手册",
    icon: "file-text",
    group: "管理",
    desc: "分类存放的硬性标准，随时核对",
    render: render
  });
})();
