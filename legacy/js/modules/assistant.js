/* =====================================================================
 * AI 助手 · 通过可配置 API 用自然语言管理工作台
 * - 未配置 API 时使用内置指令解析（本地执行，不出网）
 * - 配置后调用 OpenAI 兼容的 /chat/completions 接口
 * - 模型返回 ```json 动作块时由本地执行（新建任务、推进企划、记录速记等）
 * ===================================================================== */
(function () {
  "use strict";
  var WS = window.WS;
  var store = WS.store;
  var ui = WS.ui;
  var router = WS.router;
  var esc = ui.esc;

  var busy = false;
  var draft = "";

  var PRIORITY_MAP = { "P0": "p0", "P1": "p1", "P2": "p2", "P3": "p3", p0: "p0", p1: "p1", p2: "p2", p3: "p3", urgent: "p0", high: "p1", normal: "p2", low: "p3" };
  var CATEGORY_MAP = { design: "design", code: "code", art: "art", dynamic: "dynamic", qa: "qa", archive: "archive", approval: "design", review: "qa", bug: "qa", ticket: "code", booking: "archive", "策划": "design", "程序": "code", "美术": "art", "动态": "dynamic", "测试": "qa", "调研": "archive" };
  var PROJECT_MAP = { game: "game", animation: "animation", infra: "infra", "游戏": "game", "动画": "animation", "基建": "infra" };

  /* ------------------------------ 可执行动作 ------------------------------ */
  function findPlanByKeyword(kw) {
    if (!kw) return null;
    return store.state.plans.filter(function (p) {
      return p.name.indexOf(kw) >= 0 || p.short.indexOf(kw) >= 0 || p.code.toLowerCase().indexOf(kw.toLowerCase()) >= 0;
    })[0] || null;
  }
  function findTaskByKeyword(kw) {
    if (!kw) return null;
    var open = store.state.tasks.filter(function (t) { return t.status !== "done"; });
    return open.filter(function (t) { return t.title.indexOf(kw) >= 0; })[0] ||
      open.filter(function (t) { return kw.indexOf(t.title.slice(0, 4)) >= 0; })[0] || null;
  }

  function parseDue(word) {
    var now = new Date();
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0);
    if (!word) return d.toISOString();
    if (word.indexOf("今天") >= 0) return d.toISOString();
    if (word.indexOf("明天") >= 0) { d.setDate(d.getDate() + 1); return d.toISOString(); }
    if (word.indexOf("后天") >= 0) { d.setDate(d.getDate() + 2); return d.toISOString(); }
    if (word.indexOf("本周") >= 0) { d.setDate(d.getDate() + (5 - d.getDay() + 7) % 7); return d.toISOString(); }
    if (word.indexOf("下周") >= 0) { d.setDate(d.getDate() + 7); return d.toISOString(); }
    var m = word.match(/(\d{1,2})\s*[月/]\s*(\d{1,2})/);
    if (m) return new Date(now.getFullYear(), parseInt(m[1], 10) - 1, parseInt(m[2], 10), 18, 0, 0).toISOString();
    return d.toISOString();
  }

  var ACTIONS = {
    "task.create": function (a) {
      var s = store.state;
      var due = a.due ? new Date(a.due).toISOString() : parseDue(a.dueWord || "");
      var plan = a.plan ? findPlanByKeyword(a.plan) : null;
      var task = {
        id: store.uid("t"),
        title: a.title || "未命名任务",
        project: PROJECT_MAP[a.project] || "game",
        category: CATEGORY_MAP[a.category] || "design",
        status: "todo",
        priority: PRIORITY_MAP[String(a.priority || "p2")] || "p2",
        due: due,
        planId: plan ? plan.id : null,
        assignee: s.user.name,
        createdAt: new Date().toISOString(),
        note: a.note || ""
      };
      s.tasks.unshift(task);
      store.addAudit("新建任务", task.title, "create");
      return { ok: true, label: "已新建任务：" + task.title, task: task };
    },
    "task.done": function (a) {
      var t = a.id ? store.findTask(a.id) : findTaskByKeyword(a.title || a.keyword || "");
      if (!t) return { ok: false, label: "没找到对应任务，可以说得更具体一些" };
      if (t.status === "done") return { ok: true, label: "「" + t.title + "」已经是完成状态" };
      store.toggleTask(t.id);
      return { ok: true, label: "已完成：" + t.title };
    },
    "task.reschedule": function (a) {
      var t = a.id ? store.findTask(a.id) : findTaskByKeyword(a.title || a.keyword || "");
      if (!t) return { ok: false, label: "没找到对应任务" };
      t.due = a.due ? new Date(a.due).toISOString() : parseDue(a.dueWord || "明天");
      t.status = t.status === "done" ? "todo" : t.status;
      store.addAudit("调整截止时间", t.title, "update");
      return { ok: true, label: "已把「" + t.title + "」改到 " + ui.fmtDue(t.due) };
    },
    "plan.progress": function (a) {
      var p = a.id ? store.findPlan(a.id) : findPlanByKeyword(a.plan || a.keyword || "");
      if (!p) return { ok: false, label: "没找到这个企划" };
      var v = Math.max(0, Math.min(100, parseInt(a.value, 10)));
      if (isNaN(v)) return { ok: false, label: "进度需要一个 0–100 的数字" };
      p.progress = v;
      p.trend = (p.trend || []).concat([v]).slice(-10);
      p.health = v >= 70 ? "ok" : v >= 40 ? "warn" : "danger";
      p.updatedAt = new Date().toISOString();
      store.addAudit("更新企划进度", p.name + " → " + v + "%", "update");
      return { ok: true, label: "「" + p.name + "」进度已更新为 " + v + "%" };
    },
    "plan.create": function (a) {
      var s = store.state;
      var plan = {
        id: store.uid("p"), code: a.code || "NEW-" + Math.floor(Math.random() * 90 + 10),
        name: a.title || a.name || "未命名企划", short: a.short || (a.title || "新企划").slice(0, 4),
        kind: a.kind || "新企划", status: "active", progress: a.progress || 0, health: "ok",
        owner: s.user.name, members: [s.user.name], stage: a.stage || "立项",
        desc: a.desc || "", next: a.next || "", due: a.due ? new Date(a.due).toISOString() : parseDue("下周"),
        start: new Date().toISOString(), updatedAt: new Date().toISOString(),
        color: "#ff9ec0", trend: [0, 0, 0, a.progress || 0], milestones: []
      };
      s.plans.unshift(plan);
      store.addAudit("创建企划", plan.name, "create");
      return { ok: true, label: "已创建企划：" + plan.name };
    },
    "note.add": function (a) {
      var s = store.state;
      s.notes.unshift({ id: store.uid("nt"), text: a.text || a.title || "", pinned: false, updatedAt: new Date().toISOString() });
      store.addAudit("新增速记", (a.text || "").slice(0, 24), "create");
      return { ok: true, label: "已记到速记本" };
    },
    "doc.create": function (a) {
      var s = store.state;
      var plan = a.plan ? findPlanByKeyword(a.plan) : null;
      s.docs.unshift({
        id: store.uid("d"), title: a.title || "未命名文档", category: a.category || "设定",
        tags: a.tags || ["AI 助手"], planId: plan ? plan.id : "",
        excerpt: a.excerpt || (a.content || "").slice(0, 80),
        content: a.content || "# " + (a.title || "未命名文档") + "\n\n" + (a.content || ""),
        author: s.user.name, updatedAt: new Date().toISOString(), pinned: false, words: (a.content || "").length
      });
      store.addAudit("新建文档", a.title || "未命名文档", "create");
      return { ok: true, label: "已创建文档：" + (a.title || "未命名文档") };
    }
  };

  function exec(action) {
    var fn = ACTIONS[action && action.type];
    if (!fn) return { ok: false, label: "无法识别的动作：" + (action && action.type) };
    try { return fn(action); } catch (e) { return { ok: false, label: "执行失败：" + e.message }; }
  }

  /* ------------------------------ 工作台上下文 ------------------------------ */
  function contextSnapshot() {
    var s = store.state;
    var open = s.tasks.filter(function (t) { return t.status !== "done"; });
    var overdue = open.filter(function (t) { return ui.isOverdue(t.due); });
    var today = open.filter(function (t) { return ui.isToday(t.due); });
    return {
      today: (function () { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); })(),
      plans: s.plans.map(function (p) {
        var ps = store.planStats(p.id);
        return { name: p.name, short: p.short, code: p.code, status: p.status, progress: p.progress, health: p.health, stage: p.stage, due: p.due, next: p.next,
          tasks: { total: ps.total, done: ps.done, doing: ps.doing, blocked: ps.blocked, overdue: ps.overdue } };
      }),
      tasks: {
        openCount: open.length, overdueCount: overdue.length, todayCount: today.length,
        doneThisWeek: store.weekDone(), doneLastWeek: store.weekDonePrev(), doneTotal: store.taskStats().done,
        overdue: overdue.slice(0, 8).map(function (t) { return { id: t.id, title: t.title, due: t.due, priority: t.priority }; }),
        today: today.slice(0, 8).map(function (t) { return { id: t.id, title: t.title, due: t.due, priority: t.priority }; }),
        upcoming: open.slice(0, 10).map(function (t) { return { id: t.id, title: t.title, due: t.due, priority: t.priority }; })
      },
      calendar: s.calendar.slice(0, 8).map(function (c) { return { title: c.title, date: c.date, kind: c.kind }; }),
      docs: s.docs.slice(0, 8).map(function (d) { return { title: d.title, category: d.category, updatedAt: d.updatedAt }; })
    };
  }

  function systemPrompt() {
    var cfg = store.state.settings.ai || {};
    var base = cfg.systemPrompt || "";
    return [
      "你是「像素工作台」里的私人工作助理，用简洁、具体、可执行的中文回答。",
      "你可以读取下面的工作台快照，并可以通过输出动作来修改数据。",
      "动作规则：需要修改数据时，在回答末尾追加一个 ```json 代码块，内容是一个动作数组，例如：",
      '```json',
      '[{"type":"task.create","title":"整理设定集目录","dueWord":"明天","priority":"high","plan":"雾海纪年"}]',
      "```",
      "可用动作：" +
        "task.create(title, dueWord|due, priority: p0|p1|p2|p3, project: game|animation|infra, category: design|code|art|dynamic|qa|archive, plan, note)；" +
        "task.done(title|id)；task.reschedule(title|id, dueWord|due)；" +
        "plan.progress(plan|keyword, value 0-100)；plan.create(title, kind, stage, next, dueWord)；" +
        "note.add(text)；doc.create(title, category, content)。",
      "不要编造不存在的数据；不确定时说清楚需要什么信息。动作只在用户明确要求修改时输出。",
      "工作台快照（JSON）：" + JSON.stringify(contextSnapshot()),
      base ? "附加偏好：" + base : ""
    ].join("\n");
  }

  /* ------------------------------ 本地指令解析（未接入 API 时） ------------------------------ */
  function localReply(text) {
    var t = text.trim();
    var actions = [];
    var reply = "";

    var mPlanProgress = t.match(/(?:把|将)?\s*(?:企划)?\s*(「[^」]+」|[\u4e00-\u9fa5A-Za-z0-9]+)?\s*(?:的)?\s*进度\s*(?:改成|设为|调到|变成|更新为|改到)?\s*(\d{1,3})\s*%?/);
    if (mPlanProgress) {
      actions.push({ type: "plan.progress", plan: (mPlanProgress[1] || "").replace(/[「」]/g, ""), value: parseInt(mPlanProgress[2], 10) });
    } else if (/^(完成|勾掉|标记完成|done)\s*(.+)$/i.test(t)) {
      var md = t.match(/^(?:完成|勾掉|标记完成|done)\s*(.+)$/i);
      actions.push({ type: "task.done", title: md[1].replace(/^任务[:：]?/, "").trim() });
    } else if (/(新建|添加|加个|加一个|创建)\s*(?:一个)?\s*(?:任务|待办)/.test(t)) {
      var mt = t.replace(/^.*?(?:新建|添加|加个|加一个|创建)\s*(?:一个)?\s*(?:任务|待办)[:：]?\s*/, "");
      var dueWord = /明天/.test(t) ? "明天" : /后天/.test(t) ? "后天" : /本周/.test(t) ? "本周" : "今天";
      var priority = /紧急|P0|p0/.test(t) ? "p0" : /高优先|重要|P1|p1/.test(t) ? "p1" : "p2";
      var planKw = (t.match(/企划[:：]?\s*([^\s，。]+)/) || [])[1] || "";
      var project = /动画|分镜|短片|渲染/.test(t) ? "animation" : /工作台|图床|网站|基建/.test(t) ? "infra" : "game";
      var category = /bug|缺陷|测试|校对/.test(t) ? "qa" : /图标|立绘|原画|贴图|美术/.test(t) ? "art" : /动画|合成|运镜|剪辑/.test(t) ? "dynamic" : /调研|归档|参考/.test(t) ? "archive" : /脚本|代码|接口|后端|逻辑/.test(t) ? "code" : "design";
      mt = mt.replace(/(今天|明天|后天|本周)\s*(18:00|下班前)?/, "").replace(/(紧急|高优先级|高优先|重要|P0|P1|P2)/g, "").replace(/\s{2,}/g, " ").replace(/企划[:：]?\s*[^\s，。]+/, "").trim();
      actions.push({ type: "task.create", title: mt || "新任务", dueWord: dueWord, priority: priority, project: project, category: category, plan: planKw });
    } else if (/(速记|记录一下|备忘|记一下)/.test(t)) {
      actions.push({ type: "note.add", text: t.replace(/^.*?(速记|记录一下|备忘|记一下)[:：]?\s*/, "") });
    } else if (/(新建|创建|添加)\s*(?:一篇)?\s*(?:文档|笔记)/.test(t)) {
      var dt = t.replace(/^.*?(?:新建|创建|添加)\s*(?:一篇)?\s*(?:文档|笔记)[:：]?\s*/, "");
      actions.push({ type: "doc.create", title: dt || "新文档" });
    } else if (/(新建|创建|添加)\s*(?:一个)?\s*企划/.test(t)) {
      var pt = t.replace(/^.*?(?:新建|创建|添加)\s*(?:一个)?\s*企划[:：]?\s*/, "");
      actions.push({ type: "plan.create", title: pt || "新企划" });
    }

    var s = contextSnapshot();
    if (actions.length) {
      var results = actions.map(exec);
      reply = results.map(function (r) { return r.label; }).join("；");
    } else if (/(逾期|overdue)/.test(t)) {
      reply = s.tasks.overdueCount ? "现在有 " + s.tasks.overdueCount + " 个逾期任务：" + s.tasks.overdue.map(function (x) { return "「" + x.title + "」"; }).join("、") + "。要我把它们统一挪到明天吗？" : "目前没有逾期任务，节奏很好。";
    } else if (/(今天|今日|待办|要做什么)/.test(t)) {
      reply = s.tasks.todayCount ? "今天有 " + s.tasks.todayCount + " 个截止任务：" + s.tasks.today.map(function (x) { return "「" + x.title + "」"; }).join("、") + "。" : "今天没有截止任务，可以从企划的「下一步」里挑一件事推进。";
    } else if (/(进度|企划现状|项目现状)/.test(t)) {
      reply = "当前企划进度：" + s.plans.map(function (p) { return p.short + " " + p.progress + "%"; }).join(" · ") + "。需要对哪个企划做调整？";
    } else {
      reply = "我还没接入大模型，现在能直接执行这几种指令：\n" +
        "· 新建任务 整理设定集目录 明天（可带「紧急」「企划 雾海纪年」）\n" +
        "· 完成 势力关系图\n" +
        "· 把雾海纪年进度改成 75%\n" +
        "· 速记 今天的关键决定\n\n" +
        "在「设置 · AI 接入」里填写 API 后，我就能理解更自由的说法并给出建议。";
    }
    return { text: reply, actions: actions };
  }

  /* ------------------------------ 远程模型调用 ------------------------------ */
  function aiConfig() {
    return store.state.settings.ai || {};
  }
  function isConfigured() {
    var c = aiConfig();
    return !!(c.enabled && c.apiKey && c.baseUrl && c.model);
  }

  function callModel(userText) {
    var c = aiConfig();
    var history = store.state.chat.filter(function (m) { return m.role === "user" || m.role === "assistant"; }).slice(-10);
    var messages = [{ role: "system", content: systemPrompt() }].concat(history.map(function (m) {
      return { role: m.role, content: m.text };
    }));
    var url = c.baseUrl.replace(/\/+$/, "") + "/chat/completions";
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + c.apiKey },
      body: JSON.stringify({
        model: c.model,
        temperature: Number(c.temperature) || 0.4,
        max_tokens: Number(c.maxTokens) || 1200,
        messages: messages
      })
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (body) { throw new Error("接口返回 " + r.status + "：" + body.slice(0, 200)); });
      return r.json();
    }).then(function (data) {
      var content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) throw new Error("接口未返回内容");
      return content;
    });
  }

  function extractActions(text) {
    var found = [];
    var re = /```json\s*([\s\S]*?)```/gi;
    var m;
    while ((m = re.exec(text))) {
      try {
        var parsed = JSON.parse(m[1]);
        if (Array.isArray(parsed)) found = found.concat(parsed);
        else if (parsed && typeof parsed === "object") found.push(parsed);
      } catch (e) { /* 忽略非 JSON 代码块 */ }
    }
    var clean = text.replace(/```json\s*[\s\S]*?```/gi, "").trim();
    return { text: clean || (found.length ? "已按你的要求执行：" : text.trim()), actions: found };
  }

  /* ------------------------------ 发送流程 ------------------------------ */
  function pushMessage(msg) {
    store.state.chat.push(msg);
    if (store.state.chat.length > 200) store.state.chat = store.state.chat.slice(-200);
  }

  function send(text) {
    text = (text || "").trim();
    if (!text || busy) return;
    var s = store.state;
    busy = true;
    draft = "";
    pushMessage({ id: store.uid("msg"), role: "user", text: text, actions: [], time: new Date().toISOString() });
    store.saveSoon();
    router.render(true);

    var finish = function (result, meta) {
      var actions = result.actions || [];
      var canWrite = !!(store.state.settings.ai || {}).allowWrite;
      var executed = actions.map(function (a) {
        if (!canWrite) return { ok: false, label: "未开启写权限（仅建议）：" + (a.type || "动作") };
        return exec(a);
      });
      var hint = actions.length && !canWrite ? "\n\n（当前设置里关闭了「允许直接修改数据」，以上动作只作建议，未写入工作台。）" : "";
      pushMessage({
        id: store.uid("msg"), role: "assistant", text: result.text + hint,
        actions: actions.map(function (a, i) {
          return { type: a.type, label: executed[i].label, ok: executed[i].ok };
        }),
        meta: meta || "",
        time: new Date().toISOString()
      });
      busy = false;
      store.addAudit("AI 助手对话", text.slice(0, 30), "ai");
      store.commit("ai-chat");
    };

    if (!isConfigured()) {
      setTimeout(function () {
        finish(localReply(text), "本地指令 · 未接入模型");
      }, 260);
      return;
    }

    callModel(text).then(function (content) {
      finish(extractActions(content), "model: " + aiConfig().model);
    }).catch(function (err) {
      var hint = "调用模型失败：" + err.message +
        "\n可能是 API Key / 模型名不正确，或浏览器被跨域策略拦截。可先检查「设置 · AI 接入」，也可以继续使用本地指令（如「新建任务 …」）。";
      pushMessage({ id: store.uid("msg"), role: "assistant", text: hint, actions: [], meta: "error", time: new Date().toISOString() });
      busy = false;
      store.commit("ai-error");
    });
  }

  /* ------------------------------ 渲染 ------------------------------ */
  function statusBadge() {
    var c = aiConfig();
    if (isConfigured()) return '<span class="badge ok dot">已接入 ' + esc(c.model) + "</span>";
    if (c.enabled && !c.apiKey) return '<span class="badge warn dot">待填写 API Key</span>';
    return '<span class="badge dot">本地指令模式</span>';
  }

  function messagesHtml() {
    var s = store.state;
    var meAvatar = s.user.avatar
      ? '<span class="ai-ava has-img" title="' + esc(s.user.name || "") + '"><img src="' + esc(s.user.avatar) + '" alt="" /></span>'
      : '<span class="ai-ava ' + esc(s.user.avatarTone || "a1") + '">' + esc(s.user.initials || "IA") + "</span>";
    return s.chat.map(function (m) {
      var mine = m.role === "user";
      return '<div class="ai-msg ' + (mine ? "user" : "assistant") + (m.meta === "error" ? " error" : "") + '">' +
        (mine ? meAvatar : '<span class="ai-ava">AI</span>') +
        '<div class="ai-bubble">' +
        '<div class="ai-text">' + esc(m.text).replace(/\n/g, "<br>") + "</div>" +
        (m.actions && m.actions.length ? '<div class="ai-acts">' + m.actions.map(function (a) {
          return '<span class="ai-act' + (a.ok === false ? " fail" : "") + '">' + ui.icon(a.ok === false ? "alert-circle" : "check") + esc(a.label) + "</span>";
        }).join("") + "</div>" : "") +
        '<div class="ai-meta"><span>' + esc(ui.timeAgo(m.time)) + "</span>" + (m.meta ? '<span class="faint">' + esc(m.meta) + "</span>" : "") + "</div>" +
        "</div></div>";
    }).join("") + (busy ? '<div class="ai-msg assistant"><span class="ai-ava">AI</span><div class="ai-bubble ai-typing"><i></i><i></i><i></i></div></div>' : "");
  }

  var PROMPTS = [
    "今天有什么要处理",
    "列出逾期任务",
    "新建任务 整理设定集目录 明天 紧急",
    "把雾海纪年进度改成 75%",
    "完成 势力关系图",
    "速记 今天的关键决定"
  ];

  function sideHtml() {
    var c = aiConfig();
    var s = contextSnapshot();
    return '<aside class="ai-side">' +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("sparkles") + " 助手状态</h3></div><div class=\"card-body\">" +
      '<div class="ai-status">' + statusBadge() + "</div>" +
      '<div class="kv-list" style="margin-top:10px">' +
      '<div class="kv"><span>接入方式</span><b>' + (isConfigured() ? "OpenAI 兼容接口" : "本地指令解析") + "</b></div>" +
      '<div class="kv"><span>模型</span><b class="tabular">' + esc(c.model || "—") + "</b></div>" +
      '<div class="kv"><span>可写权限</span><b>' + (c.allowWrite ? "允许直接改数据" : "仅建议不改数据") + "</b></div>" +
      "</div>" +
      '<button type="button" class="btn sm primary" data-ai-config style="margin-top:12px;width:100%">' + ui.icon("settings") + " AI 接入设置</button>" +
      "</div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("target") + " 现在的状态</h3></div><div class=\"card-body\">" +
      '<div class="kv-list">' +
      '<div class="kv"><span>进行中企划</span><b>' + s.plans.filter(function (p) { return p.status === "active"; }).length + " 个</b></div>" +
      '<div class="kv"><span>待办任务</span><b>' + store.state.tasks.filter(function (t) { return t.status !== "done"; }).length + " 个</b></div>" +
      '<div class="kv"><span>逾期</span><b class="' + (store.overdueTasks().length ? "text-danger" : "") + '">' + store.overdueTasks().length + " 个</b></div>" +
      '<div class="kv"><span>今日截止</span><b>' + store.todayTasks().length + " 个</b></div>" +
      "</div></div></section>" +
      '<section class="card"><div class="card-head"><h3>' + ui.icon("message") + " 快速指令</h3></div><div class=\"card-body\">" +
      '<div class="ai-prompts">' + PROMPTS.map(function (p) {
        return '<button type="button" class="ai-prompt" data-ai-prompt="' + esc(p) + '">' + esc(p) + "</button>";
      }).join("") + "</div>" +
      '<p class="faint" style="font-size:11px;margin-top:10px">未配置 API 时也可用：新建任务、完成、改进度、速记。</p>' +
      "</div></section></aside>";
  }

  function render(view) {
    var html = '<div class="page ai-page">' +
      '<div class="page-head">' +
      '<div><div class="eyebrow">' + ui.icon("sparkles") + " AI 助手</div>" +
      "<h1>用一句话管理工作</h1>" +
      '<p class="sub">' + statusBadge() + " 直接说「新建任务 …」「把企划进度改成 …」，助手会立即写回工作台。</p></div>" +
      '<div class="head-actions">' +
      '<button type="button" class="btn sm ghost" data-ai-config>' + ui.icon("settings") + "配置</button>" +
      '<button type="button" class="btn sm ghost" data-ai-clear>' + ui.icon("trash") + "清空对话</button>" +
      "</div></div>" +
      '<div class="ai-layout">' +
      '<section class="card ai-chat"><div class="card-head"><h3>' + ui.icon("message") + " 对话</h3><div class=\"spacer\"></div><span class=\"faint\">" +
      store.state.chat.length + ' 条消息</span></div><div class="card-body ai-body">' +
      '<div class="ai-msgs" id="aiMsgs">' + messagesHtml() + "</div>" +
      '<div class="ai-composer">' +
      '<textarea class="textarea ai-textarea" id="aiInput" rows="2" placeholder="例如：新建任务 整理设定集目录 明天 紧急；把雾海纪年进度改成 75%">' + esc(draft) + "</textarea>" +
      '<button type="button" class="btn primary ai-send" data-ai-send' + (busy ? " disabled" : "") + ">" + ui.icon("arrow-up-right") + (busy ? "思考中" : "发送") + "</button>" +
      '</div><p class="ai-tip faint">Enter 发送 · Shift + Enter 换行；数据只在本机保存，API 请求直接发往你配置的地址。</p>' +
      "</div></section>" + sideHtml() +
      "</div></div>";
    view.innerHTML = html;
    var box = document.getElementById("aiMsgs");
    if (box) box.scrollTop = box.scrollHeight;
    var input = document.getElementById("aiInput");
    if (input && !busy) setTimeout(function () { try { input.focus(); } catch (e) { /* ignore */ } }, 30);
  }

  /* ------------------------------ 事件绑定 ------------------------------ */
  function bind(view) {
    ui.delegate(view, "[data-ai-send]", "click", function () {
      var input = document.getElementById("aiInput");
      send(input ? input.value : "");
    });
    ui.delegate(view, "[data-ai-prompt]", "click", function (e, el) {
      send(el.getAttribute("data-ai-prompt"));
    });
    ui.delegate(view, "[data-ai-config]", "click", function () {
      store.state.ui.settingsTab = "ai";
      store.saveSoon();
      router.go("settings");
    });
    ui.delegate(view, "[data-ai-clear]", "click", function () {
      ui.confirm({ title: "清空对话记录？", message: "只会删除聊天记录，任务与企划数据不受影响。", okText: "清空", danger: true }).then(function (ok) {
        if (!ok) return;
        store.state.chat = [{ id: store.uid("msg"), role: "assistant", text: "对话已清空。接下来想先处理哪件事？", actions: [], time: new Date().toISOString() }];
        store.commit("ai-clear");
      });
    });
    var input = document.getElementById("aiInput");
    if (input) {
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          send(input.value);
        }
      });
      input.addEventListener("input", function () { draft = input.value; });
    }
    var box = document.getElementById("aiMsgs");
    if (box) box.scrollTop = box.scrollHeight;
  }

  WS.router.register("assistant", {
    title: "AI 助手", icon: "sparkles", group: "概览",
    desc: "通过可配置的 API，用自然语言管理工作台：建任务、改进度、记速记。",
    render: render, mount: bind
  });

  /* 让侧边导航出现「AI 助手」（register 不写 ROUTES，只补 routeMap） */
  if (WS.router.ROUTES && !WS.router.ROUTES.some(function (r) { return r.id === "assistant"; })) {
    WS.router.ROUTES.splice(1, 0, { id: "assistant", title: "AI 助手", icon: "sparkles", group: "概览", desc: "通过可配置的 API，用自然语言管理工作台" });
  }
  if (WS.router.routeMap && !WS.router.routeMap.assistant) {
    WS.router.routeMap.assistant = { id: "assistant", title: "AI 助手", icon: "sparkles", group: "概览", desc: "通过可配置的 API，用自然语言管理工作台" };
  }

  /* 供设置页测试与外部调用 */
  WS.ai = {
    isConfigured: isConfigured,
    exec: exec,
    send: send,
    contextSnapshot: contextSnapshot,
    systemPrompt: systemPrompt,
    testConnection: function () {
      var c = aiConfig();
      if (!c.apiKey) return Promise.reject(new Error("还没有填写 API Key"));
      var url = c.baseUrl.replace(/\/+$/, "") + "/chat/completions";
      return fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + c.apiKey },
        body: JSON.stringify({ model: c.model, max_tokens: 16, messages: [{ role: "user", content: "ping" }] })
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (b) { throw new Error("HTTP " + r.status + "：" + b.slice(0, 160)); });
        return r.json();
      }).then(function () { return true; });
    }
  };
})();
