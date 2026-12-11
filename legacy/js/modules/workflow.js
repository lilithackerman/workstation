/* ============================================================
 * 像素工作台 · 工作流模块
 * 工序流程 = 有向流程图（起点 → 步骤 → 判断 → 终点，看时序）
 * 脚本依赖 = 网状关系图（脚本 / 函数 / 字典 / 变量 / 接口 / 参数，看依赖）
 *
 * 数据层在 js/core/store.js 的「工作流操作」段，本文件只负责视图与交互。
 * 视图状态写在 store.state.ui：
 *   wfTab    "process" | "script"  当前列表标签页
 *   wfId     当前打开的工作流 id，null 表示列表页
 *   wfSel    选中的节点 id
 *   wfLink   连线模式起点节点 id
 *   wfLinkOn 是否处于连线模式（模块补充的开关）
 *   wfEdgeSel 选中的连线 id（模块补充）
 *   wfView   { id, panX, panY, zoom } 画布视角，用于整页重渲染后恢复位置
 * 说明：app.js 订阅 store，任何写操作都会同步触发整页重渲染，所以拖动只做本地预览，
 * pointerup 时才写回 store；pan / zoom 结束后只 saveSoon()（不 emit，不触发重渲染）。
 * ============================================================ */
(function () {
  "use strict";
  var WS = window.WS || (window.WS = {});
  var store = WS.store, ui = WS.ui;

  var MIN_ZOOM = 0.5;
  var MAX_ZOOM = 1.6;
  var FIT_PAD = 64;
  var DRAG_SLOP = 3;

  /* 当前编辑器的 DOM 缓存，每次 render 后由 mount 重新收集 */
  var els = null;
  /* 指针拖拽状态：{ type:"node" | "pan", ... } */
  var drag = null;
  /* 画布视角（画布像素坐标） */
  var panX = 0, panY = 0, zoom = 1;

  /* ------------------------------ 基础工具 ------------------------------ */
  function SUI() {
    var st = store.state;
    if (!st.ui) st.ui = {};
    return st.ui;
  }
  function saveUi() { store.saveSoon(); }
  function currentWf() {
    var id = SUI().wfId;
    return id ? store.findWorkflow(id) : null;
  }
  function isScript(wf) { return wf.kind === "script"; }
  function findNode(wf, id) {
    var list = (wf && wf.nodes) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function findEdge(wf, id) {
    var list = (wf && wf.edges) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function kindLabel(wf, kind) {
    var table = store.nodeKindsOf(wf.kind);
    return table[kind] || kind || "节点";
  }
  function wfKindLabel(wf) { return store.WORKFLOW_KINDS[wf.kind] || "工作流"; }
  function kindBadge(wf) { return isScript(wf) ? "info" : "accent"; }
  function nodeCount(wf) { return (wf.nodes || []).length; }
  function edgeCount(wf) { return (wf.edges || []).length; }
  function firstNodeKind(wf) { return isScript(wf) ? "script" : "step"; }

  /* ------------------------------ 列表页 ------------------------------ */
  function listHead(tab) {
    var label = tab === "script" ? "新建脚本图谱" : "新建工序流程";
    return '<header class="page-head">' +
      '<div><div class="eyebrow">WORKFLOW</div>' +
      "<h1>工作流</h1>" +
      '<div class="sub">工序流程是<b>有向流程图</b>：起点 → 步骤 → 判断 → 终点，看的是执行时序；' +
      "脚本依赖是<b>网状关系图</b>：节点是脚本 / 函数 / 字典 / 变量 / 接口 / 参数，连线是依赖 / 调用 / 引用，看的是关系而不是顺序。</div></div>" +
      '<div class="head-actions"><button type="button" class="btn sm primary" data-wf-new>' +
      ui.icon("plus") + label + "</button></div></header>";
  }

  function tabButton(kind, no, name, hint, count, activeKind) {
    var on = kind === activeKind;
    return '<button type="button" role="tab" class="wf-tab' + (on ? " on" : "") + '" data-wf-tab="' + kind + '"' +
      ' aria-selected="' + (on ? "true" : "false") + '">' +
      '<span class="wf-tab-no" aria-hidden="true">' + no + "</span>" +
      '<span class="wf-tab-txt"><strong>' + ui.esc(name) + "</strong><em>" + ui.esc(hint) + "</em></span>" +
      '<span class="wf-tab-num" title="' + count + ' 张图">' + count + "</span></button>";
  }

  function tabsHtml(activeKind, counts) {
    return '<div class="wf-tabs" role="tablist" aria-label="工作流类型">' +
      tabButton("process", "①", "工序流程", "有向流程图 · 看时序", counts.process, activeKind) +
      tabButton("script", "②", "脚本依赖", "网状关系图 · 看关系", counts.script, activeKind) +
      "</div>";
  }

  function cardHtml(wf) {
    var badge = kindBadge(wf);
    var desc = wf.desc || "还没有描述，点「编辑」补一句这张图要解决什么。";
    return '<article class="wf-card" data-wf-open="' + ui.esc(wf.id) + '" role="button" tabindex="0"' +
      ' aria-label="打开工作流：' + ui.esc(wf.title) + '">' +
      '<div class="wf-card-top"><span class="badge ' + badge + '">' + ui.esc(wfKindLabel(wf)) + "</span>" +
      '<span class="wf-card-time" title="' + ui.esc(ui.fmtDate(wf.updatedAt)) + " " + ui.esc(ui.fmtTime(wf.updatedAt)) + '">' +
      ui.esc(ui.timeAgo(wf.updatedAt)) + "</span></div>" +
      '<h3 class="wf-card-title">' + ui.esc(wf.title) + "</h3>" +
      '<p class="wf-card-desc' + (wf.desc ? "" : " faint") + '">' + ui.esc(desc) + "</p>" +
      '<div class="wf-card-meta">' +
      '<span class="wf-meta-item">' + ui.icon("layers") + nodeCount(wf) + " 个节点</span>" +
      '<span class="wf-meta-item">' + ui.icon("link") + edgeCount(wf) + " 条连线</span>" +
      '<span class="spacer"></span><span class="wf-meta-item">' + ui.icon("clock") + "更新 " + ui.esc(ui.timeAgo(wf.updatedAt)) + "</span>" +
      "</div>" +
      '<div class="wf-card-acts">' +
      '<button type="button" class="btn xs ghost" data-wf-edit="' + ui.esc(wf.id) + '">' + ui.icon("edit") + "编辑</button>" +
      '<button type="button" class="btn xs ghost danger" data-wf-del="' + ui.esc(wf.id) + '">' + ui.icon("trash") + "删除</button>" +
      "</div></article>";
  }

  function emptyHtml(tab) {
    var name = tab === "script" ? "脚本图谱" : "工序流程";
    var desc = tab === "script"
      ? "把脚本、函数、字典、变量、接口、参数摆成一张网，用连线表示依赖、调用与引用，看清谁在引用谁。"
      : "把「先做什么、再做什么」画成有向图：起点 → 步骤 → 判断 → 终点，执行顺序一眼看清。";
    return '<div class="card wf-emptycard">' + ui.empty({
      icon: "git-branch",
      title: "还没有" + name,
      desc: desc,
      actionHtml: '<button type="button" class="btn sm primary" data-wf-new>' + ui.icon("plus") + "新建" + name + "</button>"
    }) + "</div>";
  }

  function listHtml() {
    var s = SUI();
    var tab = s.wfTab === "script" ? "script" : "process";
    var all = (store.state.workflows || []).slice().sort(function (a, b) {
      return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    });
    var counts = { process: 0, script: 0 };
    all.forEach(function (wf) { if (counts[wf.kind] === undefined) counts[wf.kind] = 0; counts[wf.kind] += 1; });
    var list = all.filter(function (wf) { return wf.kind === tab; });
    var body = list.length
      ? '<div class="wf-sec"><span class="wf-sec-title">' + (tab === "script" ? "脚本图谱" : "工序流程") +
        '</span><span class="faint">共 ' + list.length + " 张 · 点卡片进入画布编辑</span></div>" +
        '<div class="wf-grid">' + list.map(cardHtml).join("") + "</div>"
      : emptyHtml(tab);
    return '<div class="page wf-page wf-list" data-wf-page="list">' +
      listHead(tab) + tabsHtml(tab, counts) + body + "</div>";
  }

  /* ------------------------------ 编辑器 ------------------------------ */
  function markerDefs() {
    return '<marker id="wfArrowP" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="7" markerHeight="7"' +
      ' orient="auto" markerUnits="userSpaceOnUse"><path class="wf-arrow-p" d="M1 1.5 11 6 1 10.5z"></path></marker>' +
      '<marker id="wfArrowS" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="7" markerHeight="7"' +
      ' orient="auto" markerUnits="userSpaceOnUse"><path class="wf-arrow-s" d="M1 1.5 11 6 1 10.5z"></path></marker>';
  }

  function nodeHtml(wf, node) {
    var label = kindLabel(wf, node.kind);
    var sel = SUI().wfSel === node.id;
    return '<div class="wf-node n-' + ui.esc(node.kind) + (sel ? " sel" : "") + '" data-node-id="' + ui.esc(node.id) + '"' +
      ' role="button" tabindex="0" aria-label="' + ui.esc(label + "：" + node.label) + '"' +
      ' style="left:' + Math.round(Number(node.x) || 0) + "px;top:" + Math.round(Number(node.y) || 0) + 'px">' +
      '<span class="wf-node-bar" aria-hidden="true"></span>' +
      '<span class="wf-node-body">' +
      '<span class="wf-node-kind">' + ui.esc(label) + "</span>" +
      '<span class="wf-node-label">' + ui.esc(node.label) + "</span>" +
      (node.note ? '<span class="wf-node-note">' + ui.esc(node.note) + "</span>" : "") +
      "</span></div>";
  }

  function toolsHtml(wf) {
    var s = SUI();
    var linking = !!s.wfLinkOn;
    return '<div class="wf-tools" role="toolbar" aria-label="画布工具">' +
      '<button type="button" class="btn sm" data-wf-addnode aria-label="新增节点">' +
      ui.icon("plus") + '<span class="wf-btn-text">新增节点</span></button>' +
      '<button type="button" class="btn sm' + (linking ? " on" : "") + '" data-wf-link aria-pressed="' + (linking ? "true" : "false") + '"' +
      ' aria-label="连线模式">' + ui.icon("link") + '<span class="wf-btn-text">连线</span></button>' +
      '<button type="button" class="btn sm ghost" data-wf-edit-node aria-label="编辑所选节点"' + (s.wfSel ? "" : " disabled") + ">" +
      ui.icon("edit") + '<span class="wf-btn-text">编辑所选</span></button>' +
      '<button type="button" class="btn sm ghost danger" data-wf-del-node aria-label="删除所选节点"' + (s.wfSel ? "" : " disabled") + ">" +
      ui.icon("trash") + '<span class="wf-btn-text">删除所选</span></button>' +
      '<div class="wf-zoom" role="group" aria-label="缩放画布">' +
      '<button type="button" class="wf-zoom-btn" data-wf-zoom-out aria-label="缩小画布">−</button>' +
      '<span class="wf-zoom-val" data-wf-zoom-val aria-live="polite">' + Math.round(zoom * 100) + "%</span>" +
      '<button type="button" class="wf-zoom-btn" data-wf-zoom-in aria-label="放大画布">+</button>' +
      "</div>" +
      '<button type="button" class="btn sm ghost" data-wf-fit aria-label="适应画布">' +
      ui.icon("target") + '<span class="wf-btn-text">适应画布</span></button>' +
      '<span class="wf-edge-tools" data-wf-edge-tools' + (s.wfEdgeSel ? "" : " hidden") + '>' +
      '<button type="button" class="btn sm ghost" data-wf-edit-edge aria-label="编辑所选连线标签">' +
      ui.icon("edit") + '<span class="wf-btn-text">编辑标签</span></button>' +
      '<button type="button" class="btn sm ghost danger" data-wf-del-edge aria-label="删除所选连线">' +
      ui.icon("trash") + '<span class="wf-btn-text">删除连线</span></button></span>' +
      "</div>";
  }

  function editorHtml(wf) {
    var saved = SUI().wfView && SUI().wfView.id === wf.id ? SUI().wfView : null;
    var stageStyle = "transform:translate(" + (saved ? Number(saved.panX) || 0 : 0).toFixed(2) + "px," +
      (saved ? Number(saved.panY) || 0 : 0).toFixed(2) + "px) scale(" + (saved ? Number(saved.zoom) || 1 : 1).toFixed(3) + ")";
    var nodes = (wf.nodes || []).map(function (node) { return nodeHtml(wf, node); }).join("");
    var emptyCanvas = nodeCount(wf) ? "" :
      '<div class="wf-empty-canvas"><div>' + ui.icon("git-branch") +
      "<strong>画布还是空的</strong><span>点右上角「新增节点」开始搭图</span></div></div>";
    return '<div class="page wf-page wf-editor wf-kind-' + ui.esc(wf.kind) + '" data-wf-page="editor">' +
      '<div class="wf-edbar">' +
      '<button type="button" class="btn sm ghost wf-back" data-wf-back aria-label="返回工作流列表">' +
      ui.icon("chevron-left") + '<span class="wf-btn-text">返回</span></button>' +
      '<div class="wf-edhead">' +
      '<div class="wf-edtitle"><h1>' + ui.esc(wf.title) + "</h1>" +
      '<span class="badge ' + kindBadge(wf) + '">' + ui.esc(wfKindLabel(wf)) + "</span></div>" +
      '<div class="wf-edmeta">' + nodeCount(wf) + " 个节点 · " + edgeCount(wf) + " 条连线" +
      '<span class="faint"> · 更新于 ' + ui.esc(ui.timeAgo(wf.updatedAt)) + "</span>" +
      (wf.desc ? '<span class="wf-eddesc">' + ui.esc(wf.desc) + "</span>" : "") +
      "</div></div>" +
      toolsHtml(wf) +
      "</div>" +
      '<div class="wf-canvas" data-wf-canvas tabindex="-1" aria-label="工作流画布，可拖动平移、滚轮缩放">' +
      '<div class="wf-stage" data-wf-stage style="' + stageStyle + '">' +
      '<svg class="wf-edges" data-wf-svg aria-hidden="true"><defs>' + markerDefs() + '</defs>' +
      '<g data-wf-edge-layer></g></svg>' +
      '<div class="wf-nodes" data-wf-nodes>' + nodes + "</div>" +
      "</div>" +
      emptyCanvas +
      '<div class="wf-hint">拖动画布平移 · 滚轮缩放 · 拖动节点调整位置 · 双击节点编辑</div>' +
      '<div class="wf-linkbar" data-wf-linkbar hidden></div>' +
      "</div></div>";
  }

  /* ------------------------------ 节点 / 连线几何 ------------------------------ */
  function nodeBoxes() {
    var map = {};
    if (!els || !els.nodes) return map;
    Array.prototype.forEach.call(els.nodes.querySelectorAll(".wf-node"), function (el) {
      var id = el.getAttribute("data-node-id");
      if (!id) return;
      map[id] = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    });
    return map;
  }

  function edgeGeometry(a, b, curved) {
    var acx = a.x + a.w / 2, acy = a.y + a.h / 2;
    var bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
    var dx = bcx - acx, dy = bcy - acy;
    var horiz = Math.abs(dx) >= Math.abs(dy);
    var p1, p2;
    if (horiz) {
      p1 = { x: dx >= 0 ? a.x + a.w : a.x, y: acy };
      p2 = { x: dx >= 0 ? b.x : b.x + b.w, y: bcy };
    } else {
      p1 = { x: acx, y: dy >= 0 ? a.y + a.h : a.y };
      p2 = { x: bcx, y: dy >= 0 ? b.y : b.y + b.h };
    }
    if (!curved) {
      return {
        d: "M" + p1.x.toFixed(1) + " " + p1.y.toFixed(1) + " L" + p2.x.toFixed(1) + " " + p2.y.toFixed(1),
        mx: (p1.x + p2.x) / 2,
        my: (p1.y + p2.y) / 2
      };
    }
    var c1, c2;
    if (horiz) {
      var ox = Math.max(36, Math.abs(p2.x - p1.x) * 0.45) * (dx >= 0 ? 1 : -1);
      c1 = { x: p1.x + ox, y: p1.y };
      c2 = { x: p2.x - ox, y: p2.y };
    } else {
      var oy = Math.max(36, Math.abs(p2.y - p1.y) * 0.45) * (dy >= 0 ? 1 : -1);
      c1 = { x: p1.x, y: p1.y + oy };
      c2 = { x: p2.x, y: p2.y - oy };
    }
    return {
      d: "M" + p1.x.toFixed(1) + " " + p1.y.toFixed(1) +
        " C" + c1.x.toFixed(1) + " " + c1.y.toFixed(1) + " " + c2.x.toFixed(1) + " " + c2.y.toFixed(1) +
        " " + p2.x.toFixed(1) + " " + p2.y.toFixed(1),
      mx: (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8,
      my: (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8
    };
  }

  function drawEdges(wf) {
    if (!els || !els.edgeLayer || !wf) return;
    var boxes = nodeBoxes();
    var selected = SUI().wfEdgeSel;
    var script = isScript(wf);
    var marker = script ? "wfArrowS" : "wfArrowP";
    var html = "";
    (wf.edges || []).forEach(function (edge) {
      var a = boxes[edge.from], b = boxes[edge.to];
      if (!a || !b) return;
      var geo = edgeGeometry(a, b, script);
      html += '<g class="wf-edge' + (selected === edge.id ? " sel" : "") + '" data-edge-g="' + ui.esc(edge.id) + '" data-edge-id="' + ui.esc(edge.id) + '">' +
        '<path class="wf-edge-hit" d="' + geo.d + '"></path>' +
        '<path class="wf-edge-line" d="' + geo.d + '" marker-end="url(#' + marker + ')"></path>' +
        (edge.label ? '<text class="wf-edge-label" x="' + geo.mx.toFixed(1) + '" y="' + geo.my.toFixed(1) + '">' +
          ui.esc(edge.label) + "</text>" : "") +
        "</g>";
    });
    els.edgeLayer.innerHTML = html;
  }

  /* ------------------------------ 画布视角 ------------------------------ */
  function applyTransform() {
    if (els && els.stage) {
      els.stage.style.transform = "translate(" + panX.toFixed(2) + "px," + panY.toFixed(2) + "px) scale(" + zoom.toFixed(3) + ")";
    }
    if (els && els.zoomVal) els.zoomVal.textContent = Math.round(zoom * 100) + "%";
  }

  function saveView() {
    var wf = currentWf();
    if (!wf) return;
    SUI().wfView = { id: wf.id, panX: panX, panY: panY, zoom: zoom };
    saveUi();
  }

  function zoomAt(mx, my, next) {
    var z = ui.clamp(next, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(z - zoom) < 0.0005) { applyTransform(); return; }
    var gx = (mx - panX) / zoom;
    var gy = (my - panY) / zoom;
    zoom = z;
    panX = mx - gx * zoom;
    panY = my - gy * zoom;
    applyTransform();
    saveView();
  }

  function zoomStep(dir) {
    if (!els || !els.canvas) return;
    var w = els.canvas.clientWidth || 800;
    var h = els.canvas.clientHeight || 520;
    zoomAt(w / 2, h / 2, zoom * (dir > 0 ? 1.18 : 1 / 1.18));
  }

  function fitView(wf) {
    if (!els || !els.canvas) return;
    var boxes = nodeBoxes();
    var ids = Object.keys(boxes);
    if (!ids.length) return;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    ids.forEach(function (id) {
      var b = boxes[id];
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    });
    var cw = els.canvas.clientWidth || 900;
    var ch = els.canvas.clientHeight || 520;
    var bw = Math.max(80, maxX - minX);
    var bh = Math.max(60, maxY - minY);
    var z = ui.clamp(Math.min((cw - FIT_PAD * 2) / bw, (ch - FIT_PAD * 2) / bh), MIN_ZOOM, Math.min(MAX_ZOOM, 1.15));
    zoom = z;
    panX = (cw - bw * zoom) / 2 - minX * zoom;
    panY = (ch - bh * zoom) / 2 - minY * zoom;
    applyTransform();
    saveView();
    return zoom;
  }

  function canvasPoint() {
    var cw = els && els.canvas ? els.canvas.clientWidth : 800;
    var ch = els && els.canvas ? els.canvas.clientHeight : 520;
    return { x: cw, y: ch };
  }

  /* ------------------------------ 选中态 / 连线模式 UI ------------------------------ */
  function refreshSelectionUi(wf) {
    if (!els || !wf) return;
    var s = SUI();
    if (s.wfSel && !findNode(wf, s.wfSel)) s.wfSel = null;
    if (s.wfEdgeSel && !findEdge(wf, s.wfEdgeSel)) s.wfEdgeSel = null;
    if (els.nodes) {
      Array.prototype.forEach.call(els.nodes.querySelectorAll(".wf-node"), function (el) {
        var id = el.getAttribute("data-node-id");
        el.classList.toggle("sel", id === s.wfSel);
        el.classList.toggle("from", !!(s.wfLinkOn && id === s.wfLink));
      });
    }
    if (els.edgeLayer) {
      Array.prototype.forEach.call(els.edgeLayer.querySelectorAll(".wf-edge"), function (g) {
        g.classList.toggle("sel", g.getAttribute("data-edge-g") === s.wfEdgeSel);
      });
    }
    if (els.editNode) els.editNode.disabled = !s.wfSel;
    if (els.delNode) els.delNode.disabled = !s.wfSel;
    if (els.edgeTools) els.edgeTools.hidden = !s.wfEdgeSel;
    var linking = !!s.wfLinkOn;
    if (els.linkBtn) {
      els.linkBtn.classList.toggle("on", linking);
      els.linkBtn.setAttribute("aria-pressed", linking ? "true" : "false");
    }
    if (els.canvas) els.canvas.classList.toggle("is-linking", linking);
    if (els.linkBar) {
      els.linkBar.hidden = !linking;
      if (linking) {
        var from = s.wfLink ? findNode(wf, s.wfLink) : null;
        els.linkBar.textContent = from
          ? "起点：" + from.label + " · 再点一个节点完成连线 · Esc 退出"
          : "连线模式：点击第一个节点作为起点 · Esc 退出";
      }
    }
  }

  function setSelection(wf, nodeId, edgeId) {
    var s = SUI();
    s.wfSel = nodeId || null;
    s.wfEdgeSel = edgeId || null;
    saveUi();
    refreshSelectionUi(wf);
  }

  /* ------------------------------ 节点交互 ------------------------------ */
  function handleNodePick(wf, nodeId) {
    var s = SUI();
    if (s.wfLinkOn) {
      if (!s.wfLink) {
        s.wfLink = nodeId;
        saveUi();
        refreshSelectionUi(wf);
        return;
      }
      if (s.wfLink === nodeId) {
        ui.toast("节点不能连到自己", "warn");
        return;
      }
      var dup = (wf.edges || []).filter(function (e) { return e.from === s.wfLink && e.to === nodeId; })[0];
      if (dup) {
        ui.toast("这两个节点之间已经有连线了", "warn");
        return;
      }
      openEdgeDialog(wf, s.wfLink, nodeId);
      return;
    }
    setSelection(wf, nodeId, null);
  }

  function openEdgeDialog(wf, fromId, toId) {
    var from = findNode(wf, fromId), to = findNode(wf, toId);
    if (!from || !to) return;
    var placeholder = isScript(wf) ? "如：调用 / 依赖 / 引用" : "如：通过 / 驳回 / 重试";
    var m;
    m = ui.modal({
      title: "新建连线",
      sub: from.label + " → " + to.label,
      size: "narrow",
      body: '<form class="wf-form" autocomplete="off">' +
        '<div class="field"><label for="wfEdgeLabel">连线标签 <span class="faint">可选</span></label>' +
        '<input class="input" id="wfEdgeLabel" name="label" maxlength="24" placeholder="' + ui.esc(placeholder) + '"></div>' +
        '<p class="wf-form-tip">方向：' + ui.esc(from.label) + " → " + ui.esc(to.label) + "。留空则只显示箭头。</p></form>",
      actions: [
        {
          label: "取消", kind: "ghost", onClick: function () {
            var s = SUI(); s.wfLink = null; saveUi();
            refreshSelectionUi(currentWf());
          }
        },
        {
          label: "创建连线", kind: "primary", onClick: function () {
            var input = m.body.querySelector("[name=label]");
            var label = input ? String(input.value || "").trim() : "";
            var edge = store.addWfEdge(wf.id, { from: fromId, to: toId, label: label });
            if (!edge) { ui.toast("这条连线已经存在了", "warn"); return false; }
            var s = SUI(); s.wfLink = null; saveUi();
            refreshSelectionUi(currentWf());
            ui.toast(label ? "已创建连线「" + label + "」" : "已创建连线", "ok");
          }
        }
      ]
    });
  }

  function nodeFormBody(wf, node) {
    var kinds = store.nodeKindsOf(wf.kind);
    var cur = node ? node.kind : firstNodeKind(wf);
    var options = Object.keys(kinds).map(function (kind) {
      return '<option value="' + ui.esc(kind) + '"' + (kind === cur ? " selected" : "") + ">" + ui.esc(kinds[kind]) + "</option>";
    }).join("");
    var example = isScript(wf) ? "如：GameData.gd / AddItem() / 物品字典" : "如：需求确认 / 评审通过？";
    return '<form class="wf-form" autocomplete="off">' +
      '<div class="field"><label for="wfNodeLabel">名称</label>' +
      '<input class="input" id="wfNodeLabel" name="label" maxlength="40" placeholder="' + ui.esc(example) + '" value="' +
      ui.esc(node ? node.label : "") + '"></div>' +
      '<div class="field"><label for="wfNodeKind">类型</label><select class="select" id="wfNodeKind" name="kind">' + options + "</select></div>" +
      '<div class="field"><label for="wfNodeNote">备注 <span class="faint">可选</span></label>' +
      '<textarea class="textarea" id="wfNodeNote" name="note" rows="2" maxlength="160" placeholder="补充说明，显示在节点里">' +
      ui.esc(node ? node.note || "" : "") + "</textarea></div></form>";
  }

  function newNodePosition(wf) {
    var size = canvasPoint();
    var gx = (size.x / 2 - panX) / zoom;
    var gy = (size.y / 2 - panY) / zoom;
    var n = nodeCount(wf);
    return {
      x: Math.round(gx - 60 + (n % 3) * 18 - 18),
      y: Math.round(gy - 22 + (Math.floor(n / 3) % 3) * 18 - 18)
    };
  }

  function openNodeDialog(wf, nodeId) {
    var node = nodeId ? findNode(wf, nodeId) : null;
    if (nodeId && !node) { ui.toast("这个节点已经不存在了", "warn"); return; }
    var kinds = store.nodeKindsOf(wf.kind);
    var pos = node ? { x: node.x, y: node.y } : newNodePosition(wf);
    var m;
    m = ui.modal({
      title: node ? "编辑节点" : "新增节点",
      sub: wf.title,
      size: "narrow",
      body: nodeFormBody(wf, node),
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: node ? "保存" : "添加节点", kind: "primary", onClick: function () {
            var labelEl = m.body.querySelector("[name=label]");
            var kindEl = m.body.querySelector("[name=kind]");
            var noteEl = m.body.querySelector("[name=note]");
            var label = String(labelEl ? labelEl.value : "").trim();
            if (!label) {
              ui.toast("请填写节点名称", "warn");
              if (labelEl) labelEl.focus();
              return false;
            }
            var kind = kindEl && kinds[kindEl.value] ? kindEl.value : (node ? node.kind : firstNodeKind(wf));
            var note = noteEl ? String(noteEl.value || "").trim() : "";
            if (node) {
              store.updateWfNode(wf.id, node.id, { label: label, kind: kind, note: note });
              ui.toast("节点已保存", "ok");
              return;
            }
            var created = store.addWfNode(wf.id, { label: label, kind: kind, note: note, x: pos.x, y: pos.y });
            if (!created) { ui.toast("新增节点失败", "error"); return false; }
            var s = SUI();
            s.wfSel = created.id;
            s.wfEdgeSel = null;
            saveUi();
            refreshSelectionUi(currentWf());
            ui.toast("已添加节点「" + created.label + "」", "ok");
          }
        }
      ]
    });
  }

  function deleteSelectedNode(wf) {
    var s = SUI();
    var node = s.wfSel ? findNode(wf, s.wfSel) : null;
    if (!node) { ui.toast("先在画布上选中一个节点", "warn"); return; }
    var related = (wf.edges || []).filter(function (e) { return e.from === node.id || e.to === node.id; }).length;
    ui.confirm({
      title: "删除节点「" + node.label + "」？",
      message: related
        ? "与它相连的 " + related + " 条连线会一并删除，节点无法恢复。"
        : "这个节点会从画布上移除，无法恢复。",
      okText: "删除",
      danger: true
    }).then(function (yes) {
      if (!yes) return;
      var s2 = SUI();
      s2.wfSel = null;
      saveUi();
      store.deleteWfNode(wf.id, node.id);
      ui.toast("已删除节点", "info");
    });
  }

  function pickEdge(edgeId) {
    var wf = currentWf();
    if (!wf) return;
    var s = SUI();
    setSelection(wf, null, s.wfEdgeSel === edgeId ? null : edgeId);
  }

  function editSelectedEdge(wf) {
    var s = SUI();
    var edge = s.wfEdgeSel ? findEdge(wf, s.wfEdgeSel) : null;
    if (!edge) { ui.toast("先在画布上点选一条连线", "warn"); return; }
    var from = findNode(wf, edge.from), to = findNode(wf, edge.to);
    var m;
    m = ui.modal({
      title: "编辑连线标签",
      sub: (from ? from.label : "?") + " → " + (to ? to.label : "?"),
      size: "narrow",
      body: '<form class="wf-form" autocomplete="off"><div class="field">' +
        '<label for="wfEdgeLabelEdit">标签</label>' +
        '<input class="input" id="wfEdgeLabelEdit" name="label" maxlength="24" value="' + ui.esc(edge.label || "") + '"' +
        ' placeholder="留空则只显示箭头"></div></form>',
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: "保存", kind: "primary", onClick: function () {
            var input = m.body.querySelector("[name=label]");
            var label = input ? String(input.value || "").trim() : "";
            store.updateWfEdge(wf.id, edge.id, { label: label });
            ui.toast(label ? "连线标签已更新" : "已清空连线标签", "ok");
          }
        }
      ]
    });
  }

  function deleteSelectedEdge(wf) {
    var s = SUI();
    if (!s.wfEdgeSel) { ui.toast("先在画布上点选一条连线", "warn"); return; }
    var id = s.wfEdgeSel;
    ui.confirm({
      title: "删除这条连线？",
      message: "连线会从当前图中移除，节点本身保留。",
      okText: "删除",
      danger: true
    }).then(function (yes) {
      if (!yes) return;
      var s2 = SUI();
      s2.wfEdgeSel = null;
      saveUi();
      store.deleteWfEdge(wf.id, id);
      ui.toast("已删除连线", "info");
    });
  }

  function toggleLinkMode(wf) {
    var s = SUI();
    s.wfLinkOn = !s.wfLinkOn;
    s.wfLink = null;
    if (s.wfLinkOn) s.wfSel = null;
    saveUi();
    refreshSelectionUi(wf);
    if (s.wfLinkOn) ui.toast("连线模式：先点起点，再点终点", "info");
  }

  function backToList() {
    var s = SUI();
    s.wfId = null;
    s.wfSel = null;
    s.wfEdgeSel = null;
    s.wfLink = null;
    s.wfLinkOn = false;
    saveUi();
    WS.router.render(true);
  }

  /* ------------------------------ 拖拽 / 平移 / 缩放 ------------------------------ */
  function onDragMove(e) {
    if (!drag) return;
    if (drag.type === "node") {
      var dx = (e.clientX - drag.sx) / zoom;
      var dy = (e.clientY - drag.sy) / zoom;
      if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > DRAG_SLOP) drag.moved = true;
      if (!drag.moved) return;
      drag.nx = Math.round(drag.ox + dx);
      drag.ny = Math.round(drag.oy + dy);
      if (drag.el) {
        drag.el.style.left = drag.nx + "px";
        drag.el.style.top = drag.ny + "px";
        if (els && els.canvas) els.canvas.classList.add("is-dragging");
      }
      drawEdges(currentWf());
    } else if (drag.type === "pan") {
      var pdx = e.clientX - drag.sx;
      var pdy = e.clientY - drag.sy;
      if (!drag.moved && Math.abs(pdx) + Math.abs(pdy) > DRAG_SLOP) drag.moved = true;
      if (!drag.moved) return;
      panX = drag.px + pdx;
      panY = drag.py + pdy;
      applyTransform();
    }
  }

  function endDrag(e, cancelled) {
    var d = drag;
    drag = null;
    if (!d) return;
    if (els && els.canvas) els.canvas.classList.remove("is-panning", "is-dragging");
    if (d.el) d.el.classList.remove("dragging");
    if (d.type === "node") {
      if (cancelled) {
        if (!d.moved) return;
        var wf0 = currentWf();
        if (wf0) { WS.router.refresh(); }
        return;
      }
      if (d.moved) {
        var wf = currentWf();
        if (!wf) return;
        store.updateWfNode(wf.id, d.id, { x: d.nx, y: d.ny });
        return;
      }
      var wf2 = currentWf();
      if (wf2) handleNodePick(wf2, d.id);
      return;
    }
    if (d.type === "pan") {
      if (cancelled) { panX = d.px; panY = d.py; applyTransform(); return; }
      if (d.moved) { saveView(); return; }
      onBlankClick();
    }
  }

  function onBlankClick() {
    var wf = currentWf();
    if (!wf) return;
    var s = SUI();
    if (s.wfLinkOn && s.wfLink) {
      s.wfLink = null;
      saveUi();
      refreshSelectionUi(wf);
      ui.toast("已取消起点，重新点一个节点", "info");
      return;
    }
    if (!s.wfSel && !s.wfEdgeSel) return;
    setSelection(wf, null, null);
  }

  function onCanvasPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    var t = e.target;
    if (t && t.closest && (t.closest(".wf-node") || t.closest("[data-edge-id]"))) return;
    drag = { type: "pan", sx: e.clientX, sy: e.clientY, px: panX, py: panY, moved: false };
    if (els && els.canvas) els.canvas.classList.add("is-panning");
  }

  function onNodePointerDown(e, el) {
    if (e.button !== undefined && e.button !== 0) return;
    var wf = currentWf();
    if (!wf) return;
    var id = el.getAttribute("data-node-id");
    var node = findNode(wf, id);
    if (!node) return;
    try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
    drag = {
      type: "node", id: id, el: el, sx: e.clientX, sy: e.clientY,
      ox: Number(node.x) || 0, oy: Number(node.y) || 0, moved: false
    };
    el.classList.add("dragging");
  }

  function onCanvasWheel(e) {
    if (!els || !els.canvas) return;
    e.preventDefault();
    var rect = els.canvas.getBoundingClientRect();
    var factor = Math.exp(-e.deltaY * 0.0015);
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, zoom * factor);
  }

  /* ------------------------------ 编辑器挂载 ------------------------------ */
  function mountEditor(view, page) {
    var wf = currentWf();
    if (!wf) return;
    els = {
      page: page,
      canvas: page.querySelector("[data-wf-canvas]"),
      stage: page.querySelector("[data-wf-stage]"),
      svg: page.querySelector("[data-wf-svg]"),
      edgeLayer: page.querySelector("[data-wf-edge-layer]"),
      nodes: page.querySelector("[data-wf-nodes]"),
      zoomVal: page.querySelector("[data-wf-zoom-val]"),
      linkBtn: page.querySelector("[data-wf-link]"),
      linkBar: page.querySelector("[data-wf-linkbar]"),
      editNode: page.querySelector("[data-wf-edit-node]"),
      delNode: page.querySelector("[data-wf-del-node]"),
      edgeTools: page.querySelector("[data-wf-edge-tools]")
    };
    var s = SUI();
    var saved = s.wfView && s.wfView.id === wf.id ? s.wfView : null;
    panX = saved ? Number(saved.panX) || 0 : 0;
    panY = saved ? Number(saved.panY) || 0 : 0;
    zoom = saved ? ui.clamp(Number(saved.zoom) || 1, MIN_ZOOM, MAX_ZOOM) : 1;
    applyTransform();
    drawEdges(wf);
    refreshSelectionUi(wf);
    if (!saved && nodeCount(wf)) fitView(wf);
    if (els.canvas && !els.canvas.__wfCanvasBound) {
      els.canvas.__wfCanvasBound = true;
      els.canvas.addEventListener("pointerdown", onCanvasPointerDown);
      els.canvas.addEventListener("wheel", onCanvasWheel, { passive: false });
    }
  }

  /* ------------------------------ 事件绑定 ------------------------------ */
  function bindView(view) {
    /* 列表页 */
    ui.delegate(view, "[data-wf-tab]", "click", function (e, el) {
      var kind = el.getAttribute("data-wf-tab") === "script" ? "script" : "process";
      var s = SUI();
      if (s.wfTab === kind) return;
      s.wfTab = kind;
      s.wfId = null;
      saveUi();
      WS.router.render(false);
    });
    ui.delegate(view, "[data-wf-new]", "click", function () { openWorkflowDialog(null); });
    ui.delegate(view, "[data-wf-open]", "click", function (e, el) {
      var t = e.target;
      if (t && t.closest && t.closest("[data-wf-edit],[data-wf-del]")) return;
      enterWorkflow(el.getAttribute("data-wf-open"));
    });
    ui.delegate(view, "[data-wf-open]", "keydown", function (e, el) {
      if (e.target !== el) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        enterWorkflow(el.getAttribute("data-wf-open"));
      }
    });
    ui.delegate(view, "[data-wf-edit]", "click", function (e, el) {
      e.stopPropagation();
      openWorkflowDialog(el.getAttribute("data-wf-edit"));
    });
    ui.delegate(view, "[data-wf-del]", "click", function (e, el) {
      e.stopPropagation();
      confirmDeleteWorkflow(el.getAttribute("data-wf-del"));
    });

    /* 编辑器工具栏 */
    ui.delegate(view, "[data-wf-back]", "click", function () { backToList(); });
    ui.delegate(view, "[data-wf-addnode]", "click", function () {
      var wf = currentWf(); if (wf) openNodeDialog(wf, null);
    });
    ui.delegate(view, "[data-wf-link]", "click", function () {
      var wf = currentWf(); if (wf) toggleLinkMode(wf);
    });
    ui.delegate(view, "[data-wf-edit-node]", "click", function () {
      var wf = currentWf(); if (!wf) return;
      var s = SUI();
      if (!s.wfSel) { ui.toast("先在画布上选中一个节点", "warn"); return; }
      openNodeDialog(wf, s.wfSel);
    });
    ui.delegate(view, "[data-wf-del-node]", "click", function () {
      var wf = currentWf(); if (wf) deleteSelectedNode(wf);
    });
    ui.delegate(view, "[data-wf-zoom-in]", "click", function () { zoomStep(1); });
    ui.delegate(view, "[data-wf-zoom-out]", "click", function () { zoomStep(-1); });
    ui.delegate(view, "[data-wf-fit]", "click", function () {
      var wf = currentWf(); if (wf) fitView(wf);
    });
    ui.delegate(view, "[data-wf-edit-edge]", "click", function () {
      var wf = currentWf(); if (wf) editSelectedEdge(wf);
    });
    ui.delegate(view, "[data-wf-del-edge]", "click", function () {
      var wf = currentWf(); if (wf) deleteSelectedEdge(wf);
    });

    /* 画布节点 / 连线 */
    ui.delegate(view, "[data-node-id]", "pointerdown", function (e, el) { onNodePointerDown(e, el); });
    ui.delegate(view, "[data-node-id]", "dblclick", function (e, el) {
      e.preventDefault();
      var wf = currentWf();
      if (wf) openNodeDialog(wf, el.getAttribute("data-node-id"));
    });
    ui.delegate(view, "[data-node-id]", "keydown", function (e, el) {
      var id = el.getAttribute("data-node-id");
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        var wf = currentWf();
        if (wf) handleNodePick(wf, id);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        var wf2 = currentWf();
        if (!wf2) return;
        setSelection(wf2, id, null);
        deleteSelectedNode(wf2);
      }
    });
    ui.delegate(view, "[data-edge-id]", "click", function (e, el) {
      e.stopPropagation();
      pickEdge(el.getAttribute("data-edge-id"));
    });
  }

  /* ------------------------------ 工作流列表操作 ------------------------------ */
  function enterWorkflow(id) {
    var wf = store.findWorkflow(id);
    if (!wf) { ui.toast("这个工作流已经不存在了", "warn"); return; }
    var s = SUI();
    s.wfId = id;
    s.wfTab = wf.kind;
    s.wfSel = null;
    s.wfEdgeSel = null;
    s.wfLink = null;
    s.wfLinkOn = false;
    saveUi();
    WS.router.render(true);
  }

  function openWorkflowDialog(id) {
    var wf = id ? store.findWorkflow(id) : null;
    if (id && !wf) { ui.toast("这个工作流已经不存在了", "warn"); return; }
    var kind = wf ? wf.kind : (SUI().wfTab === "script" ? "script" : "process");
    var isEdit = !!wf;
    var titlePlaceholder = kind === "script" ? "如：战斗系统脚本依赖" : "如：角色立绘产出流程";
    var m;
    m = ui.modal({
      title: isEdit ? "编辑工作流信息" : (kind === "script" ? "新建脚本图谱" : "新建工序流程"),
      sub: kind === "script" ? "节点是脚本元素，连线是依赖 / 调用 / 引用" : "用起点到终点串起执行时序",
      size: "narrow",
      body: '<form class="wf-form" autocomplete="off">' +
        '<div class="field"><label for="wfTitle">标题</label>' +
        '<input class="input" id="wfTitle" name="title" maxlength="60" placeholder="' + ui.esc(titlePlaceholder) + '" value="' +
        ui.esc(wf ? wf.title : "") + '"></div>' +
        '<div class="field"><label for="wfDesc">描述 <span class="faint">可选</span></label>' +
        '<textarea class="textarea" id="wfDesc" name="desc" rows="3" maxlength="200" placeholder="一句话说明这张图要解决什么">' +
        ui.esc(wf ? wf.desc || "" : "") + "</textarea></div>" +
        (isEdit ? "" : '<p class="wf-form-tip">创建后会自动进入画布：工序流程会预置「起点」「终点」，脚本图谱会预置一个脚本节点。</p>') +
        "</form>",
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: isEdit ? "保存" : "创建并开始编辑", kind: "primary", onClick: function () {
            var titleEl = m.body.querySelector("[name=title]");
            var descEl = m.body.querySelector("[name=desc]");
            var title = String(titleEl ? titleEl.value : "").trim();
            if (!title) {
              ui.toast("请填写标题", "warn");
              if (titleEl) titleEl.focus();
              return false;
            }
            var desc = descEl ? String(descEl.value || "").trim() : "";
            if (isEdit) {
              store.updateWorkflow(wf.id, { title: title, desc: desc });
              ui.toast("已保存工作流信息", "ok");
              return;
            }
            var created = store.addWorkflow({ title: title, kind: kind, desc: desc });
            if (!created) { ui.toast("创建失败，请重试", "error"); return false; }
            var s = SUI();
            s.wfTab = created.kind;
            s.wfId = created.id;
            s.wfSel = null;
            s.wfEdgeSel = null;
            s.wfLink = null;
            s.wfLinkOn = false;
            saveUi();
            WS.router.render(true);
            ui.toast("已创建，开始搭图吧", "ok");
          }
        }
      ]
    });
  }

  function confirmDeleteWorkflow(id) {
    var wf = store.findWorkflow(id);
    if (!wf) return;
    ui.confirm({
      title: "删除「" + wf.title + "」？",
      message: "整张图（" + nodeCount(wf) + " 个节点、" + edgeCount(wf) + " 条连线）会一起删除，无法恢复。",
      okText: "删除",
      danger: true
    }).then(function (yes) {
      if (!yes) return;
      store.deleteWorkflow(id);
      var s = SUI();
      if (s.wfId === id) { s.wfId = null; s.wfSel = null; s.wfEdgeSel = null; s.wfLink = null; s.wfLinkOn = false; }
      saveUi();
      ui.toast("已删除工作流", "info");
    });
  }

  /* ------------------------------ 入口 ------------------------------ */
  function render(view) {
    if (drag) { drag = null; }
    els = null;
    var s = SUI();
    if (s.wfId && !store.findWorkflow(s.wfId)) {
      s.wfId = null;
      s.wfSel = null;
      s.wfEdgeSel = null;
      s.wfLink = null;
      s.wfLinkOn = false;
    }
    var wf = currentWf();
    var html = wf ? editorHtml(wf) : listHtml();
    if (view) view.innerHTML = html;
    return html;
  }

  function mount(view) {
    var page = view.querySelector(".wf-page");
    if (!page) return;
    bindView(view);
    if (page.getAttribute("data-wf-page") === "editor") mountEditor(view, page);
  }

  /* 全局指针收尾 + Esc 退出连线模式（document 级只挂一次） */
  document.addEventListener("pointermove", function (e) { if (drag) onDragMove(e); });
  document.addEventListener("pointerup", function (e) { if (drag) endDrag(e, false); });
  document.addEventListener("pointercancel", function (e) { if (drag) endDrag(e, true); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!WS.router || typeof WS.router.current !== "function" || WS.router.current() !== "workflow") return;
    if (document.querySelector(".modal-mask")) return;
    var s = store.state && store.state.ui;
    if (!s || !s.wfId || !s.wfLinkOn) return;
    s.wfLinkOn = false;
    s.wfLink = null;
    saveUi();
    WS.router.render(false);
  });

  WS.router.register("workflow", {
    title: "工作流", icon: "git-branch", group: "执行",
    desc: "工序流程看时序，脚本图谱看依赖",
    render: render,
    mount: mount
  });
})();
