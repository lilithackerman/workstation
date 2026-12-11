/* ============================================================
 * 每日任务 · 每日清单 + 每日习惯 + 近 7 天节奏
 * 依赖：WS.store / WS.ui / WS.chart / WS.router
 * ============================================================ */
(function () {
  "use strict";
  if (!window.WS || !WS.router) return;

  var ui = WS.ui, store = WS.store, chart = WS.chart;

  /* 当前浏览的日期偏移：0=今天，-1=昨天，1=明天 */
  var curOffset = 0;
  var HABIT_ICONS = ["sun", "book", "activity", "moon", "sparkles", "target", "star", "note"];

  function dayIdOf(offset) { return store.dayId(offset); }
  function offsetFromDay(day) {
    var t = dayIdOf(0);
    if (day === t) return 0;
    var t1 = dayIdOf(-1);
    if (day === t1) return -1;
    var t2 = dayIdOf(1);
    if (day === t2) return 1;
    return null;
  }
  function parseDay(day) {
    var p = String(day).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0, 0);
  }
  function dayTitle(day) {
    var off = offsetFromDay(day);
    if (off === 0) return "今天";
    if (off === -1) return "昨天";
    if (off === 1) return "明天";
    var d = parseDay(day);
    return (d.getMonth() + 1) + " 月 " + d.getDate() + " 日";
  }
  function dayFull(day) {
    var d = parseDay(day);
    return d.getFullYear() + " 年 " + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日 · 周" + ui.weekday(d);
  }
  function shortDay(day) {
    var d = parseDay(day);
    return (d.getMonth() + 1) + "." + d.getDate();
  }

  /* ---------------- 分块渲染 ---------------- */

  function statsStrip(day, stats) {
    var streak = store.dailyStreak();
    var week = store.dailyWeek();
    var cells = [
      { k: "今日完成", v: stats.completed + " / " + stats.total, sub: stats.total ? stats.pct + "% 已完成" : "还没有安排", tone: stats.allDone ? "ok" : "" },
      { k: "连续达标", v: streak + " 天", sub: "至少完成 1 项即算", tone: streak >= 3 ? "ok" : "" },
      { k: "本周完成率", v: week.pct + "%", sub: week.completed + " / " + week.total + " 项", tone: week.pct >= 70 ? "ok" : (week.pct < 40 ? "warn" : "") },
      { k: "今日待办", v: String(stats.itemTotal - stats.itemsDone), sub: "习惯 " + stats.habitTotal + " 条", tone: "" }
    ];
    return (
      '<div class="stat-strip daily-stats">' +
      cells.map(function (c) {
        return '<div class="stat-cell"><div class="stat-k">' + ui.esc(c.k) + '</div>' +
          '<div class="stat-v ' + (c.tone ? "tone-" + c.tone : "") + '">' + ui.esc(c.v) + '</div>' +
          '<div class="stat-sub">' + ui.esc(c.sub) + '</div></div>';
      }).join("") +
      "</div>"
    );
  }

  function itemHTML(it, day) {
    return (
      '<li class="day-item' + (it.done ? " done" : "") + '" data-di-row="' + ui.esc(it.id) + '">' +
      '<button class="day-check" type="button" data-di-id="' + ui.esc(it.id) + '" aria-pressed="' + (it.done ? "true" : "false") + '" aria-label="' + (it.done ? "取消完成" : "标记完成") + '">' +
      (it.done ? ui.icon("check") : "") + "</button>" +
      '<span class="day-text">' + ui.esc(it.text) + "</span>" +
      (it.carried ? '<span class="tag day-carry-tag">带入</span>' : "") +
      '<button class="icon-btn day-del" type="button" data-di-del="' + ui.esc(it.id) + '" title="删除" aria-label="删除这条任务">' + ui.icon("trash") + "</button>" +
      "</li>"
    );
  }

  function todoCard(day, stats) {
    var log = store.dailyLog(day, false);
    var items = log.items || [];
    var list = items.length
      ? '<ul class="day-list">' + items.map(function (it) { return itemHTML(it, day); }).join("") + "</ul>"
      : ui.empty({
        icon: "check-square",
        title: "今天还没有清单",
        desc: "写下一件今天一定要做完的小事，回车即可添加。",
        size: "sm"
      });
    return (
      '<section class="card daily-main" id="w-daily-list">' +
      '<div class="card-head daily-head">' +
      '<div><h3>' + ui.icon("check-square") + " " + ui.esc(dayTitle(day)) + '的清单<span class="badge">' + stats.itemsDone + "/" + items.length + "</span></h3>" +
      '<div class="sub">' + ui.esc(dayFull(day)) + "</div></div>" +
      '<div class="daily-head-act">' +
      '<button class="btn sm ghost" type="button" data-daily-carry="1" title="把昨天的未完成项带过来">' + ui.icon("arrow-right") + " 带入昨天未完成</button>" +
      "</div></div>" +
      '<div class="card-body">' +
      '<div class="day-progress">' + chart.ring(stats.pct, { size: 56, stroke: 6, color: "var(--accent)" }) +
      '<div class="day-progress-main"><b>' + stats.itemsDone + "</b> / " + items.length + " 项已完成" +
      '<div class="day-progress-sub">' + (stats.itemsDone === items.length && items.length ? "清单清空啦，去休息一下 ✿" : "完成一件划掉一件") + "</div></div></div>" +
      '<form class="day-add" id="dayAddForm" autocomplete="off">' +
      '<span class="day-add-ic">' + ui.icon("plus") + "</span>" +
      '<input class="input" id="dayInput" name="text" maxlength="60" placeholder="添加一件今日任务，回车确认…" aria-label="添加今日任务" />' +
      '<button class="btn sm primary" type="submit">添加</button>' +
      "</form>" +
      list +
      "</div></section>"
    );
  }

  function habitRow(h, day, log) {
    var done = (log.done || []).indexOf(h.id) !== -1;
    /* 该习惯的连续天数 */
    var streak = 0;
    for (var i = 0; i < 120; i++) {
      var lg = store.dailyLog(store.dayId(-i), false);
      var hit = (lg.done || []).indexOf(h.id) !== -1;
      if (hit) streak++;
      else if (i === 0) continue;
      else break;
    }
    return (
      '<li class="habit-row' + (done ? " done" : "") + '">' +
      '<button class="day-check" type="button" data-hb-id="' + ui.esc(h.id) + '" aria-pressed="' + (done ? "true" : "false") + '" aria-label="' + (done ? "取消" : "完成") + '习惯 ' + ui.esc(h.title) + '">' +
      (done ? ui.icon("check") : "") + "</button>" +
      '<span class="habit-ic">' + ui.icon(h.icon || "sparkles") + "</span>" +
      '<span class="habit-text">' + ui.esc(h.title) + "</span>" +
      (streak > 1 ? '<span class="habit-streak" title="连续 ' + streak + ' 天">' + ui.icon("zap") + streak + "</span>" : "") +
      '<button class="icon-btn habit-del" type="button" data-hb-del="' + ui.esc(h.id) + '" title="删除习惯" aria-label="删除习惯">' + ui.icon("trash") + "</button>" +
      "</li>"
    );
  }

  function habitCard(day) {
    var log = store.dailyLog(day, false);
    var habits = store.state.daily.habits || [];
    var done = habits.filter(function (h) { return (log.done || []).indexOf(h.id) !== -1; }).length;
    var body = habits.length
      ? '<ul class="habit-list">' + habits.map(function (h) { return habitRow(h, day, log); }).join("") + "</ul>"
      : ui.empty({ icon: "sparkles", title: "还没有每日习惯", desc: "加一条每天都想坚持的小事，比如「深读 30 分钟」。", size: "sm" });
    return (
      '<section class="card daily-habits" id="w-daily-habits">' +
      '<div class="card-head"><h3>' + ui.icon("zap") + ' 每日习惯<span class="badge ok">' + done + "/" + habits.length + "</span></h3></div>" +
      '<div class="card-body">' + body +
      '<form class="habit-add" id="hbAddForm" autocomplete="off">' +
      '<input class="input sm" name="title" maxlength="30" placeholder="添加一个每日习惯…" aria-label="添加每日习惯" />' +
      '<button class="btn sm ghost" type="submit">添加</button></form>' +
      "</div></section>"
    );
  }

  function weekCard() {
    var list = store.dailySeries(7);
    var bars = list.map(function (d) {
      var color = d.pct >= 100 ? "var(--ok)" : d.pct >= 70 ? "var(--accent)" : d.pct >= 40 ? "var(--warn)" : "var(--line)";
      return { value: d.completed, color: color, label: shortDay(d.day) };
    });
    var labels = list.map(function (d) {
      return '<span class="' + (d.day === store.dayId(0) ? "today" : "") + '">' + shortDay(d.day) + "</span>";
    }).join("");
    var best = 0, bestDay = null;
    list.forEach(function (d) { if (d.pct > best) { best = d.pct; bestDay = d; } });
    return (
      '<section class="card daily-week" id="w-daily-week">' +
      '<div class="card-head"><h3>' + ui.icon("trending") + " 近 7 天节奏</h3></div>" +
      '<div class="card-body">' +
      '<div class="day-chart">' + chart.bars(bars, { h: 108, gap: 8 }) + "</div>" +
      '<div class="day-chart-labels">' + labels + "</div>" +
      '<div class="week-note">' + (bestDay ? "完成度最高：" + shortDay(bestDay.day) + "（" + best + "%）" : "这周还空着，先写一条今日任务吧。") + "</div>" +
      "</div></section>"
    );
  }

  function dateNav(day) {
    return (
      '<div class="segmented day-nav">' +
      '<button type="button" class="seg" data-daily-prev title="前一天">' + ui.icon("chevron-left") + "</button>" +
      '<button type="button" class="seg' + (offsetFromDay(day) === 0 ? " active" : "") + '" data-daily-today>' + ui.esc(dayTitle(day)) + "</button>" +
      '<button type="button" class="seg" data-daily-next title="后一天">' + ui.icon("chevron-right") + "</button>" +
      "</div>"
    );
  }

  function render(view) {
    var day = dayIdOf(curOffset);
    var stats = store.dailyStats(day);
    var off = offsetFromDay(day);
    var sub = off === 0
      ? "把今天想做的事写清楚，完成一件划掉一件 · 连续 " + store.dailyStreak() + " 天有完成记录"
      : "正在回看 " + dayTitle(day) + "，可以补记或调整完成状态";

    view.innerHTML =
      '<div class="page daily-page">' +
      '<div class="page-head">' +
      '<div><div class="eyebrow">DAILY RHYTHM</div>' +
      "<h1>每日任务</h1>" +
      '<div class="sub">' + ui.esc(sub) + "</div></div>" +
      '<div class="head-actions">' + dateNav(day) +
      '<button class="btn sm ghost" type="button" data-daily-inbox>' + ui.icon("check-square") + " 转到待办队列</button>" +
      "</div></div>" +
      statsStrip(day, stats) +
      '<div class="daily-grid">' +
      '<div class="daily-col">' + todoCard(day, stats) + "</div>" +
      '<div class="daily-col side">' + habitCard(day) + weekCard() + "</div>" +
      "</div></div>";

    mount(view);
  }

  /* 每次渲染都会重新绑定，所以用 view.__dailyBound 防重复 */
  function mount(view) {
    var day = dayIdOf(curOffset);

    WS.ui.delegate(view, "[data-daily-prev]", "click", function () { curOffset -= 1; WS.router.render(true); });
    WS.ui.delegate(view, "[data-daily-next]", "click", function () { curOffset += 1; WS.router.render(true); });
    WS.ui.delegate(view, "[data-daily-today]", "click", function () { curOffset = 0; WS.router.render(true); });
    WS.ui.delegate(view, "[data-daily-inbox]", "click", function () { WS.router.go("tasks"); });

    WS.ui.delegate(view, "[data-daily-carry]", "click", function () {
      var n = store.carryUnfinished(store.dayId(-1), day);
      if (n) ui.toast("已从昨天带入 " + n + " 项未完成任务", "ok");
      else ui.toast("昨天的任务都完成啦，没有可带入的项", "info");
    });

    WS.ui.delegate(view, "[data-di-id]", "click", function (e, btn) {
      var id = btn.getAttribute("data-di-id");
      store.toggleDailyItem(day, id);
    });
    WS.ui.delegate(view, "[data-di-del]", "click", function (e, btn) {
      var id = btn.getAttribute("data-di-del");
      var log0 = store.dailyLog(day, false) || { items: [] };
      var item = (log0.items || []).filter(function (x) { return x.id === id; })[0];
      ui.confirm({
        title: "删除这条每日任务？",
        message: "「" + ((item && item.text) || "这条任务") + "」会从这一天移除，操作会写入审计日志。",
        okText: "删除",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        store.removeDailyItem(day, id);
        ui.toast("已删除这条任务", "info");
      });
    });

    WS.ui.delegate(view, "[data-hb-id]", "click", function (e, btn) {
      store.toggleHabit(day, btn.getAttribute("data-hb-id"));
    });
    WS.ui.delegate(view, "[data-hb-del]", "click", function (e, btn) {
      var id = btn.getAttribute("data-hb-del");
      ui.confirm({ title: "删除这个每日习惯？", message: "习惯会从所有日期的记录里移除，已完成的清单项不受影响。", okText: "删除", danger: true })
        .then(function (yes) { if (yes) { store.removeHabit(id); ui.toast("已删除习惯", "info"); } });
    });

    var addForm = view.querySelector("#dayAddForm");
    if (addForm) {
      addForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var input = addForm.querySelector("#dayInput");
        var text = input ? input.value : "";
        if (!String(text).trim()) { if (input) input.focus(); return; }
        if (input) input.value = "";
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        var it = store.addDailyItem(day, text);
        if (!it) ui.toast("已经有一条一样内容的今日任务了", "warn");
        else ui.toast("已加入今日清单", "ok");
      });
    }

    var hbForm = view.querySelector("#hbAddForm");
    if (hbForm) {
      hbForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var input = hbForm.querySelector("input[name='title']");
        var title = input ? input.value : "";
        if (!String(title).trim()) { if (input) input.focus(); return; }
        if (input) input.value = "";
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        var h = store.addHabit(title);
        if (!h) ui.toast("这个习惯已经存在了", "warn");
        else ui.toast("已添加每日习惯：" + h.title, "ok");
      });
    }
  }

  WS.router.register("daily", {
    title: "每日任务",
    icon: "target",
    group: "执行",
    desc: "每天一份清单 + 每日习惯打卡，看看自己的节奏。",
    render: render
  });

  /* register 不写 ROUTES，这里补进导航（排在任务之后） */
  if (WS.router.ROUTES && !WS.router.ROUTES.some(function (r) { return r.id === "daily"; })) {
    var idx = WS.router.ROUTES.map(function (r) { return r.id; }).indexOf("tasks");
    WS.router.ROUTES.splice(idx === -1 ? 1 : idx + 1, 0, {
      id: "daily", title: "每日任务", icon: "target", group: "执行", desc: "每天一份清单 + 每日习惯打卡"
    });
  }
  if (WS.router.routeMap && !WS.router.routeMap.daily) {
    WS.router.routeMap.daily = { id: "daily", title: "每日任务", icon: "target", group: "执行", desc: "每天一份清单 + 每日习惯打卡" };
  }

  /* 供工作台小组件复用 */
  WS.daily = {
    habitIcons: HABIT_ICONS,
    dayTitle: dayTitle,
    dayFull: dayFull,
    shortDay: shortDay
  };
})();
