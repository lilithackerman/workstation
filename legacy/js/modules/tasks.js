/* 任务与日程：项目 / 主分类 / 状态 / 优先级 / 标签 + 队列 / 看板 / 日历 */
(function () {
  "use strict";

  var store = WS.store;
  var ui = WS.ui;
  var chart = WS.chart;
  function esc(s) { return ui.esc(s); }

  /* ------------------------------ 词表 ------------------------------ */
  var PROJECTS = [
    { id: "game", name: "游戏", label: "Game", emoji: "🎮", cls: "pj-game" },
    { id: "animation", name: "动画", label: "Animation", emoji: "🎬", cls: "pj-animation" },
    { id: "infra", name: "基建", label: "Infra", emoji: "🧩", cls: "pj-infra" }
  ];
  var CATEGORIES = [
    { id: "design", emoji: "📜", name: "策划 & 设定", hint: "世界观、剧情、数值、文案" },
    { id: "code", emoji: "💻", name: "程序 & 交互", hint: "脚本、存档、背包、UI 逻辑、后端" },
    { id: "art", emoji: "🎨", name: "美术资源", hint: "立绘、图标、场景、模型、贴图" },
    { id: "dynamic", emoji: "🎞️", name: "动态制作", hint: "动画、Layout、K 帧、合成、剪辑" },
    { id: "qa", emoji: "🔍", name: "测试 & 审核", hint: "功能测试、bug 记录、校对、验收" },
    { id: "archive", emoji: "🗂️", name: "调研 & 归档", hint: "素材归档、技术调研、参考收集" }
  ];
  var STATUSES = [
    { id: "todo", emoji: "🟡", name: "待开始" },
    { id: "doing", emoji: "🟢", name: "进行中" },
    { id: "review", emoji: "🟠", name: "待评审" },
    { id: "blocked", emoji: "🔴", name: "阻塞" },
    { id: "done", emoji: "✅", name: "已完成" },
    { id: "paused", emoji: "⏸️", name: "搁置" }
  ];
  var PRIORITIES = [
    { id: "p0", name: "P0", desc: "阻塞", cls: "prio-p0" },
    { id: "p1", name: "P1", desc: "核心产出", cls: "prio-p1" },
    { id: "p2", name: "P2", desc: "优化迭代", cls: "prio-p2" },
    { id: "p3", name: "P3", desc: "储备想法", cls: "prio-p3" }
  ];

  function pick(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }
  function proj(id) { return pick(PROJECTS, id); }
  function cat(id) { return pick(CATEGORIES, id); }
  function stat(id) { return pick(STATUSES, id); }
  function prio(id) { return pick(PRIORITIES, id); }
  function state() { return store.state; }
  function uiState() { return store.state.ui; }
  function planName(id) {
    var p = id ? store.findPlan(id) : null;
    return p ? p.short || p.name : "";
  }

  /* ------------------------------ 标签渲染 ------------------------------ */
  function projBadge(id) {
    var p = proj(id);
    return '<span class="pj-badge ' + p.cls + '" title="' + esc(p.label) + '">' + p.emoji + " " + esc(p.name) + "</span>";
  }
  function catTag(id) {
    var c = cat(id);
    return '<span class="tag cat-' + c.id + '" title="' + esc(c.hint) + '">' + c.emoji + " " + esc(c.name) + "</span>";
  }
  function prioBadge(id) {
    var p = prio(id);
    return '<span class="prio ' + p.cls + '" title="' + esc(p.desc) + '">' + p.name + "</span>";
  }
  function statusBadge(id) {
    var s = stat(id);
    return '<span class="st-badge st-' + s.id + '"><i>' + s.emoji + "</i>" + esc(s.name) + "</span>";
  }

  /* ------------------------------ 过滤 / 排序 ------------------------------ */
  function isOverdue(t) {
    return store.isTaskOverdue(t);
  }

  /* ------------------------------ 三级结构辅助 ------------------------------ */
  var DEPTH_LABEL = ["总任务", "分任务", "子任务"];
  function depthOf(t) { return t ? store.taskDepth(t.id) : 0; }
  function depthChip(t) {
    var d = depthOf(t);
    return '<span class="dp-chip dp-' + d + '">' + DEPTH_LABEL[d] + "</span>";
  }
  function parentOf(t) { return t && t.parentId ? store.taskById(t.parentId) : null; }
  function autoProgressHtml(t) {
    if (!t) return "";
    var kids = store.taskChildren(t.id);
    if (!kids.length) return "";
    var pr = store.taskProgress(t.id);
    return '<div class="tp-bar">' +
      '<div class="tp-top"><span>自动进度 · 已完成 <b>' + pr.done + "</b> / 共 <b>" + pr.total + "</b> 个叶子任务</span><span class=\"num\">" + pr.pct + "%</span></div>" +
      '<div class="progress sm"><i style="width:' + pr.pct + '%"></i></div>' +
      "</div>";
  }
  function crumbHtml(t) {
    var chain = [], cur = parentOf(t), guard = 0;
    while (cur && guard < 8) { chain.unshift(cur); cur = parentOf(cur); guard += 1; }
    if (!chain.length) return "";
    return '<div class="td-crumbs">' + chain.map(function (c) {
      return '<button type="button" class="crumb-link" data-task-open="' + c.id + '">' + esc(c.title) + "</button>";
    }).join('<span class="crumb-sep">/</span>') + "</div>";
  }

  function filtered() {
    var u = uiState();
    var list = state().tasks.filter(function (t) {
      if (u.taskProject !== "all" && t.project !== u.taskProject) return false;
      if (u.taskCategory !== "all" && t.category !== u.taskCategory) return false;
      if (u.taskPriority !== "all" && t.priority !== u.taskPriority) return false;
      if (u.taskStatus === "overdue") { if (!isOverdue(t)) return false; }
      else if (u.taskStatus !== "all" && t.status !== u.taskStatus) return false;
      if (u.taskFilter && u.taskFilter !== "all" && u.taskFilter !== "overdue") {
        /* 兼容旧筛选值：可直接按主分类匹配 */
        if (t.category !== u.taskFilter) return false;
      }
      return true;
    });
    var pr = { p0: 0, p1: 1, p2: 2, p3: 3 };
    var sr = { blocked: 0, review: 1, doing: 2, todo: 3, paused: 4, done: 5 };
    list.sort(function (a, b) {
      if (u.taskSort === "priority") {
        if (pr[a.priority] !== pr[b.priority]) return pr[a.priority] - pr[b.priority];
        return new Date(a.due) - new Date(b.due);
      }
      if (u.taskSort === "status") {
        if (sr[a.status] !== sr[b.status]) return sr[a.status] - sr[b.status];
        return new Date(a.due) - new Date(b.due);
      }
      if (u.taskSort === "updated") return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      var ao = isOverdue(a) ? 0 : 1;
      var bo = isOverdue(b) ? 0 : 1;
      if (ao !== bo) return ao - bo;
      return new Date(a.due) - new Date(b.due);
    });
    /* 层级排序：父任务在前，子任务紧跟父任务；父任务被筛掉时子任务仍单独出现 */
    var byParent = {};
    list.forEach(function (t) {
      var k = t.parentId && list.some(function (x) { return x.id === t.parentId; }) ? t.parentId : "__root";
      (byParent[k] = byParent[k] || []).push(t);
    });
    var out = [];
    (function walk(key) {
      (byParent[key] || []).forEach(function (t) {
        out.push(t);
        walk(t.id);
      });
    })("__root");
    list.forEach(function (t) { if (out.indexOf(t) === -1) out.push(t); });
    return out;
  }

  /* ------------------------------ 顶部统计 ------------------------------ */
  function statsStrip() {
    var all = state().tasks;
    var game = all.filter(function (t) { return t.project === "game"; }).length;
    var anim = all.filter(function (t) { return t.project === "animation"; }).length;
    var blocked = all.filter(function (t) { return t.status === "blocked"; }).length;
    var review = all.filter(function (t) { return t.status === "review"; }).length;
    var open = all.filter(function (t) { return t.status !== "done"; }).length;
    var cell = function (v, k, sub, statKey, tone) {
      return '<button type="button" class="tstat' + (tone ? " " + tone : "") + '" data-stat="' + (statKey || "all") + '">' +
        '<span class="tstat-v">' + v + '</span><span class="tstat-k">' + esc(k) + '</span><span class="tstat-sub">' + esc(sub) + "</span></button>";
    };
    return '<div class="tstat-strip">' +
      cell(all.length, "总任务", open + " 个未完成", "all") +
      cell(game, "🎮 游戏", "Game 项目", "game") +
      cell(anim, "🎬 动画", "Animation 项目", "animation") +
      cell(blocked, "🔴 阻塞", "需要先解决依赖", "blocked", blocked ? "warn" : "") +
      cell(review, "🟠 待评审", "等你过目", "review", review ? "warn" : "") +
      "</div>";
  }

  /* ------------------------------ 筛选栏 ------------------------------ */
  function chipsRow(items, active, attr) {
    return items.map(function (it) {
      return '<button type="button" class="chip' + (it.id === active ? " active" : "") + '" ' + attr + '="' + it.id + '">' +
        (it.emoji ? it.emoji + " " : "") + esc(it.name || it.label) + "</button>";
    }).join("");
  }
  function filterBar() {
    var u = uiState();
    var projChips = '<div class="chips">' +
      '<button type="button" class="chip' + (u.taskProject === "all" ? " active" : "") + '" data-proj="all">全部项目</button>' +
      chipsRow(PROJECTS, u.taskProject, "data-proj") + "</div>";
    var catChips = '<div class="chips">' +
      '<button type="button" class="chip' + (u.taskCategory === "all" ? " active" : "") + '" data-cat="all">全部分类</button>' +
      chipsRow(CATEGORIES, u.taskCategory, "data-cat") + "</div>";
    var priOpts = ['<option value="all">全部优先级</option>'].concat(PRIORITIES.map(function (p) {
      return '<option value="' + p.id + '"' + (u.taskPriority === p.id ? " selected" : "") + ">" + p.name + " " + esc(p.desc) + "</option>";
    })).join("");
    var stOpts = ['<option value="all">全部状级</option>'].concat(STATUSES.map(function (s) {
      return '<option value="' + s.id + '"' + (u.taskStatus === s.id ? " selected" : "") + ">" + s.emoji + " " + esc(s.name) + "</option>";
    })).join("") + '<option value="overdue"' + (u.taskStatus === "overdue" ? " selected" : "") + ">⏰ 已逾期</option>";
    var sortOpts = [["due", "按截止时间"], ["priority", "按优先级"], ["status", "按状态"], ["updated", "按创建时间"]].map(function (o) {
      return '<option value="' + o[0] + '"' + (u.taskSort === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("");
    return '<div class="filter-bar task-filters">' +
      '<div class="filter-line">' + projChips + "</div>" +
      '<div class="filter-line">' + catChips + "</div>" +
      '<div class="filter-line controls">' +
      '<label class="inline-field"><span>优先级</span><select class="select sm" data-task-pri>' + priOpts + "</select></label>" +
      '<label class="inline-field"><span>状态</span><select class="select sm" data-task-status>' + stOpts + "</select></label>" +
      '<label class="inline-field"><span>排序</span><select class="select sm" data-task-sort>' + sortOpts + "</select></label>" +
      '<span class="spacer"></span>' +
      '<span class="faint">' + filtered().length + " 条</span>" +
      '<button type="button" class="btn sm primary" data-task-new>' + ui.icon("plus") + " 新建任务</button>" +
      "</div></div>";
  }

  function viewSwitch() {
    var v = uiState().taskView;
    var opt = function (id, label, ic) {
      return '<button type="button" class="tab' + (v === id ? " active" : "") + '" data-task-view="' + id + '">' + ui.icon(ic) + label + "</button>";
    };
    return '<div class="tabs task-views">' + opt("queue", "队列", "list") + opt("board", "看板", "columns") + opt("calendar", "日历", "calendar") + "</div>";
  }

  /* ------------------------------ 队列视图 ------------------------------ */
  function rowHtml(t) {
    var done = t.status === "done";
    var od = isOverdue(t);
    var depth = depthOf(t);
    var parent = parentOf(t);
    var hasKids = store.taskChildren(t.id).length > 0;
    return '<tr class="task-row' + (done ? " is-done" : "") + " task-depth-" + depth + '" data-task="' + t.id + '" data-depth="' + depth + '">' +
      '<td class="cell-check"><button type="button" class="task-check" data-done="' + t.id + '" aria-label="' + (done ? "标记未完成" : "标记完成") + '" aria-pressed="' + done + '">' +
      '<span class="cb">' + (done ? ui.icon("check") : "") + "</span></button></td>" +
      '<td class="task-cell-main">' +
      (depth ? '<div class="task-indent" aria-hidden="true">' + (depth > 1 ? "↳↳" : "↳") + "</div>" : "") +
      '<div class="task-title-line">' + depthChip(t) + projBadge(t.project) +
      '<strong class="task-name' + (done ? " done-text" : "") + '">' + esc(t.title) + "</strong></div>" +
      '<div class="task-meta">' + catTag(t.category) + prioBadge(t.priority) +
      (parent ? '<span class="parent-chip" title="上级任务">' + ui.icon("arrow-right") + esc(parent.title) + "</span>" : "") +
      (t.planId ? '<span class="plan-chip"><span class="plan-dot"></span>' + esc(planName(t.planId)) + "</span>" : "") +
      (t.note ? '<span class="task-note" title="' + esc(t.note) + '">' + esc(t.note) + "</span>" : "") + "</div>" +
      autoProgressHtml(t) + "</td>" +
      '<td class="cell-due"><span class="' + (od ? "od" : "") + '">' + esc(ui.fmtDue(t.due)) + "</span></td>" +
      '<td class="cell-status">' + statusBadge(t.status) + "</td>" +
      (hasKids ? '<td class="cell-kids"><span class="kid-count">' + store.taskChildren(t.id).length + " 项</span></td>" : '<td class="cell-kids"></td>') +
      '<td class="cell-actions"><button type="button" class="icon-btn sm" data-task-menu="' + t.id + '" aria-label="更多操作">' + ui.icon("more") + "</button></td>" +
      "</tr>";
  }
  function queueHtml() {
    var list = filtered();
    if (!list.length) {
      return ui.empty({
        icon: "check-square",
        title: "没有符合条件的任务",
        desc: "换一组筛选条件，或者新建一条任务。脑洞和灵感先放「调研 & 归档」，评估可行再转正式任务。",
        actionHtml: '<button type="button" class="btn sm primary" data-task-new>' + ui.icon("plus") + " 新建任务</button>"
      });
    }
    return '<div class="card flat table-wrap"><table class="table task-table">' +
      '<colgroup><col class="col-done"><col><col class="col-due"><col class="col-status"><col class="col-kids"><col class="col-actions"></colgroup>' +
      "<thead><tr><th>完成</th><th>任务</th><th>截止时间</th><th>状态</th><th>下级</th><th></th></tr></thead><tbody>" +
      list.map(rowHtml).join("") + "</tbody></table></div>";
  }

  /* ------------------------------ 看板视图 ------------------------------ */
  function boardCard(t) {
    var parent = parentOf(t);
    var kids = store.taskChildren(t.id);
    var pr = kids.length ? store.taskProgress(t.id) : null;
    return '<article class="board-card' + (isOverdue(t) ? " od" : "") + " bc-depth-" + depthOf(t) + '" data-task="' + t.id + '">' +
      '<div class="bc-top">' + depthChip(t) + projBadge(t.project) + '<span class="spacer"></span>' + prioBadge(t.priority) + "</div>" +
      '<h4 class="bc-title' + (t.status === "done" ? " done-text" : "") + '">' + esc(t.title) + "</h4>" +
      '<div class="bc-tags">' + catTag(t.category) + (parent ? '<span class="parent-chip">↳ ' + esc(parent.title) + "</span>" : "") + "</div>" +
      (pr ? '<div class="bc-progress"><div class="progress sm"><i style="width:' + pr.pct + '%"></i></div><span class="faint">' + pr.done + "/" + pr.total + " · " + pr.pct + "%（自动）</span></div>" : "") +
      '<div class="bc-foot"><span class="' + (isOverdue(t) ? "od" : "faint") + '">' + ui.icon("clock") + esc(ui.fmtDue(t.due)) + "</span>" +
      (t.planId ? '<span class="plan-chip"><span class="plan-dot"></span>' + esc(planName(t.planId)) + "</span>" : "") +
      '<button type="button" class="icon-btn sm" data-task-menu="' + t.id + '" aria-label="更多操作">' + ui.icon("more") + "</button></div></article>";
  }
  function boardHtml() {
    var list = filtered();
    return '<div class="board">' + STATUSES.map(function (s) {
      var items = list.filter(function (t) { return t.status === s.id; });
      return '<section class="board-col st-' + s.id + '">' +
        '<header class="board-head"><span class="bh-emoji">' + s.emoji + "</span><b>" + esc(s.name) + '</b><span class="bh-count">' + items.length + "</span></header>" +
        '<div class="board-list">' + (items.length ? items.map(boardCard).join("") : '<p class="board-empty">这里还是空的</p>') + "</div></section>";
    }).join("") + "</div>";
  }

  /* ------------------------------ 统计------------------------------- */
  function insightsHtml() {
    var all = state().tasks;
    var cats = CATEGORIES.map(function (c) {
      return { label: c.name, value: all.filter(function (t) { return t.category === c.id; }).length };
    });
    var projs = PROJECTS.map(function (p) {
      var list = all.filter(function (t) { return t.project === p.id; });
      var done = list.filter(function (t) { return t.status === "done"; }).length;
      return { p: p, total: list.length, done: done, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
    });
    var today = store.todayTasks();
    var od = store.overdueTasks();
    return '<div class="task-insights">' +
      '<div class="card"><div class="card-head"><h3>分类分布</h3><span class="faint">共 ' + all.length + " 条</span></div>" +
      '<div class="card-body type-donut">' + chart.donut(cats.map(function (c, i) {
        var cols = ["#ff9ec0", "#8fd0f5", "#ffcf7a", "#c9b0ff", "#7fdcb6", "#ff8fb6"];
        return { value: c.value, color: cols[i % cols.length], label: c.label };
      }), { size: 108 }) +
      '<div class="legend">' + cats.map(function (c, i) {
        var cols = ["#ff9ec0", "#8fd0f5", "#ffcf7a", "#c9b0ff", "#7fdcb6", "#ff8fb6"];
        return '<span class="legend-item"><i style="background:' + cols[i % cols.length] + '"></i>' + esc(c.label) + "<b>" + c.value + "</b></span>";
      }).join("") + "</div></div></div>" +
      '<div class="card"><div class="card-head"><h3>两条管线进度</h3><span class="faint">完成 / 总数</span></div><div class="card-body">' +
      projs.map(function (x) {
        return '<div class="pipe-row"><div class="pipe-top"><span>' + x.p.emoji + " " + esc(x.p.name) + "</span><b>" + x.done + " / " + x.total + "</b></div>" +
          '<div class="progress sm"><i style="width:' + x.pct + '%"></i></div></div>';
      }).join("") + "</div></div>" +
      '<div class="card"><div class="card-head"><h3>今日概览</h3><span class="faint">' + esc(ui.fmtShort(new Date().toISOString())) + "</span></div>" +
      '<div class="card-body today-stats">' +
      '<div><b>' + today.length + "</b><span>今天到期</span></div>" +
      '<div><b class="' + (od.length ? "text-danger" : "") + '">' + od.length + "</b><span>已逾期</span></div>" +
      '<div><b>' + all.filter(function (t) { return t.status === "blocked"; }).length + "</b><span>阻塞</span></div>" +
      "</div></div></div>";
  }

  /* ------------------------------ 日历视图 ------------------------------ */
  var calRef = null;
  function calBase() {
    if (!calRef) calRef = new Date();
    return new Date(calRef.getFullYear(), calRef.getMonth(), 1);
  }
  function sameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function eventsOn(d) {
    var out = [];
    state().calendar.forEach(function (c) {
      var cd = new Date(c.date);
      if (sameDay(cd, d)) out.push({ kind: c.kind, title: c.title, time: cd, task: null });
    });
    state().tasks.forEach(function (t) {
      var td = new Date(t.due);
      if (!sameDay(td, d) || t.status === "done") return;
      out.push({ kind: "task", title: t.title, time: td, task: t });
    });
    return out.sort(function (a, b) { return a.time - b.time; });
  }
  function chip(item) {
    var cls = item.task ? "t-" + item.task.category : item.kind;
    var label = item.task ? item.task.title : item.title;
    var full = label;
    return '<span class="cal-ev ' + cls + '" title="' + esc(full) + '">' + '<span class="ev-t">' + esc(label) + "</span></span>";
  }
  function calendarHtml() {
    var base = calBase();
    var y = base.getFullYear();
    var m = base.getMonth();
    var today = new Date();
    var first = new Date(y, m, 1);
    var offset = (first.getDay() + 6) % 7;
    var start = new Date(y, m, 1 - offset);
    var cells = [];
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var other = d.getMonth() !== m;
      var evs = eventsOn(d);
      var shown = evs.slice(0, 3);
      cells.push('<div class="cal-cell' + (other ? " other" : "") + (sameDay(d, today) ? " today" : "") + '" data-cal-day="' + ui.fmtDate(d.toISOString()) + '">' +
        '<span class="cal-date">' + d.getDate() + "</span>" +
        '<div class="cal-evs">' + shown.map(chip).join("") +
        (evs.length > 3 ? '<span class="cal-more">+' + (evs.length - 3) + "</span>" : "") + "</div></div>");
    }
    var monthTasks = state().tasks.filter(function (t) {
      var td = new Date(t.due);
      return td.getFullYear() === y && td.getMonth() === m && t.status !== "done";
    });
    var weekDays = ["一", "二", "三", "四", "五", "六", "日"];
    return '<div class="cal-layout">' +
      '<div class="card cal-main"><div class="cal-head"><h3>' + y + " 年" + (m + 1) + " 月</h3>" +
      '<div class="cal-nav"><button type="button" class="icon-btn sm" data-cal-prev aria-label="上个月">' + ui.icon("chevron-left") + "</button>" +
      '<button type="button" class="btn xs ghost" data-cal-today>今天</button>' +
      '<button type="button" class="icon-btn sm" data-cal-next aria-label="下个月">' + ui.icon("chevron-right") + "</button></div></div>" +
      '<div class="cal-weekdays">' + weekDays.map(function (w) { return "<span>" + w + "</span>"; }).join("") + "</div>" +
      '<div class="cal-grid">' + cells.join("") + "</div></div>" +
      '<div class="cal-side"><div class="card"><div class="card-head"><h3>本月待办</h3><span class="faint">' + monthTasks.length + ' 项</span></div>' +
      '<div class="card-body cal-side-list">' + (monthTasks.length ? monthTasks.slice(0, 8).map(function (t) {
        return '<button type="button" class="cal-side-item" data-task="' + t.id + '">' +
          '<span class="csi-emoji">' + proj(t.project).emoji + "</span>" +
          '<span class="csi-main"><b>' + esc(t.title) + '</b><span class="faint">' + esc(ui.fmtDue(t.due)) + "</span></span>" +
          statusBadge(t.status) + "</button>";
      }).join("") : '<p class="faint">这个月还空着</p>') + "</div></div>" +
      '<div class="card"><div class="card-head"><h3>接下来 7 天</h3></div><div class="card-body bar-labels">' +
      next7().map(function (x) {
        return '<div class="bar-row"><span class="bar-day">' + x.label + '</span><div class="progress sm"><i style="width:' + x.pct + '%"></i></div><b>' + x.count + "</b></div>";
      }).join("") + "</div></div></div></div>";
  }
  function next7() {
    var out = [];
    var max = 1;
    for (var i = 0; i < 7; i++) {
      var d = new Date();
      d.setDate(d.getDate() + i);
      var n = 0;
      state().tasks.forEach(function (t) {
        if (t.status !== "done" && sameDay(new Date(t.due), d)) n++;
      });
      out.push({ label: i === 0 ? "今天" : ui.weekday(d), count: n });
      if (n > max) max = n;
    }
    out.forEach(function (x) { x.pct = Math.round((x.count / max) * 100); });
    return out;
  }
  function dayDetail(dayStr) {
    var d = new Date(dayStr + "T12:00:00");
    var evs = eventsOn(d);
    var body = evs.length ? '<div class="day-detail">' + evs.map(function (e) {
      if (e.task) {
        return '<button type="button" class="dd-item" data-task="' + e.task.id + '"><span>' + proj(e.task.project).emoji + "</span>" +
          '<span class="dd-main"><b>' + esc(e.task.title) + '</b><span class="faint">' + esc(cat(e.task.category).name) + " · " + esc(ui.fmtDue(e.task.due)) + "</span></span>" +
          statusBadge(e.task.status) + "</button>";
      }
      return '<div class="dd-item"><span>' + ui.icon("calendar") + "</span>" +
        '<span class="dd-main"><b>' + esc(e.title) + '</b><span class="faint">' + esc(ui.fmtTime(e.time)) + " · " + esc(kindName(e.kind)) + "</span></span></div>";
    }).join("") + '</div>' : '<p class="faint">这一天还没有安排。</p>';
    ui.modal({
      title: ui.fmtDate(d.toISOString()) + " · " + ui.weekday(d),
      sub: evs.length + " 项安排",
      narrow: true,
      body: body
    });
  }
  function kindName(k) { return k === "meeting" ? "会议" : k === "deadline" ? "截止" : "排期"; }

  /* ------------------------------ 详情抽屉 ------------------------------ */
  function openTask(id) {
    var t = store.findTask(id);
    if (!t) return;
    var p = t.planId ? store.findPlan(t.planId) : null;
    var depth = depthOf(t);
    var kids = store.taskChildren(t.id);
    var parent = parentOf(t);
    var pr = store.taskProgress(t.id);
    var body = '<div class="task-detail">' +
      crumbHtml(t) +
      '<div class="td-badges">' + depthChip(t) + projBadge(t.project) + catTag(t.category) + statusBadge(t.status) + prioBadge(t.priority) + "</div>" +
      '<h2 class="td-title">' + esc(t.title) + "</h2>" +
      '<div class="detail-grid">' +
      '<div class="detail-stat"><span>截止时间</span><b class="' + (isOverdue(t) ? "text-danger" : "") + '">' + esc(ui.fmtDue(t.due)) + "</b></div>" +
      '<div class="detail-stat"><span>主分类</span><b>' + cat(t.category).emoji + " " + esc(cat(t.category).name) + "</b></div>" +
      '<div class="detail-stat"><span>优先级</span><b>' + esc(prio(t.priority).name + " · " + prio(t.priority).desc) + "</b></div>" +
      '<div class="detail-stat"><span>所属项目</span><b>' + proj(t.project).emoji + " " + esc(proj(t.project).name) + "</b></div></div>" +
      (kids.length ? '<div class="detail-section td-progress"><div class="detail-section-head">进度（自动计算，不可手填）</div>' +
        '<div class="td-progress-row"><span>已完成 <b>' + pr.done + "</b> / " + pr.total + " 个叶子任务</span><b class=\"num\">" + pr.pct + "%</b></div>" +
        '<div class="progress"><i style="width:' + pr.pct + '%"></i></div>' +
        '<p class="hint">进度 = 已完成叶子任务数 / 叶子任务总数，随下级任务状态自动变化。</p></div>' : "") +
      (parent ? '<div class="detail-section"><div class="detail-section-head">上级任务</div><button type="button" class="link-row" data-task-open="' + parent.id + '">' +
        ui.icon("chevron-left") + '<b>' + esc(parent.title) + "</b><span class=\"faint\">" + depthChip(parent).replace(/<[^>]+>/g, "") + "</span>" + ui.icon("arrow-up-right") + "</button></div>" : "") +
      '<div class="detail-section"><div class="detail-section-head">' +
        '<span>下级任务 <span class="faint">' + kids.length + " 项</span></span>" +
        (depth < store.TASK_MAX_DEPTH ? '<button type="button" class="btn xs ghost" data-subtask-add="' + t.id + '">' + ui.icon("plus") + " 添加子任务</button>" : "") +
        "</div>" +
        (kids.length ? '<div class="subtask-list">' + kids.map(function (k) {
          var kidDone = k.status === "done";
          return '<div class="subtask-row' + (kidDone ? " done" : "") + '">' +
            '<button type="button" class="task-check sm" data-sub-check="' + k.id + '" aria-pressed="' + kidDone + '" aria-label="切换完成"><span class="cb">' + (kidDone ? ui.icon("check") : "") + "</span></button>" +
            '<button type="button" class="subtask-main" data-task-open="' + k.id + '"><span class="subtask-name">' + esc(k.title) + "</span>" +
            '<span class="faint">' + depthChip(k).replace(/<[^>]+>/g, "") + " · " + stat(k.status).emoji + " " + esc(stat(k.status).name) + "</span></button>" +
            '<span class="faint">' + esc(ui.fmtDue(k.due)) + "</span></div>";
        }).join("") + "</div>" : '<p class="faint" style="margin:4px 0 0">还没有下级任务。把「' + esc(t.title) + "」拆成更小的、可独立完成的步骤。</p>") +
        "</div>" +
      (p ? '<div class="detail-section"><div class="detail-section-head">关联企划</div><button type="button" class="link-row" data-open-plan="' + p.id + '">' +
        '<span class="plan-dot"></span><b>' + esc(p.name) + '</b><span class="faint">' + esc(p.stage) + " · " + p.progress + "%</span>" + ui.icon("arrow-up-right") + "</button></div>" : "") +
      (t.note ? '<div class="detail-section"><div class="detail-section-head">备注</div><p class="td-note">' + esc(t.note) + "</p></div>" : "") +
      '<div class="detail-section"><div class="detail-section-head">时间线</div><div class="timeline">' +
      '<div class="tl-item"><span class="tl-dot ok"></span><div><b>创建任务</b><span class="faint">' + esc(ui.timeAgo(t.createdAt)) + "</span></div></div>" +
      (t.doneAt ? '<div class="tl-item"><span class="tl-dot ok"></span><div><b>标记完成</b><span class="faint">' + esc(ui.timeAgo(t.doneAt)) + "</span></div></div>" : "") +
      "</div></div></div>";
    var d = ui.drawer({
      title: "任务详情",
      sub: proj(t.project).emoji + " " + proj(t.project).name + " · " + cat(t.category).name,
      body: body,
      footer: '<button type="button" class="btn ghost" data-task-del="' + t.id + '">' + ui.icon("trash") + " 删除</button>" +
        '<span class="spacer"></span>' +
        '<button type="button" class="btn ghost" data-task-edit="' + t.id + '">' + ui.icon("edit") + " 编辑</button>" +
        statusActions(t),
      onMount: function (bodyEl, close) {
        ui.delegate(bodyEl, "[data-task-edit]", "click", function () { close(); openTaskForm(t); });
        ui.delegate(bodyEl, "[data-open-plan]", "click", function () { close(); WS.router.go("plans"); setTimeout(function () { WS.actions.run("plan:open", p.id); }, 60); });
        ui.delegate(bodyEl, "[data-task-open]", "click", function (e, el) {
          var id2 = el.getAttribute("data-task-open");
          if (id2 === t.id) return;
          close();
          setTimeout(function () { openTask(id2); }, 80);
        });
        ui.delegate(bodyEl, "[data-sub-check]", "click", function (e, el) {
          e.preventDefault(); e.stopPropagation();
          var kidId = el.getAttribute("data-sub-check");
          var kid = store.taskById(kidId);
          if (!kid) return;
          store.setTaskStatus(kidId, kid.status === "done" ? "todo" : "done");
          close();
          setTimeout(function () { openTask(t.id); }, 80);
        });
        ui.delegate(bodyEl, "[data-subtask-add]", "click", function () {
          close();
          setTimeout(function () { openTaskForm({ parentId: t.id }); }, 80);
        });
      }
    });
    var footer = d.el.querySelector(".drawer-foot");
    if (footer) {
      ui.delegate(footer, "[data-task-edit]", "click", function () { d.close(); openTaskForm(t); });
      ui.delegate(footer, "[data-st]", "click", function (e, el) {
        var next = el.getAttribute("data-st");
        if (!store.can("write")) { ui.toast("当前为只读模式", "warn"); return; }
        store.setTaskStatus(t.id, next);
        ui.toast("状态已更新：" + stat(next).name, "ok");
        d.close();
      });
      ui.delegate(footer, "[data-task-del]", "click", function (e, el) {
        var desc = store.taskDescendants(t.id);
        var msg = "「" + t.title + "」会被永久删除" + (desc.length ? "，连同下面 " + desc.length + " 个下级任务一起删除" : "") + "，确定吗？";
        ui.confirm({ title: "删除任务", message: msg, okText: "删除", danger: true }).then(function (ok) {
          if (!ok) return;
          var removed = store.deleteTaskTree(t.id);
          store.addAudit("删除任务", t.title + (removed > 1 ? "（含 " + (removed - 1) + " 个子任务）" : ""), "delete");
          store.commit("task-delete");
          d.close();
          ui.toast("已删除" + removed + " 个任务", "ok");
        });
      });
    }
  }
  function statusActions(t) {
    if (t.status === "done") {
      return '<button type="button" class="btn primary" data-st="todo">' + ui.icon("refresh") + " 重新打开</button>";
    }
    var btns = "";
    if (t.status !== "doing") btns += '<button type="button" class="btn ghost" data-st="doing">' + ui.icon("play") + " 开始</button>";
    if (t.status !== "review") btns += '<button type="button" class="btn ghost" data-st="review">' + ui.icon("eye") + " 送审</button>";
    if (t.status !== "blocked") btns += '<button type="button" class="btn ghost" data-st="blocked">' + ui.icon("alert-triangle") + " 阻塞</button>";
    if (t.status !== "paused") btns += '<button type="button" class="btn ghost" data-st="paused">' + ui.icon("clock") + " 搁置</button>";
    return btns + '<button type="button" class="btn primary" data-st="done">' + ui.icon("check") + " 完成</button>";
  }

  /* ------------------------------ 新建 / 编辑 ------------------------------ */
  function openTaskForm(task) {
    var isEdit = !!(task && task.id);
    var base = {
      title: "",
      project: uiState().taskProject === "all" ? "game" : uiState().taskProject,
      category: uiState().taskCategory === "all" ? "design" : uiState().taskCategory,
      status: "todo", priority: "p1", planId: "", parentId: "", note: "",
      due: new Date(Date.now() + 864e5).toISOString()
    };
    var t = Object.assign(base, task || {});
    var plans = state().plans;
    var blocked = isEdit ? [t.id].concat(store.taskDescendants(t.id).map(function (x) { return x.id; })) : [];
    var parents = state().tasks.filter(function (x) {
      return depthOf(x) < store.TASK_MAX_DEPTH && blocked.indexOf(x.id) === -1;
    });
    var parentOpts = '<option value="">无（作为总任务）</option>' + parents.map(function (x) {
      return '<option value="' + x.id + '"' + (t.parentId === x.id ? " selected" : "") + ">" +
        (depthOf(x) ? "↳" : "") + esc(x.title) + " · " + DEPTH_LABEL[depthOf(x)] + "</option>";
    }).join("");
    var body = '<form id="taskForm" class="form-grid" autocomplete="off">' +
      '<label class="field full"><span>任务标题</span><input class="input" id="tfTitle" maxlength="80" value="' + esc(t.title) + '" placeholder="比如：交易系统脚本"/ PV 分镜第 5 镜" required></label>' +
      '<label class="field full"><span>上级任务（决定层级）</span><select class="select" id="tfParent">' + parentOpts + "</select></label>" +
      '<label class="field"><span>项目</span><select class="select" id="tfProject">' +
      PROJECTS.map(function (p) { return '<option value="' + p.id + '"' + (t.project === p.id ? " selected" : "") + ">" + p.emoji + " " + esc(p.name) + " · " + p.label + "</option>"; }).join("") + "</select></label>" +
      '<label class="field"><span>主分类（只能选一个）</span><select class="select" id="tfCategory">' +
      CATEGORIES.map(function (c) { return '<option value="' + c.id + '"' + (t.category === c.id ? " selected" : "") + ">" + c.emoji + " " + esc(c.name) + "</option>"; }).join("") + "</select></label>" +
      '<label class="field"><span>优先级</span><select class="select" id="tfPriority">' +
      PRIORITIES.map(function (p) { return '<option value="' + p.id + '"' + (t.priority === p.id ? " selected" : "") + ">" + p.name + " · " + esc(p.desc) + "</option>"; }).join("") + "</select></label>" +
      '<label class="field"><span>状态</span><select class="select" id="tfStatus">' +
      STATUSES.map(function (s) { return '<option value="' + s.id + '"' + (t.status === s.id ? " selected" : "") + ">" + s.emoji + " " + esc(s.name) + "</option>"; }).join("") + "</select></label>" +
      '<label class="field"><span>关联企划</span><select class="select" id="tfPlan"><option value="">不关联</option>' +
      plans.map(function (p) { return '<option value="' + p.id + '"' + (t.planId === p.id ? " selected" : "") + ">" + esc(p.short || p.name) + "</option>"; }).join("") + "</select></label>" +
      '<label class="field"><span>截止时间</span><input class="input" type="datetime-local" id="tfDue" value="' + esc(datetimeLocal(t.due)) + '"></label>' +
      '<label class="field full"><span>备注</span><textarea class="textarea" id="tfNote" rows="3" placeholder="拆任务的理由、依赖、复现步骤等">' + esc(t.note || "") + "</textarea></label>" +
      '<p class="field full hint">三级结构：总任务 → 分任务 → 子任务。父任务的进度条按「已完成叶子任务 / 叶子任务总数」自动计算，不需要也不能手填。一条任务只归属一个主分类：商店系统归【程序】，商店文案归【策划】，商店图标归【美术】。</p>' +
      "</form>";
    var m = ui.modal({
      title: isEdit ? "编辑任务" : "新建任务",
      sub: isEdit ? t.title : "先想清楚归属：项目 → 主分类 → 状态",
      body: body,
      size: "wide",
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: isEdit ? "保存修改" : "创建任务", kind: "primary", onClick: function (close) {
            var form = m.body.querySelector("#taskForm");
            if (!form) return;
            var title = (form.querySelector("#tfTitle").value || "").trim();
            if (!title) { ui.toast("先给任务起个名字", "warn"); form.querySelector("#tfTitle").focus(); return false; }
            var next = {
              title: title,
              project: form.querySelector("#tfProject").value,
              category: form.querySelector("#tfCategory").value,
              status: form.querySelector("#tfStatus").value,
              priority: form.querySelector("#tfPriority").value,
              planId: form.querySelector("#tfPlan").value || null,
              parentId: form.querySelector("#tfParent").value || null,
              due: parseDue(form.querySelector("#tfDue").value, t.due),
              note: (form.querySelector("#tfNote").value || "").trim()
            };
            if (isEdit) {
              var live = store.findTask(t.id);
              if (!live) { ui.toast("这条任务已不存在，可能已被删除", "warn"); return false; }
              var prevStatus = live.status;
              Object.keys(next).forEach(function (k) { live[k] = next[k]; });
              if (prevStatus !== next.status) {
                live.status = prevStatus;
                store.setTaskStatus(live.id, next.status);
              } else {
                store.addAudit("编辑任务", live.title, "update");
                store.commit("task-update");
              }
              ui.toast("任务已更新", "ok");
            } else {
              var item = Object.assign({
                id: store.uid("t"), assignee: state().user.name, createdAt: new Date().toISOString(), doneAt: null
              }, next);
              store.state.tasks.unshift(item);
              store.addAudit("新建任务", item.title, "create");
              store.commit("task-create");
              ui.toast("任务已创建", "ok");
            }
            close();
            WS.router.render(true);
          }
        }
      ]
    });
    ui.delegate(m.body, "[data-tag]", "click", function (e, el) { el.classList.toggle("active"); });
    var first = m.body.querySelector("#tfTitle");
    if (first) first.focus();
  }
  function datetimeLocal(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) d = new Date(Date.now() + 864e5);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function parseDue(v, fallback) {
    if (!v) return fallback || new Date(Date.now() + 864e5).toISOString();
    var d = new Date(v);
    if (isNaN(d.getTime())) return fallback || new Date(Date.now() + 864e5).toISOString();
    return d.toISOString();
  }
  function newTask() { openTaskForm(null); }
  function editTask(id) {
    var t = store.findTask(id);
    if (t) openTaskForm(t);
  }

  /* ------------------------------ 行内菜单 ------------------------------ */
  function taskMenu(anchor, id) {
    var t = store.findTask(id);
    if (!t) return;
    var items = [
      { text: "查看详情", icon: "eye", onClick: function () { openTask(id); } },
      { text: "编辑任务", icon: "edit", onClick: function () { editTask(id); } },
      { text: "添加子任务", icon: "plus", onClick: function () {
        if (store.taskDepth(id) >= store.TASK_MAX_DEPTH) { ui.toast("已经是第三级（子任务），不能再往下拆", "warn"); return; }
        openTaskForm({ parentId: id });
      } },
      { sep: true },
      { text: "开始处理", icon: "play", onClick: function () { store.setTaskStatus(id, "doing"); ui.toast("已开始处理", "ok"); } },
      { text: "送评审", icon: "eye", onClick: function () { store.setTaskStatus(id, "review"); ui.toast("已送入评审", "ok"); } },
      { text: "标记阻塞", icon: "alert-triangle", onClick: function () { store.setTaskStatus(id, "blocked"); ui.toast("已标记阻塞", "warn"); } },
      { text: "搁置", icon: "clock", onClick: function () { store.setTaskStatus(id, "paused"); ui.toast("已搁置", "info"); } },
      { text: t.status === "done" ? "重新打开" : "标记完成", icon: "check", onClick: function () { store.toggleTask(id); } },
      { sep: true },
      {
        text: "删除任务", icon: "trash", danger: true, onClick: function () {
          var desc = store.taskDescendants(id);
          var msg = "「" + t.title + "」会被永久删除" + (desc.length ? "，连同下面 " + desc.length + " 个下级任务一起删除" : "") + "，确定吗？";
          ui.confirm({ title: "删除任务", message: msg, okText: "删除", danger: true }).then(function (ok) {
            if (!ok) return;
            var removed = store.deleteTaskTree(id);
            store.addAudit("删除任务", t.title + (removed > 1 ? "（含 " + (removed - 1) + " 个子任务）" : ""), "delete");
            store.commit("task-delete");
            ui.toast("已删除" + removed + " 个任务", "ok");
          });
        }
      }
    ];
    ui.menu(anchor, items);
  }

  /* ------------------------------ 渲染 ------------------------------ */
  function render(view) {
    var v = uiState().taskView;
    var head = '<div class="page-head"><div><p class="eyebrow">TASK &amp; SCHEDULE</p>' +
      '<h1>任务与日程</h1><p class="sub">一条任务只归一个主分类；游戏与动画共用一套分类，看板里混排或分开看都行。</p></div>' +
      '<div class="head-actions">' + viewSwitch() + "</div></div>";
    var body;
    if (v === "calendar") body = calendarHtml();
    else if (v === "board") body = boardHtml();
    else body = queueHtml() + insightsHtml();
    view.innerHTML = '<div class="page task-page">' + head +
      statsStrip() +
      '<section class="section"><div class="section-head"><h2>全部任务</h2><span class="faint">筛选条件自动保存在本机</span></div>' +
      filterBar() + body + "</section></div>";
    bind(view);
  }

  function bind(view) {
    if (view.__tasksBound) return;
    view.__tasksBound = true;
    var rerender = function () { WS.router.render(true); };

    ui.delegate(view, "#task-new, [data-task-new]", "click", function () { newTask(); });

    ui.delegate(view, "[data-task-view]", "click", function (e, el) {
      uiState().taskView = el.getAttribute("data-task-view");
      store.saveSoon();
      rerender();
    });
    ui.delegate(view, "[data-proj]", "click", function (e, el) {
      uiState().taskProject = el.getAttribute("data-proj");
      store.saveSoon(); rerender();
    });
    ui.delegate(view, "[data-cat]", "click", function (e, el) {
      uiState().taskCategory = el.getAttribute("data-cat");
      store.saveSoon(); rerender();
    });
    ui.delegate(view, "[data-stat]", "click", function (e, el) {
      var k = el.getAttribute("data-stat");
      var u = uiState();
      if (k === "all") { u.taskProject = "all"; u.taskStatus = "all"; }
      else if (k === "game" || k === "animation") { u.taskProject = k; }
      else { u.taskStatus = k; }
      store.saveSoon(); rerender();
    });
    ui.delegate(view, "[data-task-sort]", "change", function (e, el) { uiState().taskSort = el.value; store.saveSoon(); rerender(); });
    ui.delegate(view, "[data-task-pri]", "change", function (e, el) { uiState().taskPriority = el.value; store.saveSoon(); rerender(); });
    ui.delegate(view, "[data-task-status]", "change", function (e, el) { uiState().taskStatus = el.value; store.saveSoon(); rerender(); });

    ui.delegate(view, "[data-done]", "click", function (e, el) {
      e.stopPropagation();
      if (!store.can("write")) { ui.toast("当前为只读模式", "warn"); return; }
      store.toggleTask(el.getAttribute("data-done"));
    });
    ui.delegate(view, "[data-task-menu]", "click", function (e, el) {
      e.stopPropagation();
      taskMenu(el, el.getAttribute("data-task-menu"));
    });
    ui.delegate(view, "[data-task]", "click", function (e, el) {
      if (e.target.closest("[data-task-menu]") || e.target.closest("[data-done]") || e.target.closest("[data-sub-check]")) return;
      openTask(el.getAttribute("data-task"));
    });
    ui.delegate(view, "[data-task-open]", "click", function (e, el) {
      e.stopPropagation();
      openTask(el.getAttribute("data-task-open"));
    });
    ui.delegate(view, "[data-sub-check]", "click", function (e, el) {
      e.preventDefault(); e.stopPropagation();
      var kid = store.taskById(el.getAttribute("data-sub-check"));
      if (!kid) return;
      store.setTaskStatus(kid.id, kid.status === "done" ? "todo" : "done");
    });
    ui.delegate(view, "[data-subtask-add]", "click", function (e, el) {
      e.stopPropagation();
      openTaskForm({ parentId: el.getAttribute("data-subtask-add") });
    });

    ui.delegate(view, "[data-cal-prev]", "click", function () {
      var b = calBase();
      calRef = new Date(b.getFullYear(), b.getMonth() - 1, 1);
      rerender();
    });
    ui.delegate(view, "[data-cal-next]", "click", function () {
      var b = calBase();
      calRef = new Date(b.getFullYear(), b.getMonth() + 1, 1);
      rerender();
    });
    ui.delegate(view, "[data-cal-today]", "click", function () {
      calRef = new Date();
      rerender();
    });
    ui.delegate(view, "[data-cal-day]", "click", function (e, el) {
      dayDetail(el.getAttribute("data-cal-day"));
    });
  }

  WS.router.register("tasks", {
    title: "任务与日程",
    icon: "check-square",
    group: "执行",
    desc: "项目 / 主分类 / 状态 / 优先级 / 标签，队列 · 看板 · 日历三种视图",
    render: render
  });

  WS.actions.register("task:open", function (id) { if (id) openTask(id); else WS.router.go("tasks"); });
  WS.actions.register("task:new:ticket", function () { newTask(); });
  WS.actions.register("task:new", function () { newTask(); });

  WS.tasks = {
    PROJECTS: PROJECTS,
    CATEGORIES: CATEGORIES,
    STATUSES: STATUSES,
    PRIORITIES: PRIORITIES,
    proj: proj,
    cat: cat,
    stat: stat,
    prio: prio,
    statusBadge: statusBadge,
    projBadge: projBadge,
    catTag: catTag,
    prioBadge: prioBadge,
    isOverdue: isOverdue
  };
})();
