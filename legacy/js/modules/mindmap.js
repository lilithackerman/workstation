/* ============================================================
 * 像素工作台 · 世界观图谱（思维导图）
 * 路由 id：mindmap
 * 用 SVG 可视化 state.worldview，支持拖拽 / 缩放 / 编辑
 * ============================================================ */
(function () {
  "use strict";

  var WS = window.WS;
  if (!WS || !WS.router || !WS.ui || !WS.store) return;

  var ui = WS.ui;
  var store = WS.store;

  var CATS = ["根设定", "规则", "资源", "势力", "地理", "历史", "技术", "社会", "角色"];
  var PALETTE = ["#ff9ec0", "#7fdcb6", "#ffcf7a", "#ff8fb6", "#c9b0ff", "#8fd0f5"];
  var WORLD_PICK = ["#ff9ec0", "#8fd0f5", "#c9b0ff", "#7fdcb6", "#ffcf7a", "#ff8fb6"];
  var CAT_COLORS = {
    "根设定": "#ff9ec0",
    "规则": "#7fdcb6",
    "资源": "#ffcf7a",
    "势力": "#ff8fb6",
    "地理": "#8fd0f5",
    "历史": "#ffcf7a",
    "技术": "#c9b0ff",
    "社会": "#ff8fb6",
    "角色": "#7fdcb6"
  };
  var MIN_ZOOM = 0.4;
  var MAX_ZOOM = 1.8;
  var NODE_W = 132;
  var NODE_H = 52;
  var ROOT_W = 156;
  var ROOT_H = 60;

  var rootEl = null;
  var canvasEl = null;
  var svgEl = null;
  var viewportEl = null;
  var edgesEl = null;
  var nodesEl = null;
  var zoomTextEl = null;

  var mmSearch = "";
  var mmDraft = null;
  var mmDraftFor = null;
  var dragNode = null;
  var panDrag = null;
  var firstPaint = true;

  /* ---------- 数据 ---------- */
  function state() { return store.state; }
  function uiState() { return store.state.ui || (store.state.ui = {}); }

  /* ---------- 世界观：母集是世界列表，每个世界一份独立词条图谱 ---------- */
  function allNodes() {
    var s = store.state;
    if (!Array.isArray(s.worldview)) s.worldview = [];
    return s.worldview;
  }
  function worlds() {
    var s = store.state;
    if (!Array.isArray(s.worlds)) s.worlds = [];
    return s.worlds;
  }
  function activeWorldId() {
    var id = uiState().mmWorld;
    if (!id) return null;
    return worlds().some(function (w) { return w.id === id; }) ? id : null;
  }
  function activeWorld() {
    var id = activeWorldId();
    return id ? worlds().filter(function (w) { return w.id === id; })[0] : null;
  }
  function world() {
    var w = activeWorld();
    if (!w) return [];
    return allNodes().filter(function (n) { return n.worldId === w.id; });
  }
  function worldStats(w) {
    var nodes = allNodes().filter(function (n) { return n.worldId === w.id; });
    var rels = 0;
    nodes.forEach(function (n) { rels += (n.relations || []).length; });
    return { nodes: nodes.length, rels: rels };
  }
  function canWrite() { return store.can("write"); }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function byId(id) {
    var list = world();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function isRoot(n) { return !!(n && (n.root || n.id === "w-01")); }

  function nodeSize(n) {
    return isRoot(n) ? { w: ROOT_W, h: ROOT_H } : { w: NODE_W, h: NODE_H };
  }

  function viewModel() {
    var s = store.state.mindmap;
    if (!s || typeof s !== "object") s = store.state.mindmap = {};
    if (typeof s.panX !== "number" || isNaN(s.panX)) s.panX = 40;
    if (typeof s.panY !== "number" || isNaN(s.panY)) s.panY = 40;
    if (typeof s.zoom !== "number" || isNaN(s.zoom)) s.zoom = 1;
    s.zoom = clamp(s.zoom, MIN_ZOOM, MAX_ZOOM);
    return s;
  }

  function ensurePositions() {
    var list = world();
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (!n) continue;
      if (typeof n.x !== "number" || isNaN(n.x)) {
        n.x = i === 0 ? 0 : Math.round(Math.cos(i * 0.9) * 240);
      }
      if (typeof n.y !== "number" || isNaN(n.y)) {
        n.y = i === 0 ? 0 : Math.round(Math.sin(i * 0.9) * 240);
      }
      if (!Array.isArray(n.relations)) n.relations = [];
      if (!Array.isArray(n.tags)) n.tags = [];
      if (!n.color) n.color = PALETTE[i % PALETTE.length];
    }
  }

  /* ---------- 文本 ---------- */
  function clipText(text, max) {
    var t = String(text == null ? "" : text).trim();
    if (!t) t = "未命名";
    return t.length > max ? t.slice(0, max - 1) + "…" : t;
  }

  function highlight(text, q) {
    var t = String(text == null ? "" : text);
    if (!q) return ui.esc(t);
    var idx = t.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return ui.esc(t);
    return ui.esc(t.slice(0, idx)) + "<mark>" + ui.esc(t.slice(idx, idx + q.length)) + "</mark>" +
      ui.esc(t.slice(idx + q.length));
  }

  function f(n) { return Math.round(n * 10) / 10; }

  /* ---------- 页面骨架 ---------- */
  function worldOptions(selId) {
    return worlds().map(function (w) {
      return '<option value="' + ui.esc(w.id) + '"' + (w.id === selId ? " selected" : "") + ">" + ui.esc(w.title) + "</option>";
    }).join("");
  }

  function headHTML() {
    var w = activeWorld();
    var count = world().length;
    var actions = "";
    if (canWrite()) {
      actions += '<button type="button" class="btn primary" data-act="new-node">' +
        ui.icon("plus") + "新增词条</button>";
      actions += '<button type="button" class="btn" data-act="auto-layout">' +
        ui.icon("sparkles") + "自动整理</button>";
      actions += '<button type="button" class="btn ghost" data-act="edit-world" title="编辑这个世界的信息">' +
        ui.icon("edit") + "世界信息</button>";
    } else {
      actions += '<span class="badge" title="当前角色仅可阅读">只读</span>';
    }
    actions += '<button type="button" class="btn ghost" data-act="fit">' +
      ui.icon("target") + "适应画布</button>";
    actions += '<button type="button" class="btn ghost" data-act="export">' +
      ui.icon("download") + "导出</button>";

    return '<header class="page-head">' +
      "<div>" +
        '<div class="mm-crumbs">' +
          '<button type="button" class="btn xs ghost" data-act="back-worlds">' + ui.icon("arrow-right") + "全部世界观</button>" +
          '<span class="faint">/</span>' +
          '<span class="badge accent">' + ui.esc(w.title) + "</span>" +
        "</div>" +
        "<h1>" + ui.icon("map") + " " + ui.esc(w.title) + ' <span class="badge accent">' + count + " 个词条</span></h1>" +
        '<div class="sub">' + ui.esc(w.subtitle || "思维导图") + "：拖拽节点、滚轮缩放、点击编辑。" + "</div>" +
      "</div>" +
      '<div class="head-actions">' +
        '<select class="select mm-world-select" data-world-switch aria-label="切换世界观">' + worldOptions(w.id) + "</select>" +
        actions +
      "</div>" +
    "</header>";
  }

  function canvasHTML() {
    return '<section class="card mm-card" aria-label="世界观关系图">' +
      '<div class="mm-canvas" id="mmCanvas">' +
        '<svg class="mm-svg" id="mmSvg" role="img" aria-label="世界观词条关系图，可拖拽节点、滚轮缩放">' +
          '<defs>' +
            '<marker id="mm-arrow" class="mm-arrow" viewBox="0 0 10 10" refX="9" refY="5" ' +
              'markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
              '<path d="M0 0 L10 5 L0 10 Z"></path>' +
            "</marker>" +
          "</defs>" +
          '<g id="mmViewport"><g id="mmEdges"></g><g id="mmNodes"></g></g>' +
        "</svg>" +
        '<div class="mm-legend" id="mmLegend"></div>' +
        '<div class="mm-zoom" role="group" aria-label="画布缩放">' +
          '<button type="button" class="mm-zbtn" data-act="zoom-out" aria-label="缩小画布">−</button>' +
          '<span class="mm-zoom-val" id="mmZoomVal">100%</span>' +
          '<button type="button" class="mm-zbtn" data-act="zoom-in" aria-label="放大画布">＋</button>' +
        "</div>" +
      "</div>" +
    "</section>";
  }

  function sideHTML() {
    return '<aside class="card mm-side" aria-label="词条列表与详情">' +
      '<div class="mm-side-top">' +
        '<div class="search-box">' + ui.icon("search") +
          '<input id="mmSearch" type="search" placeholder="搜索词条" value="' + ui.esc(mmSearch) + '" aria-label="搜索词条">' +
        "</div>" +
      "</div>" +
      '<div class="mm-list" id="mmList"></div>' +
      '<div class="mm-detail" id="mmDetail"></div>' +
    "</aside>";
  }

  /* ---------- 画布绘制 ---------- */
  function edgeHTML(src, tgt, label) {
    var ss = nodeSize(src);
    var ts = nodeSize(tgt);
    var dx = tgt.x - src.x;
    var dy = tgt.y - src.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var t1 = Math.min(ss.w / 2 / Math.max(Math.abs(ux), 0.001), ss.h / 2 / Math.max(Math.abs(uy), 0.001));
    var t2 = Math.min(ts.w / 2 / Math.max(Math.abs(ux), 0.001), ts.h / 2 / Math.max(Math.abs(uy), 0.001));
    var ax = src.x + ux * (t1 + 3);
    var ay = src.y + uy * (t1 + 3);
    var bx = tgt.x - ux * (t2 + 7);
    var by = tgt.y - uy * (t2 + 7);
    var mx = (ax + bx) / 2;
    var my = (ay + by) / 2;
    var bend = Math.min(36, len * 0.16) * (src.id < tgt.id ? 1 : -1);
    var cx = mx + (-uy) * bend;
    var cy = my + ux * bend;

    var lx = 0.25 * ax + 0.5 * cx + 0.25 * bx;
    var ly = 0.25 * ay + 0.5 * cy + 0.25 * by;
    var lqx = -uy;
    var lqy = ux;
    lx += lqx * 9;
    ly += lqy * 9;

    var hot = (uiState().mmSelected === src.id || uiState().mmSelected === tgt.id) ? " hot" : "";
    return '<g class="mm-edge-g" data-a="' + ui.esc(src.id) + '" data-b="' + ui.esc(tgt.id) + '">' +
      '<path class="mm-edge' + hot + '" d="M' + f(ax) + " " + f(ay) +
        " Q" + f(cx) + " " + f(cy) + " " + f(bx) + " " + f(by) + '" marker-end="url(#mm-arrow)"></path>' +
      '<text class="mm-edge-label" x="' + f(lx) + '" y="' + f(ly) + '">' + ui.esc(label || "关联") + "</text>" +
    "</g>";
  }

  function edgesHTML() {
    var list = world();
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var src = list[i];
      if (!src) continue;
      var rels = src.relations || [];
      for (var j = 0; j < rels.length; j++) {
        var rel = rels[j];
        if (!rel || !rel.to) continue;
        var tgt = byId(rel.to);
        if (!tgt || tgt === src) continue;
        var key = src.id < tgt.id ? src.id + "|" + tgt.id : tgt.id + "|" + src.id;
        if (seen[key]) continue;
        seen[key] = true;
        out.push(edgeHTML(src, tgt, rel.label));
      }
    }
    return out.join("");
  }

  function nodeHTML(n) {
    if (!n) return "";
    var size = nodeSize(n);
    var root = isRoot(n);
    var selected = uiState().mmSelected === n.id;
    var color = n.color || PALETTE[0];
    var title = clipText(n.title, root ? 12 : 9);
    var cat = n.category || "规则";
    var summary = String(n.summary || "").slice(0, 60);
    var aria = (n.title || "未命名") + "，" + cat + "，按回车选中";

    return '<g class="mm-node' + (root ? " root" : "") + (selected ? " selected" : "") + '"' +
      ' data-node="' + ui.esc(n.id) + '" tabindex="0" role="button"' +
      ' aria-label="' + ui.esc(aria) + '"' +
      ' style="--nc:' + ui.esc(color) + '"' +
      ' transform="translate(' + f(n.x) + "," + f(n.y) + ')">' +
      "<title>" + ui.esc((n.title || "未命名") + "\n" + cat + (summary ? "\n" + summary : "")) + "</title>" +
      '<rect class="mm-node-bg" x="' + (-size.w / 2) + '" y="' + (-size.h / 2) + '" width="' + size.w +
        '" height="' + size.h + '" rx="' + (root ? 15 : 12) + '"></rect>' +
      '<rect class="mm-node-bar" x="' + (-size.w / 2 + 1) + '" y="-12" width="3" height="24" rx="1.5"></rect>' +
      '<text class="mm-node-title" x="0" y="' + (root ? -3 : 0) + '">' + ui.esc(title) + "</text>" +
      '<text class="mm-node-cat" x="0" y="' + (root ? 17 : 16) + '">' + ui.esc(cat) + "</text>" +
    "</g>";
  }

  function paintSvg() {
    if (edgesEl) edgesEl.innerHTML = edgesHTML();
    if (nodesEl) nodesEl.innerHTML = world().map(nodeHTML).join("");
    paintLegend();
  }

  function paintEdges() {
    if (edgesEl) edgesEl.innerHTML = edgesHTML();
  }

  function paintSelection() {
    if (nodesEl) {
      var sel = uiState().mmSelected;
      var nodes = nodesEl.querySelectorAll(".mm-node");
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].classList.toggle("selected", nodes[i].getAttribute("data-node") === sel);
      }
    }
    paintEdges();
  }

  function paintLegend() {
    var host = rootEl && rootEl.querySelector("#mmLegend");
    if (!host) return;
    var present = [];
    world().forEach(function (n) {
      var c = (n && n.category) || "未分类";
      if (present.indexOf(c) === -1) present.push(c);
    });
    var order = CATS.filter(function (c) { return present.indexOf(c) !== -1; }).concat(present.filter(function (c) {
      return CATS.indexOf(c) === -1;
    }));
    host.innerHTML = '<span class="mm-legend-title">分类</span>' +
      order.map(function (c) {
        return '<span class="mm-legend-item" title="分类参考色，节点颜色可在右侧自定义">' +
          '<i style="background:' + ui.esc(CAT_COLORS[c] || "var(--muted)") + '"></i>' + ui.esc(c) + "</span>";
      }).join("") +
      '<span class="mm-legend-sep" aria-hidden="true"></span>' +
      '<span class="mm-legend-item mm-legend-dir">' + ui.icon("arrow-right") + "箭头指向关联目标</span>";
  }

  function applyTransform() {
    if (!viewportEl) return;
    var v = viewModel();
    viewportEl.setAttribute("transform",
      "translate(" + f(v.panX) + "," + f(v.panY) + ") scale(" + f(v.zoom) + ")");
    if (zoomTextEl) zoomTextEl.textContent = Math.round(v.zoom * 100) + "%";
  }

  /* ---------- 右侧列表 ---------- */
  function paintList() {
    var host = rootEl && rootEl.querySelector("#mmList");
    if (!host) return;
    var list = world();
    if (!list.length) {
      host.innerHTML = ui.empty({
        icon: "map",
        size: "sm",
        title: "还没有词条",
        desc: "点击「新增词条」建立第一个设定。"
      });
      return;
    }
    var q = String(mmSearch || "").trim().toLowerCase();
    var filtered = list.filter(function (n) {
      if (!q) return true;
      var hay = [n.title, n.category, n.summary, n.content, (n.tags || []).join(" ")].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    if (!filtered.length) {
      host.innerHTML = ui.empty({
        icon: "search",
        size: "sm",
        title: "没有匹配的词条",
        desc: "试试其它关键词。"
      });
      return;
    }

    var order = CATS.filter(function (c) {
      return filtered.some(function (n) { return (n.category || "未分类") === c; });
    });
    filtered.forEach(function (n) {
      var c = n.category || "未分类";
      if (order.indexOf(c) === -1) order.push(c);
    });

    var sel = uiState().mmSelected;
    host.innerHTML = order.map(function (cat) {
      var items = filtered.filter(function (n) { return (n.category || "未分类") === cat; });
      return '<div class="mm-group">' +
        '<div class="mm-group-label">' + ui.esc(cat) +
          '<span class="mm-group-count">' + items.length + "</span></div>" +
        items.map(function (n) {
          var color = n.color || CAT_COLORS[cat] || PALETTE[0];
          return '<button type="button" class="mm-item' + (n.id === sel ? " active" : "") + '"' +
            ' data-mmn="' + ui.esc(n.id) + '" title="' + ui.esc(n.title || "未命名") + '">' +
            '<i class="mm-dot" style="background:' + ui.esc(color) + '"></i>' +
            '<span class="mm-item-title">' + highlight(n.title || "未命名", q) + "</span>" +
            '<span class="mm-item-cat">' + ui.esc(n.category || "未分类") + "</span>" +
          "</button>";
        }).join("") +
      "</div>";
    }).join("");
  }

  /* ---------- 右侧详情 / 编辑 ---------- */
  function getDraft(n) {
    if (mmDraft && mmDraftFor === n.id) return mmDraft;
    mmDraft = {
      id: n.id,
      title: n.title || "",
      category: n.category || "规则",
      summary: n.summary || "",
      content: n.content || "",
      tags: (n.tags || []).join(", "),
      color: n.color || PALETTE[0]
    };
    mmDraftFor = n.id;
    return mmDraft;
  }

  function targetOptions(excludeId) {
    return world().filter(function (n) { return n.id !== excludeId; }).map(function (n) {
      return '<option value="' + ui.esc(n.id) + '">' + ui.esc(n.title || "未命名") + "</option>";
    }).join("");
  }

  function relListHTML(n, editable) {
    var rows = [];
    (n.relations || []).forEach(function (rel, i) {
      if (!rel) return;
      var target = byId(rel.to);
      if (!target) return;
      rows.push('<div class="mm-rel-row">' +
        '<span class="mm-rel-target">' + ui.esc(target.title || "未命名") + "</span>" +
        '<span class="mm-rel-arrow">' + ui.icon("arrow-right") + "</span>" +
        '<span class="mm-rel-label">' + ui.esc(rel.label || "关联") + "</span>" +
        (editable
          ? '<button type="button" class="icon-btn mm-rel-del" data-act="del-rel" data-rel="' + i +
            '" aria-label="删除与「' + ui.esc(target.title || "未命名") + '」的关系">' + ui.icon("x") + "</button>"
          : "") +
      "</div>");
    });
    return rows.length
      ? '<div class="mm-rel-list">' + rows.join("") + "</div>"
      : '<div class="mm-rel-empty">暂无关联关系</div>';
  }

  function detailFormHTML(n) {
    var d = getDraft(n);
    var cats = CATS.slice();
    if (d.category && cats.indexOf(d.category) === -1) cats.push(d.category);
    var catOptions = cats.map(function (c) {
      return '<option value="' + ui.esc(c) + '"' + (c === d.category ? " selected" : "") + ">" + ui.esc(c) + "</option>";
    }).join("");
    var swatches = PALETTE.map(function (c) {
      return '<button type="button" class="mm-swatch' + (c === d.color ? " active" : "") + '"' +
        ' data-mm-swatch="' + c + '" style="--sw:' + c + '" aria-label="使用颜色 ' + c + '" title="' + c + '"></button>';
    }).join("");

    return '<div class="mm-detail-body">' +
      '<div class="mm-detail-head"><h3>词条详情</h3>' +
        '<span class="badge accent">编辑中</span></div>' +
      '<div class="field"><label for="mmTitle">标题</label>' +
        '<input id="mmTitle" class="input sm" data-mm-field="title" value="' + ui.esc(d.title) + '" placeholder="词条标题"></div>' +
      '<div class="field"><label for="mmCat">分类</label>' +
        '<select id="mmCat" class="select" data-mm-field="category">' + catOptions + "</select></div>" +
      '<div class="field"><label for="mmSummary">摘要</label>' +
        '<textarea id="mmSummary" class="textarea mm-ta-sm" rows="2" data-mm-field="summary">' + ui.esc(d.summary) + "</textarea></div>" +
      '<div class="field"><label for="mmContent">正文</label>' +
        '<textarea id="mmContent" class="textarea mm-ta-md" rows="4" data-mm-field="content">' + ui.esc(d.content) + "</textarea></div>" +
      '<div class="field"><label for="mmTags">标签</label>' +
        '<input id="mmTags" class="input sm" data-mm-field="tags" value="' + ui.esc(d.tags) + '" placeholder="逗号分隔"></div>' +
      '<div class="field"><span class="label">颜色</span>' +
        '<div class="mm-swatches" role="group" aria-label="词条颜色">' + swatches + "</div></div>" +
      '<div class="mm-relations">' +
        '<div class="mm-rel-head"><span class="label">关联关系</span>' +
          '<span class="mm-rel-hint">当前词条 → 目标</span></div>' +
        relListHTML(n, true) +
        '<div class="mm-rel-add">' +
          '<select class="select" data-mm-rel-target aria-label="选择关系目标词条">' + targetOptions(n.id) + "</select>" +
          '<div class="mm-rel-add-row">' +
            '<input class="input sm" data-mm-rel-label placeholder="关系标签，如：构成" aria-label="关系标签">' +
            '<button type="button" class="btn sm" data-act="add-rel">添加</button>' +
          "</div>" +
        "</div>" +
      "</div>" +
      '<div class="mm-detail-actions">' +
        '<button type="button" class="btn sm danger" data-act="del-node">' + ui.icon("trash") + "删除</button>" +
        '<button type="button" class="btn sm primary" data-act="save-node">' + ui.icon("save") + "保存</button>" +
      "</div>" +
      '<p class="mm-detail-note">关系与配色即时保存；标题、摘要等文本点击「保存」后写入。</p>' +
    "</div>";
  }

  function detailReadHTML(n) {
    var tags = (n.tags || []).map(function (t) {
      return '<span class="tag">' + ui.esc(t) + "</span>";
    }).join("");
    return '<div class="mm-detail-body">' +
      '<div class="mm-detail-head"><h3>' + ui.esc(n.title || "未命名") + "</h3>" +
        '<span class="badge">' + ui.esc(n.category || "规则") + "</span></div>" +
      (n.summary ? '<p class="mm-read-summary">' + ui.esc(n.summary) + "</p>" : "") +
      (n.content ? '<div class="mm-read-content">' + ui.esc(n.content).replace(/\n/g, "<br>") + "</div>" : "") +
      (tags ? '<div class="mm-read-tags">' + tags + "</div>" : "") +
      '<div class="mm-relations">' +
        '<div class="mm-rel-head"><span class="label">关联关系</span></div>' +
        relListHTML(n, false) +
      "</div>" +
    "</div>";
  }

  function paintDetail() {
    var host = rootEl && rootEl.querySelector("#mmDetail");
    if (!host) return;
    var n = byId(uiState().mmSelected);
    if (!n) {
      host.innerHTML = ui.empty({
        icon: "target",
        size: "sm",
        title: "选择一个词条",
        desc: "点击画布节点，或在左侧列表里选择词条查看详情。"
      });
      return;
    }
    host.innerHTML = canWrite() ? detailFormHTML(n) : detailReadHTML(n);
  }

  function paintSide() {
    paintList();
    paintDetail();
  }

  /* ---------- 选择 ---------- */
  function selectNode(id, center) {
    var n = byId(id);
    if (!n) return;
    if (uiState().mmSelected !== id) {
      uiState().mmSelected = id;
      mmDraft = null;
      mmDraftFor = null;
      store.saveSoon();
    }
    if (center) centerOnNode(n);
    paintSelection();
    paintDetail();
    paintList();
  }

  function centerOnNode(n) {
    if (!canvasEl) return;
    var v = viewModel();
    v.panX = canvasEl.clientWidth / 2 - n.x * v.zoom;
    v.panY = canvasEl.clientHeight / 2 - n.y * v.zoom;
    applyTransform();
    store.saveSoon();
  }

  /* ---------- 视口 ---------- */
  function zoomAt(mx, my, next) {
    var v = viewModel();
    var z = clamp(next, MIN_ZOOM, MAX_ZOOM);
    var wx = (mx - v.panX) / v.zoom;
    var wy = (my - v.panY) / v.zoom;
    v.zoom = z;
    v.panX = mx - wx * z;
    v.panY = my - wy * z;
    applyTransform();
    store.saveSoon();
  }

  function zoomBy(factor) {
    if (!canvasEl) return;
    zoomAt(canvasEl.clientWidth / 2, canvasEl.clientHeight / 2, viewModel().zoom * factor);
  }

  function fitView() {
    if (!canvasEl || !world().length) return;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    world().forEach(function (n) {
      var s = nodeSize(n);
      minX = Math.min(minX, n.x - s.w / 2);
      maxX = Math.max(maxX, n.x + s.w / 2);
      minY = Math.min(minY, n.y - s.h / 2);
      maxY = Math.max(maxY, n.y + s.h / 2);
    });
    var cw = canvasEl.clientWidth;
    var ch = canvasEl.clientHeight;
    if (!cw || !ch) return;
    var pad = 64;
    var bw = Math.max(maxX - minX, 1);
    var bh = Math.max(maxY - minY, 1);
    var z = clamp(Math.min((cw - pad * 2) / bw, (ch - pad * 2) / bh), MIN_ZOOM, 1.35);
    var v = viewModel();
    v.zoom = z;
    v.panX = cw / 2 - ((minX + maxX) / 2) * z;
    v.panY = ch / 2 - ((minY + maxY) / 2) * z;
    applyTransform();
    store.saveSoon();
  }

  function ensureVisible() {
    if (!canvasEl || !world().length) return;
    var cw = canvasEl.clientWidth;
    var ch = canvasEl.clientHeight;
    if (!cw || !ch) return;
    var v = viewModel();
    var visible = true;
    world().forEach(function (n) {
      if (!visible) return;
      var sx = n.x * v.zoom + v.panX;
      var sy = n.y * v.zoom + v.panY;
      if (sx < 0 || sy < 0 || sx > cw || sy > ch) visible = false;
    });
    if (!visible) fitView();
  }

  /* ---------- 拖拽 / 平移 / 缩放 ---------- */
  function pointerDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var nodeEl = e.target && e.target.closest ? e.target.closest(".mm-node") : null;
    if (nodeEl) {
      beginNodeDrag(e, nodeEl);
      return;
    }
    beginPan(e);
  }

  function beginNodeDrag(e, el) {
    var id = el.getAttribute("data-node");
    var n = byId(id);
    if (!n) return;
    e.preventDefault();
    if (uiState().mmSelected !== id) {
      uiState().mmSelected = id;
      mmDraft = null;
      mmDraftFor = null;
      store.saveSoon();
      paintSelection();
      paintDetail();
      paintList();
    }
    if (!canWrite()) return;
    dragNode = { id: id, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y };
    if (canvasEl) canvasEl.classList.add("is-dragging-node");
    document.addEventListener("pointermove", onNodeMove);
    document.addEventListener("pointerup", onNodeUp);
    document.addEventListener("pointercancel", onNodeUp);
  }

  function onNodeMove(e) {
    if (!dragNode) return;
    var n = byId(dragNode.id);
    if (!n) return;
    var v = viewModel();
    var dx = (e.clientX - dragNode.sx) / v.zoom;
    var dy = (e.clientY - dragNode.sy) / v.zoom;
    n.x = dragNode.ox + dx;
    n.y = dragNode.oy + dy;
    var el = nodesEl && nodesEl.querySelector('[data-node="' + n.id + '"]');
    if (el) el.setAttribute("transform", "translate(" + f(n.x) + "," + f(n.y) + ")");
    paintEdges();
  }

  function onNodeUp() {
    if (dragNode) {
      var n = byId(dragNode.id);
      if (n) {
        n.x = Math.round(n.x);
        n.y = Math.round(n.y);
        var el = nodesEl && nodesEl.querySelector('[data-node="' + n.id + '"]');
        if (el) el.setAttribute("transform", "translate(" + f(n.x) + "," + f(n.y) + ")");
      }
      store.saveSoon();
      dragNode = null;
    }
    if (canvasEl) canvasEl.classList.remove("is-dragging-node");
    document.removeEventListener("pointermove", onNodeMove);
    document.removeEventListener("pointerup", onNodeUp);
    document.removeEventListener("pointercancel", onNodeUp);
  }

  function beginPan(e) {
    var v = viewModel();
    panDrag = { sx: e.clientX, sy: e.clientY, px: v.panX, py: v.panY };
    if (canvasEl) canvasEl.classList.add("is-panning");
    document.addEventListener("pointermove", onPanMove);
    document.addEventListener("pointerup", onPanUp);
    document.addEventListener("pointercancel", onPanUp);
  }

  function onPanMove(e) {
    if (!panDrag) return;
    var v = viewModel();
    v.panX = panDrag.px + (e.clientX - panDrag.sx);
    v.panY = panDrag.py + (e.clientY - panDrag.sy);
    applyTransform();
  }

  function onPanUp() {
    if (panDrag) {
      store.saveSoon();
      panDrag = null;
    }
    if (canvasEl) canvasEl.classList.remove("is-panning");
    document.removeEventListener("pointermove", onPanMove);
    document.removeEventListener("pointerup", onPanUp);
    document.removeEventListener("pointercancel", onPanUp);
  }

  function onWheel(e) {
    e.preventDefault();
    if (!svgEl) return;
    var rect = svgEl.getBoundingClientRect();
    var factor = Math.exp(-(e.deltaY || 0) * 0.0012);
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, viewModel().zoom * factor);
  }

  function cleanupInteractions() {
    document.removeEventListener("pointermove", onNodeMove);
    document.removeEventListener("pointerup", onNodeUp);
    document.removeEventListener("pointercancel", onNodeUp);
    document.removeEventListener("pointermove", onPanMove);
    document.removeEventListener("pointerup", onPanUp);
    document.removeEventListener("pointercancel", onPanUp);
    dragNode = null;
    panDrag = null;
  }

  /* ---------- 行为 ---------- */
  function addNode() {
    if (!canWrite()) return;
    var v = viewModel();
    var cw = canvasEl ? canvasEl.clientWidth : 800;
    var ch = canvasEl ? canvasEl.clientHeight : 520;
    var node = {
      id: store.uid("w"),
      worldId: activeWorldId(),
      title: "未命名词条",
      category: "规则",
      summary: "",
      content: "",
      color: PALETTE[0],
      x: Math.round((cw / 2 - v.panX) / v.zoom),
      y: Math.round((ch / 2 - v.panY) / v.zoom),
      tags: [],
      relations: [],
      updatedAt: new Date().toISOString()
    };
    allNodes().push(node);
    uiState().mmSelected = node.id;
    mmDraft = null;
    mmDraftFor = null;
    store.addAudit("新建词条", node.title, "create");
    store.commit("mm-new");
    ui.toast("已新增词条，请在右侧完善设定", "ok");
    setTimeout(function () {
      if (!rootEl) return;
      var input = rootEl.querySelector('[data-mm-field="title"]');
      if (input) {
        input.focus();
        if (input.select) input.select();
      }
    }, 60);
  }

  function saveNode() {
    var n = byId(uiState().mmSelected);
    if (!n) return;
    var page = rootEl && rootEl.firstElementChild;
    if (!page) return;
    var titleEl = page.querySelector('[data-mm-field="title"]');
    var title = titleEl ? titleEl.value.trim() : String((getDraft(n) || {}).title || "").trim();
    if (!title) {
      ui.toast("词条标题不能为空", "warn");
      if (titleEl) titleEl.focus();
      return;
    }
    function val(name, fallback) {
      var el = page.querySelector('[data-mm-field="' + name + '"]');
      return el ? el.value : fallback;
    }
    n.title = title;
    n.category = val("category", n.category || "规则");
    n.summary = val("summary", n.summary || "");
    n.content = val("content", n.content || "");
    n.tags = String(val("tags", (n.tags || []).join(",")) || "")
      .split(/[,，、]/)
      .map(function (s) { return String(s).trim(); })
      .filter(function (s) { return !!s; });
    n.updatedAt = new Date().toISOString();
    store.addAudit("更新词条", n.title, "update");
    mmDraft = null;
    mmDraftFor = null;
    store.commit("mm-save");
    ui.toast("词条已保存", "ok");
  }

  function deleteNode() {
    if (!canWrite()) return;
    var n = byId(uiState().mmSelected);
    if (!n) return;
    if (world().length <= 1) {
      ui.toast("至少保留 1 个词条", "warn");
      return;
    }
    var title = n.title || "未命名";
    ui.confirm({
      title: "删除词条",
      message: "确定删除「" + title + "」？其它词条中指向它的关系会一并清理。",
      okText: "删除",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      var all = allNodes();
      var idx = -1;
      for (var i = 0; i < all.length; i++) {
        if (all[i].id === n.id) { idx = i; break; }
      }
      if (idx < 0) return;
      all.splice(idx, 1);
      all.forEach(function (other) {
        if (!Array.isArray(other.relations)) return;
        other.relations = other.relations.filter(function (rel) {
          return rel && rel.to !== n.id;
        });
      });
      var arr = world();
      var next = arr[0] || arr[arr.length - 1] || null;
      uiState().mmSelected = next ? next.id : null;
      mmDraft = null;
      mmDraftFor = null;
      store.addAudit("删除词条", title, "delete");
      store.commit("mm-delete");
      ui.toast("词条已删除", "ok");
    });
  }

  function addRelation() {
    if (!canWrite()) return;
    var n = byId(uiState().mmSelected);
    if (!n) return;
    var page = rootEl && rootEl.firstElementChild;
    if (!page) return;
    var targetEl = page.querySelector("[data-mm-rel-target]");
    var labelEl = page.querySelector("[data-mm-rel-label]");
    var targetId = targetEl ? targetEl.value : "";
    if (!targetId) {
      ui.toast("请选择目标词条", "warn");
      return;
    }
    if (targetId === n.id) {
      ui.toast("不能关联到自身", "warn");
      return;
    }
    var label = (labelEl && labelEl.value.trim()) || "关联";
    if (!Array.isArray(n.relations)) n.relations = [];
    var dup = n.relations.some(function (rel) {
      return rel && rel.to === targetId && (rel.label || "") === label;
    });
    if (dup) {
      ui.toast("该关系已存在", "info");
      return;
    }
    n.relations.push({ to: targetId, label: label });
    var target = byId(targetId);
    store.addAudit("新增关系", (n.title || "词条") + " → " + (target ? target.title || "词条" : "词条") + "（" + label + "）", "update");
    store.saveSoon();
    paintEdges();
    paintDetail();
    ui.toast("关系已添加", "ok");
  }

  function deleteRelation(index) {
    if (!canWrite()) return;
    var n = byId(uiState().mmSelected);
    if (!n || !Array.isArray(n.relations)) return;
    var i = parseInt(index, 10);
    if (isNaN(i) || !n.relations[i]) return;
    var rel0 = n.relations[i];
    var target0 = rel0 ? byId(rel0.to) : null;
    ui.confirm({
      title: "删除这条关系？",
      message: "「" + (n.title || "词条") + "」与「" + (target0 ? target0.title || "词条" : "词条") + "」之间的连线会被删除，两个词条本身保留。",
      okText: "删除",
      danger: true
    }).then(function (yes) {
      if (!yes) return;
      var n2 = byId(uiState().mmSelected);
      if (!n2 || !Array.isArray(n2.relations)) return;
      var i2 = parseInt(index, 10);
      if (isNaN(i2) || !n2.relations[i2]) return;
      var rel = n2.relations.splice(i2, 1)[0];
      var target = rel ? byId(rel.to) : null;
      store.addAudit("删除关系", (n2.title || "词条") + " → " + (target ? target.title || "词条" : "词条"), "update");
      store.saveSoon();
      paintEdges();
      paintDetail();
      ui.toast("关系已删除", "ok");
    });
  }

  function pickColor(color) {
    if (!canWrite()) return;
    var n = byId(uiState().mmSelected);
    if (!n || PALETTE.indexOf(color) === -1) return;
    var d = getDraft(n);
    d.color = color;
    n.color = color;
    store.saveSoon();
    if (nodesEl) {
      var el = nodesEl.querySelector('[data-node="' + n.id + '"]');
      if (el) el.style.setProperty("--nc", color);
    }
    var swatches = rootEl ? rootEl.querySelectorAll(".mm-swatch") : [];
    for (var i = 0; i < swatches.length; i++) {
      swatches[i].classList.toggle("active", swatches[i].getAttribute("data-mm-swatch") === color);
    }
    paintList();
  }

  function autoLayout() {
    if (!canWrite()) return;
    var list = world();
    if (!list.length) return;
    var root = list.filter(isRoot)[0] || list[0];

    var adj = {};
    list.forEach(function (n) { adj[n.id] = []; });
    list.forEach(function (n) {
      (n.relations || []).forEach(function (rel) {
        if (!rel || !rel.to || !adj[rel.to] || rel.to === n.id) return;
        if (adj[n.id].indexOf(rel.to) === -1) adj[n.id].push(rel.to);
        if (adj[rel.to].indexOf(n.id) === -1) adj[rel.to].push(n.id);
      });
    });

    var depth = {};
    depth[root.id] = 0;
    var queue = [root.id];
    while (queue.length) {
      var cur = queue.shift();
      (adj[cur] || []).forEach(function (nb) {
        if (depth[nb] == null) {
          depth[nb] = depth[cur] + 1;
          queue.push(nb);
        }
      });
    }

    root.x = 0;
    root.y = 0;
    var layers = {};
    list.forEach(function (n) {
      if (n.id === root.id) return;
      if (depth[n.id] == null) return;
      var d = depth[n.id];
      if (!layers[d]) layers[d] = [];
      layers[d].push(n);
    });

    Object.keys(layers).forEach(function (key) {
      var d = parseInt(key, 10);
      var arr = layers[key];
      var radius = d === 1 ? 230 : d === 2 ? 430 : 430 + 200 * (d - 2);
      var offset = (d - 1) * 0.32;
      arr.forEach(function (n, i) {
        var angle = -Math.PI / 2 + (Math.PI * 2 * i / arr.length) + offset;
        n.x = Math.round(Math.cos(angle) * radius);
        n.y = Math.round(Math.sin(angle) * radius);
      });
    });

    var loose = list.filter(function (n) { return depth[n.id] == null; });
    loose.forEach(function (n, i) {
      n.x = 780;
      n.y = Math.round((i - (loose.length - 1) / 2) * 96);
    });

    fitView();
    store.addAudit("自动整理图谱", list.length + " 个词条", "update");
    store.commit("mm-layout");
    ui.toast("已按关系自动整理布局", "ok");
  }

  function exportJSON() {
    var w = activeWorld();
    var data = {
      app: "pixel-workstation",
      kind: "worldview-graph",
      exportedAt: new Date().toISOString(),
      world: w ? { id: w.id, title: w.title, subtitle: w.subtitle, desc: w.desc, color: w.color } : null,
      worldview: world(),
      mindmap: viewModel()
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = (w ? String(w.title).replace(/[\\/:*?"<>|\s]+/g, "-") + "-worldview" : "worldview-graph") + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    store.addAudit("导出图谱", (w ? w.title : "worldview") + "-worldview.json", "export");
    store.saveSoon();
    ui.toast("图谱 JSON 已导出", "ok");
  }

  /* ---------- 世界观母集：列表 + 新建 / 编辑 / 删除 ---------- */
  function worldCardHTML(w) {
    var st = worldStats(w);
    var updated = w.updatedAt ? ui.timeAgo(w.updatedAt) : "尚未编辑";
    return '<article class="world-card" style="--wc:' + ui.esc(w.color || "#ff9ec0") + '">' +
      '<div class="world-cover" aria-hidden="true"><span class="world-initial">' + ui.esc(String(w.title || "?").slice(0, 1)) + "</span></div>" +
      '<div class="world-body">' +
        '<h3 class="world-title">' + ui.esc(w.title) + "</h3>" +
        '<div class="world-sub">' + ui.esc(w.subtitle || "独立世界观") + "</div>" +
        '<p class="world-desc">' + ui.esc(w.desc || "还没有简介，点「编辑」补充这个世界的一句话说明。") + "</p>" +
        '<div class="world-stats">' +
          "<span><b>" + st.nodes + "</b> 词条</span>" +
          "<span><b>" + st.rels + "</b> 关系</span>" +
          '<span class="faint">' + ui.esc(updated) + "</span>" +
        "</div>" +
      "</div>" +
      '<div class="world-foot">' +
        '<button type="button" class="btn sm primary" data-world-open="' + ui.esc(w.id) + '">' + ui.icon("map") + "进入图谱</button>" +
        '<button type="button" class="btn sm ghost" data-world-edit="' + ui.esc(w.id) + '">' + ui.icon("edit") + "编辑</button>" +
        '<button type="button" class="btn sm ghost danger" data-world-del="' + ui.esc(w.id) + '" aria-label="删除世界观">' + ui.icon("trash") + "</button>" +
      "</div>" +
    "</article>";
  }

  function renderWorlds(view) {
    var list = worlds();
    var inner = list.length
      ? '<div class="world-grid">' + list.map(worldCardHTML).join("") + "</div>"
      : ui.empty({
        icon: "map",
        title: "还没有世界观",
        desc: "每个故事可以有一张独立的世界观图谱。先创建一个世界，再往里面添加词条与关系。",
        actionHtml: '<button type="button" class="btn sm primary" data-act="new-world">' + ui.icon("plus") + "新建世界观</button>"
      });

    view.innerHTML = '<div class="page mm-page mm-worlds">' +
      '<header class="page-head">' +
        "<div>" +
          '<div class="eyebrow">WORLD LIBRARY</div>' +
          "<h1>" + ui.icon("layers") + ' 世界观图谱 <span class="badge accent">' + list.length + " 个世界</span></h1>" +
          '<div class="sub">世界观母集：不同故事的世界分开管理，点进某个世界查看它的完整词条图谱。</div>' +
        "</div>" +
        '<div class="head-actions">' +
          '<button type="button" class="btn primary" data-act="new-world">' + ui.icon("plus") + "新建世界观</button>" +
        "</div>" +
      "</header>" +
      inner +
    "</div>";
  }

  function openWorld(id) {
    if (!worlds().some(function (w) { return w.id === id; })) return;
    uiState().mmWorld = id;
    var nodes = allNodes().filter(function (n) { return n.worldId === id; });
    var root = nodes.filter(isRoot)[0] || nodes[0] || null;
    uiState().mmSelected = root ? root.id : null;
    mmSearch = "";
    mmDraft = null;
    mmDraftFor = null;
    var s = store.state.mindmap || (store.state.mindmap = {});
    s.panX = 40;
    s.panY = 40;
    s.zoom = 1;
    store.saveSoon();
    WS.router.render(true);
  }

  function backWorlds() {
    uiState().mmWorld = null;
    uiState().mmSelected = null;
    mmDraft = null;
    mmDraftFor = null;
    store.saveSoon();
    WS.router.render(true);
  }

  function openWorldForm(w) {
    var isNew = !w;
    var picked = (w && w.color) || WORLD_PICK[worlds().length % WORLD_PICK.length];
    var body = '<form class="form-grid" id="worldForm" autocomplete="off">' +
      '<label class="field span-2"><span class="label">世界名称</span>' +
        '<input class="input" name="title" maxlength="24" value="' + ui.esc(isNew ? "" : w.title) + '" placeholder="例如：雾海纪年"></label>' +
      '<label class="field span-2"><span class="label">副标题（一句话定位）</span>' +
        '<input class="input" name="subtitle" maxlength="30" value="' + ui.esc(isNew ? "" : (w.subtitle || "")) + '" placeholder="例如：潮汐与系泊的浮空大陆"></label>' +
      '<label class="field span-2"><span class="label">简介</span>' +
        '<textarea class="textarea" name="desc" rows="3" maxlength="180" placeholder="核心母题、主要冲突">' + ui.esc(isNew ? "" : (w.desc || "")) + "</textarea></label>" +
      '<div class="field span-2"><span class="label">主题色</span>' +
        '<div class="mm-world-colors" data-colors data-color="' + ui.esc(picked) + '">' +
          WORLD_PICK.map(function (c) {
            return '<button type="button" class="mm-wcolor' + (c === picked ? " active" : "") + '" data-wcolor="' + c + '" style="--wc:' + c + '" aria-label="主题色 ' + c + '"></button>';
          }).join("") +
        "</div></div>" +
    "</form>";

    var m = ui.modal({
      title: isNew ? "新建世界观" : "编辑世界观",
      sub: isNew ? "每个世界拥有独立的词条图谱，互不干扰" : (w && w.title),
      body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: isNew ? "创建并进入" : "保存",
          kind: "primary",
          onClick: function (close) {
            var form = m.body.querySelector("#worldForm");
            if (!form) return;
            var title = form.querySelector('[name="title"]').value.trim();
            if (!title) {
              ui.toast("请填写世界名称", "warn");
              form.querySelector('[name="title"]').focus();
              return;
            }
            var subtitle = form.querySelector('[name="subtitle"]').value.trim();
            var desc = form.querySelector('[name="desc"]').value.trim();
            var colorBox = form.querySelector("[data-colors]");
            var color = (colorBox && colorBox.getAttribute("data-color")) || picked;

            if (isNew) {
              if (worlds().some(function (x) { return x.title === title; })) {
                ui.toast("已有同名世界观，请换一个名称", "warn");
                return;
              }
              var wid = store.uid("world");
              var now = new Date().toISOString();
              worlds().push({ id: wid, title: title, subtitle: subtitle, desc: desc, color: color, updatedAt: now });
              allNodes().push({
                id: store.uid("w"), worldId: wid, root: true, title: title,
                category: "核心", summary: subtitle || "这个世界的总纲", content: desc,
                color: color, x: 0, y: 0, tags: ["世界观"], relations: [], updatedAt: now
              });
              store.addAudit("新建世界观", title, "create");
              close();
              store.commit("world-create");
              openWorld(wid);
              ui.toast("已创建「" + title + "」，开始添加词条吧", "ok");
            } else {
              var renamed = w.title !== title;
              w.title = title;
              w.subtitle = subtitle;
              w.desc = desc;
              w.color = color;
              w.updatedAt = new Date().toISOString();
              if (renamed) {
                allNodes().forEach(function (n) {
                  if (n.worldId === w.id && isRoot(n)) n.title = title;
                });
              }
              store.addAudit("更新世界观", title, "update");
              close();
              store.commit("world-update");
              ui.toast("世界观已更新", "ok");
            }
          }
        }
      ]
    });
    setTimeout(function () {
      var input = m.body.querySelector('[name="title"]');
      if (input) input.focus();
    }, 50);
  }

  function deleteWorld(id) {
    var w = worlds().filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    var st = worldStats(w);
    ui.confirm({
      title: "删除世界观",
      message: "删除「" + w.title + "」及其 " + st.nodes + " 个词条？该操作不可撤销。",
      okText: "删除",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      store.state.worlds = worlds().filter(function (x) { return x.id !== id; });
      store.state.worldview = allNodes().filter(function (n) { return n.worldId !== id; });
      if (uiState().mmWorld === id) uiState().mmWorld = null;
      uiState().mmSelected = null;
      store.addAudit("删除世界观", w.title, "delete");
      store.commit("world-delete");
      ui.toast("已删除「" + w.title + "」", "ok");
    });
  }

  function pickWorldColor(btn) {
    var box = btn.closest("[data-colors]");
    if (!box) return;
    box.setAttribute("data-color", btn.getAttribute("data-wcolor"));
    Array.prototype.forEach.call(box.querySelectorAll("[data-wcolor]"), function (b) {
      b.classList.toggle("active", b === btn);
    });
  }

  /* ---------- 事件 ---------- */
  function bind(page) {
    if (!page || page.__mmBound) return;
    page.__mmBound = true;
    page.addEventListener("click", onClick);
    page.addEventListener("input", onInput);
    page.addEventListener("change", onChange);
    page.addEventListener("keydown", onKeydown);
    if (svgEl) {
      svgEl.addEventListener("pointerdown", pointerDown);
      svgEl.addEventListener("wheel", onWheel, { passive: false });
    }
  }

  function onClick(e) {
    var t = e.target;
    var actEl = t.closest ? t.closest("[data-act]") : null;
    if (actEl) {
      switch (actEl.getAttribute("data-act")) {
        case "new-node": addNode(); return;
        case "back-worlds": backWorlds(); return;
        case "new-world": openWorldForm(null); return;
        case "edit-world": openWorldForm(activeWorld()); return;
        case "auto-layout": autoLayout(); return;
        case "fit": fitView(); ui.toast("已适应画布", "ok"); return;
        case "export": exportJSON(); return;
        case "zoom-in": zoomBy(1.2); return;
        case "zoom-out": zoomBy(1 / 1.2); return;
        case "save-node": saveNode(); return;
        case "del-node": deleteNode(); return;
        case "add-rel": addRelation(); return;
        case "del-rel": deleteRelation(actEl.getAttribute("data-rel")); return;
        default: break;
      }
    }
    var sw = t.closest ? t.closest("[data-mm-swatch]") : null;
    if (sw) {
      pickColor(sw.getAttribute("data-mm-swatch"));
      return;
    }
    var wc = t.closest ? t.closest("[data-wcolor]") : null;
    if (wc) {
      pickWorldColor(wc);
      return;
    }
    var openBtn = t.closest ? t.closest("[data-world-open]") : null;
    if (openBtn) { openWorld(openBtn.getAttribute("data-world-open")); return; }
    var editBtn = t.closest ? t.closest("[data-world-edit]") : null;
    if (editBtn) {
      var ew = worlds().filter(function (x) { return x.id === editBtn.getAttribute("data-world-edit"); })[0];
      if (ew) openWorldForm(ew);
      return;
    }
    var delBtn = t.closest ? t.closest("[data-world-del]") : null;
    if (delBtn) { deleteWorld(delBtn.getAttribute("data-world-del")); return; }
    var item = t.closest ? t.closest("[data-mmn]") : null;
    if (item) {
      selectNode(item.getAttribute("data-mmn"), true);
    }
  }

  function onInput(e) {
    var t = e.target;
    if (t.id === "mmSearch") {
      mmSearch = t.value;
      paintList();
      return;
    }
    if (t.hasAttribute && t.hasAttribute("data-mm-field")) {
      var n = byId(uiState().mmSelected);
      if (!n) return;
      var d = getDraft(n);
      d[t.getAttribute("data-mm-field")] = t.value;
    }
  }

  function onChange(e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute("data-world-switch")) {
      var wid = t.value;
      if (wid && wid !== activeWorldId()) openWorld(wid);
      return;
    }
    if (!t.hasAttribute || !t.hasAttribute("data-mm-field")) return;
    var n = byId(uiState().mmSelected);
    if (!n) return;
    var d = getDraft(n);
    d[t.getAttribute("data-mm-field")] = t.value;
  }

  function onKeydown(e) {
    var t = e.target;
    if (e.key === "Enter" || e.key === " ") {
      var nodeEl = t && t.closest ? t.closest(".mm-node") : null;
      if (nodeEl) {
        e.preventDefault();
        selectNode(nodeEl.getAttribute("data-node"), true);
      }
    }
  }

  /* ---------- 渲染入口 ---------- */
  function cache(page) {
    canvasEl = page.querySelector("#mmCanvas");
    svgEl = page.querySelector("#mmSvg");
    viewportEl = page.querySelector("#mmViewport");
    edgesEl = page.querySelector("#mmEdges");
    nodesEl = page.querySelector("#mmNodes");
    zoomTextEl = page.querySelector("#mmZoomVal");
  }

  function render(view) {
    cleanupInteractions();
    rootEl = view;

    if (!activeWorld()) {
      canvasEl = null;
      svgEl = null;
      viewportEl = null;
      edgesEl = null;
      nodesEl = null;
      zoomTextEl = null;
      renderWorlds(view);
      bind(view.firstElementChild || view);
      return;
    }

    ensurePositions();

    view.innerHTML =
      '<div class="page mm-page">' +
        headHTML() +
        '<div class="mm-layout">' +
          canvasHTML() +
          sideHTML() +
        "</div>" +
      "</div>";

    var page = view.firstElementChild;
    if (!page) return;
    cache(page);
    paintSvg();
    paintSide();
    bind(page);
    applyTransform();

    if (firstPaint) {
      firstPaint = false;
      setTimeout(ensureVisible, 40);
    }
  }

  /* ---------- 注册 ---------- */
  WS.router.register("mindmap", {
    title: "世界观图谱",
    icon: "map",
    group: "执行",
    desc: "以思维导图梳理世界观设定之间的关系，支持拖拽与编辑。",
    render: render
  });
})();
