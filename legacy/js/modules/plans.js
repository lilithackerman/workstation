/* ============================================================
 * 企划面板 · 多个企划案的进度、里程碑与健康度
 * ============================================================ */
(function () {
  "use strict";
  var WS = window.WS;
  var ui = WS.ui;
  var store = WS.store;

  var STATUS_LABEL = { active: "推进中", paused: "已挂起", done: "已完成" };
  var HEALTH_LABEL = { ok: "正常", warn: "关注", danger: "风险" };
  var KINDS = [
    { id: "game", label: "游戏开发", emoji: "🎮" },
    { id: "animation", label: "动画制作", emoji: "🎬" }
  ];
  var KIND_FILTERS = [{ id: "all", label: "全部类型" }].concat(KINDS.map(function (k) {
    return { id: k.id, label: k.emoji + " " + k.label };
  }));
  var FILTERS = [
    { id: "all", label: "全部状态" },
    { id: "active", label: "推进中" },
    { id: "paused", label: "已挂起" },
    { id: "risk", label: "需要关注" }
  ];
  var COLORS = ["#ff9ec0", "#c9b0ff", "#7fdcb6", "#ffcf7a", "#8fd0f5", "#ff8fb6"];

  function planKindOf(kind) { return store.planKindOf ? store.planKindOf(kind) : (kind === "animation" ? "animation" : "game"); }

  function kindMeta(id) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return KINDS[i];
    return KINDS[0];
  }
  function kindBadge(id, extra) {
    var k = kindMeta(id);
    return '<span class="kind-badge kind-' + k.id + (extra ? " " + extra : "") + '">' + k.emoji + " " + k.label + "</span>";
  }

  function esc(v) { return ui.esc(v); }
  /* 进度只来自任务：已完成叶子任务 / 叶子任务总数（store.planStats 派生） */
  function planPct(p) { var ps = store.planStats(p.id); return ps.total ? ps.pct : null; }
  function pctText(pct) { return pct == null ? "—" : pct + "%"; }
  function avg(list) {
    var vals = list.map(planPct).filter(function (v) { return v != null; });
    return vals.length ? Math.round(vals.reduce(function (a, v) { return a + v; }, 0) / vals.length) : 0;
  }
  function mDone(p) { return p.milestones.filter(function (m) { return m.done; }).length; }

  function filtered() {
    var s = store.state;
    var f = s.ui.planFilter || "all";
    var kind = s.ui.planKind || "all";
    return s.plans.filter(function (p) {
      if (kind !== "all" && p.kind !== kind) return false;
      if (f === "active") return p.status === "active";
      if (f === "paused") return p.status === "paused";
      if (f === "risk") return p.health !== "ok";
      return true;
    });
  }

  /* ------------------------------ 卡片视图 ------------------------------ */
  function cardHtml(p) {
    var done = mDone(p);
    var ps = store.planStats(p.id);
    return '<article class="plan-card card hover" data-plan="' + p.id + '" tabindex="0" role="button" aria-label="打开企划 ' + esc(p.short) + '">' +
      '<span class="plan-card-rail" style="background:' + p.color + '"></span>' +
      '<div class="plan-card-head"><span class="tag mono">' + esc(p.code) + "</span>" + ui.healthBadge(p.health) +
      (p.status === "paused" ? '<span class="badge">已挂起</span>' : "") +
      '<span class="spacer"></span><button type="button" class="icon-btn" data-plan-menu="' + p.id + '" aria-label="更多操作">' + ui.icon("more") + "</button></div>" +
      '<div class="plan-card-body">' +
      '<div class="plan-card-title"><h3>' + esc(p.short) + "</h3>" + kindBadge(p.kind) + "</div>" +
      '<p class="clamp-2 plan-desc">' + esc(p.desc) + "</p>" +
      '<div class="plan-progress-row"><div class="progress thick"><i style="width:' + (planPct(p) || 0) + '%;background:linear-gradient(90deg,' + p.color + ',#9aa6ff)"></i></div><b class="tabular">' + pctText(planPct(p)) + '</b></div>' +
      '<div class="plan-stats"><span>' + ui.icon("check-square") + " 任务 " + ps.done + "/" + ps.total + "</span>" +
      "<span>" + ui.icon("flag") + " 里程碑 " + done + "/" + p.milestones.length + "</span>" +
      "<span>" + ui.icon("clock") + " " + esc(ui.fmtShort(p.due)) + " 截止</span></div>" +
      '<div class="plan-milestones">' + p.milestones.map(function (m) {
        return '<span class="ms' + (m.done ? " done" : "") + '"><i>' + (m.done ? ui.icon("check") : "") + "</i>" + esc(m.name) + "</span>";
      }).join("") + "</div>" +
      "</div>" +
      '<div class="plan-card-foot"><span class="plan-owner">' + ui.icon("user") + " 单人企划 · " + esc(p.stage || "进行中") + "</span>" +
      '<span class="spacer"></span><span class="plan-stage">' + ui.icon("target") + esc(p.stage) + "</span>" +
      '<span class="plan-spark">' + WS.chart.spark(p.trend, { w: 58, h: 22, color: p.color }) + "</span></div></article>";
  }

  function cardsHtml(list) {
    if (!list.length) return '<div class="plan-empty">' + ui.empty({ icon: "folder", title: "没有符合条件的企划", desc: "调整筛选，或新建一个企划案开始推进", actionHtml: '<button type="button" class="btn sm primary" data-plan-new>' + ui.icon("plus") + "新建企划</button>" }) + "</div>";
    return '<div class="plan-grid">' + list.map(cardHtml).join("") + "</div>";
  }

  /* ------------------------------ 列表视图 ------------------------------ */
  function listHtml(list) {
    if (!list.length) return ui.empty({ icon: "folder", title: "没有符合条件的企划", desc: "调整筛选条件试试", size: "sm" });
    return '<div class="table-wrap"><table class="table plan-table"><thead><tr>' +
      "<th>企划</th><th>类型</th><th>状态</th><th style=\"min-width:160px\">进度</th><th>下一节点</th><th>截止</th><th>健康</th><th></th>" +
      "</tr></thead><tbody>" + list.map(function (p) {
        return '<tr data-plan="' + p.id + '" tabindex="0">' +
          '<td><div class="plan-cell"><span class="plan-dot" style="background:' + p.color + '"></span><div><strong>' + esc(p.short) + '</strong><div class="faint mono" style="font-size:10.5px">' + esc(p.code) + "</div></div></div></td>" +
          "<td>" + kindBadge(p.kind) + "</td>" +
          '<td><span class="badge ' + (p.status === "paused" ? "" : "accent") + '">' + esc(STATUS_LABEL[p.status] || p.status) + "</span></td>" +
          '<td><div class="plan-cell-progress"><div class="progress sm"><i style="width:' + (planPct(p) || 0) + "%;background:" + p.color + '"></i></div><span class="tabular">' + pctText(planPct(p)) + "</span></div></td>" +
          
          "<td>" + esc(p.next) + "</td>" +
          '<td class="tabular">' + esc(ui.fmtShort(p.due)) + "</td>" +
          "<td>" + ui.healthBadge(p.health) + "</td>" +
          '<td><button type="button" class="icon-btn" data-plan-menu="' + p.id + '" aria-label="更多操作">' + ui.icon("more") + "</button></td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* ------------------------------ 详情抽屉 ------------------------------ */
  function openPlan(id) {
    var p = store.findPlan(id);
    if (!p) return;
    var tasks = store.planTasks(id);
    var ps = store.planStats(id);
    var openTasks = tasks.filter(function (t) { return t.status !== "done"; });
    var mHtml = p.milestones.length ? p.milestones.map(function (m) {
      return '<div class="ms-item' + (m.done ? " done" : "") + '" data-ms-row="' + m.id + '">' +
        '<button type="button" class="ms-check" data-ms-toggle="' + m.id + '" aria-pressed="' + (m.done ? "true" : "false") + '" aria-label="切换完成状态">' + (m.done ? ui.icon("check") : "") + "</button>" +
        '<span class="ms-main"><span class="ms-name">' + esc(m.name) + "</span><span class=\"ms-date\">" + esc(m.date || "未定日期") + "</span></span>" +
        '<span class="tag">' + (m.done ? "已完成" : "待完成") + "</span>" +
        '<span class="ms-actions">' +
        '<button type="button" class="icon-btn" data-ms-edit="' + m.id + '" aria-label="编辑里程碑">' + ui.icon("edit") + "</button>" +
        '<button type="button" class="icon-btn" data-ms-del="' + m.id + '" aria-label="删除里程碑">' + ui.icon("trash") + "</button>" +
        "</span></div>";
    }).join("") : ui.empty({ icon: "flag", title: "还没有里程碑", desc: "拆解阶段目标后更容易追踪进度", size: "sm" });

    var tHtml = tasks.length ? tasks.map(function (t) {
      return '<div class="drawer-task" data-task="' + t.id + '">' +
        '<button type="button" class="task-check" data-done="' + t.id + '" aria-label="标记完成">' + '<span class="cb">' + (t.status === "done" ? ui.icon("check") : "") + "</span></button>" +
        '<span class="drawer-task-main"><span class="' + (t.status === "done" ? "done-text" : "") + '">' + esc(t.title) + "</span>" +
        '<span class="task-meta">' + (WS.tasks ? WS.tasks.catTag(t.category) : '<span class="tag">' + esc(t.category) + "</span>") + '<span class="faint">' + esc(ui.fmtDue(t.due)) + "</span></span></span>" +
        "</div>";
    }).join("") : ui.empty({ icon: "check-square", title: "暂无关联任务", desc: "在工作台或任务中心新建任务时选择此企划", size: "sm" });

    var labels = p.trend.map(function (_, i) { return "W" + (i + 1); });
    var chart = WS.chart.line({
      labels: labels,
      w: 560, h: 150, legend: true,
      series: [
        { name: "实际进度", color: p.color, values: p.trend, area: true },
        { name: "计划", color: "var(--accent-2)", values: p.trend.map(function (_, i) { return Math.min(100, Math.round((i + 1) * 100 / p.trend.length)); }), dashed: true }
      ]
    });

    var body = '<div class="plan-detail">' +
      '<div class="plan-detail-top"><div><div class="row" style="gap:6px;flex-wrap:wrap"><span class="tag mono">' + esc(p.code) + "</span>" + ui.healthBadge(p.health) +
      '<span class="badge ' + (p.status === "paused" ? "" : "accent") + '">' + esc(STATUS_LABEL[p.status] || p.status) + "</span>" +
      kindBadge(p.kind) + "</div>" +
      '<h2 style="margin:8px 0 4px">' + esc(p.name) + "</h2>" +
      '<p class="muted" style="font-size:12px">单人企划 · 阶段 ' + esc(p.stage || "进行中") + " · 截止 " + esc(ui.fmtDate(p.due)) + "</p></div>" +
      '<div class="plan-detail-progress">' + WS.chart.ring(planPct(p) || 0, { size: 92, stroke: 9, color: p.color, label: "任务进度" }) + "</div></div>" +
      '<div class="detail-grid">' +
      '<div class="detail-stat"><span>当前阶段</span><b>' + esc(p.stage) + '</b></div>' +
      '<div class="detail-stat"><span>任务完成</span><b class="tabular">' + ps.done + " / " + ps.total + "</b></div>" +
      '<div class="detail-stat"><span>里程碑</span><b class="tabular">' + mDone(p) + " / " + p.milestones.length + "</b></div>" +
      '<div class="detail-stat"><span>待办任务</span><b class="tabular">' + openTasks.length + "</b></div></div>" +
      '<p class="plan-desc-full">' + esc(p.desc) + "</p>" +
      '<div class="callout info">' + ui.icon("arrow-right") + "<div><strong>下一步</strong><div>" + esc(p.next) + "</div></div></div>" +
      '<section class="detail-section"><div class="detail-section-head"><h3>' + ui.icon("trending") + " 进度趋势与计划对比</h3><span class=\"faint\">最近 10 周</span></div>" + chart + "</section>" +
      '<section class="detail-section"><div class="detail-section-head"><h3>' + ui.icon("flag") + ' 里程碑</h3><span class="ms-head-actions"><span class="faint">' + mDone(p) + " / " + p.milestones.length + '</span><button type="button" class="btn xs ghost" data-ms-add="' + p.id + '">' + ui.icon("plus") + "新增里程碑</button></span></div>" + mHtml + "</section>" +
      '<section class="detail-section"><div class="detail-section-head"><h3>' + ui.icon("check-square") + " 关联任务</h3><span class=\"faint\">" + openTasks.length + ' 项待处理</span></div><div class="drawer-tasks">' + tHtml + "</div>" +
      '<p class="hint" style="margin:6px 2px 0">进度按「已完成叶子任务 / 叶子任务总数」自动计算，不能手填。</p></section>' +
      '<section class="detail-section" data-plan-docs="' + p.id + '"></section>' +
      "</div>";

    var d = ui.drawer({
      title: "企划详情", sub: p.code + " · " + p.short, body: body, wide: true,
      headActions: '<button type="button" class="btn xs ghost" data-plan-edit="' + p.id + '">' + ui.icon("edit") + "编辑</button>",
      footer: '<button type="button" class="btn ghost" data-plan-close>关闭</button>' +
        (p.status === "paused" ? '<button type="button" class="btn primary" data-plan-resume="' + p.id + '">恢复推进</button>' : '<button type="button" class="btn ghost" data-plan-pause="' + p.id + '">挂起企划</button>')
    });

    loadPlanDocs(p, d.el);

    d.el.addEventListener("click", function (e) {
      var t = e.target;
      var chk = t.closest("[data-done]");
      var close = t.closest("[data-plan-close]");
      var edit = t.closest("[data-plan-edit]");
      var pause = t.closest("[data-plan-pause]");
      var resume = t.closest("[data-plan-resume]");
      var msAdd = t.closest("[data-ms-add]");
      var msToggle = t.closest("[data-ms-toggle]");
      var msEdit = t.closest("[data-ms-edit]");
      var msDel = t.closest("[data-ms-del]");
      var docBtn = t.closest("[data-doc-read]");
      var docNew = t.closest("[data-doc-new]");
      var docEdit = t.closest("[data-doc-edit]");
      var docDel = t.closest("[data-doc-del]");
      if (docNew) { openPlanDocEditor(p, null); return; }
      if (docEdit) { openPlanDocEditor(p, docEdit.getAttribute("data-doc-edit")); return; }
      if (docDel) { deletePlanDoc(p, docDel.getAttribute("data-doc-del")); return; }
      if (docBtn) { openPlanDoc(p, docBtn.getAttribute("data-doc-read")); return; }
      if (close) { d.close(); return; }
      if (chk) {
        store.toggleTask(chk.getAttribute("data-done"));
        d.close();
        openPlan(id);
        return;
      }
      if (msAdd) { openMilestoneForm(p, null); return; }
      if (msToggle) {
        store.milestoneToggle(p.id, msToggle.getAttribute("data-ms-toggle"));
        d.close();
        openPlan(id);
        return;
      }
      if (msEdit) {
        var em = p.milestones.filter(function (x) { return x.id === msEdit.getAttribute("data-ms-edit"); })[0];
        if (em) openMilestoneForm(p, em);
        return;
      }
      if (msDel) {
        var dm = p.milestones.filter(function (x) { return x.id === msDel.getAttribute("data-ms-del"); })[0];
        if (!dm) return;
        ui.confirm({ title: "删除里程碑", message: "将删除「" + dm.name + "」，操作会记录到审计日志。", okText: "删除", danger: true }).then(function (ok) {
          if (!ok) return;
          store.milestoneDelete(p.id, dm.id);
          ui.toast("已删除里程碑", "info");
          d.close();
          openPlan(id);
        });
        return;
      }
      if (edit) { d.close(); editPlan(p); return; }
      if (pause) {
        p.status = "paused";
        store.addAudit("挂起企划", p.short, "update");
        store.commit("plan-pause");
        ui.toast("已挂起：" + p.short, "info");
        d.close();
        return;
      }
      if (resume) {
        p.status = "active";
        store.addAudit("恢复企划", p.short, "update");
        store.commit("plan-resume");
        ui.toast("已恢复推进：" + p.short, "ok");
        d.close();
      }
    });
  }

  /* ------------------------------ 企划文档（服务端读写） ------------------------------ */
  function docsHead() {
    return '<div class="detail-section-head"><h3>' + ui.icon("file-text") + ' 企划文档</h3>' +
      '<span class="ms-head-actions">' +
        '<span class="faint mono" style="font-size:10.5px">content/plans/&lt;企划ID&gt;/</span>' +
        '<button type="button" class="btn xs primary" data-doc-new>' + ui.icon("plus") + "新建文档</button>" +
      "</span></div>";
  }

  function loadPlanDocs(p, drawerEl) {
    var box = drawerEl.querySelector("[data-plan-docs]");
    if (!box) return;
    if (!WS.api || WS.api.mode !== "server") {
      box.innerHTML = docsHead() + ui.empty({
        icon: "file-text", size: "sm", title: "本地模式没有文档库",
        desc: "启动 node server/index.js 后，把 Markdown 放进 content/plans/" + p.id + " 即可在这里阅读"
      });
      return;
    }
    box.innerHTML = docsHead() + '<p class="faint" style="font-size:12px;margin:4px 0 0">正在读取文档…</p>';
    WS.api.planDocs(p.id).then(function (res) {
      var list = (res && res.documents) || [];
      if (!list.length) {
        box.innerHTML = docsHead() + ui.empty({
          icon: "file-text", size: "sm", title: "还没有企划文档",
          desc: "点右上角「新建文档」直接写 .md，或把文件放进 content/plans/" + p.id + " 后重新打开"
        });
        return;
      }
      box.innerHTML = docsHead() + '<div class="plan-docs">' + list.map(function (d) {
        return '<div class="plan-doc">' +
          '<button type="button" class="pd-open" data-doc-read="' + esc(d.id) + '">' +
            '<span class="pd-ic">' + ui.icon("file-text") + "</span>" +
            '<span class="pd-main"><strong>' + esc(d.title) + "</strong>" +
            '<span class="faint">' + esc(d.filename || d.id) + (d.updated ? " · " + esc(d.updated) : "") + "</span></span>" +
            '<span class="pd-go">' + ui.icon("arrow-right") + "</span>" +
          "</button>" +
          '<span class="pd-actions">' +
            '<button type="button" class="icon-btn" title="编辑文档" data-doc-edit="' + esc(d.id) + '">' + ui.icon("edit") + "</button>" +
            '<button type="button" class="icon-btn" title="删除文档" data-doc-del="' + esc(d.id) + '">' + ui.icon("trash") + "</button>" +
          "</span>" +
        "</div>";
      }).join("") + "</div>";
    }).catch(function () {
      box.innerHTML = docsHead() + ui.empty({
        icon: "alert-circle", size: "sm", error: true, title: "文档读取失败",
        desc: "请确认本地服务端（node server/index.js）正在运行"
      });
    });
  }

  function openPlanDoc(p, docId) {
    if (!WS.api || WS.api.mode !== "server") return;
    WS.api.planDoc(p.id, docId).then(function (doc) {
      ui.modal({
        title: (doc && doc.title) || "企划文档",
        sub: p.short + (doc && doc.updated ? " · " + doc.updated : ""),
        size: "wide",
        body: '<div class="guest-read plan-doc-read">' + ((doc && doc.html) || "<p class='faint'>文档为空</p>") + "</div>",
        actions: [{ label: "关闭", kind: "ghost" }]
      });
    }).catch(function () {
      ui.toast("文档读取失败，请确认服务端正在运行", "error");
    });
  }

  function openPlanDocEditor(p, docId) {
    if (!WS.api || WS.api.mode !== "server") return;
    if (!docId) {
      buildPlanDocEditor(p, null, null);
      return;
    }
    WS.api.planDoc(p.id, docId).then(function (doc) {
      buildPlanDocEditor(p, docId, doc || {});
    }).catch(function (err) {
      ui.toast("文档读取失败：" + ((err && err.message) || "未知错误"), "error");
    });
  }

  function buildPlanDocEditor(p, docId, doc) {
    var isEdit = !!docId;
    var src = doc || {};
    var body = [
      '<form id="pdocForm" class="form-grid" autocomplete="off">',
      '  <label class="field span-2"><span class="label">文档标题 *</span><input class="input" id="pdTitle" maxlength="120" value="' + esc(src.title || "") + '" placeholder="例如：企划案 · 总览"></label>',
      '  <label class="field"><span class="label">排序</span><input class="input" id="pdOrder" type="number" min="0" step="1" value="' + esc(String(src.order || 0)) + '"></label>',
      '  <label class="field"><span class="label">文件名</span><input class="input" id="pdFile" ' + (isEdit ? "disabled" : "") + ' value="' + esc(isEdit ? (docId || "") : "") + '" placeholder="留空按标题生成"></label>',
      '  <label class="field span-2"><span class="label">正文（Markdown）</span><textarea class="textarea" id="pdBody" rows="16" placeholder="# 企划案 · 总览&#10;&#10;正文用 Markdown 写">' + esc(src.body || "") + "</textarea></label>",
      "</form>",
      '<p class="hint">保存后写入 <span class="mono">content/plans/' + esc(p.id) + '/</span>，front-matter 由服务端生成。</p>'
    ].join("\n");
    var m = ui.modal({
      title: isEdit ? "编辑企划文档" : "新建企划文档",
      sub: p.short + " · " + (isEdit ? "修改后直接写回 .md" : "会直接生成 .md 文件"),
      size: "wide", body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        { label: isEdit ? "保存修改" : "创建文档", kind: "primary", close: false, onClick: function (close) {
          var val = function (sel, raw) {
            var el = m.body.querySelector(sel);
            return el ? (raw ? el.value : el.value.trim()) : "";
          };
          var title = val("#pdTitle");
          if (!title) { ui.toast("标题不能为空", "warn"); return; }
          var payload = { title: title, order: val("#pdOrder"), body: val("#pdBody", true) };
          if (!isEdit) payload.filename = val("#pdFile");
          var req = isEdit ? WS.api.planDocUpdate(p.id, docId, payload) : WS.api.planDocCreate(p.id, payload);
          req.then(function () {
            ui.toast(isEdit ? "文档已更新" : "文档已创建", "ok");
            close();
            WS.router.render(true);
          }).catch(function (err) {
            ui.toast((err && err.message) || "保存失败", "error");
          });
        } }
      ]
    });
    var first = m.body.querySelector("#pdTitle");
    if (first) { try { first.focus(); } catch (e) {} }
  }

  function deletePlanDoc(p, docId) {
    ui.confirm({
      title: "删除这份企划文档？",
      message: "会删除服务端 content/plans/" + p.id + "/ 下的 .md 文件，无法撤销。",
      okText: "删除", danger: true
    }).then(function (ok) {
      if (!ok) return;
      WS.api.planDocDelete(p.id, docId).then(function () {
        ui.toast("文档已删除", "ok");
        WS.router.render(true);
      }).catch(function (err) {
        ui.toast((err && err.message) || "删除失败", "error");
      });
    });
  }

  /* ------------------------------ 里程碑表单 ------------------------------ */
  function openMilestoneForm(p, ms) {
    var isEdit = !!ms;
    var body = '<form class="form-grid" id="msForm" novalidate>' +
      '<label class="field span-2"><span class="label">里程碑名称</span><input class="input" name="name" required maxlength="40" value="' + esc(isEdit ? ms.name : "") + '" placeholder="例如：完成第三章势力关系梳理"></label>' +
      '<label class="field"><span class="label">计划日期</span><input class="input" name="date" type="date" value="' + esc(isEdit ? (ms.date || "") : "") + '"></label>' +
      '<label class="field"><span class="label">状态</span><select class="select" name="done">' +
      '<option value="0"' + (isEdit && ms.done ? "" : " selected") + ">待完成</option>" +
      '<option value="1"' + (isEdit && ms.done ? " selected" : "") + ">已完成</option></select></label>" +
      '<p class="field span-2 hint">里程碑是可编辑的阶段目标，完成后会在详情与卡片中打勾。</p>' +
      "</form>";
    var m = ui.modal({
      title: isEdit ? "编辑里程碑" : "新增里程碑",
      sub: p.short + " · " + (isEdit ? "修改阶段目标" : "拆解一个新的阶段目标"),
      size: "narrow", body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        { label: isEdit ? "保存修改" : "添加里程碑", kind: "primary", onClick: function (close) {
          var form = m.body.querySelector("#msForm");
          if (!form) return false;
          if (!form.reportValidity()) return false;
          var fd = new FormData(form);
          var data = {
            name: (fd.get("name") || "").toString().trim(),
            date: (fd.get("date") || "").toString().trim(),
            done: (fd.get("done") || "0").toString() === "1"
          };
          if (!data.name) { ui.toast("请填写里程碑名称", "warn"); return false; }
          if (isEdit) store.milestoneUpdate(p.id, ms.id, data);
          else store.milestoneAdd(p.id, data);
          close();
          ui.toast(isEdit ? "里程碑已更新" : "已新增里程碑", "ok");
        } }
      ]
    });
    setTimeout(function () {
      var input = m.body.querySelector('input[name="name"]');
      if (input) input.focus();
    }, 40);
  }

  /* ------------------------------ 新建 / 编辑 ------------------------------ */
  function formHtml(p) {
    var s = store.state;
    p = p || {};
    return '<form class="form-grid" id="planForm" novalidate>' +
      '<label class="field span-2"><span class="label">企划名称</span><input class="input" name="name" required value="' + esc(p.name || "") + '" placeholder="例如：雾海纪年 · 第二季设定集"></label>' +
      '<label class="field"><span class="label">简称（列表展示）</span><input class="input" name="short" required value="' + esc(p.short || "") + '" placeholder="4–8 个字"></label>' +
      '<label class="field"><span class="label">企划编号</span><input class="input" name="code" value="' + esc(p.code || "WORLD-" + String(store.state.plans.length + 1).padStart(2, "0")) + '"></label>' +
      '<label class="field"><span class="label">类型</span><select class="select" name="kind">' + KINDS.map(function (k) {
        return '<option value="' + k.id + '"' + (planKindOf(p.kind) === k.id ? " selected" : "") + ">" + k.emoji + " " + k.label + "</option>";
      }).join("") + "</select></label>" +
      '<label class="field"><span class="label">当前阶段</span><input class="input" name="stage" value="' + esc(p.stage || "立项筹备") + '"></label>' +
      
'<label class="field"><span class="label">截止日期</span><input class="input" name="due" type="date" value="' + esc(ui.dateInput(p.due || new Date(Date.now() + 60 * 864e5).toISOString())) + '"></label>' +
      '<label class="field"><span class="label">健康度</span><select class="select" name="health">' + ["ok", "warn", "danger"].map(function (h) {
        return '<option value="' + h + '"' + ((p.health || "ok") === h ? " selected" : "") + ">" + HEALTH_LABEL[h] + "</option>";
      }).join("") + "</select></label>" +
      '<p class="field span-2 hint">企划进度不再手填：由关联任务实时计算（已完成叶子任务 / 叶子任务总数）。</p>' +
      '<label class="field span-2"><span class="label">下一步</span><input class="input" name="next" value="' + esc(p.next || "") + '" placeholder="例如：完成第三章势力关系梳理"></label>' +
      '<label class="field span-2"><span class="label">企划描述</span><textarea class="textarea" name="desc" rows="3" placeholder="用一两句话说明企划目标与范围">' + esc(p.desc || "") + "</textarea></label>" +
      "</form>";
  }

  function collect(form, p) {
    var fd = new FormData(form);
    p.name = (fd.get("name") || "").toString().trim();
    p.short = (fd.get("short") || "").toString().trim() || p.name.slice(0, 6);
    p.code = (fd.get("code") || "").toString().trim() || "PLAN-NEW";
    p.kind = planKindOf((fd.get("kind") || "game").toString());
    p.stage = (fd.get("stage") || "").toString().trim() || "立项筹备";
    p.owner = store.state.user.name;
    var dueRaw = (fd.get("due") || "").toString().trim();
    var dueDate = dueRaw ? new Date(dueRaw + "T18:00:00") : null;
    p.due = dueDate && !isNaN(dueDate.getTime()) ? dueDate.toISOString() : (p.due || new Date(Date.now() + 60 * 864e5).toISOString());
    p.health = (fd.get("health") || "ok").toString();
    p.next = (fd.get("next") || "").toString().trim();
    p.desc = (fd.get("desc") || "").toString().trim();
    return p;
  }

  function newPlan() {
    var body = formHtml();
    var m = ui.modal({
      title: "新建企划", sub: "企划会出现在工作台首屏的进度面板中", size: "wide", body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        { label: "创建企划", kind: "primary", onClick: function (close) {
          var form = m.body.querySelector("#planForm");
          if (!form) return false;
          if (!form.reportValidity()) return false;
          var s = store.state;
          var p = {
            id: store.uid("p"), name: "", short: "", code: "", kind: "", status: "active", progress: 0,
            health: "ok", owner: s.user.name, members: [s.user.name], stage: "", desc: "", next: "",
            due: new Date().toISOString(), start: new Date().toISOString(), updatedAt: new Date().toISOString(),
            color: COLORS[s.plans.length % COLORS.length], trend: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            milestones: []
          };
          collect(form, p);
          p.updatedAt = new Date().toISOString();
          s.plans.unshift(p);
          store.addAudit("新建企划", p.short, "create");
          store.commit("plan-create");
          close();
          ui.toast("企划已创建：" + p.short, "ok");
          /* 服务端模式：自动建 content/plans/<企划ID>/ 与「企划案-总览.md」模板 */
          if (WS.api && WS.api.mode === "server" && WS.api.planScaffold) {
            WS.api.planScaffold(p.id).then(function (r) {
              var made = (r && r.created) || [];
              if (made.length) ui.toast("已生成企划文档模板：" + made.join("、"), "info");
            }).catch(function () {});
          }
        } }
      ]
    });
  }

  function editPlan(p) {
    var body = formHtml(p);
    var m = ui.modal({
      title: "编辑企划", sub: p.code, size: "wide", body: body,
      actions: [
        { label: "取消", kind: "ghost" },
        { label: "保存修改", kind: "primary", onClick: function (close) {
          var form = m.body.querySelector("#planForm");
          if (!form) return false;
          if (!form.reportValidity()) return false;
          collect(form, p);
          p.updatedAt = new Date().toISOString();
          store.addAudit("编辑企划", p.short, "update");
          store.commit("plan-edit");
          ui.toast("企划已更新", "ok");
          close();
        } }
      ]
    });
  }

  function planMenu(anchor, id) {
    var p = store.findPlan(id);
    if (!p) return;
    ui.menu(anchor, [
      { text: "打开详情", icon: "eye", onClick: function () { openPlan(id); } },
      { text: "编辑企划", icon: "edit", onClick: function () { editPlan(p); } },
      { sep: true },
      { text: p.status === "paused" ? "恢复推进" : "挂起企划", icon: "archive", onClick: function () {
        p.status = p.status === "paused" ? "active" : "paused";
        store.addAudit(p.status === "paused" ? "挂起企划" : "恢复企划", p.short, "update");
        store.commit("plan-status");
      } },
      { text: "删除企划", icon: "trash", danger: true, onClick: function () {
        var inServer = !!(WS.api && WS.api.mode === "server");
        var body = '<p style="margin:0 0 10px">将删除「' + esc(p.short) + '」及其关联任务（任务会保留，只解除关联），操作会记录到审计日志。</p>' +
          (inServer
            ? '<label class="checkbox"><input type="checkbox" id="purgeDocs" checked> <span>同时删除文档目录 content/plans/' + esc(p.id) + '/（不可恢复）</span></label>'
            : '');
        ui.modal({
          title: "删除企划",
          narrow: true,
          body: body,
          actions: [
            { label: "取消", kind: "ghost" },
            { label: "删除", kind: "danger", onClick: function () {
              var cb = document.getElementById("purgeDocs");
              var purge = !!(cb && cb.checked);
              var s = store.state;
              s.plans = s.plans.filter(function (x) { return x.id !== id; });
              s.tasks.forEach(function (t) { if (t.planId === id) t.planId = null; });
              store.addAudit("删除企划", p.short, "delete");
              store.commit("plan-delete");
              ui.toast("已删除企划", "info");
              if (purge && inServer) {
                WS.api.planDocsPurge(id).then(function (r) {
                  ui.toast("已删除文档目录（" + ((r && r.removed) || 0) + " 个文件）", "ok");
                }).catch(function (err) {
                  ui.toast("企划已删除，但文档目录清理失败：" + (err && err.message ? err.message : err), "warn");
                });
              }
            } }
          ]
        });
      } }
    ]);
  }

  /* ------------------------------ 渲染 ------------------------------ */
  function render(view) {
    var s = store.state;
    var list = filtered();
    var risk = s.plans.filter(function (p) { return p.health !== "ok"; }).length;
    var paused = s.plans.filter(function (p) { return p.status === "paused"; }).length;
    var gameCount = s.plans.filter(function (p) { return p.kind === "game"; }).length;
    var animCount = s.plans.filter(function (p) { return p.kind === "animation"; }).length;
    function avgByKind(kind) {
      var arr = s.plans.filter(function (p) { return p.kind === kind; });
      return avg(arr);
    }

    view.innerHTML = '<div class="page plans-page">' +
      '<header class="page-head"><div><div class="eyebrow">EXECUTION · 企划面板</div>' +
      "<h1>企划面板</h1>" +
      '<div class="sub">共 <b>' + s.plans.length + "</b> 个企划，平均进度 <b>" + avg(s.plans) + "%</b>，" +
      (risk ? "<b class=\"text-warn\">" + risk + " 个需要关注</b>" : "全部处于健康状态") + "。</div></div>" +
      '<div class="head-actions"><div class="segmented" role="group" aria-label="视图切换">' +
      '<button type="button" class="' + (s.ui.planView === "cards" ? "active" : "") + '" data-plan-view="cards">' + ui.icon("grid") + "卡片</button>" +
      '<button type="button" class="' + (s.ui.planView === "list" ? "active" : "") + '" data-plan-view="list">' + ui.icon("list") + "列表</button></div>" +
      '<button type="button" class="btn primary" data-plan-new>' + ui.icon("plus") + "新建企划</button></div></header>" +
      '<div class="stat-strip plan-stats-5">' +
      '<div class="stat-cell"><span class="stat-k">企划总数</span><b class="stat-v tabular">' + s.plans.length + "</b><span class=\"stat-sub\">进行中 " + (s.plans.length - paused) + " 个</span></div>" +
      '<div class="stat-cell"><span class="stat-k">🎮 游戏开发</span><b class="stat-v tabular">' + gameCount + "</b><span class=\"stat-sub\">平均进度 " + avgByKind("game") + "%</span></div>" +
      '<div class="stat-cell"><span class="stat-k">🎬 动画制作</span><b class="stat-v tabular">' + animCount + "</b><span class=\"stat-sub\">平均进度 " + avgByKind("animation") + "%</span></div>" +
      '<div class="stat-cell"><span class="stat-k">平均进度</span><b class="stat-v tabular">' + avg(s.plans) + '%</b><div class="progress sm"><i style="width:' + avg(s.plans) + '%"></i></div></div>' +
      '<div class="stat-cell"><span class="stat-k">需要关注</span><b class="stat-v tabular ' + (risk ? "text-danger" : "") + '">' + risk + "</b><span class=\"stat-sub\">健康度 warn / danger</span></div>" +
      "</div>" +
      '<div class="filter-bar plan-filter-bar"><div class="chips" role="group" aria-label="按类型筛选">' + KIND_FILTERS.map(function (f) {
        return '<button type="button" class="chip kind-chip' + (s.ui.planKind === f.id ? " active" : "") + '" data-plan-kind="' + f.id + '">' + f.label + "</button>";
      }).join("") + '</div><span class="chips-sep" aria-hidden="true"></span><div class="chips" role="group" aria-label="按状态筛选">' + FILTERS.map(function (f) {
        return '<button type="button" class="chip' + (s.ui.planFilter === f.id ? " active" : "") + '" data-plan-filter="' + f.id + '">' + f.label + "</button>";
      }).join("") + '</div><span class="spacer"></span><span class="faint">显示 ' + list.length + " / " + s.plans.length + " 个企划</span></div>" +
      (s.ui.planView === "list" ? listHtml(list) : cardsHtml(list)) +
      "</div>";

    ui.delegate(view, "[data-plan-view]", "click", function (e, el) {
      store.state.ui.planView = el.getAttribute("data-plan-view");
      store.save();
      render(view);
    });
    ui.delegate(view, "[data-plan-filter]", "click", function (e, el) {
      store.state.ui.planFilter = el.getAttribute("data-plan-filter");
      store.save();
      render(view);
    });
    ui.delegate(view, "[data-plan-kind]", "click", function (e, el) {
      store.state.ui.planKind = el.getAttribute("data-plan-kind");
      store.save();
      render(view);
    });
    ui.delegate(view, "[data-plan-new]", "click", function () { newPlan(); });
    ui.delegate(view, "[data-plan-menu]", "click", function (e, el) {
      e.stopPropagation();
      planMenu(el, el.getAttribute("data-plan-menu"));
    });
    ui.delegate(view, "[data-plan]", "click", function (e, el) {
      if (e.target.closest("[data-plan-menu]")) return;
      openPlan(el.getAttribute("data-plan"));
    });
    ui.delegate(view, "[data-plan]", "keydown", function (e, el) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPlan(el.getAttribute("data-plan")); }
    });
  }

  WS.router.register("plans", {
    title: "企划面板", icon: "folder", group: "执行",
    desc: "多企划的进度、里程碑与健康度",
    render: render
  });

  WS.actions.register("plan:open", function (id) { if (id) openPlan(id); });
  WS.actions.register("plan:new", function () { newPlan(); });
})();
