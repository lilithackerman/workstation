/* ============================================================
 * 像素工作台 · 速记模块
 * 路由：notes
 * 数据：WS.store.state.notes（id / text / pinned / updatedAt）
 * 选中态：WS.store.state.ui.noteSelected
 * ============================================================ */
(function () {
  "use strict";

  var WS = window.WS;
  var ui = WS.ui;

  /* 模块级运行时状态：跨重渲染保留，但不写入持久化数据 */
  var S = {
    search: "",
    dirty: false,
    saveTimer: null,
    status: "idle",       // idle | saving | saved
    savedAt: null,
    focusId: null
  };

  /* ------------------------------ 数据访问 ------------------------------ */
  function store() { return WS.store; }

  function notes() {
    var st = store().state;
    if (!Array.isArray(st.notes)) st.notes = [];
    return st.notes;
  }

  function uiState() {
    var st = store().state;
    if (!st.ui) st.ui = {};
    return st.ui;
  }

  function canWrite() { return store().can("write"); }

  function findNote(id) {
    if (!id) return null;
    var list = notes();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* 置顶优先，其次按更新时间倒序 */
  function byRank(a, b) {
    var pa = a.pinned ? 1 : 0;
    var pb = b.pinned ? 1 : 0;
    if (pa !== pb) return pb - pa;
    var ta = new Date(a.updatedAt || 0).getTime() || 0;
    var tb = new Date(b.updatedAt || 0).getTime() || 0;
    return tb - ta;
  }

  function sortedNotes() { return notes().slice().sort(byRank); }

  function filteredNotes() {
    var kw = S.search.trim().toLowerCase();
    var list = sortedNotes();
    if (!kw) return list;
    return list.filter(function (n) {
      return String(n.text || "").toLowerCase().indexOf(kw) !== -1;
    });
  }

  function currentNote() {
    var state = uiState();
    var list = sortedNotes();
    if (!list.length) {
      state.noteSelected = null;
      return null;
    }
    var note = findNote(state.noteSelected);
    if (!note) {
      note = list[0];
      state.noteSelected = note.id;
    }
    return note;
  }

  /* ------------------------------ 文本辅助 ------------------------------ */
  function previewText(text) {
    var t = String(text == null ? "" : text).replace(/\r/g, "").trim();
    if (!t) return "空白速记";
    return t.split("\n").slice(0, 2).join(" ");
  }

  function clipText(text, max) {
    var t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!t) return "空白速记";
    return t.length > max ? t.slice(0, max) + "…" : t;
  }

  function fmtSaved(d) {
    var x = d ? new Date(d) : new Date();
    return "已保存 · " + ui.d2(x.getHours()) + ":" + ui.d2(x.getMinutes());
  }

  /* ------------------------------ 状态文字 ------------------------------ */
  function statusText() {
    if (S.status === "saving") return "保存中…";
    if (S.status === "saved") return fmtSaved(S.savedAt);
    return "未修改";
  }

  function paintStatus() {
    var box = document.getElementById("ntStatus");
    if (!box) return;
    box.className = "nt-status " + S.status;
    var label = box.querySelector(".nt-status-text");
    if (label) label.textContent = statusText();
  }

  function resetStatus() {
    S.status = "idle";
    S.savedAt = null;
  }

  function updateCount(note) {
    var el = document.getElementById("ntCount");
    if (el) el.textContent = String((note && note.text ? note.text.length : 0)) + " 字符";
  }

  function updateMeta(note) {
    if (!note) return;
    var el = document.getElementById("ntUpdated");
    if (el) el.textContent = "最后更新 · " + ui.timeAgo(note.updatedAt);
    /* 就地刷新列表中的摘要与时间，避免整表重排导致输入抖动 */
    var items = ui.$$("#ntList .nt-item");
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute("data-note") !== note.id) continue;
      var tx = items[i].querySelector(".nt-item-text");
      if (tx) tx.textContent = previewText(note.text);
      var tm = items[i].querySelector(".nt-item-time");
      if (tm) tm.textContent = ui.timeAgo(note.updatedAt);
      items[i].setAttribute("title", previewText(note.text));
      break;
    }
  }

  /* ------------------------------ 保存流程 ------------------------------ */
  function flushPending() {
    if (S.saveTimer) {
      clearTimeout(S.saveTimer);
      S.saveTimer = null;
    }
    if (S.dirty) {
      store().saveSoon();
      S.dirty = false;
    }
  }

  function scheduleSave(note) {
    if (S.saveTimer) clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(function () {
      S.saveTimer = null;
      store().saveSoon();          // 只持久化，不 emit，不打断输入
      S.dirty = false;
      S.status = "saved";
      S.savedAt = Date.now();
      paintStatus();
      updateMeta(note);
    }, 500);
  }

  function saveNow(notify) {
    if (S.saveTimer) {
      clearTimeout(S.saveTimer);
      S.saveTimer = null;
    }
    store().save();
    S.dirty = false;
    S.status = "saved";
    S.savedAt = Date.now();
    paintStatus();
    var note = currentNote();
    if (note) updateMeta(note);
    if (notify) ui.toast("已保存", "ok");
  }

  function onEditorInput(e) {
    var ta = e.currentTarget;
    var note = findNote(ta.getAttribute("data-note-id"));
    if (!note) return;
    /* 内存中同步最新内容，仅把 localStorage 写入防抖到 500ms 之后 */
    note.text = ta.value;
    note.updatedAt = new Date().toISOString();
    S.dirty = true;
    S.status = "saving";
    paintStatus();
    updateCount(note);
    scheduleSave(note);
  }

  function onEditorKeydown(e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "s") {
      e.preventDefault();
      saveNow(true);
    }
  }

  function onEditorBlur() {
    if (!S.dirty) return;
    flushPending();
    S.status = "saved";
    S.savedAt = Date.now();
    paintStatus();
  }

  /* ------------------------------ 渲染片段 ------------------------------ */
  function headHtml() {
    var total = notes().length;
    var can = canWrite();
    return '<header class="page-head">' +
      '<div>' +
        '<div class="eyebrow">QUICK NOTES</div>' +
        '<h1>' + ui.icon("note") + ' 速记 <span class="badge accent">' + total + " 条</span></h1>" +
        '<div class="sub">随手记录、代码片段与临时剪贴板，自动保存到本地。</div>' +
      "</div>" +
      '<div class="head-actions">' +
        (can ? "" : '<span class="badge dot">只读</span>') +
        '<button type="button" class="btn" id="ntExport"' + (total ? "" : " disabled") + ">" +
          ui.icon("download") + "导出全部" +
        "</button>" +
      "</div>" +
    "</header>";
  }

  function listItemHtml(note, selectedId) {
    var active = note.id === selectedId;
    return '<button type="button" class="nt-item' + (active ? " active" : "") + '"' +
      ' data-note="' + ui.esc(note.id) + '"' +
      ' aria-current="' + (active ? "true" : "false") + '"' +
      ' title="' + ui.esc(previewText(note.text)) + '">' +
        '<span class="nt-item-text">' + ui.esc(previewText(note.text)) + "</span>" +
        '<span class="nt-item-foot">' +
          (note.pinned ? '<span class="nt-item-pin" aria-label="已置顶">' + ui.icon("pin") + "</span>" : "") +
          '<span class="nt-item-time">' + ui.esc(ui.timeAgo(note.updatedAt)) + "</span>" +
        "</span>" +
      "</button>";
  }

  function listHtml(selectedId) {
    var all = notes();
    var list = filteredNotes();
    if (!all.length) {
      return ui.empty({
        icon: "note",
        title: "还没有速记",
        desc: "新建一条，随手记下灵感、待办或代码片段。",
        action: canWrite() ? "新建速记" : "",
        size: "sm"
      });
    }
    if (!list.length) {
      return ui.empty({
        icon: "search",
        title: "没有匹配的速记",
        desc: "换个关键词试试，或清空搜索。",
        size: "sm"
      });
    }
    return list.map(function (n) { return listItemHtml(n, selectedId); }).join("");
  }

  function sideHtml(selectedId) {
    var total = notes().length;
    var can = canWrite();
    return '<section class="card nt-side" aria-label="速记列表">' +
      '<div class="card-head bordered">' +
        "<h3>" + ui.icon("note") + " 速记本</h3>" +
        '<span class="badge">' + total + " 条</span>" +
        '<div class="spacer"></div>' +
        (can ? '<button type="button" class="icon-btn" id="ntNew" aria-label="新建速记" title="新建速记">' + ui.icon("plus") + "</button>" : "") +
      "</div>" +
      '<div class="nt-side-body">' +
        '<div class="search-box">' +
          ui.icon("search") +
          '<input id="ntSearch" type="search" autocomplete="off" placeholder="搜索速记内容…" aria-label="搜索速记内容" value="' + ui.esc(S.search) + '">' +
          '<button type="button" class="clear" id="ntSearchClear" aria-label="清空搜索"' + (S.search ? "" : " hidden") + ">" + ui.icon("x") + "</button>" +
        "</div>" +
        '<div class="nt-list" id="ntList">' + listHtml(selectedId) + "</div>" +
      "</div>" +
    "</section>";
  }

  function editorHeadHtml(note) {
    var can = canWrite();
    if (!note) {
      return '<div class="card-head bordered nt-main-head">' +
        "<h3>" + ui.icon("note") + " 速记编辑器</h3>" +
        '<div class="spacer"></div>' +
        '<span class="tag">空</span>' +
      "</div>";
    }
    return '<div class="card-head bordered nt-main-head">' +
      (can
        ? '<div class="nt-status idle" id="ntStatus" aria-live="polite"><i class="nt-dot" aria-hidden="true"></i><span class="nt-status-text">' + ui.esc(statusText()) + "</span></div>"
        : '<span class="badge dot">只读</span>') +
      '<div class="spacer"></div>' +
      (can ? '<button type="button" class="icon-btn nt-pin-btn' + (note.pinned ? " active" : "") + '" id="ntPin"' +
        ' aria-label="' + (note.pinned ? "取消置顶" : "置顶速记") + '" aria-pressed="' + (!!note.pinned) + '"' +
        ' title="' + (note.pinned ? "取消置顶" : "置顶") + '">' + ui.icon("pin") + "</button>" : "") +
      '<button type="button" class="icon-btn" id="ntCopy" aria-label="复制全文" title="复制全文">' + ui.icon("copy") + "</button>" +
      (can ? '<button type="button" class="icon-btn nt-danger" id="ntDelete" aria-label="删除速记" title="删除速记">' + ui.icon("trash") + "</button>" : "") +
    "</div>";
  }

  function editorHtml(note) {
    var can = canWrite();
    var body;
    if (note) {
      body = '<div class="nt-editor-body">' +
        '<label class="sr-only" for="ntEditor">速记内容</label>' +
        '<textarea id="ntEditor" class="nt-textarea" data-note-id="' + ui.esc(note.id) + '"' +
          ' spellcheck="false"' + (can ? "" : " readonly") +
          ' placeholder="随手记下灵感、待办或代码片段… Ctrl+S 立即保存">' + ui.esc(note.text || "") + "</textarea>" +
        '<div class="nt-editor-foot">' +
          '<span class="nt-count" id="ntCount">' + String((note.text || "").length) + " 字符</span>" +
          '<span class="spacer"></span>' +
          '<span class="nt-updated" id="ntUpdated">最后更新 · ' + ui.esc(ui.timeAgo(note.updatedAt)) + "</span>" +
        "</div>" +
      "</div>";
    } else {
      body = '<div class="nt-editor-empty">' +
        ui.empty({
          icon: "note",
          title: notes().length ? "选择左侧的速记开始编辑" : "还没有速记",
          desc: notes().length
            ? "点击左侧任意一条速记，即可查看和编辑。"
            : "新建一条速记，记录灵感、待办或临时剪贴板内容。",
          action: can && !notes().length ? "新建第一条速记" : ""
        }) +
      "</div>";
    }
    return '<section class="card nt-main" aria-label="速记编辑器">' +
      editorHeadHtml(note) +
      body +
      '<div class="nt-main-foot">' + ui.icon("shield") + "<span>这些内容仅保存在本机浏览器，不会上传</span></div>" +
    "</section>";
  }

  /* ------------------------------ 交互 ------------------------------ */
  function refreshList() {
    var note = currentNote();
    var listEl = document.getElementById("ntList");
    if (listEl) listEl.innerHTML = listHtml(note ? note.id : null);
    var clearBtn = document.getElementById("ntSearchClear");
    if (clearBtn) clearBtn.hidden = !S.search;
  }

  function selectNote(id) {
    var note = findNote(id);
    if (!note) return;
    if (uiState().noteSelected === id) return;
    flushPending();
    resetStatus();
    uiState().noteSelected = id;
    store().commit("note-select");
  }

  function createNote() {
    if (!canWrite()) return;
    flushPending();
    resetStatus();
    var id = store().uid("nt");
    notes().push({ id: id, text: "", pinned: false, updatedAt: new Date().toISOString() });
    uiState().noteSelected = id;
    S.search = "";
    S.focusId = id;
    store().addAudit("新建速记", "速记本", "create");
    store().commit("note-new");
  }

  function togglePin() {
    var note = currentNote();
    if (!note || !canWrite()) return;
    flushPending();
    resetStatus();
    note.pinned = !note.pinned;
    store().addAudit(note.pinned ? "置顶速记" : "取消置顶速记", clipText(note.text, 24));
    store().commit("note-pin");
  }

  function copyNote() {
    var note = currentNote();
    if (!note) return;
    if (!String(note.text || "").trim()) {
      ui.toast("这条速记还是空的", "warn");
      return;
    }
    ui.copy(note.text, "已复制速记全文");
  }

  function removeNote() {
    var note = currentNote();
    if (!note || !canWrite()) return;
    var label = clipText(note.text, 28);
    ui.confirm({
      title: "删除这条速记？",
      message: "「" + label + "」将被移除，删除后无法恢复。",
      okText: "删除",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      flushPending();
      resetStatus();
      var rank = sortedNotes();
      var pos = -1;
      for (var i = 0; i < rank.length; i++) if (rank[i].id === note.id) pos = i;
      var arr = notes();
      for (var j = 0; j < arr.length; j++) {
        if (arr[j].id === note.id) { arr.splice(j, 1); break; }
      }
      var next = rank[pos + 1] || rank[pos - 1] || null;
      uiState().noteSelected = next ? next.id : null;
      store().addAudit("删除速记", label, "delete");
      store().commit("note-del");
      ui.toast("已删除速记", "ok");
    });
  }

  function exportAll() {
    var list = sortedNotes();
    if (!list.length) {
      ui.toast("还没有速记可导出", "warn");
      return;
    }
    var now = new Date();
    var lines = [
      "像素工作台 · 速记导出",
      "导出时间：" + ui.fmtDate(now.toISOString()) + " " + ui.fmtTime(now.toISOString()),
      "共 " + list.length + " 条",
      "========================================",
      ""
    ];
    list.forEach(function (n, i) {
      lines.push("【第 " + (i + 1) + " 条" + (n.pinned ? " · 置顶" : "") + "】更新于 " +
        ui.fmtDate(n.updatedAt) + " " + ui.fmtTime(n.updatedAt));
      lines.push(String(n.text || "").trim() || "（空白速记）");
      lines.push("");
      lines.push("----------------------------------------");
      lines.push("");
    });
    try {
      var blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "速记-" + now.getFullYear() + ui.d2(now.getMonth() + 1) + ui.d2(now.getDate()) +
        "-" + ui.d2(now.getHours()) + ui.d2(now.getMinutes()) + ".txt";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
      ui.toast("已导出 " + list.length + " 条速记", "ok");
    } catch (e) {
      ui.toast("导出失败：" + (e && e.message ? e.message : "浏览器不支持"), "error");
    }
  }

  /* ------------------------------ 绑定 ------------------------------ */
  function bind(view, note) {
    var can = canWrite();

    var search = ui.$("#ntSearch", view);
    if (search) {
      search.value = S.search;
      search.addEventListener("input", function () {
        S.search = this.value;
        refreshList();
      });
    }
    var clear = ui.$("#ntSearchClear", view);
    if (clear) {
      clear.addEventListener("click", function () {
        S.search = "";
        if (search) {
          search.value = "";
          search.focus();
        }
        refreshList();
      });
    }

    var list = ui.$("#ntList", view);
    if (list) {
      ui.delegate(list, "[data-note]", "click", function (e, btn) {
        selectNote(btn.getAttribute("data-note"));
      });
      list.addEventListener("click", function (e) {
        if (!e.target.closest("[data-empty-action]")) return;
        if (can) createNote();
      });
    }

    var newBtn = ui.$("#ntNew", view);
    if (newBtn && can) newBtn.addEventListener("click", createNote);

    var exportBtn = ui.$("#ntExport", view);
    if (exportBtn) exportBtn.addEventListener("click", exportAll);

    var emptyAction = ui.$(".nt-editor-empty [data-empty-action]", view);
    if (emptyAction && can) emptyAction.addEventListener("click", createNote);

    if (!note) return;

    var ta = ui.$("#ntEditor", view);
    if (ta && can) {
      ta.addEventListener("input", onEditorInput);
      ta.addEventListener("keydown", onEditorKeydown);
      ta.addEventListener("blur", onEditorBlur);
    }

    var pin = ui.$("#ntPin", view);
    if (pin) pin.addEventListener("click", togglePin);

    var copyBtn = ui.$("#ntCopy", view);
    if (copyBtn) copyBtn.addEventListener("click", copyNote);

    var del = ui.$("#ntDelete", view);
    if (del) del.addEventListener("click", removeNote);
  }

  /* ------------------------------ 渲染入口 ------------------------------ */
  function render(view) {
    var note = currentNote();
    resetStatus();

    view.innerHTML = '<div class="page">' + headHtml() +
      '<div class="nt-layout">' +
        sideHtml(note ? note.id : null) +
        editorHtml(note) +
      "</div>" +
    "</div>";

    bind(view, note);
    paintStatus();

    if (note && S.focusId === note.id) {
      S.focusId = null;
      var ta = document.getElementById("ntEditor");
      if (ta && canWrite()) {
        ta.focus();
        var end = ta.value.length;
        try { ta.setSelectionRange(end, end); } catch (e) { /* 忽略 */ }
      }
    }
  }

  WS.router.register("notes", {
    title: "速记",
    icon: "note",
    group: "工具",
    desc: "随手记录、代码片段与临时剪贴板",
    render: render
  });
})();
