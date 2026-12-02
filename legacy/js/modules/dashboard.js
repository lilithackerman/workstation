/* ============================================================
 * 工作台 · 首屏总览
 * KPI 指标 / 异常预警 / 企划进度面板 / 待办队列 / 日程 / 动态 / 快捷入口
 * ============================================================ */
(function () {
  "use strict";
  var WS = window.WS;
  var ui = WS.ui;
  var store = WS.store;

  var KIND_LABEL = { meeting: "会议", deadline: "截止", schedule: "排期" };
  var WIDGET_META = {
    kpi: { name: "核心指标", desc: "进行中企划、逾期任务、待评审与本周完成" },
    plans: { name: "企划进度面板", desc: "多个企划案的进度、健康度与下一节点" },
    daily: { name: "每日任务", desc: "今天的清单与习惯打卡，直接在首屏勾选" },
    tasks: { name: "待办队列", desc: "按紧急度与截止时间排序的待办" },
    calendar: { name: "近期日程", desc: "本周会议、截止节点与排期" },
    activity: { name: "最近动态", desc: "提交、上传、评审与系统事件" },
    quick: { name: "快捷入口", desc: "高频操作、收藏与最近访问" }
  };

  function esc(v) { return ui.esc(v); }
  function last(arr) { return arr && arr.length ? arr[arr.length - 1] : 0; }
  function healthTone(t) { return t === "danger" ? "danger" : t === "warn" ? "warn" : t === "ok" ? "ok" : "info"; }
  function todayLabel() {
    var d = new Date();
    return d.getFullYear() + " 年 " + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日 · 周" + ui.weekday(d);
  }

  /* ------------------------------ KPI ------------------------------ */
  function kpiData(s) {
    var active = s.plans.filter(function (p) { return p.status !== "done"; }).length;
    var overdue = store.overdueTasks();
    var review = s.tasks.filter(function (t) { return t.status === "review"; }).length;
    var done = store.weekDone();
    var donePrev = store.weekDonePrev();
    var doneDiff = done - donePrev;
    return [
      { id: "plans", label: "进行中企划", value: active, unit: "个", icon: "folder", tone: "accent", delta: "+1 本周", deltaTone: "up", spark: s.metrics.activeSeries, link: "plans", desc: "5 个企划中 4 个处于推进阶段" },
      { id: "done", label: "本周完成", value: done, unit: "项", icon: "check-square", tone: "ok", delta: (doneDiff >= 0 ? "+" : "") + doneDiff + " 较上周", deltaTone: doneDiff > 0 ? "up" : doneDiff < 0 ? "down" : "flat", spark: store.weekDoneSeries(10), link: "tasks", desc: "按任务完成记录实时统计" },
      { id: "overdue", label: "逾期任务", value: overdue.length, unit: "项", icon: "clock", tone: overdue.length ? "danger" : "ok", delta: overdue.length ? "需今日处理" : "无逾期", deltaTone: overdue.length ? "down" : "up", spark: s.metrics.overdueSeries, link: "tasks", alert: overdue.length > 0, desc: "逾期集中在世界观与品牌两条线" },
      { id: "review", label: "待评审", value: review, unit: "项", icon: "eye", tone: "warn", delta: "2 项今日到期", deltaTone: "warn", spark: s.metrics.reviewSeries, link: "tasks", desc: "KV 第二稿与分镜 v4 待处理" }
    ];
  }

  function kpiHtml(s) {
    return '<div class="kpi-grid">' + kpiData(s).map(function (k) {
      return '<button type="button" class="kpi' + (k.alert ? " alert" : "") + '" data-go="' + k.link + '" style="--kpi-ic:var(--' + k.tone + ');text-align:left">' +
        '<div class="kpi-top"><span class="ic-wrap">' + ui.icon(k.icon) + "</span><span>" + esc(k.label) + "</span>" +
        '<span class="spacer"></span><span class="kpi-more" aria-hidden="true">' + ui.icon("arrow-up-right") + "</span></div>" +
        '<div class="kpi-value"><b class="tabular">' + ui.num(k.value) + "</b><i>" + esc(k.unit) + "</i></div>" +
        '<div class="kpi-foot"><span class="kpi-delta ' + k.deltaTone + '">' + (k.deltaTone === "down" ? ui.icon("alert-circle") : ui.icon("trending")) + esc(k.delta) + "</span>" +
        (s.settings.showSparks ? '<span class="kpi-spark">' + WS.chart.spark(k.spark, { color: "var(--" + k.tone + ")" }) + "</span>" : "") + "</div>" +
        "</button>";
    }).join("") + "</div>";
  }

  /* ------------------------------ 健康状态 ------------------------------ */
  function healthHtml(s) {
    var failed = s.builds.filter(function (b) { return b.status === "failed"; }).length;
    var th = s.settings.alertThresholds;
    var latency = last(s.metrics.latencyHistory);
    var maxCpu = Math.max.apply(null, s.servers.map(function (x) { return x.cpu; }));
    var storage = store.storagePct();
    var items = [
      { icon: "git-branch", label: "流水线", value: failed ? failed + " 次失败" : "全部通过", tone: failed ? "danger" : "ok", link: "engineering" },
      { icon: "database", label: "本机存储", value: storage + "%", tone: storage >= th.storage ? "warn" : "ok", link: "settings" },
      { icon: "cpu", label: "服务器峰值", value: maxCpu + "%", tone: maxCpu >= th.cpu ? "warn" : "ok", link: "engineering" },
      { icon: "activity", label: "接口延迟", value: latency + " ms", tone: latency >= th.latency ? "warn" : "ok", link: "engineering" }
    ];
    return '<div class="health-strip">' +
      '<span class="health-label">' + ui.icon("shield") + "健康状态</span>" +
      items.map(function (it) {
        return '<button type="button" class="health-item ' + it.tone + '" data-go="' + it.link + '">' +
          '<span class="health-ic">' + ui.icon(it.icon) + "</span>" +
          '<span class="health-text"><span class="health-k">' + esc(it.label) + '</span><span class="health-v tabular">' + esc(it.value) + "</span></span>" +
          '<i class="health-dot"></i></button>';
      }).join("") + "</div>";
  }

  /* ------------------------------ 异常预警 ------------------------------ */
  function alertsHtml(s) {
    var list = s.alerts.filter(function (a) { return !a.ack; });
    if (!list.length) return "";
    return '<section class="alert-strip" aria-label="异常预警">' +
      '<div class="alert-strip-label">' + ui.icon("alert-triangle") + "<span>需要关注</span><b>" + list.length + "</b></div>" +
      '<div class="alert-strip-list">' + list.map(function (a) {
        return '<div class="alert-card ' + esc(a.severity) + '" data-alert-id="' + a.id + '">' +
          '<div class="alert-card-top"><span class="badge ' + (a.severity === "critical" ? "danger" : "warn") + " dot\">" + (a.severity === "critical" ? "紧急" : "预警") + "</span>" +
          '<span class="alert-metric">' + esc(a.metric) + "</span><span class=\"spacer\"></span><span class=\"faint\" style=\"font-size:10px\">" + ui.timeAgo(a.time) + "</span></div>" +
          '<strong class="clamp-1">' + esc(a.title) + "</strong>" +
          '<p class="clamp-2">' + esc(a.detail) + "</p>" +
          '<div class="alert-actions"><button type="button" class="btn xs ghost" data-alert-go="' + ui.esc(a.link) + '">去处理</button>' +
          '<button type="button" class="btn xs ghost" data-alert-ack="' + a.id + '">确认</button></div></div>';
      }).join("") + "</div></section>";
  }

  /* ------------------------------ 企划进度面板 ------------------------------ */
  function planKindChip(kind) {
    var map = { game: "🎮 游戏开发", animation: "🎬 动画制作" };
    var id = kind === "animation" ? "animation" : "game";
    return '<span class="kind-badge kind-' + id + '">' + map[id] + "</span>";
  }

  function plansWidget(s) {
    var plans = s.plans;
    if (!plans.length) {
      return '<section class="card" id="w-plans">' +
        '<div class="card-head"><h3>' + ui.icon("folder") + " 企划进度 <span class=\"badge\">0</span></h3></div>" +
        '<div class="card-body">' + ui.empty({
          icon: "folder", title: "这个空间还没有企划",
          desc: "新建企划后，进度、里程碑与待办会自动汇总到这里",
          actionHtml: '<button type="button" class="btn sm primary" data-new-plan>' + ui.icon("plus") + "新建企划</button>"
        }) + "</div></section>";
    }
    return '<section class="card" id="w-plans">' +
      '<div class="card-head"><h3>' + ui.icon("folder") + " 企划进度 <span class=\"badge\">" + plans.length + "</span></h3>" +
      '<div class="spacer"></div><span class="muted" style="font-size:11px">按优先级排序</span>' +
      '<button type="button" class="btn xs ghost" data-go="plans">全部企划' + ui.icon("arrow-right") + "</button></div>" +
      '<div class="card-body plans-mini">' + plans.map(function (p) {
        var mDone = p.milestones.filter(function (m) { return m.done; }).length;
        var ps = store.planStats(p.id);
        var pct = ps.total ? ps.pct : null;
        return '<button type="button" class="plan-row" data-plan="' + p.id + '">' +
          '<span class="plan-rail" style="background:' + p.color + '"></span>' +
          '<span class="plan-body">' +
          '<span class="plan-top"><strong>' + esc(p.short) + '</strong><span class="tag mono">' + esc(p.code) + "</span>" +
          planKindChip(p.kind) +
          ui.healthBadge(p.health) + (p.status === "paused" ? '<span class="badge">已挂起</span>' : "") +
          '<span class="spacer"></span><span class="tabular plan-pct">' + (pct == null ? "—" : pct + "%") + "</span></span>" +
          '<span class="progress"><i style="width:' + (pct || 0) + '%;background:linear-gradient(90deg,' + p.color + ',#9aa6ff)"></i></span>' +
          '<span class="plan-meta"><span>' + esc(p.stage) + " · " + esc(p.owner) + "</span>" +
          "<span>" + mDone + "/" + p.milestones.length + " 里程碑</span>" +
          "<span>任务 " + ps.done + "/" + ps.total + "</span>" +
          '<span class="plan-next">下一节点：' + esc(p.next) + "</span></span>" +
          "</span>" +
          '<span class="plan-trend">' + WS.chart.spark(p.trend, { w: 62, h: 24, color: p.color }) + "</span>" +
          '<span class="plan-arrow">' + ui.icon("chevron-right") + "</span></button>";
      }).join("") + "</div></section>";
  }

  function priorityBadge(id) {    if (WS.tasks) return WS.tasks.prioBadge(id);
    return '<span class="badge">' + esc(id) + "</span>";
  }
  function categoryTag(id) {
    if (WS.tasks) return WS.tasks.catTag(id);
    return '<span class="tag">' + esc(id) + "</span>";
  }

  /* ------------------------------ 待办队列 ------------------------------ */
  function sortedTasks(list) {
    var rank = { p0: 0, p1: 1, p2: 2, p3: 3 };
    return list.slice().sort(function (a, b) {
      var ov = new Date(a.due).getTime() < Date.now() ? 0 : 1;
      var ovb = new Date(b.due).getTime() < Date.now() ? 0 : 1;
      if (ov !== ovb) return ov - ovb;
      if (rank[a.priority] !== rank[b.priority]) return rank[a.priority] - rank[b.priority];
      return new Date(a.due) - new Date(b.due);
    });
  }
  function taskRow(t, s) {
    var p = t.planId ? store.findPlan(t.planId) : null;
    var od = t.status !== "done" && new Date(t.due).getTime() < Date.now();
    return '<div class="task-row' + (od ? " overdue" : "") + '" data-task="' + t.id + '">' +
      '<button type="button" class="task-check" data-done="' + t.id + '" aria-pressed="false" aria-label="标记完成：' + esc(t.title) + '" title="标记完成">' +
      '<span class="cb"></span></button>' +
      '<div class="task-main">' +
      '<div class="task-title">' + esc(t.title) + "</div>" +
      '<div class="task-meta">' + priorityBadge(t.priority) + categoryTag(t.category) +
      (p ? '<span class="plan-chip">' + ui.planDot(p.color) + esc(p.short) + "</span>" : "") +
      '<span class="task-due ' + (od ? "od" : "") + '">' + ui.icon("clock") + ui.fmtDue(t.due) + "</span></div></div>" +
      "" +
      "</div>";
  }
  function tasksWidget(s) {
    var list = sortedTasks(s.tasks.filter(function (t) { return t.status !== "done"; })).slice(0, 5);
    return '<section class="card" id="w-tasks">' +
      '<div class="card-head"><h3>' + ui.icon("check-square") + " 待办队列 <span class=\"badge\">" + store.overdueTasks().length + " 逾期</span></h3>" +
      '<div class="spacer"></div><span class="muted" style="font-size:11px">按紧急度 · 截止时间</span>' +
      '<button type="button" class="btn xs ghost" data-go="tasks">处理全部' + ui.icon("arrow-right") + "</button></div>" +
      '<div class="card-body task-list">' + (list.length ? list.map(function (t) { return taskRow(t, s); }).join("") :
        ui.empty({ icon: "check", title: "这个空间还没有待办", desc: "新建任务或从企划里派发，会出现在这里", size: "sm" })) + "</div></section>";
  }

  /* ------------------------------ 近期日程 ------------------------------ */
  function weekStrip(s) {
    var now = new Date();
    var monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    var html = "";
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      var evs = s.calendar.filter(function (c) {
        var cd = new Date(c.date);
        return cd.getFullYear() === d.getFullYear() && cd.getMonth() === d.getMonth() && cd.getDate() === d.getDate();
      });
      var isToday = ui.isToday(d);
      html += '<button type="button" class="week-day' + (isToday ? " today" : "") + '" data-go="tasks" aria-label="' + ui.fmtShort(d) + "，共 " + evs.length + ' 项日程">' +
        '<span class="wd">' + "一二三四五六日"[i] + "</span>" +
        '<span class="dn tabular">' + d.getDate() + "</span>" +
        '<span class="dots">' + evs.slice(0, 3).map(function (e) {
          return '<i class="ev-dot ' + e.kind + '"></i>';
        }).join("") + "</span></button>";
    }
    return '<div class="week-strip">' + html + "</div>";
  }
  function calendarWidget(s) {
    var today = new Date();
    var upcoming = s.calendar.filter(function (c) { return new Date(c.date).getTime() >= new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime(); })
      .sort(function (a, b) { return new Date(a.date) - new Date(b.date); }).slice(0, 4);
    return '<section class="card" id="w-calendar">' +
      '<div class="card-head"><h3>' + ui.icon("calendar") + " 近期日程</h3><div class=\"spacer\"></div>" +
      '<button type="button" class="btn xs ghost" data-go="tasks" data-tasks-view="calendar">日历视图' + ui.icon("arrow-right") + "</button></div>" +
      '<div class="card-body">' + weekStrip(s) +
      '<div class="agenda">' + (upcoming.length ? upcoming.map(function (c) {
        var p = c.planId ? store.findPlan(c.planId) : null;
        return '<div class="agenda-item" data-go="tasks">' +
          '<span class="agenda-time">' + ui.fmtTime(c.date) + "</span>" +
          '<span class="agenda-bar ' + esc(c.kind) + '"></span>' +
          '<span class="agenda-main"><span class="agenda-title">' + esc(c.title) + "</span>" +
          '<span class="agenda-meta"><span class="tag">' + esc(KIND_LABEL[c.kind] || c.kind) + "</span>" +
          (p ? ui.planDot(p.color) + esc(p.short) : "") +
          (c.place ? "<span>" + esc(c.place) + "</span>" : "") + "</span></span>" +
          '<span class="agenda-date">' + (ui.isToday(c.date) ? "今天" : ui.fmtShort(c.date)) + "</span></div>";
      }).join("") : ui.empty({ icon: "calendar", title: "近期没有日程", desc: "在任务与日程中新建会议或截止节点", size: "sm" })) + "</div></div></section>";
  }

  /* ------------------------------ 快捷入口 / 收藏 / 最近 ------------------------------ */
  function quickWidget(s) {
    var qs = s.quickActions;
    return '<section class="card" id="w-quick">' +
      '<div class="card-head"><h3>' + ui.icon("zap") + " 快捷入口</h3><div class=\"spacer\"></div>" +
      '<button type="button" class="btn xs ghost" data-customize>' + ui.icon("settings") + "自定义</button></div>" +
      '<div class="card-body"><div class="quick-grid">' + qs.map(function (q) {
        return '<button type="button" class="quick-item tone-' + esc(q.tone) + '" data-quick="' + esc(q.action) + '">' +
          '<span class="quick-ic">' + ui.icon(q.icon === "ticket" ? "check-square" : q.icon) + "</span>" +
          "<span>" + esc(q.label) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="fav-head"><span>' + ui.icon("pin") + " 固定收藏</span><span class=\"faint\">" + s.favorites.length + "</span></div>" +
      '<div class="fav-list">' + s.favorites.map(function (f) {
        return '<button type="button" class="fav-item" data-fav="' + f.id + '">' + ui.icon(f.icon) +
          '<span class="truncate">' + esc(f.title) + '</span><span class="tag">' + esc(f.kind) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="fav-head"><span>' + ui.icon("history") + " 最近访问</span><span class=\"faint\">" + s.recents.length + "</span></div>" +
      '<div class="fav-list">' + s.recents.slice(0, 4).map(function (r) {
        return '<button type="button" class="fav-item" data-recent="' + r.id + '">' + ui.icon(r.icon) +
          '<span class="truncate">' + esc(r.title) + '</span><span class="faint nowrap" style="font-size:10px">' + ui.timeAgo(r.time) + "</span></button>";
      }).join("") + "</div></div></section>";
  }

  /* ------------------------------ 最近动态 ------------------------------ */
  function activityWidget(s) {
    if (!s.activities.length) {
      return '<section class="card" id="w-activity">' +
        '<div class="card-head"><h3>' + ui.icon("activity") + " 最近动态</h3></div>" +
        '<div class="card-body">' + ui.empty({ icon: "activity", title: "还没有动态", desc: "新建企划、完成任务后，操作记录会出现在这里", size: "sm" }) + "</div></section>";
    }
    return '<section class="card" id="w-activity">' +
      '<div class="card-head"><h3>' + ui.icon("activity") + " 最近动态</h3><div class=\"spacer\"></div>" +
      '<button type="button" class="btn xs ghost" data-go="settings" data-settings-tab="audit">查看审计' + ui.icon("arrow-right") + "</button></div>" +
      '<div class="card-body feed">' + s.activities.map(function (a) {
        return '<div class="feed-item">' + ui.avatar(a.who, "sm") +
          '<div class="feed-main"><p><strong>' + esc(a.who) + "</strong> " + esc(a.action) + " <span class=\"feed-target\">" + esc(a.target) + "</span></p>" +
          '<span class="faint" style="font-size:10px">' + ui.timeAgo(a.time) + "</span></div></div>";
      }).join("") + "</div></section>";
  }

  /* ------------------------------ 自定义布局 ------------------------------ */
  function customize() {
    var s = store.state;
    var order = s.settings.dashboardWidgets.slice();
    var hidden = s.settings.hiddenWidgets.slice();
    var body = document.createElement("div");
    function paint() {
      body.innerHTML = '<p class="muted" style="font-size:11.5px;margin-bottom:10px">勾选显示模块，使用箭头调整首屏顺序。修改会即时生效并保存。</p>' +
        '<div class="widget-config">' + order.map(function (key, i) {
          var meta = WIDGET_META[key] || { name: key, desc: "" };
          return '<div class="wc-item' + (hidden.indexOf(key) >= 0 ? " off" : "") + '">' +
            '<label class="wc-check"><input type="checkbox" data-wc-toggle="' + key + '"' + (hidden.indexOf(key) >= 0 ? "" : " checked") + ">" +
            '<span class="wc-name">' + esc(meta.name) + '</span></label>' +
            '<span class="wc-desc">' + esc(meta.desc) + "</span>" +
            '<span class="wc-move"><button type="button" class="icon-btn" data-wc-up="' + i + '" aria-label="上移" ' + (i === 0 ? "disabled" : "") + ">" + ui.icon("arrow-up-right") + "</button>" +
            '<button type="button" class="icon-btn" data-wc-down="' + i + '" aria-label="下移" ' + (i === order.length - 1 ? "disabled" : "") + ">" + ui.icon("arrow-right") + "</button></span></div>";
        }).join("") + "</div>";
    }
    paint();
    var m = ui.modal({
      title: "自定义工作台",
      sub: "模块启停与排序，仅影响你的首屏",
      size: "wide",
      body: body,
      actions: [
        { label: "恢复默认", kind: "ghost", onClick: function () { order = ["kpi", "plans", "tasks", "calendar", "activity", "quick"]; hidden = []; paint(); return false; } },
        { label: "保存布局", kind: "primary", onClick: function () {
          s.settings.dashboardWidgets = order;
          s.settings.hiddenWidgets = hidden;
          store.addAudit("自定义工作台布局", order.filter(function (k) { return hidden.indexOf(k) < 0; }).join(" / "), "update");
          store.commit("layout-change");
          ui.toast("首屏布局已更新", "ok");
        } }
      ]
    });
    body.addEventListener("click", function (e) {
      var up = e.target.closest("[data-wc-up]"), down = e.target.closest("[data-wc-down]");
      if (up) {
        var i = +up.getAttribute("data-wc-up");
        if (i > 0) { var t = order[i - 1]; order[i - 1] = order[i]; order[i] = t; paint(); }
      } else if (down) {
        var j = +down.getAttribute("data-wc-down");
        if (j < order.length - 1) { var k = order[j + 1]; order[j + 1] = order[j]; order[j] = k; paint(); }
      }
    });
    body.addEventListener("change", function (e) {
      var t = e.target.closest("[data-wc-toggle]");
      if (!t) return;
      var key = t.getAttribute("data-wc-toggle");
      hidden = hidden.filter(function (x) { return x !== key; });
      if (!t.checked) hidden.push(key);
      paint();
    });
    void m;
  }

  /* ------------------------------ 渲染 ------------------------------ */
  /* ------------------------------ 每日任务 ------------------------------ */
  function dailyWidget(s) {
    var day = store.dayId(0);
    var stats = store.dailyStats(day);
    var log = store.dailyLog(day, false);
    var habits = (s.daily && s.daily.habits) || [];
    var items = (log.items || []).slice(0, 4);
    var doneIds = log.done || [];
    var streak = store.dailyStreak();
    var habitChips = habits.map(function (h) {
      var done = doneIds.indexOf(h.id) !== -1;
      return '<button type="button" class="dash-habit' + (done ? " done" : "") + '" data-daily-habit="' + esc(h.id) + '" title="' + (done ? "取消完成：" : "完成：") + esc(h.title) + '">' +
        ui.icon(done ? "check" : (h.icon || "sparkles")) + "<span>" + esc(h.title) + "</span></button>";
    }).join("");
    var list = items.length
      ? '<ul class="dash-day-list">' + items.map(function (it) {
        return '<li class="dash-day-item' + (it.done ? " done" : "") + '">' +
          '<button class="day-check" type="button" data-daily-item="' + esc(it.id) + '" aria-pressed="' + (it.done ? "true" : "false") + '" aria-label="' + (it.done ? "取消完成" : "标记完成") + '">' +
          (it.done ? ui.icon("check") : "") + "</button>" +
          '<span class="day-text">' + esc(it.text) + "</span></li>";
      }).join("") + "</ul>"
      : ui.empty({ icon: "check-square", title: "今天还没有清单", desc: "在下面写一件今天要做的小事，回车即可添加。", size: "sm" });
    return '<section class="card dash-daily" id="w-daily">' +
      '<div class="card-head"><h3>' + ui.icon("target") + ' 每日任务 <span class="badge ' + (stats.allDone ? "ok" : "") + '">' + stats.completed + "/" + stats.total + "</span></h3>" +
      '<div class="spacer"></div><button type="button" class="btn xs ghost" data-go="daily">全部 ' + ui.icon("arrow-right") + "</button></div>" +
      '<div class="card-body">' +
      '<div class="dash-daily-top">' + WS.chart.ring(stats.pct, { size: 46, stroke: 5, color: "var(--accent)" }) +
      '<div class="dash-daily-meta"><div class="dash-daily-day">' + (streak > 1 ? "连续 " + streak + " 天有完成记录" : "从今天开始积累节奏") + "</div>" +
      '<div class="dash-daily-sub">今日完成 ' + stats.completed + " / " + stats.total + " · 清单 " + stats.itemsDone + "/" + stats.itemTotal + "</div></div></div>" +
      (habitChips ? '<div class="dash-habits">' + habitChips + "</div>" : "") +
      list +
      '<form class="dash-day-add" id="dashDayAdd" autocomplete="off"><input class="input sm" name="text" maxlength="60" placeholder="加一条今日任务，回车确认…" aria-label="添加今日任务" /></form>' +
      "</div></section>";
  }

  function renderWidget(key, s) {
    switch (key) {
      case "kpi": return kpiHtml(s);
      case "plans": return plansWidget(s);
      case "daily": return dailyWidget(s);
      case "tasks": return tasksWidget(s);
      case "calendar": return calendarWidget(s);
      case "activity": return activityWidget(s);
      case "quick": return quickWidget(s);
      default: return "";
    }
  }

  /* ------------------------------ 空空间引导 ------------------------------ */
  function spaceEmptyHint(s) {
    var cur = store.currentSpace();
    return '<div class="callout info" style="margin-bottom:14px">' + ui.icon("sparkles") +
      "<div><strong>「" + esc(cur.name) + "」是独立空间，数据与其它空间互不影响</strong>" +
      '<div style="font-size:12px;margin-top:4px">先从新建一个企划开始；也可以从其它空间导入备份，或在右上角继续新建更多空间。</div>' +
      '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<button type="button" class="btn xs primary" data-new-plan>' + ui.icon("plus") + "新建企划</button>" +
      '<button type="button" class="btn xs ghost" data-go="settings" data-settings-tab="data">' + ui.icon("download") + "导入备份</button>" +
      "</div></div></div>";
  }

  function render(view) {
    var s = store.state;
    var today = store.todayTasks();
    var overdue = store.overdueTasks();
    var review = s.tasks.filter(function (t) { return t.status === "review"; }).length;
    var isEmptySpace = !s.plans.length && !s.tasks.length && !s.docs.length && !s.media.length && !s.activities.length;
    var visible = (s.settings.dashboardWidgets || []).filter(function (k) { return s.settings.hiddenWidgets.indexOf(k) < 0 && WIDGET_META[k]; });
    if (!visible.length) visible = ["plans", "tasks"];
    var leftKeys = visible.filter(function (k) { return k === "plans" || k === "tasks" || k === "activity"; });
    var rightKeys = visible.filter(function (k) { return k === "daily" || k === "calendar" || k === "quick"; });
    if (!rightKeys.length) rightKeys = ["calendar", "quick"];

    var sub = isEmptySpace
      ? "这里是 <b>" + esc(s.workspace.name) + "</b> 的独立空间，目前还没有内容。"
      : "今天有 <b>" + today.length + "</b> 个待办、" + s.calendar.filter(function (c) { return ui.isToday(c.date); }).length + " 场会议；" +
        (overdue.length ? "<b class=\"text-danger\">" + overdue.length + " 个任务已逾期</b>，建议优先处理。" : "所有任务都在计划内。");

    view.innerHTML = '<div class="page dashboard">' +
      '<header class="page-head">' +
      "<div>" +
      '<div class="eyebrow">WORKSTATION · ' + todayLabel() + "</div>" +
      "<h1>" + esc(ui.greeting()) + "，" + esc(s.user.name) +
      (isEmptySpace ? ' <span class="badge">新空间</span>' : ' <span class="badge ok dot">生产环境稳定</span>') + "</h1>" +
      '<div class="sub">' + sub + "</div></div>" +
      '<div class="head-actions">' +
      '<button type="button" class="btn sm ghost" data-customize>' + ui.icon("columns") + "自定义首屏</button>" +
      '<button type="button" class="btn sm primary" data-new-task>' + ui.icon("plus") + "新建任务</button></div></header>" +
      alertsHtml(s) +
      (isEmptySpace ? spaceEmptyHint(s) : "") +
      (visible.indexOf("kpi") >= 0 ? kpiHtml(s) + healthHtml(s) : "") +
      '<div class="dash-grid">' +
      '<div class="dash-col">' + leftKeys.map(function (k) { return renderWidget(k, s); }).join("") + "</div>" +
      '<div class="dash-col">' + rightKeys.map(function (k) { return renderWidget(k, s); }).join("") + "</div>" +
      "</div></div>";

    bind(view);
  }

  /* ------------------------------ 事件 ------------------------------ */
  function bind(view) {
    ui.delegate(view, "[data-go]", "click", function (e, el) {
      var target = document.activeElement;
      if (target && target.closest("[data-done]")) return;
      var id = el.getAttribute("data-go");
      if (id === "tasks" && el.hasAttribute("data-tasks-view")) store.state.ui.taskView = "calendar";
      if (id === "settings" && el.hasAttribute("data-settings-tab")) store.state.ui.settingsTab = el.getAttribute("data-settings-tab") || "general";
      WS.router.go(id);
    });
    ui.delegate(view, "[data-plan]", "click", function (e, el) {
      var id = el.getAttribute("data-plan");
      WS.actions.run("plan:open", id);
    });
    ui.delegate(view, "[data-done]", "click", function (e, el) {
      e.stopPropagation();
      var id = el.getAttribute("data-done");
      var task = store.findTask(id);
        if (!task) return;
      el.classList.add("done");
      ui.toast("已完成：" + (task.title.length > 22 ? task.title.slice(0, 22) + "…" : task.title), "ok");
      setTimeout(function () { store.toggleTask(id); }, 160);
    });
    ui.delegate(view, "[data-task]", "click", function (e, el) {
      if (e.target.closest("[data-done]")) return;
      var id = el.getAttribute("data-task");
      WS.actions.run("task:open", id);
    });
    ui.delegate(view, "[data-daily-item]", "click", function (e, el) {
      e.stopPropagation();
      var today = store.dayId(0);
      var id = el.getAttribute("data-daily-item");
      el.classList.toggle("done");
      store.toggleDailyItem(today, id);
    });
    ui.delegate(view, "[data-daily-habit]", "click", function (e, el) {
      e.stopPropagation();
      store.toggleHabit(store.dayId(0), el.getAttribute("data-daily-habit"));
    });
    var dashAdd = view.querySelector("#dashDayAdd");
    if (dashAdd) {
      dashAdd.addEventListener("submit", function (e) {
        e.preventDefault();
        var input = dashAdd.querySelector("input[name='text']");
        var text = input ? input.value : "";
        if (!String(text).trim()) { if (input) input.focus(); return; }
        if (input) input.value = "";
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        var it = store.addDailyItem(store.dayId(0), text);
        if (!it) ui.toast("已经有内容相同的今日任务了", "warn");
        else ui.toast("已加入今日清单", "ok");
      });
    }
    ui.delegate(view, ".alert-card", "click", function (e, el) {
      if (e.target.closest("[data-alert-ack]")) {
        e.stopPropagation();
        var id = e.target.closest("[data-alert-ack]").getAttribute("data-alert-ack");
        var a = store.state.alerts.filter(function (x) { return x.id === id; })[0];
        if (a) {
          a.ack = true;
          store.addAudit("确认预警", a.title, "update");
          store.commit("alert-ack");
          ui.toast("已确认预警，后续进展会同步到通知中心", "ok");
        }
        return;
      }
      if (e.target.closest("[data-alert-go]")) {
        e.stopPropagation();
        WS.router.go(e.target.closest("[data-alert-go]").getAttribute("data-alert-go"));
      }
    });
    ui.delegate(view, "[data-quick]", "click", function (e, el) {
      WS.actions.run(el.getAttribute("data-quick"));
    });
    ui.delegate(view, "[data-fav]", "click", function (e, el) {
      var id = el.getAttribute("data-fav");
      var f = store.state.favorites.filter(function (x) { return x.id === id; })[0];
      if (!f) return;
      if (f.link === "external") {
        ui.toast("即将打开外部链接：" + f.title, "info");
        try { window.open(f.url, "_blank", "noopener"); } catch (err) { ui.toast("浏览器阻止了新窗口，请手动访问", "warn"); }
      } else WS.router.go(f.link);
    });
    ui.delegate(view, "[data-recent]", "click", function (e, el) {
      var id = el.getAttribute("data-recent");
      var r = store.state.recents.filter(function (x) { return x.id === id; })[0];
      if (r) WS.router.go(r.link);
    });
    ui.delegate(view, "[data-customize]", "click", function () { customize(); });
    ui.delegate(view, "[data-new-task]", "click", function () {
      WS.actions.run("task:new:ticket");
    });
    ui.delegate(view, "[data-new-plan]", "click", function () {
      WS.actions.run("plan:new");
    });
  }

  WS.router.register("dashboard", {
    title: "工作台", icon: "grid", group: "概览",
    desc: "一眼看清状态，直接开始行动",
    render: render
  });
})();
