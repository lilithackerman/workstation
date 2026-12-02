/* ============================================================
 * 像素工作台 · 状态与持久化层（无依赖）
 * 通过 window.WS.store 访问
 * ============================================================ */
(function () {
  "use strict";
  window.WS = window.WS || {};

  var KEY = "pixel-workstation.state.v1";
  var VERSION = 4;
  var now = new Date();

  function at(dayOffset, h, m) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (dayOffset || 0), h == null ? 10 : h, m || 0, 0, 0);
    return d.toISOString();
  }
  function dateOnly(dayOffset) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (dayOffset || 0), 12, 0, 0, 0);
    return d.toISOString().slice(0, 10);
  }

  /* ------------------------------ 种子数据 ------------------------------ */
  var SEED = {
    version: VERSION,
    createdAt: at(0, 9, 0),
    user: {
      id: "u-lin",
      name: "站长",
      initials: "站",
      email: "you@example.com",
      title: "独立创作者",
      avatar: "",
      avatarTone: "a1"
    },
    workspace: { id: "ws-main", name: "我的工作室", env: "prod", plan: "Studio Pro" },
    workspaces: [
      { id: "ws-main", name: "我的工作室", desc: "5 个进行中的企划" },
      { id: "ws-archive", name: "旧案归档", desc: "12 个已归档企划" },
      { id: "ws-lab", name: "实验场", desc: "沙盒环境 · 试验稿" }
    ],
    members: ["站长"],
    theme: "light",
    density: "comfy",

    settings: {
      refreshInterval: 30,
      autoRefresh: true,
      showSparks: true,
      compactSidebar: false,
      alertThresholds: { cpu: 85, memory: 80, storage: 80, latency: 400 },
      dataSources: {
        gitlab: true, jenkins: true, figma: true, oss: true, imagebed: true, calendar: true
      },
      dashboardWidgets: ["kpi", "plans", "daily", "tasks", "calendar", "activity", "quick"],
      hiddenWidgets: [],
      /* AI 接入：默认关闭，配置后可用聊天口管理任务/企划 */
      ai: {
        enabled: false,
        provider: "openai",
        baseUrl: "https://api.openai.com/v1",
        apiKey: "",
        model: "gpt-4o-mini",
        temperature: 0.4,
        maxTokens: 1200,
        systemPrompt: "",
        allowWrite: true
      }
    },

    plans: [
      {
        id: "p-wuhai", code: "WORLD-01", name: "「雾海纪年」世界观企划", short: "雾海纪年",
        kind: "game", status: "active", progress: 68, health: "ok",
        owner: "站长", members: ["站长"], stage: "设定深化",
        desc: "以「雾海」为核心的架空世界：地理、势力、纪元史与超自然规则。目标在 12 月前完成核心设定冻结并输出 120 页设定集。",
        next: "完成第 3 章「潮汐诸势力」关系梳理，冻结时间线",
        due: dateOnly(21), start: dateOnly(-90), updatedAt: at(0, 9, 12), color: "#ff9ec0",
        trend: [40, 44, 47, 52, 55, 58, 61, 63, 66, 68],
        milestones: [
          { name: "核心概念定稿", done: true, date: dateOnly(-61) },
          { name: "地理与气候设定", done: true, date: dateOnly(-38) },
          { name: "纪元时间线冻结", done: false, date: dateOnly(12) },
          { name: "设定集排版输出", done: false, date: dateOnly(21) }
        ],
      },
      {
        id: "p-ark", code: "BVIS-02", name: "「末日方舟」品牌视觉企划", short: "末日方舟",
        kind: "game", status: "active", progress: 42, health: "warn",
        owner: "站长", members: ["站长"], stage: "方向评审",
        desc: "品牌升级与主视觉体系：标志、色彩、字体、KV 与门店物料，交付一套可复用的视觉规范。",
        next: "主视觉 KV 第二稿评审（周五 15:00）",
        due: dateOnly(34), start: dateOnly(-45), updatedAt: at(0, 8, 40), color: "#ffcf7a",
        trend: [22, 24, 25, 29, 31, 33, 36, 38, 40, 42],
        milestones: [
          { name: "品牌调研", done: true, date: dateOnly(-30) },
          { name: "标志方向 A/B", done: true, date: dateOnly(-12) },
          { name: "主视觉 KV 定稿", done: false, date: dateOnly(16) },
          { name: "视觉规范交付", done: false, date: dateOnly(34) }
        ],
      },
      {
        id: "p-cloud", code: "PROD-03", name: "「云端栖居」产品体验企划", short: "云端栖居",
        kind: "game", status: "active", progress: 85, health: "ok",
        owner: "站长", members: ["站长"], stage: "交付验收",
        desc: "面向 C 端的栖居内容平台体验升级，包含信息架构、组件库与可视化工作台，当前进入灰度验收。",
        next: "灰度 5% 数据复盘，确认无障碍对比度修复",
        due: dateOnly(7), start: dateOnly(-120), updatedAt: at(0, 10, 5), color: "#7fdcb6",
        trend: [55, 60, 64, 67, 70, 73, 76, 79, 82, 85],
        milestones: [
          { name: "信息架构重构", done: true, date: dateOnly(-70) },
          { name: "组件库 v2", done: true, date: dateOnly(-32) },
          { name: "灰度发布", done: true, date: dateOnly(-5) },
          { name: "全量验收", done: false, date: dateOnly(7) }
        ],
      },
      {
        id: "p-starport", code: "FILM-04", name: "「星港」动画短片企划", short: "星港",
        kind: "animation", status: "active", progress: 23, health: "danger",
        owner: "站长", members: ["站长"], stage: "分镜制作",
        desc: "8 分钟概念短片，讲述雾海纪元中第一座星港的诞生。当前分镜与美术资产并行推进，排期存在风险。",
        next: "分镜 v4 复核，需补齐 3 个关键镜头",
        due: dateOnly(48), start: dateOnly(-28), updatedAt: at(-1, 19, 20), color: "#ff8fb6",
        trend: [8, 10, 12, 15, 17, 19, 21, 23],
        milestones: [
          { name: "剧本定稿", done: true, date: dateOnly(-14) },
          { name: "分镜 v4", done: false, date: dateOnly(6) },
          { name: "动态分镜", done: false, date: dateOnly(24) },
          { name: "成片交付", done: false, date: dateOnly(48) }
        ],
      },
      {
        id: "p-qiluo", code: "MERCH-05", name: "「绮罗」周边衍生企划", short: "绮罗",
        kind: "animation", status: "paused", progress: 51, health: "warn",
        owner: "站长", members: ["站长"], stage: "打样等待",
        desc: "角色「绮罗」系列周边：亚克力、徽章、织物与限定礼盒。因供应链打样延迟暂时挂起。",
        next: "等待工厂二次打样回传，预计 3 天后更新",
        due: dateOnly(60), start: dateOnly(-60), updatedAt: at(-2, 16, 30), color: "#c9b0ff",
        trend: [30, 34, 36, 39, 42, 45, 47, 49, 51],
        milestones: [
          { name: "角色三视图", done: true, date: dateOnly(-40) },
          { name: "周边清单确认", done: true, date: dateOnly(-20) },
          { name: "打样确认", done: false, date: dateOnly(18) },
          { name: "量产与上架", done: false, date: dateOnly(60) }
        ],
      }
    ],

    tasks: [
      { id: "t-01", title: "伊芙设定 · 第三版修订", project: "animation", category: "design", status: "doing", priority: "p1", tags: [], due: at(0, 18, 0), planId: "p-starport", assignee: "站长", from: "站长", createdAt: at(-1, 15, 0), note: "补完服装细节与表情差分，和分镜里的镜头 12-18 对齐" },
      { id: "t-02", title: "PV 短片分镜第 5 镜", project: "animation", category: "design", status: "todo", priority: "p1", tags: ["storyboard"], due: at(1, 15, 0), planId: "p-starport", assignee: "站长", from: "站长", createdAt: at(-2, 11, 0) },
      { id: "t-03", title: "交易系统脚本（背包 / 商店 / 货币）", project: "game", category: "code", status: "blocked", priority: "p0", tags: [], due: at(2, 12, 0), planId: null, assignee: "站长", from: "站长", createdAt: at(-1, 9, 30), note: "卡在战斗系统接口，接口稳定后 1 天内可接通" },
      { id: "t-04", title: "动画镜头合成输出 · PV 01", project: "animation", category: "dynamic", status: "review", priority: "p2", tags: ["render"], due: at(0, 20, 0), planId: "p-starport", assignee: "站长", from: "站长", createdAt: at(-1, 21, 0) },
      { id: "t-05", title: "商店 UI 文案与提示语", project: "game", category: "design", status: "todo", priority: "p2", tags: [], due: at(3, 16, 0), planId: null, assignee: "站长", from: "站长", createdAt: at(-2, 10, 0), note: "和商店系统拆开做：文案归策划，界面归程序，图标归美术" },
      { id: "t-06", title: "商店图标套件（12 枚）", project: "game", category: "art", status: "doing", priority: "p2", tags: ["ui"], due: at(4, 18, 0), planId: null, assignee: "站长", from: "站长", createdAt: at(-2, 14, 0) },
      { id: "t-07", title: "新手引导交互逻辑", project: "game", category: "code", status: "doing", priority: "p1", tags: ["ui"], due: at(1, 11, 0), planId: null, assignee: "站长", from: "站长", createdAt: at(-3, 9, 0) },
      { id: "t-08", title: "角色待机动画 · 伊芙", project: "animation", category: "dynamic", status: "doing", priority: "p1", tags: ["cutscene"], due: at(2, 17, 0), planId: "p-starport", assignee: "站长", from: "站长", createdAt: at(-2, 19, 0) },
      { id: "t-09", title: "引擎升级到 4.3 并回归", project: "game", category: "code", status: "paused", priority: "p2", tags: [], due: at(9, 18, 0), planId: null, assignee: "站长", from: "站长", createdAt: at(-6, 10, 0), note: "搁置到交易系统接通后再升，避免双重变量" },
      { id: "t-10", title: "多端适配验收（移动 / 平板）", project: "infra", category: "qa", status: "todo", priority: "p2", tags: ["ui"], due: at(5, 17, 0), planId: "p-cloud", assignee: "站长", from: "站长", createdAt: at(-5, 10, 0) },
      { id: "t-11", title: "渲染队列排期与成片归档", project: "animation", category: "archive", status: "todo", priority: "p2", tags: ["render"], due: at(4, 18, 0), planId: "p-starport", assignee: "站长", from: "站长", createdAt: at(-3, 8, 0) },
      { id: "t-12", title: "参考镜头收集 · 光比与运镜", project: "animation", category: "archive", status: "todo", priority: "p3", tags: ["storyboard"], due: at(8, 18, 0), planId: "p-starport", assignee: "站长", from: "站长", createdAt: at(-4, 11, 0), note: "灵感先放这里，评估可行后再转成正式分镜任务" },
      { id: "t-13", title: "图床接入对象存储并压测", project: "infra", category: "code", status: "doing", priority: "p1", tags: [], due: at(-1, 18, 0), planId: "p-cloud", assignee: "站长", from: "站长", createdAt: at(-6, 11, 0) },
      { id: "t-14", title: "工作台移动端布局适配", project: "infra", category: "code", status: "review", priority: "p2", tags: ["ui"], due: at(2, 15, 0), planId: "p-cloud", assignee: "站长", from: "站长", createdAt: at(-1, 8, 30) },
      { id: "t-15", title: "Bug：切换场景后自动存档丢失", project: "game", category: "qa", status: "todo", priority: "p0", tags: ["bug", "3d"], due: at(0, 12, 0), planId: null, assignee: "站长", from: "自查", createdAt: at(-1, 22, 0), note: "复现 3 次，均发生在「场景切换 + 自动存档」同一帧；先记录不动手修" },
      { id: "t-16", title: "修复存档丢失（自动存档加锁）", project: "game", category: "code", status: "doing", priority: "p0", tags: ["bug"], due: at(1, 18, 0), planId: null, assignee: "站长", from: "站长", createdAt: at(-1, 22, 10), note: "依赖 t-15 的复现步骤，修复后回写 t-15" },
      { id: "t-17", title: "品牌视觉规范 v2.1 定稿", project: "animation", category: "design", status: "done", priority: "p1", tags: [], due: at(-2, 12, 0), planId: "p-ark", assignee: "站长", from: "站长", createdAt: at(-8, 9, 0), doneAt: at(-2, 11, 20) },
      { id: "t-18", title: "素材缩略图批处理脚本", project: "infra", category: "code", status: "done", priority: "p2", tags: ["render"], due: at(-3, 18, 0), planId: "p-cloud", assignee: "站长", from: "站长", createdAt: at(-9, 14, 0), doneAt: at(-3, 16, 10) },
      { id: "t-19", title: "雾海纪年 · 潮汐历法与节气表", project: "game", category: "design", status: "doing", priority: "p1", tags: [], due: at(2, 18, 0), planId: "p-wuhai", assignee: "站长", from: "站长", createdAt: at(-4, 10, 0), note: "把七次潮汐对齐到节气，作为章节时间线的依据" },
      { id: "t-20", title: "雾海纪年 · 第 3 章势力关系图", project: "game", category: "design", status: "review", priority: "p1", tags: [], due: at(0, 20, 0), planId: "p-wuhai", assignee: "站长", from: "站长", createdAt: at(-3, 9, 0) },
      { id: "t-21", title: "雾海纪年 · 设定集目录结构", project: "game", category: "archive", status: "done", priority: "p2", tags: [], due: at(-4, 16, 0), planId: "p-wuhai", assignee: "站长", from: "站长", createdAt: at(-7, 10, 0), doneAt: at(-4, 15, 0) },
      { id: "t-22", title: "绮罗周边 · 亚克力立牌打样", project: "animation", category: "art", status: "doing", priority: "p2", tags: [], due: at(3, 17, 0), planId: "p-qiluo", assignee: "站长", from: "站长", createdAt: at(-3, 14, 0) },
      { id: "t-23", title: "绮罗周边 · 限定礼盒结构稿", project: "animation", category: "art", status: "todo", priority: "p2", tags: [], due: at(5, 17, 0), planId: "p-qiluo", assignee: "站长", from: "站长", createdAt: at(-2, 10, 0) },
      { id: "t-24", title: "绮罗周边 · 打样费用核算", project: "animation", category: "archive", status: "done", priority: "p3", tags: [], due: at(-6, 18, 0), planId: "p-qiluo", assignee: "站长", from: "站长", createdAt: at(-9, 11, 0), doneAt: at(-6, 16, 30) },
      { id: "t-25", title: "主视觉 KV 第二稿上传", project: "game", category: "art", status: "review", priority: "p1", tags: [], due: at(1, 15, 0), planId: "p-ark", assignee: "站长", from: "站长", createdAt: at(-2, 13, 0) },
      { id: "t-26", title: "品牌字体授权范围确认", project: "game", category: "design", status: "done", priority: "p1", tags: [], due: at(-1, 12, 0), planId: "p-ark", assignee: "站长", from: "站长", createdAt: at(-5, 9, 30), doneAt: at(-1, 11, 0) },
      { id: "t-27", title: "组件库 v2 文档补齐", project: "game", category: "design", status: "done", priority: "p2", tags: [], due: at(-5, 18, 0), planId: "p-cloud", assignee: "站长", from: "站长", createdAt: at(-8, 10, 0), doneAt: at(-5, 17, 0) },
      { id: "t-28", title: "渲染农场成本复盘", project: "infra", category: "archive", status: "done", priority: "p2", tags: [], due: at(-8, 18, 0), planId: null, assignee: "站长", from: "站长", createdAt: at(-11, 10, 0), doneAt: at(-8, 16, 0) }
    ],

    calendar: [
      { id: "c-01", title: "企划周会 · 五案同步", date: at(0, 10, 0), kind: "meeting", planId: null, place: "会议室 A / 线上" },
      { id: "c-02", title: "主视觉 KV 第二稿评审", date: at(1, 15, 0), kind: "meeting", planId: "p-ark", place: "设计区" },
      { id: "c-03", title: "雾海纪年 · 时间线冻结节点", date: at(2, 18, 0), kind: "deadline", planId: "p-wuhai", place: "" },
      { id: "c-04", title: "云端栖居灰度数据复盘", date: at(3, 14, 0), kind: "meeting", planId: "p-cloud", place: "线上" },
      { id: "c-05", title: "星港分镜 v4 复核", date: at(4, 11, 0), kind: "meeting", planId: "p-starport", place: "动画组" },
      { id: "c-06", title: "绮罗周边打样回传", date: at(5, 16, 0), kind: "schedule", planId: "p-qiluo", place: "待定" },
      { id: "c-07", title: "云端栖居全量验收", date: at(7, 10, 0), kind: "deadline", planId: "p-cloud", place: "" },
      { id: "c-08", title: "设定集排版 Kickoff", date: at(9, 14, 30), kind: "meeting", planId: "p-wuhai", place: "会议室 B" },
      { id: "c-09", title: "品牌视觉规范交付", date: at(16, 18, 0), kind: "deadline", planId: "p-ark", place: "" },
      { id: "c-10", title: "月度过往复盘 · 归档", date: at(-3, 17, 0), kind: "meeting", planId: null, place: "已完成" }
    ],

    notifications: [
      { id: "n-01", title: "审批提醒：势力关系图待确认", body: "在《雾海纪年》第 3 章势力关系图中提及你，等待审批。", type: "mention", read: false, time: at(0, 9, 8), planId: "p-wuhai", link: "tasks" },
      { id: "n-02", title: "主视觉 KV 第二稿已上传", body: "「末日方舟」主视觉第二稿已提交评审，共 6 张画板。", type: "change", read: false, time: at(0, 8, 42), planId: "p-ark", link: "plans" },
      { id: "n-03", title: "流水线 #2841 构建失败", body: "web-dashboard · 单元测试 3 个用例失败，已自动回滚上一版本。", type: "ci", read: false, time: at(0, 7, 55), planId: "p-cloud", link: "engineering" },
      { id: "n-04", title: "评审记录：分镜稿建议", body: "「镜头 14 的光比需要重新计算，我补了一版参考。」", type: "comment", read: true, time: at(-1, 20, 12), planId: "p-starport", link: "plans" },
      { id: "n-05", title: "存储配额接近阈值", body: "对象存储已使用 82%，建议清理过期素材或升级配额。", type: "system", read: false, time: at(-1, 17, 30), planId: null, link: "settings" },
      { id: "n-06", title: "月度运营简报已生成", body: "11 月企划进度简报已归档至知识库「运营 / 月报」。", type: "system", read: true, time: at(-2, 10, 0), planId: null, link: "knowledge" }
    ],

    alerts: [
      { id: "a-01", severity: "critical", title: "CI 流水线 web-dashboard 连续失败", detail: "近 2 小时内 3 次失败，最近一次单元测试 3 例未通过。", time: at(0, 7, 55), ack: false, metric: "build.failures", link: "engineering" },
      { id: "a-02", severity: "warning", title: "素材库有 3 项缺少版权信息", detail: "发布前补齐授权来源，避免商用风险。", time: at(-1, 17, 30), ack: false, metric: "media.license", link: "media" },
      { id: "a-03", severity: "warning", title: "「星港」企划进度落后排期 11%", detail: "分镜阶段耗时超预估，可能影响成片交付节点。", time: at(-1, 19, 20), ack: false, metric: "plan.schedule", link: "plans" }
    ],

    activities: [
      { id: "ac-01", who: "站长", initials: "站", color: "a1", action: "上传了主视觉第二稿", target: "末日方舟 / KV 评审", time: at(0, 8, 42), type: "upload" },
      { id: "ac-02", who: "站长", initials: "站", color: "a1", action: "合并了合并请求", target: "feat/dashboard-charts → main", time: at(0, 8, 15), type: "merge" },
      { id: "ac-03", who: "站长", initials: "站", color: "a1", action: "更新了世界观词条", target: "潮汐诸势力 / 宗主关系", time: at(-1, 21, 4), type: "edit" },
      { id: "ac-04", who: "站长", initials: "站", color: "a1", action: "完成了任务", target: "企划周会纪要归档", time: at(-3, 11, 20), type: "task" },
      { id: "ac-05", who: "站长", initials: "站", color: "a1", action: "创建了里程碑", target: "绮罗 / 打样确认", time: at(-2, 16, 30), type: "create" },
      { id: "ac-06", who: "系统", initials: "系", color: "a4", action: "触发了自动化", target: "素材缩略图批量生成（128 项）", time: at(-2, 3, 10), type: "system" }
    ],

    quickActions: [
      { id: "q-01", label: "新建企划", icon: "plus", action: "plan:new", tone: "accent" },
      { id: "q-02", label: "提交工单", icon: "ticket", action: "task:new:ticket", tone: "info" },
      { id: "q-03", label: "新建文档", icon: "file-text", action: "doc:new", tone: "violet" },
      { id: "q-04", label: "触发构建", icon: "play", action: "build:run", tone: "ok" },
      { id: "q-05", label: "上传素材", icon: "upload", action: "media:upload", tone: "warn" },
      { id: "q-06", label: "随手速记", icon: "note", action: "notes:new", tone: "accent" }
    ],

    recents: [
      { id: "r-01", title: "雾海纪年 · 第 3 章 势力关系图", type: "文档", icon: "file-text", link: "knowledge", time: at(0, 9, 12) },
      { id: "r-02", title: "末日方舟 / 主视觉 KV 第二稿", type: "素材", icon: "image", link: "media", time: at(0, 8, 42) },
      { id: "r-03", title: "云端栖居 · 设计系统 v2", type: "仓库", icon: "code", link: "engineering", time: at(0, 8, 15) },
      { id: "r-04", title: "星港 · 分镜 v4 评审记录", type: "文档", icon: "file-text", link: "knowledge", time: at(-1, 20, 12) },
      { id: "r-05", title: "绮罗 / 打样比价表", type: "表格", icon: "list", link: "knowledge", time: at(-2, 15, 40) }
    ],

    favorites: [
      { id: "f-01", title: "雾海纪年 · 设定集", icon: "book", link: "knowledge", kind: "知识库" },
      { id: "f-02", title: "主视觉 KV 评审", icon: "image", link: "media", kind: "素材库" },
      { id: "f-03", title: "设计系统 Figma", icon: "palette", link: "external", kind: "外部链接", url: "https://www.figma.com" },
      { id: "f-04", title: "部署记录", icon: "git-branch", link: "engineering", kind: "工程" }
    ],

    integrations: [
      { id: "gitlab", name: "GitLab", desc: "12 个仓库 · 3 条合并请求", icon: "git-branch", status: "connected" },
      { id: "jenkins", name: "Jenkins CI", desc: "最近构建失败 · 已告警", icon: "server", status: "degraded" },
      { id: "figma", name: "Figma", desc: "设计文件自动同步", icon: "palette", status: "connected" },
      { id: "oss", name: "阿里云 OSS", desc: "对象存储 · 82% 已用", icon: "database", status: "warning" },
      { id: "imagebed", name: "图床 CDN", desc: "素材直链与外链加速", icon: "globe", status: "connected" },
      { id: "notion", name: "Notion", desc: "未连接", icon: "file-text", status: "off" }
    ],

    docs: [
      {
        id: "d-01", title: "《雾海纪年》世界观总纲", category: "世界观", tags: ["核心设定", "公开"], planId: "p-wuhai",
        excerpt: "雾海并非海，而是覆盖大陆的低层云海。纪元以「潮汐」为刻度，共分七次涨落……",
        content: "雾海并非海，而是覆盖大陆的低层云海。纪元以「潮汐」为刻度，共分七次涨落。\n\n## 一、世界基底\n大陆被雾海切割为三个高度层：上层浮岛、中层城邦、下层雾底。雾海每 17 年出现一次「回潮」，持续约 40 天。\n\n## 二、能量来源\n「潮核」是雾海凝结的晶体，可作为照明、航行与武器能源。潮核开采受《三城公约》限制。\n\n## 三、叙事原则\n所有超自然现象必须有可被角色观测的规律，不引入无代价的设定。",
        author: "站长", updatedAt: at(0, 9, 12), pinned: true, words: 4210
      },
      {
        id: "d-02", title: "第 3 章 · 潮汐诸势力关系梳理", category: "世界观", tags: ["势力", "待评审"], planId: "p-wuhai",
        excerpt: "七港联盟、静默教团与浮岛议会的三角关系，以及宗主制的历史成因……",
        content: "七港联盟：以贸易立身，掌握潮核流通。\n静默教团：宣称雾海是「会呼吸的神」，反对深潜。\n浮岛议会：上层浮岛的贵族联合体，控制航线许可。\n\n## 宗主制\n宗主制起源于第二次回潮后的灾后互助，逐渐固化为依附关系。当前 7 个势力中有 5 个仍保留宗主条款。",
        author: "站长", updatedAt: at(-1, 21, 4), pinned: true, words: 2860
      },
      {
        id: "d-03", title: "品牌视觉规范 v2.1", category: "设计规范", tags: ["品牌", "规范"], planId: "p-ark",
        excerpt: "色彩、字体、间距与图形语言；主色「方舟灰蓝」，辅色「信号橙」……",
        content: "主色：方舟灰蓝 #4A5D73\n辅色：信号橙 #E08A2C\n字体：思源黑体 / Inter\n\n## 图形语言\n以「舱门」弧线为基本母题，允许最多两级嵌套。\n\n## 禁止项\n不得使用渐变光效叠加超过两层；不得拉伸标志。",
        author: "站长", updatedAt: at(-2, 16, 10), pinned: false, words: 1980
      },
      {
        id: "d-04", title: "云端栖居 · 体验走查清单", category: "产品", tags: ["体验", "验收"], planId: "p-cloud",
        excerpt: "灰度前必查的 42 项：键盘可达性、空状态、异常兜底、首屏性能……",
        content: "1. 所有交互元素可通过 Tab 到达\n2. 图表 tooltip 支持键盘聚焦\n3. 接口失败展示可重试空状态\n4. 首屏核心指标优先加载，明细懒加载\n5. 对比度不低于 4.5:1",
        author: "站长", updatedAt: at(-3, 11, 20), pinned: false, words: 1240
      },
      {
        id: "d-05", title: "星港 · 分镜评审记录 v3", category: "制作", tags: ["动画", "评审"], planId: "p-starport",
        excerpt: "镜头 12-18 反馈汇总，重点在光比与叙事节奏，需补 3 个过渡镜头……",
        content: "镜头 12：雾海回潮的远景，需要更强的纵深。\n镜头 14：光比重新计算，参考附件。\n镜头 16-18：节奏偏快，建议拆分为 5 个镜头。",
        author: "站长", updatedAt: at(-1, 20, 12), pinned: false, words: 960
      },
      {
        id: "d-06", title: "团队协作手册（2026 版）", category: "团队", tags: ["流程", "模板"], planId: null,
        excerpt: "企划命名规范、评审节奏、文件命名、归档规则与交接清单……",
        content: "## 企划命名\n[类型代码]-[序号] 名称，例如 WORLD-01 雾海纪年。\n\n## 评审节奏\n每周三 15:00 设计评审，周五 10:00 企划同步。\n\n## 文件命名\n日期_企划_版本_说明，版本用 v1/v2。",
        author: "站长", updatedAt: at(-6, 9, 0), pinned: true, words: 2210
      }
    ],

    worlds: [
      { id: "world-wuhai", title: "雾海纪年", subtitle: "潮汐与系泊的浮空大陆", desc: "以「雾海即呼吸」为母题的架空大陆：七次潮汐、三层城邦、七港与浮岛的博弈。", color: "#ff9ec0", updatedAt: at(0, 9, 12) },
      { id: "world-starport", title: "星港之外", subtitle: "星际航站与失重城邦", desc: "环形航站与失重城邦组成的星际文明，所有航线都由跃迁井与引航员公会决定。", color: "#8fd0f5", updatedAt: at(-2, 18, 0) },
      { id: "world-qiluo", title: "绮罗童话", subtitle: "织物与针脚缝成的柔软世界", desc: "由织物与针脚缝成的童话世界，精灵、纺车与褪色诅咒共同维持着柔软的秩序。", color: "#c9b0ff", updatedAt: at(-4, 11, 0) }
    ],

    worldview: [
      { id: "w-01", title: "雾海纪年", category: "根设定", summary: "以雾海为核心的世界观总纲，覆盖七次潮汐与三层大陆。", content: "所有设定围绕「雾海即呼吸」的母题展开，纪元以潮汐计年。", color: "#ff9ec0", x: 0, y: 0, root: true, tags: ["核心"], relations: [], updatedAt: at(0, 9, 12) },
      { id: "w-02", title: "雾海", category: "规则", summary: "覆盖大陆的低层云海，每 17 年回潮一次，会吞噬未系泊的城邦。", content: "雾海具有呼吸节律，回潮期 40 天。雾底存在未探明的回声现象。", color: "#7fdcb6", x: 240, y: -150, tags: ["自然", "危险"], relations: [{ to: "w-01", label: "构成" }], updatedAt: at(-1, 20, 0) },
      { id: "w-03", title: "潮核", category: "资源", summary: "雾海凝结的晶体，照明、航行与武器的核心能源。", content: "潮核按纯度分为七级，开采受三城公约限制。", color: "#ffcf7a", x: 260, y: 130, tags: ["能源", "冲突源"], relations: [{ to: "w-02", label: "产自" }, { to: "w-06", label: "争夺" }], updatedAt: at(-2, 11, 0) },
      { id: "w-04", title: "七港联盟", category: "势力", summary: "以贸易立身的港口城邦联合体，掌握潮核流通网络。", content: "七港各设一名港督，轮值盟主。与浮岛议会存在航线许可争端。", color: "#ff9ec0", x: 470, y: -230, tags: ["贸易", "中立"], relations: [{ to: "w-06", label: "对立" }, { to: "w-03", label: "流通" }], updatedAt: at(-1, 16, 0) },
      { id: "w-05", title: "静默教团", category: "势力", summary: "视雾海为呼吸之神的宗教组织，反对深潜与潮核开采。", content: "教团掌握大量回声记录，是唯一能预测回潮的群体。", color: "#c9b0ff", x: 470, y: 240, tags: ["宗教", "神秘"], relations: [{ to: "w-02", label: "信仰" }, { to: "w-03", label: "抵制" }], updatedAt: at(-3, 9, 0) },
      { id: "w-06", title: "浮岛议会", category: "势力", summary: "上层浮岛贵族联合体，垄断航线许可与空域安全。", content: "议会由十二席组成，席位可继承。近年因回潮预测失误声誉受损。", color: "#ff8fb6", x: 700, y: -60, tags: ["贵族", "保守"], relations: [{ to: "w-04", label: "对立" }, { to: "w-07", label: "统治" }], updatedAt: at(-2, 14, 0) },
      { id: "w-07", title: "上层浮岛", category: "地理", summary: "距雾海面 3000 米之上的浮空岛群，贵族与议会的居所。", content: "浮岛依靠系泊塔固定，能源依赖潮核。", color: "#8fd0f5", x: 900, y: -180, tags: ["地理", "高地"], relations: [{ to: "w-01", label: "区域" }, { to: "w-03", label: "依赖" }], updatedAt: at(-4, 10, 0) },
      { id: "w-08", title: "中层城邦", category: "地理", summary: "雾海面之上的定居点，是故事主要发生地。", content: "城邦以系泊塔与雾面相连，回潮时需要全员撤离到高塔。", color: "#7fdcb6", x: 460, y: 0, tags: ["地理", "主舞台"], relations: [{ to: "w-01", label: "区域" }, { to: "w-02", label: "毗邻" }], updatedAt: at(-1, 9, 40) },
      { id: "w-09", title: "第一次回潮", category: "历史", summary: "纪元起点，雾海第一次吞噬大陆，开启潮汐纪年。", content: "史料记载于静默教团的石壁，具体年份已不可考。", color: "#ffcf7a", x: 680, y: 250, tags: ["历史", "纪元"], relations: [{ to: "w-01", label: "纪元" }, { to: "w-05", label: "记载" }], updatedAt: at(-5, 11, 0) },
      { id: "w-10", title: "回声现象", category: "规则", summary: "雾底传来的重复声音，被教团视为神谕。", content: "回声可在回潮前 7 天被听见，内容多为过去 17 年内发生过的事件片段。", color: "#8fd0f5", x: 240, y: 250, tags: ["超自然", "预言"], relations: [{ to: "w-02", label: "发生于" }, { to: "w-09", label: "印证" }], updatedAt: at(-2, 18, 0) },
      { id: "w-11", title: "系泊塔", category: "技术", summary: "将城邦锚定在雾海之上的巨型塔，回潮时充当避难所。", content: "塔高 200-400 米，内部有潮核驱动的生活区。", color: "#c9b0ff", x: 460, y: 150, tags: ["技术", "建筑"], relations: [{ to: "w-08", label: "支撑" }, { to: "w-03", label: "使用" }], updatedAt: at(-3, 15, 0) },
      { id: "w-12", title: "契约与宗主制", category: "社会", summary: "灾后互助固化的依附制度，当前仍是势力关系的底色。", content: "宗主提供庇护与航线，附庸以潮核产出与兵役回报。", color: "#ff8fb6", x: 700, y: 140, tags: ["社会", "冲突源"], relations: [{ to: "w-04", label: "沿用" }, { to: "w-09", label: "源于" }], updatedAt: at(-1, 21, 4) },

      { id: "s-01", worldId: "world-starport", title: "星港之外", category: "根设定", summary: "环形航站与失重城邦构成的星际世界观总纲。", content: "故事发生在环轨航站「星港」之外的无重力带，文明以航线与跃迁井为生。", color: "#8fd0f5", x: 0, y: 0, root: true, tags: ["核心"], relations: [], updatedAt: at(-2, 18, 0) },
      { id: "s-02", worldId: "world-starport", title: "环轨航站", category: "地理", summary: "绕行星运行的巨大环形航站，是贸易与签证中心。", content: "航站分为外环、内港与静默区，外环停靠货船，内港只对引航员开放。", color: "#ffcf7a", x: 240, y: -160, tags: ["地理", "主舞台"], relations: [{ to: "s-01", label: "区域" }], updatedAt: at(-2, 17, 0) },
      { id: "s-03", worldId: "world-starport", title: "失重城邦", category: "地理", summary: "悬挂在航站外侧的零重力居住带，靠配重环维持姿态。", content: "城邦之间以缆索相连，失重带来独特的建筑与运动方式。", color: "#7fdcb6", x: 250, y: 140, tags: ["地理", "生活"], relations: [{ to: "s-02", label: "位于" }], updatedAt: at(-3, 10, 0) },
      { id: "s-04", worldId: "world-starport", title: "引航员公会", category: "势力", summary: "掌握跃迁井航图与引航权的行会，独立于任何城邦。", content: "引航员需通过听力测试，能在跃迁噪声中辨认方位。", color: "#ff9ec0", x: 470, y: -210, tags: ["势力", "中立"], relations: [{ to: "s-02", label: "管理" }, { to: "s-05", label: "监管" }], updatedAt: at(-1, 14, 0) },
      { id: "s-05", worldId: "world-starport", title: "跃迁井", category: "技术", summary: "通往其它星域的人工重力井，每次开启都会留下残余噪声。", content: "跃迁井按功率分级，过度使用会使井壁结晶化。", color: "#c9b0ff", x: 470, y: 200, tags: ["技术", "能源"], relations: [{ to: "s-03", label: "供能" }], updatedAt: at(-2, 9, 0) },
      { id: "s-06", worldId: "world-starport", title: "静默期限", category: "历史", summary: "大静默事件后，所有跃迁井被限制每年开启两次的协议。", content: "静默期始于一次全星域失联 17 分钟的事故，原因至今未公开。", color: "#ff8fb6", x: 700, y: -60, tags: ["历史", "规则"], relations: [{ to: "s-05", label: "限制" }, { to: "s-04", label: "执行" }], updatedAt: at(-4, 12, 0) },

      { id: "q-01", worldId: "world-qiluo", title: "绮罗童话", category: "根设定", summary: "由织物与针脚缝成的童话世界观总纲。", content: "世界本身是一块巨大的织物，季节更替由纺车转动决定。", color: "#c9b0ff", x: 0, y: 0, root: true, tags: ["核心"], relations: [], updatedAt: at(-4, 11, 0) },
      { id: "q-02", worldId: "world-qiluo", title: "针脚森林", category: "地理", summary: "由立起的绣针与线轴构成的森林，是布偶精灵的故乡。", content: "森林随织物纹样移动，迷路的人会沿着线头找到出口。", color: "#7fdcb6", x: 240, y: -150, tags: ["地理", "童话"], relations: [{ to: "q-01", label: "区域" }], updatedAt: at(-4, 10, 0) },
      { id: "q-03", worldId: "world-qiluo", title: "布偶精灵", category: "社会", summary: "从碎布中醒来的居民，靠他人的喜爱维持形体。", content: "被遗忘的精灵会慢慢褪成素色，最后回到织物里。", color: "#ffcf7a", x: 250, y: 140, tags: ["居民", "规则"], relations: [{ to: "q-02", label: "居住" }, { to: "q-04", label: "畏惧" }], updatedAt: at(-3, 15, 0) },
      { id: "q-04", worldId: "world-qiluo", title: "褪色诅咒", category: "规则", summary: "被遗忘者逐渐失去颜色与声音的诅咒，也是故事的核心冲突。", content: "传说只要有人重新讲述他们的故事，颜色就会回来。", color: "#ff8fb6", x: 470, y: -190, tags: ["冲突源", "超自然"], relations: [{ to: "q-01", label: "侵蚀" }], updatedAt: at(-3, 9, 0) },
      { id: "q-05", worldId: "world-qiluo", title: "云线纺车", category: "技术", summary: "推动季节与纹样更替的古老纺车，被藏在世界中心的塔里。", content: "纺车需要同时由七位精灵转动，缺少一人季节就会停滞。", color: "#8fd0f5", x: 470, y: 170, tags: ["技术", "核心"], relations: [{ to: "q-01", label: "维持" }, { to: "q-03", label: "操作" }], updatedAt: at(-5, 13, 0) }
    ],
    mindmap: { panX: 40, panY: 40, zoom: 1, layout: "manual" },

    media: [
      { id: "m-01", title: "末日方舟 · 主视觉 KV 第二稿", type: "image", ext: "PNG", size: "12.4 MB", tags: ["品牌", "KV"], time: at(0, 8, 42), c1: "#ffe0c2", c2: "#ffb59e", icon: "image", url: "https://cdn.example.com/ark/kv-v2.png", planId: "p-ark" },
      { id: "m-02", title: "雾海纪年 · 潮汐诸势力地图", type: "image", ext: "JPG", size: "8.1 MB", tags: ["世界观", "地图"], time: at(-1, 16, 10), c1: "#d8f7ea", c2: "#7fdcb6", icon: "map", url: "https://cdn.example.com/wuhai/map-v3.jpg", planId: "p-wuhai" },
      { id: "m-03", title: "星港 · 分镜 12-18 参考", type: "image", ext: "PNG", size: "5.6 MB", tags: ["分镜", "动画"], time: at(-1, 20, 12), c1: "#ece3ff", c2: "#c9b0ff", icon: "image", url: "https://cdn.example.com/starport/sb-12-18.png", planId: "p-starport" },
      { id: "m-04", title: "云端栖居 · 组件库封面", type: "image", ext: "WEBP", size: "2.2 MB", tags: ["产品", "组件"], time: at(-2, 14, 0), c1: "#e3f9f0", c2: "#9fe6c9", icon: "layers", url: "https://cdn.example.com/cloud/ds-cover.webp", planId: "p-cloud" },
      { id: "m-05", title: "绮罗 · 三视图 v2", type: "image", ext: "PNG", size: "9.9 MB", tags: ["角色", "设定"], time: at(-2, 18, 30), c1: "#ffe3ec", c2: "#ff8fb6", icon: "user", url: "https://cdn.example.com/qiluo/turnaround-v2.png", planId: "p-qiluo" },
      { id: "m-06", title: "品牌字体授权补充协议", type: "file", ext: "PDF", size: "840 KB", tags: ["品牌", "法务"], time: at(-3, 9, 10), c1: "#e2f4ff", c2: "#8fd0f5", icon: "file-text", url: "https://cdn.example.com/ark/font-license.pdf", planId: "p-ark" },
      { id: "m-07", title: "设定集排版参考（外部）", type: "image", ext: "JPG", size: "3.4 MB", tags: ["参考", "排版"], time: at(-4, 11, 20), c1: "#fff3d6", c2: "#ffcf7a", icon: "book", url: "https://cdn.example.com/ref/editorial-01.jpg", planId: "p-wuhai" },
      { id: "m-08", title: "企划周会 · 白板照片", type: "image", ext: "HEIC", size: "4.7 MB", tags: ["会议", "白板"], time: at(-5, 17, 40), c1: "#ffe9f1", c2: "#ff9ec0", icon: "image", url: "https://cdn.example.com/meeting/whiteboard-1126.heic", planId: null }
    ],

    repos: [
      { id: "r-01", name: "demo/web-dashboard", lang: "TypeScript", branch: "feat/dashboard-charts", prs: 3, ci: "failing", coverage: 78, stars: 12, updatedAt: at(0, 8, 15), planId: "p-cloud", desc: "工作台前端与图表组件库" },
      { id: "r-02", name: "demo/world-wiki", lang: "Vue", branch: "main", prs: 1, ci: "passing", coverage: 84, stars: 8, updatedAt: at(-1, 18, 0), planId: "p-wuhai", desc: "世界观知识库站点与词条编辑器" },
      { id: "r-03", name: "demo/design-tokens", lang: "CSS", branch: "main", prs: 0, ci: "passing", coverage: 96, stars: 21, updatedAt: at(-2, 10, 30), planId: "p-cloud", desc: "跨端设计令牌与主题" },
      { id: "r-04", name: "demo/render-pipeline", lang: "Python", branch: "release/1.4", prs: 2, ci: "running", coverage: 64, stars: 5, updatedAt: at(0, 7, 20), planId: "p-starport", desc: "动画渲染与合成流水线" }
    ],
    builds: [
      { id: "b-2841", repo: "demo/web-dashboard", status: "failed", branch: "feat/dashboard-charts", duration: "3m 42s", time: at(0, 7, 55), commit: "a91f2c", tests: { passed: 214, failed: 3, skipped: 2 } },
      { id: "b-2840", repo: "demo/design-tokens", status: "passed", branch: "main", duration: "1m 08s", time: at(-1, 22, 40), commit: "d03e81", tests: { passed: 62, failed: 0, skipped: 0 } },
      { id: "b-2839", repo: "demo/world-wiki", status: "passed", branch: "main", duration: "2m 21s", time: at(-1, 18, 12), commit: "77ac9f", tests: { passed: 148, failed: 0, skipped: 1 } },
      { id: "b-2838", repo: "demo/render-pipeline", status: "running", branch: "release/1.4", duration: "6m 10s", time: at(0, 8, 50), commit: "5be10d", tests: { passed: 88, failed: 0, skipped: 4 } }
    ],
    deploys: [
      { id: "dp-01", env: "生产", repo: "design-tokens", version: "v2.4.0", status: "success", time: at(-1, 22, 48), by: "站长" },
      { id: "dp-02", env: "预发", repo: "web-dashboard", version: "v2.4.0-rc.2", status: "success", time: at(-1, 20, 10), by: "站长" },
      { id: "dp-03", env: "生产", repo: "world-wiki", version: "v1.9.3", status: "rollback", time: at(-2, 16, 0), by: "站长" }
    ],
    servers: [
      { id: "s-01", name: "web-prod-01", region: "华东", cpu: 62, mem: 71, net: 34, disk: 58, status: "healthy" },
      { id: "s-02", name: "render-gpu-01", region: "华北", cpu: 88, mem: 79, net: 52, disk: 66, status: "busy" },
      { id: "s-03", name: "wiki-node-02", region: "华南", cpu: 31, mem: 44, net: 18, disk: 41, status: "healthy" }
    ],
    tests: { passed: 512, failed: 3, skipped: 7, coverage: 81 },

    /* 每日任务：habit 为每天重复的习惯；logs 以「YYYY-MM-DD」为键记录每天完成情况 */
    daily: {
      habits: [
        { id: "h-01", title: "晨间梳理今日三件事", icon: "sun" },
        { id: "h-02", title: "深读 30 分钟", icon: "book" },
        { id: "h-03", title: "运动 / 散步 20 分钟", icon: "activity" },
        { id: "h-04", title: "睡前复盘当天", icon: "moon" }
      ],
      logs: {
        [dateOnly(0)]: {
          done: ["h-01", "h-02"],
          items: [
            { id: "di-01", text: "确认 KV 第二稿交付时间", done: true, createdAt: at(0, 8, 40) },
            { id: "di-02", text: "整理世界观设定集目录", done: false, createdAt: at(0, 9, 10) },
            { id: "di-03", text: "给星港分镜写 3 条修改意见", done: false, createdAt: at(0, 10, 0) }
          ]
        },
        [dateOnly(-1)]: {
          done: ["h-01", "h-02", "h-03"],
          items: [
            { id: "di-11", text: "对一遍这周的排期", done: true, createdAt: at(-1, 9, 0) },
            { id: "di-12", text: "把潮汐诸势力地图发给印刷", done: true, createdAt: at(-1, 10, 20) },
            { id: "di-13", text: "整理素材库标签", done: false, createdAt: at(-1, 15, 0) }
          ]
        },
        [dateOnly(-2)]: {
          done: ["h-01", "h-02", "h-03", "h-04"],
          items: [
            { id: "di-21", text: "写 300 字雾海纪年序章", done: true, createdAt: at(-2, 9, 30) },
            { id: "di-22", text: "回复两份合作邮件", done: true, createdAt: at(-2, 11, 0) },
            { id: "di-23", text: "校对知识库第 3 章", done: true, createdAt: at(-2, 16, 10) }
          ]
        },
        [dateOnly(-3)]: {
          done: ["h-01", "h-02"],
          items: [
            { id: "di-31", text: "补齐绮罗三视图说明", done: true, createdAt: at(-3, 9, 10) },
            { id: "di-32", text: "拆解下周的里程碑", done: true, createdAt: at(-3, 14, 0) },
            { id: "di-33", text: "清空速记收件箱", done: false, createdAt: at(-3, 18, 40) }
          ]
        },
        [dateOnly(-4)]: {
          done: ["h-01", "h-02", "h-04"],
          items: [
            { id: "di-41", text: "给品牌规范补一版示例", done: true, createdAt: at(-4, 10, 0) },
            { id: "di-42", text: "更新星港分镜进度", done: true, createdAt: at(-4, 15, 30) },
            { id: "di-43", text: "整理这周的参考图", done: false, createdAt: at(-4, 20, 0) }
          ]
        },
        [dateOnly(-5)]: {
          done: ["h-01", "h-02", "h-03", "h-04"],
          items: [
            { id: "di-51", text: "交付末日方舟主视觉第二稿", done: true, createdAt: at(-5, 9, 0) },
            { id: "di-52", text: "和印刷厂确认工艺", done: true, createdAt: at(-5, 13, 20) },
            { id: "di-53", text: "写一篇世界观碎碎念", done: true, createdAt: at(-5, 21, 0) }
          ]
        },
        [dateOnly(-6)]: {
          done: ["h-01", "h-03"],
          items: [
            { id: "di-61", text: "规划下周的创作节奏", done: true, createdAt: at(-6, 10, 0) },
            { id: "di-62", text: "备份这个月的设定稿", done: false, createdAt: at(-6, 19, 0) }
          ]
        }
      }
    },

    notes: [
      { id: "nt-01", text: "雾海纪元·关键台词草稿\n「雾散时，我们才看得见彼此欠下的债。」\n—— 静默教团 · 大祭司", pinned: true, updatedAt: at(0, 9, 20) },
      { id: "nt-02", text: "TODO 本周\n- 确认设定集纸张克重\n- KV 第二稿周五前给反馈\n- 把图表性能再对一遍", pinned: false, updatedAt: at(-1, 18, 45) },
      { id: "nt-03", text: "色值速记\n方舟灰蓝 #4A5D73 / 信号橙 #E08A2C / 雾海青 #35D0BA", pinned: false, updatedAt: at(-2, 15, 10) }
    ],

    chat: [
      {
        id: "msg-welcome",
        role: "assistant",
        text: "我是你的工作台助手。配置 API 后，我可以直接帮你新建任务、推进企划进度、整理待办。也可以在下方用自然语言直接吩咐我。",
        actions: [],
        time: at(0, 9, 0)
      }
    ],

    audit: [
      { id: "au-01", who: "站长", action: "审批通过", target: "企划「云端栖居」里程碑：灰度发布", time: at(0, 9, 15), type: "approve" },
      { id: "au-02", who: "站长", action: "更新素材", target: "末日方舟 / KV 第二稿", time: at(0, 8, 42), type: "update" },
      { id: "au-03", who: "站长", action: "编辑词条", target: "世界观 / 契约与宗主制", time: at(-1, 21, 4), type: "update" },
      { id: "au-04", who: "站长", action: "触发构建", target: "render-pipeline #2838", time: at(-1, 18, 10), type: "run" },
      { id: "au-05", who: "站长", action: "归档旧版方案", target: "绮罗 / 上一版打样稿", time: at(-2, 14, 20), type: "archive" },
      { id: "au-06", who: "系统", action: "自动备份", target: "工作台状态快照（本地缓存）", time: at(-2, 3, 0), type: "system" },
      { id: "au-07", who: "站长", action: "导出", target: "品牌视觉规范 v2.1（PDF）", time: at(-3, 16, 30), type: "export" },
      { id: "au-08", who: "站长", action: "创建企划", target: "「星港」动画短片企划", time: at(-28, 10, 0), type: "create" }
    ],

    metrics: {
      activeSeries: [3, 3, 4, 4, 5, 5, 5, 5, 5, 5],
      overdueSeries: [1, 2, 1, 3, 2, 4, 3, 2, 3, 2],
      reviewSeries: [2, 3, 3, 2, 4, 3, 3, 4, 3, 3],
      completedSeries: [34, 38, 41, 39, 44, 46, 43, 47, 45, 47],
      cpuHistory: [48, 52, 61, 58, 66, 72, 69, 74, 81, 88],
      latencyHistory: [180, 210, 195, 240, 260, 230, 280, 250, 310, 290],
      lastRefresh: at(0, 9, 20)
    },

    ui: {
      taskFilter: "all",
      taskSort: "due",
      taskView: "queue",
      taskProject: "all",
      taskCategory: "all",
      taskPriority: "all",
      taskStatus: "all",
      planFilter: "all",
      planKind: "all",
      planView: "cards",
      kbTab: "docs",
      kbSelected: "d-01",
      kbSearch: "",
      kbCategory: "全部",
      mmSelected: "w-01",
      mmWorld: null,
      mediaFilter: "all",
      mediaSearch: "",
      auditFilter: "all",
      settingsTab: "general",
      notifTab: "all"
    }
  };

  /* ---------------------- 干净工作台：清空全部演示业务数据 ----------------------
   * v4 起不再内置示例企划 / 任务 / 日历 / 文档 / 世界观 / 素材 / 工程数据，
   * 首次打开是一张白纸，所有内容由你自己添加。
   * 这里在种子定义之后统一清空，避免在长种子数组里逐条删除。
   */
  (function cleanSeedBusinessData() {
    SEED.plans = [];
    SEED.tasks = [];
    SEED.calendar = [];
    SEED.notifications = [];
    SEED.alerts = [];
    SEED.activities = [];
    SEED.docs = [];
    SEED.worlds = [];
    SEED.worldview = [];
    SEED.mindmap = { panX: 40, panY: 40, zoom: 1, layout: "manual" };
    SEED.media = [];
    SEED.repos = [];
    SEED.builds = [];
    SEED.deploys = [];
    SEED.servers = [];
    SEED.tests = { passed: 0, failed: 0, skipped: 0, coverage: 0 };
    SEED.daily = { habits: [], logs: {} };
    SEED.notes = [];
    SEED.audit = [];
    SEED.recents = [];
    SEED.favorites = [];
    SEED.workflows = [];
    /* 规格手册预设分类在 ensureSpecs() 里生成（此处执行时 SPEC_ROOT_CATEGORIES 尚未赋值） */
    SEED.specs = null;
    SEED.metrics = {
      activeSeries: zeros(10),
      overdueSeries: zeros(10),
      reviewSeries: zeros(10),
      completedSeries: zeros(10),
      cpuHistory: zeros(10),
      latencyHistory: zeros(10),
      lastRefresh: at(0, 9, 20)
    };
    /* 只保留一个干净的主空间 */
    SEED.workspaces = [{ id: "ws-main", name: "我的工作室", desc: "我的独立空间" }];
    /* 集成入口改为“未连接”，按需自行配置 */
    (SEED.integrations || []).forEach(function (x) { x.status = "off"; });
    /* 视图里指向已删除内容的选中项归零 */
    SEED.ui.kbSelected = "";
    SEED.ui.mmSelected = "";
    SEED.ui.mmWorld = null;
  })();

  /* ---------------------- 工作空间：每个空间独立数据 ---------------------- */
  /* 只隔离“内容类”数据；账号、设置、主题、审计、AI 配置为全局共享 */
  var SPACE_KEYS = ["plans", "tasks", "calendar", "notifications", "alerts", "activities", "docs", "worlds", "worldview", "mindmap", "media", "notes", "repos", "builds", "deploys", "servers", "tests", "metrics", "recents", "favorites", "daily", "workflows", "specs"];

  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }

  function emptySpace() {
    return {
      plans: [], tasks: [], calendar: [], notifications: [], alerts: [], activities: [],
      docs: [], worlds: [], worldview: [], media: [], notes: [],
      repos: [], builds: [], deploys: [], servers: [],
      tests: { passed: 0, failed: 0, skipped: 0, coverage: 0 },
      metrics: {
        activeSeries: zeros(10),
        overdueSeries: zeros(10),
        reviewSeries: zeros(10),
        completedSeries: zeros(10),
        cpuHistory: zeros(10),
        latencyHistory: zeros(10),
        lastRefresh: new Date().toISOString()
      },
      mindmap: { panX: 40, panY: 40, zoom: 1, layout: "manual" },
      daily: { habits: [], logs: {} },
      workflows: [],
      specs: seedSpecCategories(),
      recents: [], favorites: []
    };
  }

  function snapshotSpace(st) {
    var data = {};
    SPACE_KEYS.forEach(function (k) { if (st[k] !== undefined) data[k] = clone(st[k]); });
    return data;
  }

  function applySpace(st, data) {
    var d = data || emptySpace();
    SPACE_KEYS.forEach(function (k) { if (d[k] !== undefined) st[k] = clone(d[k]); });
  }

  /* 兼容旧缓存：没有 spaces 时，把当前数据归入当前空间，其余空间初始化为空 */
  function ensureSpaces(st) {
    if (!Array.isArray(st.workspaces) || !st.workspaces.length) st.workspaces = clone(SEED.workspaces);
    if (!st.workspace || !st.workspace.id) st.workspace = clone(SEED.workspace);
    st.spaces = st.spaces || {};
    var ids = st.workspaces.map(function (w) { return w.id; });
    if (ids.indexOf(st.workspace.id) === -1) {
      st.workspace = { id: ids[0], name: st.workspaces[0].name, env: st.workspace.env || "prod", plan: st.workspace.plan || "Studio Pro" };
    }
    if (!st.spaces[st.workspace.id]) st.spaces[st.workspace.id] = snapshotSpace(st);
    st.workspaces.forEach(function (w) { if (!st.spaces[w.id]) st.spaces[w.id] = emptySpace(); });
    Object.keys(st.spaces).forEach(function (id) { if (ids.indexOf(id) === -1) delete st.spaces[id]; });
    return st;
  }

  /* ---------------------- 世界观：母集是“世界列表”，每个世界一份词条图谱 ---------------------- */
  var WORLD_COLORS = ["#ff9ec0", "#8fd0f5", "#c9b0ff", "#7fdcb6", "#ffcf7a", "#ff8fb6"];
  function isRootNode(n) { return !!(n && (n.root || n.id === "w-01")); }

  /* allowEmpty=true 时允许“还没有任何世界观”的空间（新建空间）；否则至少补一个默认世界 */
  function ensureWorlds(st, allowEmpty) {
    var nodes = Array.isArray(st.worldview) ? st.worldview : (st.worldview = []);
    if (!Array.isArray(st.worlds)) st.worlds = [];
    if (!st.worlds.length) {
      if (allowEmpty && !nodes.length) return st;
      var root = null;
      for (var i = 0; i < nodes.length; i++) { if (isRootNode(nodes[i])) { root = nodes[i]; break; } }
      st.worlds = [{
        id: "world-" + (root ? String(root.id).replace(/^w-/, "") : "default"),
        title: root ? (root.title || "未命名世界观") : "未命名世界观",
        subtitle: root ? (root.category === "根设定" ? "根设定" : "") : "",
        desc: root ? (root.summary || "") : "",
        color: (root && root.color) || WORLD_COLORS[0],
        updatedAt: (root && root.updatedAt) || new Date().toISOString()
      }];
    }
    var ids = st.worlds.map(function (w) { return w.id; });
    st.worlds.forEach(function (w, idx) {
      if (!w.title) w.title = "未命名世界观";
      if (!w.color) w.color = WORLD_COLORS[idx % WORLD_COLORS.length];
      if (!w.updatedAt) w.updatedAt = new Date().toISOString();
      if (w.subtitle === undefined) w.subtitle = "";
      if (w.desc === undefined) w.desc = "";
    });
    /* 旧词条没有 worldId：归入第一个世界 */
    nodes.forEach(function (n) {
      if (!n.worldId || ids.indexOf(n.worldId) === -1) n.worldId = ids[0];
    });
    /* 每个世界至少要有一个根词条，否则图谱无法展开 */
    st.worlds.forEach(function (w) {
      var hasRoot = nodes.some(function (n) { return n.worldId === w.id && isRootNode(n); });
      if (!hasRoot) {
        nodes.push({
          id: uid("w"), worldId: w.id, title: w.title, category: "根设定",
          summary: w.desc || (w.subtitle ? w.subtitle + "。" : "这个世界的根设定。"),
          content: "", color: w.color, x: 0, y: 0, root: true,
          tags: ["核心"], relations: [], updatedAt: new Date().toISOString()
        });
      }
    });
    return st;
  }

  /* ---------------------- 每日任务：每日习惯 + 每天一份清单 ---------------------- */
  function ensureDaily(st) {
    if (!st.daily || typeof st.daily !== "object") st.daily = { habits: [], logs: {} };
    var d = st.daily;
    if (!Array.isArray(d.habits)) d.habits = [];
    if (!d.logs || typeof d.logs !== "object") d.logs = {};
    Object.keys(d.logs).forEach(function (k) {
      var log = d.logs[k];
      if (!log || typeof log !== "object") { d.logs[k] = { done: [], items: [] }; return; }
      if (!Array.isArray(log.done)) log.done = [];
      if (!Array.isArray(log.items)) log.items = [];
      log.items.forEach(function (it) {
        if (typeof it.done !== "boolean") it.done = false;
        if (!it.id) it.id = uid("di");
        if (!it.createdAt) it.createdAt = new Date().toISOString();
      });
    });
    return st;
  }

  /* ------------------- 任务：项目 / 主分类 / 状态 / 优先级 / 标签 ------------------- */
  var TASK_PROJECTS = ["game", "animation", "infra"];
  var TASK_CATEGORIES = ["design", "code", "art", "dynamic", "qa", "archive"];
  var TASK_STATUSES = ["todo", "doing", "review", "blocked", "done", "paused"];
  var TASK_PRIORITIES = ["p0", "p1", "p2", "p3"];
  var TASK_TAGS = ["3d", "ui", "cutscene", "storyboard", "render", "bug"];
  var LEGACY_TYPE_TO_CATEGORY = { approval: "design", review: "qa", bug: "qa", ticket: "code", booking: "archive" };
  var LEGACY_PRIORITY_TO_P = { urgent: "p0", high: "p1", normal: "p2", low: "p3" };

  function contains(list, v) { return list.indexOf(v) !== -1; }

  /* 归一化任务：兼容旧数据的 type / urgent|high|normal|low，保证新体系字段永远合法 */
  function ensureTasks(st) {
    if (!Array.isArray(st.tasks)) st.tasks = [];
    st.tasks.forEach(function (t) {
      if (!t.id) t.id = uid("t");
      if (!contains(TASK_CATEGORIES, t.category)) t.category = LEGACY_TYPE_TO_CATEGORY[t.type] || "design";
      if (!contains(TASK_PROJECTS, t.project)) t.project = t.planId === "p-starport" ? "animation" : "game";
      if (!contains(TASK_STATUSES, t.status)) t.status = "todo";
      if (!contains(TASK_PRIORITIES, t.priority)) t.priority = LEGACY_PRIORITY_TO_P[t.priority] || "p2";
      if (!Array.isArray(t.tags)) t.tags = [];
      t.tags = t.tags.filter(function (x) { return typeof x === "string"; });
      if (t.tags.indexOf("bug") !== -1 && t.category !== "qa" && t.category !== "code") t.category = "qa";
      if (typeof t.note !== "string") t.note = "";
      if (!t.title) t.title = "未命名任务";
      if (!t.due) t.due = new Date(Date.now() + 864e5).toISOString();
      if (t.parentId === t.id) t.parentId = null;
      if (typeof t.parentId !== "string" || !t.parentId) t.parentId = null;
      delete t.progress; // 进度由 taskProgress() 派生，禁止手动写入
      delete t.depth;
      delete t.type;
    });
    /* 断链的父任务、过深的层级都归一到根级，避免出现孤儿或第四层 */
    var byId = {};
    st.tasks.forEach(function (t) { byId[t.id] = t; });
    st.tasks.forEach(function (t) {
      if (!t.parentId) return;
      if (!byId[t.parentId]) { t.parentId = null; return; }
      var depth = 0, cur = t, guard = 0;
      while (cur && cur.parentId && guard < 16) { depth += 1; cur = byId[cur.parentId]; guard += 1; }
      if (depth > TASK_MAX_DEPTH) t.parentId = null;
    });
    return st;
  }

  /* ------------------- 企划：类型（游戏开发 / 动画制作）与里程碑 ------------------- */
  var PLAN_KINDS = { game: "游戏开发", animation: "动画制作" };
  var PLAN_KIND_ORDER = ["game", "animation"];

  function planKindOf(kind) {
    if (kind === "game" || kind === "animation") return kind;
    var k = String(kind || "");
    if (/动画|短片|分镜|影视|番剧|PV|影像|电影|镜头/.test(k)) return "animation";
    return "game";
  }

  /* 归一化企划：类型只保留 game / animation，里程碑补齐稳定 id 与字段 */
  function ensurePlans(st) {
    if (!Array.isArray(st.plans)) st.plans = [];
    st.plans.forEach(function (p) {
      if (!p.id) p.id = uid("p");
      p.kind = planKindOf(p.kind);
      if (!p.status) p.status = "active";
      delete p.tasks; // 任务数改由 planStats() 从 state.tasks 实时派生，不再落盘
      if (!Array.isArray(p.milestones)) p.milestones = [];
      p.milestones.forEach(function (m) {
        if (!m.id) m.id = uid("ms");
        if (typeof m.name !== "string" || !m.name.trim()) m.name = "未命名里程碑";
        if (typeof m.done !== "boolean") m.done = false;
        if (typeof m.date !== "string") m.date = "";
        if (!m.done) delete m.doneAt;
      });
    });
    return st;
  }


  /* ---------------------- 工作流：工序流程 / 脚本依赖 ---------------------- */
  /* kind = "process"：有向流程图（起点 → 步骤 → 判断 → 终点），节点表示执行动作，连线表示时序；
     kind = "script" ：脚本关联图谱，节点表示代码元素（脚本/函数/字典/变量/接口/参数），连线表示依赖/调用/引用。
     两者都是图，但语义不同：工序流程看“先做什么”，脚本图谱看“谁依赖谁”。 */
  var WORKFLOW_KINDS = { process: "工序流程", script: "脚本依赖" };
  var PROCESS_NODE_KINDS = { start: "起点", step: "步骤", decision: "判断", end: "终点" };
  var SCRIPT_NODE_KINDS = { script: "脚本文件", function: "函数", dict: "字典", variable: "变量", interface: "接口", param: "参数" };

  function nodeKindsOf(kind) { return kind === "script" ? SCRIPT_NODE_KINDS : PROCESS_NODE_KINDS; }

  /* 归一化工作流数据：补字段、清理悬空连线、保证节点类型合法 */
  function ensureWorkflows(st) {
    if (!Array.isArray(st.workflows)) st.workflows = [];
    st.workflows.forEach(function (wf) {
      if (!wf.id) wf.id = uid("wf");
      if (wf.kind !== "script") wf.kind = "process";
      if (!wf.title) wf.title = wf.kind === "script" ? "未命名脚本图谱" : "未命名工作流";
      if (typeof wf.desc !== "string") wf.desc = "";
      if (!wf.updatedAt) wf.updatedAt = new Date().toISOString();
      if (!Array.isArray(wf.nodes)) wf.nodes = [];
      if (!Array.isArray(wf.edges)) wf.edges = [];
      var kinds = nodeKindsOf(wf.kind);
      wf.nodes.forEach(function (n) {
        if (!n.id) n.id = uid("wn");
        if (!n.label) n.label = "未命名节点";
        if (!kinds[n.kind]) n.kind = wf.kind === "script" ? "script" : "step";
        if (typeof n.note !== "string") n.note = "";
        if (typeof n.x !== "number") n.x = 0;
        if (typeof n.y !== "number") n.y = 0;
      });
      var nodeIds = wf.nodes.map(function (n) { return n.id; });
      wf.edges = (wf.edges || []).filter(function (e) {
        return e && e.from && e.to && e.from !== e.to && nodeIds.indexOf(e.from) !== -1 && nodeIds.indexOf(e.to) !== -1;
      });
      wf.edges.forEach(function (e) {
        if (!e.id) e.id = uid("we");
        if (typeof e.label !== "string") e.label = "";
      });
    });
    return st;
  }

  /* ---------------------- 规格手册：树状标准库，按大类查阅、无执行顺序 ---------------------- */
  /* 节点 kind = "category"（分类，可无限嵌套）| "entry"（条目，承载正文） */
  var SPEC_ROOT_CATEGORIES = [
    { id: "spec-art", name: "美术规范", icon: "palette" },
    { id: "spec-code", name: "脚本 & 代码规范", icon: "code" },
    { id: "spec-plan", name: "企划文案规范", icon: "file-text" },
    { id: "spec-infra", name: "工作台基建规范", icon: "server" },
    { id: "spec-deliver", name: "输出交付规范", icon: "box" }
  ];

  function seedSpecCategories() {
    var now = new Date().toISOString();
    return SPEC_ROOT_CATEGORIES.map(function (c, i) {
      return { id: c.id, kind: "category", name: c.name, icon: c.icon, parentId: null, content: "", order: i, updatedAt: now };
    });
  }

  function ensureSpecs(st) {
    if (!Array.isArray(st.specs)) st.specs = seedSpecCategories();
    var ids = {};
    st.specs.forEach(function (n) {
      if (!n.id) n.id = uid("sp");
      ids[n.id] = n;
      if (n.kind !== "entry") n.kind = "category";
      if (!n.name) n.name = n.kind === "entry" ? "未命名条目" : "未命名分类";
      if (typeof n.content !== "string") n.content = "";
      if (!Array.isArray(n.tags)) n.tags = [];
      if (typeof n.order !== "number") n.order = 0;
      if (!n.updatedAt) n.updatedAt = new Date().toISOString();
      if (n.kind === "category" && !n.icon) n.icon = "folder";
    });
    st.specs.forEach(function (n) {
      if (n.parentId && !ids[n.parentId]) n.parentId = null;
    });
    /* 防环：父链最多 12 层，超出的提升为根 */
    st.specs.forEach(function (n) {
      var cur = n, guard = 0;
      while (cur && cur.parentId && guard++ < 12) cur = ids[cur.parentId];
      if (guard >= 12) n.parentId = null;
    });
    return st;
  }

  /* ------------------------------ 工作流操作 ------------------------------ */
  function findWorkflow(id) { return (state.workflows || []).filter(function (w) { return w.id === id; })[0] || null; }

  function addWorkflow(data) {
    data = data || {};
    ensureWorkflows(state);
    var kind = data.kind === "script" ? "script" : "process";
    var wf = {
      id: uid("wf"),
      title: String(data.title || "").trim() || (kind === "script" ? "未命名脚本图谱" : "未命名工作流"),
      kind: kind,
      desc: String(data.desc || "").trim(),
      nodes: [],
      edges: [],
      updatedAt: new Date().toISOString()
    };
    if (kind === "process") {
      wf.nodes.push({ id: uid("wn"), label: "起点", kind: "start", note: "", x: 0, y: 0 });
      wf.nodes.push({ id: uid("wn"), label: "终点", kind: "end", note: "", x: 560, y: 0 });
    } else {
      wf.nodes.push({ id: uid("wn"), label: "新脚本.gd", kind: "script", note: "", x: 0, y: 0 });
    }
    state.workflows.unshift(wf);
    addAudit("新建" + (kind === "script" ? "脚本图谱" : "工作流"), wf.title, "create");
    save();
    emit("workflow-create");
    return wf;
  }

  function updateWorkflow(id, patch) {
    var wf = findWorkflow(id);
    if (!wf) return null;
    if (patch && patch.title !== undefined) wf.title = String(patch.title).trim() || wf.title;
    if (patch && patch.desc !== undefined) wf.desc = String(patch.desc || "");
    wf.updatedAt = new Date().toISOString();
    addAudit("编辑" + (wf.kind === "script" ? "脚本图谱" : "工作流"), wf.title, "update");
    save(); emit("workflow-update");
    return wf;
  }

  function deleteWorkflow(id) {
    var wf = findWorkflow(id);
    if (!wf) return false;
    state.workflows = state.workflows.filter(function (w) { return w.id !== id; });
    addAudit("删除" + (wf.kind === "script" ? "脚本图谱" : "工作流"), wf.title, "delete");
    save(); emit("workflow-delete");
    return true;
  }

  function addWfNode(wfId, data) {
    var wf = findWorkflow(wfId);
    if (!wf) return null;
    data = data || {};
    var kinds = nodeKindsOf(wf.kind);
    var node = {
      id: uid("wn"),
      label: String(data.label || "").trim() || "新节点",
      kind: kinds[data.kind] ? data.kind : (wf.kind === "script" ? "script" : "step"),
      note: String(data.note || ""),
      x: typeof data.x === "number" ? data.x : 0,
      y: typeof data.y === "number" ? data.y : 0
    };
    wf.nodes.push(node);
    wf.updatedAt = new Date().toISOString();
    addAudit("新增节点", wf.title + " · " + node.label, "create");
    save(); emit("wf-node-add");
    return node;
  }

  function updateWfNode(wfId, nodeId, patch) {
    var wf = findWorkflow(wfId);
    if (!wf) return null;
    var n = (wf.nodes || []).filter(function (x) { return x.id === nodeId; })[0];
    if (!n) return null;
    var kinds = nodeKindsOf(wf.kind);
    if (patch) {
      if (patch.label !== undefined) n.label = String(patch.label).trim() || n.label;
      if (patch.kind !== undefined && kinds[patch.kind]) n.kind = patch.kind;
      if (patch.note !== undefined) n.note = String(patch.note || "");
      if (typeof patch.x === "number") n.x = patch.x;
      if (typeof patch.y === "number") n.y = patch.y;
    }
    wf.updatedAt = new Date().toISOString();
    if (patch && (patch.label !== undefined || patch.kind !== undefined || patch.note !== undefined)) {
      addAudit("编辑节点", wf.title + " · " + n.label, "update");
    }
    save(); emit("wf-node-update");
    return n;
  }

  function deleteWfNode(wfId, nodeId) {
    var wf = findWorkflow(wfId);
    if (!wf) return false;
    var n = (wf.nodes || []).filter(function (x) { return x.id === nodeId; })[0];
    if (!n) return false;
    wf.nodes = wf.nodes.filter(function (x) { return x.id !== nodeId; });
    wf.edges = (wf.edges || []).filter(function (e) { return e.from !== nodeId && e.to !== nodeId; });
    wf.updatedAt = new Date().toISOString();
    addAudit("删除节点", wf.title + " · " + n.label, "delete");
    save(); emit("wf-node-delete");
    return true;
  }

  function addWfEdge(wfId, data) {
    var wf = findWorkflow(wfId);
    if (!wf || !data || !data.from || !data.to || data.from === data.to) return null;
    var ids = wf.nodes.map(function (n) { return n.id; });
    if (ids.indexOf(data.from) === -1 || ids.indexOf(data.to) === -1) return null;
    var dup = wf.edges.some(function (e) { return e.from === data.from && e.to === data.to; });
    if (dup) return null;
    var edge = { id: uid("we"), from: data.from, to: data.to, label: String(data.label || "") };
    wf.edges.push(edge);
    wf.updatedAt = new Date().toISOString();
    addAudit("新增连线", wf.title, "create");
    save(); emit("wf-edge-add");
    return edge;
  }

  function updateWfEdge(wfId, edgeId, patch) {
    var wf = findWorkflow(wfId);
    if (!wf) return null;
    var e = (wf.edges || []).filter(function (x) { return x.id === edgeId; })[0];
    if (!e) return null;
    if (patch && patch.label !== undefined) e.label = String(patch.label || "");
    wf.updatedAt = new Date().toISOString();
    save(); emit("wf-edge-update");
    return e;
  }

  function deleteWfEdge(wfId, edgeId) {
    var wf = findWorkflow(wfId);
    if (!wf) return false;
    var before = wf.edges.length;
    wf.edges = wf.edges.filter(function (x) { return x.id !== edgeId; });
    if (wf.edges.length === before) return false;
    wf.updatedAt = new Date().toISOString();
    addAudit("删除连线", wf.title, "delete");
    save(); emit("wf-edge-delete");
    return true;
  }

  /* ------------------------------ 规格手册操作 ------------------------------ */
  function specNodes() { ensureSpecs(state); return state.specs; }
  function findSpec(id) { return specNodes().filter(function (n) { return n.id === id; })[0] || null; }
  function specChildren(parentId) {
    var pid = parentId || null;
    return specNodes().filter(function (n) { return (n.parentId || null) === pid; })
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)); });
  }
  function specRoots() { return specChildren(null); }
  function specPath(id) {
    var out = [], cur = findSpec(id), guard = 0;
    while (cur && guard++ < 12) { out.unshift(cur); cur = cur.parentId ? findSpec(cur.parentId) : null; }
    return out;
  }
  function specDescendants(id) {
    var out = [];
    (function walk(pid) {
      specChildren(pid).forEach(function (n) { out.push(n); if (n.kind === "category") walk(n.id); });
    })(id);
    return out;
  }
  function specSiblingsMaxOrder(parentId) {
    var max = -1;
    specChildren(parentId).forEach(function (n) { if ((n.order || 0) > max) max = n.order || 0; });
    return max;
  }

  function addSpecNode(data) {
    data = data || {};
    ensureSpecs(state);
    var parentId = data.parentId || null;
    var kind = data.kind === "entry" ? "entry" : "category";
    if (parentId) {
      var parent = findSpec(parentId);
      if (!parent) return null;
      if (parent.kind !== "category") return null;
      /* 条目下不能再挂节点，分类下可以继续挂分类/条目 */
    }
    var node = {
      id: uid("sp"),
      kind: kind,
      name: String(data.name || "").trim() || (kind === "entry" ? "未命名条目" : "未命名分类"),
      icon: kind === "category" ? (data.icon || (parentId ? "folder" : "folder")) : "",
      parentId: parentId,
      content: String(data.content || ""),
      tags: Array.isArray(data.tags) ? data.tags.slice(0, 8) : [],
      order: specSiblingsMaxOrder(parentId) + 1,
      updatedAt: new Date().toISOString()
    };
    state.specs.push(node);
    addAudit("新增" + (kind === "entry" ? "规范条目" : "规范分类"), node.name, "create");
    save(); emit("spec-add");
    return node;
  }

  function updateSpecNode(id, patch) {
    var n = findSpec(id);
    if (!n) return null;
    if (patch) {
      if (patch.name !== undefined) n.name = String(patch.name).trim() || n.name;
      if (patch.content !== undefined) n.content = String(patch.content || "");
      if (patch.icon !== undefined && n.kind === "category") n.icon = String(patch.icon || "folder");
      if (Array.isArray(patch.tags)) n.tags = patch.tags.slice(0, 8);
    }
    n.updatedAt = new Date().toISOString();
    addAudit("编辑" + (n.kind === "entry" ? "规范条目" : "规范分类"), n.name, "update");
    save(); emit("spec-update");
    return n;
  }

  function deleteSpecNode(id) {
    var n = findSpec(id);
    if (!n) return 0;
    var doomed = [id].concat(specDescendants(id).map(function (x) { return x.id; }));
    state.specs = state.specs.filter(function (x) { return doomed.indexOf(x.id) === -1; });
    addAudit("删除" + (n.kind === "entry" ? "规范条目" : "规范分类"), n.name + (doomed.length > 1 ? "（含 " + (doomed.length - 1) + " 项下级）" : ""), "delete");
    save(); emit("spec-delete");
    return doomed.length;
  }

  function moveSpecNode(id, parentId) {
    var n = findSpec(id);
    if (!n) return false;
    parentId = parentId || null;
    if (parentId === id) return false;
    if (parentId) {
      var p = findSpec(parentId);
      if (!p || p.kind !== "category") return false;
      /* 不能移动到自己的后代里 */
      var anc = specPath(parentId);
      if (anc.some(function (a) { return a.id === id; })) return false;
    }
    n.parentId = parentId;
    n.order = specSiblingsMaxOrder(parentId) + 1;
    n.updatedAt = new Date().toISOString();
    addAudit("移动规范节点", n.name, "update");
    save(); emit("spec-move");
    return true;
  }

  function specStats() {
    var list = specNodes();
    var cats = list.filter(function (n) { return n.kind !== "entry"; }).length;
    return { total: list.length, categories: cats, entries: list.length - cats };
  }

  /* ------------------------------ 工具函数 ------------------------------ */
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function uid(prefix) { return (prefix || "id") + "-" + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6); }
  function dayKey(d) { var x = new Date(d); return x.getFullYear() + "-" + (x.getMonth() + 1) + "-" + x.getDate(); }

  /* 旧缓存迁移：品牌更名（旧品牌 -> 像素工作台）与旧星空配色 -> 田园粉彩 */
  var LEGACY_NAMES = [["像素工作台", "像素工作台 \u5de5\u4f5c\u53f0"], ["我的工作室", "像素工作台 \u5de5\u4f5c\u5ba4"], ["站长", "站长"]];
  var LEGACY_COLORS = [["#7c8cff", "#ff9ec0"], ["#35d0ba", "#7fdcb6"], ["#f5b759", "#ffcf7a"], ["#f2637e", "#ff8fb6"], ["#b18cfa", "#c9b0ff"], ["#56b8f5", "#8fd0f5"]];
  function migrateState(st) {
    try {
      var s = JSON.stringify(st);
      LEGACY_NAMES.forEach(function (p) { s = s.split(p[0]).join(p[1]); });
      LEGACY_COLORS.forEach(function (p) { s = s.split(p[0]).join(p[1]); });
      var out = JSON.parse(s);
      if (out.user) {
        delete out.user.role;
        out.user.title = out.user.title || "独立创作者";
        if (typeof out.user.avatar !== "string") out.user.avatar = "";
        if (!out.user.avatarTone) out.user.avatarTone = "a1";
        out.user.initials = out.user.initials || (out.user.name || "IA").slice(0, 2).toUpperCase();
      }
      out.members = [{ id: "u-lin", name: "站长", initials: "站", color: "a1" }];
      out.settings = out.settings || {};
      var aiDefaults = { enabled: false, provider: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "", model: "gpt-4o-mini", temperature: 0.4, maxTokens: 1200, systemPrompt: "", allowWrite: true };
      out.settings.ai = Object.assign(aiDefaults, out.settings.ai || {});
      /* 旧缓存补上「每日任务」首屏模块（插在待办之前） */
      if (!Array.isArray(out.settings.dashboardWidgets)) out.settings.dashboardWidgets = clone(SEED.settings.dashboardWidgets);
      if (out.settings.dashboardWidgets.indexOf("daily") === -1) {
        var dwIdx = out.settings.dashboardWidgets.indexOf("tasks");
        out.settings.dashboardWidgets.splice(dwIdx === -1 ? out.settings.dashboardWidgets.length : dwIdx, 0, "daily");
      }
      if (!Array.isArray(out.settings.hiddenWidgets)) out.settings.hiddenWidgets = [];
      if (!Array.isArray(out.chat) || !out.chat.length) {
        out.chat = [{ id: "msg-welcome", role: "assistant", text: "我是你的工作台助手。配置 API 后，我可以直接帮你新建任务、推进企划进度、整理待办。", actions: [], time: new Date().toISOString() }];
      }
      (out.plans || []).forEach(function (p) { p.owner = "站长"; p.members = ["站长"]; });
      (out.tasks || []).forEach(function (t) { t.assignee = "站长"; });
      (out.activities || []).forEach(function (a) {
        if (a.who && a.who !== "系统" && a.who !== "站长") { a.who = "站长"; a.initials = "IA"; a.color = "a1"; }
        if (a.who === "站长") a.initials = "IA";
      });
      (out.docs || []).forEach(function (d) { if (d.author && d.author !== "系统") d.author = "站长"; });
      (out.deploys || []).forEach(function (d) { if (d.by) d.by = "站长"; });
      (out.audit || []).forEach(function (a) { if (a.who && a.who !== "系统") a.who = "站长"; });
      (out.activities || []).forEach(function (a) { if (a.who === "站长") a.initials = "IA"; });
      if (out.user && out.user.name === "站长") out.user.initials = "IA";
      if (!out.themeMigrated) { out.theme = "light"; out.themeMigrated = true; }
      out = ensureSpaces(out);
      out = ensureWorlds(out, true);
      out = ensureDaily(out);
      out = ensureTasks(out);
      out = ensurePlans(out);
      out = ensureWorkflows(out);
      out = ensureSpecs(out);
      if (out.ui && !out.ui.planKind) out.ui.planKind = "all";
      if (out.ui && !out.ui.wfTab) out.ui.wfTab = "process";
      if (out.ui && out.ui.wfId === undefined) out.ui.wfId = null;
      if (out.ui && out.ui.wfSel === undefined) out.ui.wfSel = null;
      if (out.ui && out.ui.spSel === undefined) out.ui.spSel = null;
      if (out.ui && out.ui.spOpen === undefined) out.ui.spOpen = null;
      Object.keys(out.spaces || {}).forEach(function (id) {
        var sp = out.spaces[id];
        if (!sp) return;
        ensureWorlds(sp, true);
        ensureDaily(sp);
        ensureTasks(sp);
        ensurePlans(sp);
        ensureWorkflows(sp);
        ensureSpecs(sp);
      });
      return out;
    } catch (e) { return st; }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return migrateState(clone(SEED));
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== VERSION) return migrateState(clone(SEED));
      // 与最新种子做浅层补全，避免旧缓存缺字段
      var merged = Object.assign(clone(SEED), parsed);
      merged.settings = Object.assign(clone(SEED.settings), parsed.settings || {});
      merged.metrics = Object.assign(clone(SEED.metrics), parsed.metrics || {});
      merged.user = Object.assign(clone(SEED.user), parsed.user || {});
      merged.ui = Object.assign(clone(SEED.ui), parsed.ui || {});
      return migrateState(merged);
    } catch (e) {
      console.warn("[store] 缓存解析失败，已回退到种子数据", e);
      return migrateState(clone(SEED));
    }
  }

  var state = migrateState(clone(SEED));
  var listeners = [];
  var saveTimer = null;
  var bootFlag = { fromCache: false, corrupted: false };

  /* ---------------------- 服务端模式：业务数据只存后端 ---------------------- */
  /* 浏览器里只保留内存态；写入统一 PUT /api/state，不再写 localStorage。 */
  var REMOTE = { enabled: false, timer: null, inflight: false, pending: false, rev: 0, retry: 0 };

  function serverMode() { return REMOTE.enabled; }

  /* 静态模式（file:// 或 python -m http.server）下从 localStorage 恢复 */
  function hydrateLocal() {
    state = load();
    bootFlag.fromCache = !!localStorage.getItem(KEY);
    return state;
  }

  /* 服务端模式：用 GET /api/bootstrap 的结果覆盖内存态 */
  function hydrateRemote(payload) {
    REMOTE.enabled = true;
    REMOTE.rev = (payload && payload.rev) || 0;
    var saved = payload && payload.state ? payload.state : {};
    state = migrateState(Object.assign(clone(SEED), saved));
    state.version = VERSION;
    if (payload && payload.user) state.user = Object.assign({}, state.user, payload.user);
    bootFlag.fromCache = true;
    return state;
  }

  function flushRemote() {
    if (!REMOTE.enabled || !WS.api) return;
    if (REMOTE.inflight) { REMOTE.pending = true; return; }
    REMOTE.inflight = true;
    REMOTE.pending = false;
    var payload;
    try { payload = JSON.parse(JSON.stringify(state)); } catch (e) { REMOTE.inflight = false; return; }
    WS.api.put("/api/state", { state: payload }).then(function (res) {
      REMOTE.inflight = false;
      REMOTE.rev = (res && res.rev) || REMOTE.rev;
      REMOTE.retry = 0;
      if (REMOTE.pending) flushRemote();
    }).catch(function (err) {
      REMOTE.inflight = false;
      if (err && err.status === 401) { if (WS.api && WS.api.onUnauthorized) WS.api.onUnauthorized(); return; }
      REMOTE.retry += 1;
      console.warn("[store] 保存到服务端失败（第 " + REMOTE.retry + " 次）", err);
      if (WS.ui && WS.ui.toast) WS.ui.toast("保存到服务端失败，正在重试…", "warn");
      setTimeout(flushRemote, Math.min(8000, 1200 * REMOTE.retry));
    });
  }

  function remoteSave() {
    REMOTE.pending = true;
    clearTimeout(REMOTE.timer);
    REMOTE.timer = setTimeout(flushRemote, 300);
  }

  function flushRemoteNow() {
    REMOTE.pending = true;
    clearTimeout(REMOTE.timer);
    flushRemote();
  }

  function save() {
    if (REMOTE.enabled) { remoteSave(); return; }
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("[store] 持久化失败（可能超出配额）", e);
      if (WS.ui && WS.ui.toast) WS.ui.toast("本地缓存写入失败，当前修改仅保留在内存中", "warn");
    }
  }
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 220);
  }
  function emit(reason) {
    listeners.forEach(function (fn) {
      try { fn(state, reason); } catch (e) { console.error("[store] listener error", e); }
    });
  }

  /* 单人工作空间：没有角色与协作者，所有操作都可执行 */
  function can() { return true; }

  function addAudit(action, target, type) {
    state.audit.unshift({
      id: uid("au"), who: state.user.name, action: action, target: target,
      time: new Date().toISOString(), type: type || "update"
    });
    state.audit = state.audit.slice(0, 120);
  }

  /* ------------------------------ 工作空间操作 ------------------------------ */
  function currentSpace() {
    return state.workspaces.filter(function (w) { return w.id === state.workspace.id; })[0] || state.workspaces[0];
  }

  /* 切换空间：先把当前空间的数据快照存回，再载入目标空间的数据 */
  function switchSpace(id) {
    if (!id || id === state.workspace.id) return false;
    var target = state.workspaces.filter(function (w) { return w.id === id; })[0];
    if (!target) return false;
    state.spaces[state.workspace.id] = snapshotSpace(state);
    if (!state.spaces[id]) state.spaces[id] = emptySpace();
    applySpace(state, state.spaces[id]);
    ensureWorlds(state, true);
    ensureDaily(state);
    ensureTasks(state);
    ensurePlans(state);
    ensureWorkflows(state);
    ensureSpecs(state);
    state.spaces[id] = snapshotSpace(state);
    state.workspace.id = target.id;
    state.workspace.name = target.name;
    addAudit("切换工作空间", target.name, "update");
    save();
    emit("workspace-change");
    return true;
  }

  function createSpace(name, desc, mode) {
    name = String(name || "").trim();
    if (!name) throw new Error("请填写工作空间名称");
    if (name.length > 24) throw new Error("名称最多 24 个字");
    var dup = state.workspaces.some(function (w) { return w.name === name; });
    if (dup) throw new Error("已有同名工作空间，换个名字吧");
    var id = uid("ws");
    var copy = mode === "copy";
    state.spaces[id] = copy ? snapshotSpace(state) : emptySpace();
    var entry = {
      id: id,
      name: name,
      desc: String(desc || "").trim() || (copy ? "复制自「" + state.workspace.name + "」" : "新建的空白空间"),
      createdAt: new Date().toISOString()
    };
    state.workspaces.push(entry);
    addAudit("新建工作空间", name, "create");
    switchSpace(id);
    return entry;
  }

  function renameSpace(id, name, desc) {
    var entry = state.workspaces.filter(function (w) { return w.id === id; })[0];
    if (!entry) return false;
    name = String(name || "").trim();
    if (!name) throw new Error("请填写工作空间名称");
    if (name.length > 24) throw new Error("名称最多 24 个字");
    var dup = state.workspaces.some(function (w) { return w.name === name && w.id !== id; });
    if (dup) throw new Error("已有同名工作空间，换个名字吧");
    entry.name = name;
    if (desc !== undefined) entry.desc = String(desc || "").trim() || entry.desc || "工作空间";
    if (state.workspace.id === id) state.workspace.name = name;
    addAudit("重命名工作空间", name, "update");
    save();
    emit("workspace-rename");
    return true;
  }

  function deleteSpace(id) {
    if (state.workspaces.length <= 1) return false;
    var entry = state.workspaces.filter(function (w) { return w.id === id; })[0];
    if (!entry) return false;
    var wasCurrent = state.workspace.id === id;
    if (wasCurrent) {
      var next = state.workspaces.filter(function (w) { return w.id !== id; })[0];
      switchSpace(next.id);
    }
    state.workspaces = state.workspaces.filter(function (w) { return w.id !== id; });
    delete state.spaces[id];
    addAudit("删除工作空间", entry.name, "delete");
    save();
    emit("workspace-delete");
    return true;
  }

  /* ------------------------------ 每日任务操作 ------------------------------ */
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  /* 返回 YYYY-MM-DD（今天 offset=0） */
  function dayId(offset) {
    var d = new Date();
    d.setDate(d.getDate() + (offset || 0));
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function dailyLog(day, create) {
    ensureDaily(state);
    day = day || dayId(0);
    if (!state.daily.logs[day]) {
      if (!create) return { day: day, done: [], items: [] };
      state.daily.logs[day] = { done: [], items: [] };
    }
    return state.daily.logs[day];
  }

  function dailyStats(day) {
    day = day || dayId(0);
    var log = dailyLog(day, false);
    var habits = state.daily.habits || [];
    var done = log.done || [];
    var items = log.items || [];
    var habitsDone = habits.filter(function (h) { return done.indexOf(h.id) !== -1; }).length;
    var itemsDone = items.filter(function (i) { return i.done; }).length;
    var total = habits.length + items.length;
    var completed = habitsDone + itemsDone;
    return {
      day: day, total: total, completed: completed,
      pct: total ? Math.round((completed / total) * 100) : 0,
      habitsDone: habitsDone, habitTotal: habits.length,
      itemsDone: itemsDone, itemTotal: items.length,
      isEmpty: total === 0, allDone: total > 0 && completed === total
    };
  }

  /* 最近 n 天（旧 → 新） */
  function dailySeries(n) {
    n = n || 7;
    var list = [];
    for (var i = n - 1; i >= 0; i--) list.push(dailyStats(dayId(-i)));
    return list;
  }

  /* 连续完成天数：今天还没完成不算断，从昨天开始数 */
  function dailyStreak() {
    var streak = 0;
    for (var i = 0; i < 120; i++) {
      var d = dailyStats(dayId(-i));
      if (d.completed > 0) streak++;
      else if (i === 0) continue;
      else break;
    }
    return streak;
  }

  function dailyWeek() {
    var list = dailySeries(7), c = 0, t = 0;
    list.forEach(function (d) { c += d.completed; t += d.total; });
    return { list: list, completed: c, total: t, pct: t ? Math.round((c / t) * 100) : 0 };
  }

  function toggleDailyItem(day, id) {
    var log = dailyLog(day, true);
    var it = log.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return false;
    it.done = !it.done;
    it.doneAt = it.done ? new Date().toISOString() : null;
    addAudit(it.done ? "完成每日任务" : "取消完成每日任务", it.text, "task");
    saveSoon();
    emit("daily-toggle");
    return true;
  }

  function addDailyItem(day, text) {
    text = String(text || "").replace(/\s+/g, " ").trim();
    if (!text) return null;
    var log = dailyLog(day, true);
    var exists = log.items.some(function (x) { return x.text === text; });
    if (exists) return null;
    var it = { id: uid("di"), text: text.slice(0, 60), done: false, createdAt: new Date().toISOString() };
    log.items.push(it);
    addAudit("添加每日任务", it.text, "create");
    saveSoon();
    emit("daily-add");
    return it;
  }

  function removeDailyItem(day, id) {
    var log = dailyLog(day, true);
    var it = log.items.filter(function (x) { return x.id === id; })[0];
    log.items = log.items.filter(function (x) { return x.id !== id; });
    addAudit("删除每日任务", (it && it.text) || id, "delete");
    saveSoon();
    emit("daily-remove");
    return true;
  }

  function toggleHabit(day, id) {
    var log = dailyLog(day, true);
    var i = log.done.indexOf(id);
    var h = (state.daily.habits || []).filter(function (x) { return x.id === id; })[0];
    if (i === -1) log.done.push(id); else log.done.splice(i, 1);
    addAudit(i === -1 ? "完成每日习惯" : "取消每日习惯", (h && h.title) || "习惯", "habit");
    saveSoon();
    emit("daily-habit");
    return true;
  }

  function addHabit(title) {
    title = String(title || "").replace(/\s+/g, " ").trim();
    if (!title) return null;
    var dup = (state.daily.habits || []).some(function (h) { return h.title === title; });
    if (dup) return null;
    var h = { id: uid("h"), title: title.slice(0, 30), icon: "sparkles" };
    ensureDaily(state).daily.habits.push(h);
    addAudit("添加每日习惯", h.title, "create");
    saveSoon();
    emit("daily-habit-add");
    return h;
  }

  function removeHabit(id) {
    var h = (state.daily.habits || []).filter(function (x) { return x.id === id; })[0];
    state.daily.habits = (state.daily.habits || []).filter(function (x) { return x.id !== id; });
    Object.keys(state.daily.logs || {}).forEach(function (k) {
      var log = state.daily.logs[k];
      log.done = (log.done || []).filter(function (x) { return x !== id; });
    });
    addAudit("删除每日习惯", (h && h.title) || id, "delete");
    saveSoon();
    emit("daily-habit-remove");
    return true;
  }

  /* 把 fromDay 里没完成的清单项带到 toDay（按文本去重） */
  function carryUnfinished(fromDay, toDay) {
    var src = dailyLog(fromDay, false);
    var dst = dailyLog(toDay, true);
    var seen = {};
    dst.items.forEach(function (x) { seen[x.text] = true; });
    var n = 0;
    (src.items || []).forEach(function (it) {
      if (it.done || seen[it.text]) return;
      dst.items.push({ id: uid("di"), text: it.text, done: false, createdAt: new Date().toISOString(), carried: true });
      n++;
    });
    if (n) {
      addAudit("带入未完成任务", n + " 项 → " + toDay, "create");
      saveSoon();
      emit("daily-carry");
    }
    return n;
  }

  function todayTasks() {
    var t = new Date();
    return state.tasks.filter(function (x) {
      var d = new Date(x.due);
      return x.status !== "done" && d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
    });
  }
  function overdueTasks() {
    var t = Date.now();
    return state.tasks.filter(function (x) { return x.status !== "done" && new Date(x.due).getTime() < t; });
  }

  /* ------------------------------ 派生统计（全局关联） ------------------------------
     原则：所有「数字」都从 state.tasks / state.plans / state.daily 实时推导，
     不在操作时写入计数器 —— 只保留一份事实数据，避免多个副本彼此不一致。
     视图重渲染时重新调用这些函数即可拿到最新结果。 */
  function startOfDay(offset) {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + (offset || 0));
    return d.getTime();
  }
  function doneBetween(fromTs, toTs) {
    return state.tasks.filter(function (t) {
      if (t.status !== "done" || !t.doneAt) return false;
      var ts = new Date(t.doneAt).getTime();
      return ts >= fromTs && ts < toTs;
    }).length;
  }
  /* 最近 7 天（含今天）完成数 —— 工作台 KPI「本周完成」 */
  function weekDone() { return doneBetween(startOfDay(-6), Date.now() + 60000); }
  /* 上一个 7 天完成数 —— 用于算环比 */
  function weekDonePrev() { return doneBetween(startOfDay(-13), startOfDay(-6)); }
  /* 近 n 天逐日完成数（旧 → 新） —— 用于 sparkline */
  function weekDoneSeries(n) {
    n = n || 10;
    var out = [];
    for (var i = n - 1; i >= 0; i--) out.push(doneBetween(startOfDay(-i), startOfDay(-i + 1)));
    return out;
  }
  function isTaskOverdue(t) {
    if (!t || t.status === "done" || t.status === "paused") return false;
    return new Date(t.due).getTime() < Date.now();
  }
  /* 单个企划的任务统计（替代 plan.tasks 计数器） */
  function planStats(planId) {
    var list = state.tasks.filter(function (t) { return t.planId === planId; });
    var st = { total: list.length, done: 0, doing: 0, review: 0, blocked: 0, paused: 0, todo: 0, overdue: 0 };
    list.forEach(function (t) {
      if (st[t.status] === undefined) st[t.status] = 0;
      st[t.status] += 1;
      if (isTaskOverdue(t)) st.overdue += 1;
    });
    st.open = st.total - st.done;
    st.pct = st.total ? Math.round((st.done / st.total) * 100) : 0;
    return st;
  }
  /* ------------------- 任务三级结构：总任务 → 分任务 → 子任务 ------------------- */
  /* 进度不落盘、不手填：全部由「已完成叶子任务 / 叶子任务总数」实时派生 */
  var TASK_MAX_DEPTH = 2;

  function taskById(id) {
    return state.tasks.filter(function (t) { return t.id === id; })[0] || null;
  }
  function taskChildren(id) {
    return state.tasks.filter(function (t) { return t.parentId === id; });
  }
  function taskDepth(id) {
    var depth = 0, cur = taskById(id), guard = 0;
    while (cur && cur.parentId && guard < 16) {
      depth += 1;
      cur = taskById(cur.parentId);
      guard += 1;
    }
    return depth;
  }
  /* 叶子任务：没有下级任务的任务；进度按叶子统计，避免父任务重复计数 */
  function taskLeaves(id) {
    var out = [];
    (function walk(pid) {
      var kids = taskChildren(pid);
      if (!kids.length) {
        var self = taskById(pid);
        if (self) out.push(self);
        return;
      }
      kids.forEach(function (k) { walk(k.id); });
    })(id);
    return out;
  }
  /* 进度：{done,total,pct,isLeaf}；叶子任务 done/total = 0|1/1 */
  function taskProgress(id) {
    var t = taskById(id);
    if (!t) return { done: 0, total: 0, pct: 0, isLeaf: true };
    var kids = taskLeaves(id);
    if (kids.length <= 1 && kids[0] && kids[0].id === id) {
      var d = t.status === "done" ? 1 : 0;
      return { done: d, total: 1, pct: d ? 100 : 0, isLeaf: true };
    }
    var done = kids.filter(function (k) { return k.status === "done"; }).length;
    return { done: done, total: kids.length, pct: kids.length ? Math.round((done / kids.length) * 100) : 0, isLeaf: false };
  }
  function taskDescendants(id) {
    var out = [];
    (function walk(pid) {
      taskChildren(pid).forEach(function (k) {
        out.push(k);
        walk(k.id);
      });
    })(id);
    return out;
  }
  function taskRoots() {
    return state.tasks.filter(function (t) { return !t.parentId; });
  }
  /* 删除任务及其所有下级任务 */
  function deleteTaskTree(id) {
    var ids = [id].concat(taskDescendants(id).map(function (t) { return t.id; }));
    state.tasks = state.tasks.filter(function (t) { return ids.indexOf(t.id) === -1; });
    return ids.length;
  }

  /* 全局任务统计 —— 工作台 / 任务页 / 企划页 / AI 共用 */
  function taskStats() {    var st = {
      total: state.tasks.length, done: 0, doing: 0, review: 0, blocked: 0, paused: 0, todo: 0,
      overdue: 0, today: 0, doneThisWeek: weekDone(), doneLastWeek: weekDonePrev(),
      projects: { game: { total: 0, done: 0 }, animation: { total: 0, done: 0 }, infra: { total: 0, done: 0 } },
      categories: {}
    };
    var todayKey = dayKey(new Date());
    state.tasks.forEach(function (t) {
      if (st[t.status] === undefined) st[t.status] = 0;
      st[t.status] += 1;
      var pj = st.projects[t.project];
      if (pj) { pj.total += 1; if (t.status === "done") pj.done += 1; }
      if (!st.categories[t.category]) st.categories[t.category] = { total: 0, done: 0 };
      st.categories[t.category].total += 1;
      if (t.status === "done") st.categories[t.category].done += 1;
      if (isTaskOverdue(t)) st.overdue += 1;
      if (t.status !== "done" && dayKey(t.due) === todayKey) st.today += 1;
    });
    st.donePct = st.total ? Math.round((st.done / st.total) * 100) : 0;
    return st;
  }

  /* 模拟自动刷新：轻微数据漂移 + 刷新时间，全部为可预测的小幅变化 */
  /* ------------------------------ 本地存储占用 ------------------------------
     配额不再写死成百分比，而是读取真实的 localStorage 占用实时计算。 */
  var STORAGE_CAP = 5 * 1024 * 1024; // 浏览器常见上限 5MB / 源
  function storageBytes() {
    try {
      var raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : "";
      var text = raw || (typeof JSON !== "undefined" ? JSON.stringify(state) : "");
      return text ? text.length * 2 : 0; // localStorage 以 UTF-16 存储
    } catch (e) { return 0; }
  }
  function storagePct() {
    return Math.min(100, Math.round((storageBytes() / STORAGE_CAP) * 1000) / 10);
  }

  function refresh(silent) {
    var m = state.metrics;
    var last = function (arr) { return arr[arr.length - 1]; };
    function drift(v, lo, hi, step) {
      var n = v + (Math.random() * 2 - 1) * step;
      return Math.round(Math.max(lo, Math.min(hi, n)));
    }
    m.cpuHistory.push(drift(last(m.cpuHistory), 40, 95, 6)); m.cpuHistory = m.cpuHistory.slice(-12);
    m.latencyHistory.push(drift(last(m.latencyHistory), 140, 420, 25)); m.latencyHistory = m.latencyHistory.slice(-12);
    state.servers.forEach(function (s) {
      s.cpu = drift(s.cpu, 20, 96, 7);
      s.mem = drift(s.mem, 25, 92, 5);
      s.net = drift(s.net, 8, 80, 9);
    });
    m.lastRefresh = new Date().toISOString();
    state.settings.lastAutoRefresh = m.lastRefresh;
    saveSoon();
    emit(silent ? "silent-refresh" : "refresh");
  }

  function reset() {
    state = ensureWorlds(ensureSpaces(clone(SEED)), true);
    ensureDaily(state);
    ensureTasks(state);
    ensurePlans(state);
    ensureWorkflows(state);
    ensureSpecs(state);
    Object.keys(state.spaces || {}).forEach(function (id) {
      var sp = state.spaces[id];
      ensureWorlds(sp, true);
      ensureDaily(sp);
      ensureTasks(sp);
      ensurePlans(sp);
      ensureWorkflows(sp);
      ensureSpecs(sp);
    });
    state.metrics.lastRefresh = new Date().toISOString();
    save();
    emit("reset");
  }

  function exportData() {
    state.spaces[state.workspace.id] = snapshotSpace(state);
    return JSON.stringify({ app: "pixel-workstation", version: VERSION, exportedAt: new Date().toISOString(), state: state }, null, 2);
  }
  function importData(text) {
    var parsed = JSON.parse(text);
    var next = parsed && parsed.state ? parsed.state : parsed;
    if (!next || !next.plans || !next.tasks) throw new Error("数据结构不匹配：缺少 plans / tasks");
    state = migrateState(Object.assign(clone(SEED), next));
    state.version = VERSION;
    save();
    emit("import");
  }

  /* ------------------------------ 通用 CRUD ------------------------------ */
  var store = {
    SEED: SEED,
    get state() { return state; },
    VERSION: VERSION,
    can: can,
    addAudit: addAudit,
    currentSpace: currentSpace,
    switchSpace: switchSpace,
    createSpace: createSpace,
    renameSpace: renameSpace,
    deleteSpace: deleteSpace,
    SPACE_KEYS: SPACE_KEYS,
    dayId: dayId,
    dailyLog: dailyLog,
    dailyStats: dailyStats,
    dailySeries: dailySeries,
    dailyStreak: dailyStreak,
    dailyWeek: dailyWeek,
    toggleDailyItem: toggleDailyItem,
    addDailyItem: addDailyItem,
    removeDailyItem: removeDailyItem,
    toggleHabit: toggleHabit,
    addHabit: addHabit,
    removeHabit: removeHabit,
    carryUnfinished: carryUnfinished,
    todayTasks: todayTasks,
    overdueTasks: overdueTasks,
    refresh: refresh,
    reset: reset,
    save: save,
    serverMode: serverMode,
    hydrateLocal: hydrateLocal,
    hydrateRemote: hydrateRemote,
    flushRemote: flushRemoteNow,
    saveSoon: saveSoon,
    emit: emit,
    exportData: exportData,
    importData: importData,
    uid: uid,
    dayKey: dayKey,
    boot: bootFlag,
    subscribe: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
    },
    set: function (mutator) {
      if (typeof mutator === "function") mutator(state);
      saveSoon();
      emit("set");
    },
    commit: function (reason) {
      save();
      emit(reason || "commit");
    },
    WORKFLOW_KINDS: WORKFLOW_KINDS,
    PROCESS_NODE_KINDS: PROCESS_NODE_KINDS,
    SCRIPT_NODE_KINDS: SCRIPT_NODE_KINDS,
    nodeKindsOf: nodeKindsOf,
    findWorkflow: findWorkflow,
    addWorkflow: addWorkflow,
    updateWorkflow: updateWorkflow,
    deleteWorkflow: deleteWorkflow,
    addWfNode: addWfNode,
    updateWfNode: updateWfNode,
    deleteWfNode: deleteWfNode,
    addWfEdge: addWfEdge,
    updateWfEdge: updateWfEdge,
    deleteWfEdge: deleteWfEdge,
    findSpec: findSpec,
    specNodes: specNodes,
    specChildren: specChildren,
    specRoots: specRoots,
    specPath: specPath,
    specDescendants: specDescendants,
    addSpecNode: addSpecNode,
    updateSpecNode: updateSpecNode,
    deleteSpecNode: deleteSpecNode,
    moveSpecNode: moveSpecNode,
    specStats: specStats,
    findPlan: function (id) { return state.plans.filter(function (p) { return p.id === id; })[0] || null; },
    findTask: function (id) { return state.tasks.filter(function (t) { return t.id === id; })[0] || null; },
    findDoc: function (id) { return state.docs.filter(function (d) { return d.id === id; })[0] || null; },
    findWorld: function (id) { return state.worldview.filter(function (w) { return w.id === id; })[0] || null; },
    findMedia: function (id) { return state.media.filter(function (m) { return m.id === id; })[0] || null; },
    member: function (name) {
      return state.members.filter(function (m) { return m.name === name; })[0] || { name: name, initials: (name || "?")[0], color: "a1" };
    },
    toggleTask: function (id) {
      var t = store.findTask(id);
      if (!t) return;
      if (t.status === "done") { t.status = "todo"; delete t.doneAt; }
      else { t.status = "done"; t.doneAt = new Date().toISOString(); }
      addAudit(t.status === "done" ? "完成任务" : "重新打开任务", t.title, "task");
      store.commit("task-toggle");
      return t;
    },
    setTaskStatus: function (id, status) {
      var t = store.findTask(id);
      if (!t) return null;
      if (!contains(TASK_STATUSES, status)) return null;
      if (status === t.status) return t;
      t.status = status;
      if (status === "done") {
        t.doneAt = new Date().toISOString();
      } else {
        delete t.doneAt;
      }
      addAudit(status === "done" ? "完成任务" : "更新任务状态", t.title + " → " + status, "update");
      store.commit("task-status");
      return t;
    },
    TASK_PROJECTS: TASK_PROJECTS,
    TASK_CATEGORIES: TASK_CATEGORIES,
    TASK_STATUSES: TASK_STATUSES,
    TASK_PRIORITIES: TASK_PRIORITIES,
    TASK_TAGS: TASK_TAGS,
    PLAN_KINDS: PLAN_KINDS,
    PLAN_KIND_ORDER: PLAN_KIND_ORDER,
    planKindOf: planKindOf,
    milestoneAdd: function (planId, data) {
      var p = state.plans.filter(function (x) { return x.id === planId; })[0] || null;
      if (!p) return null;
      var m = {
        id: uid("ms"),
        name: String((data && data.name) || "未命名里程碑").trim() || "未命名里程碑",
        date: String((data && data.date) || ""),
        done: !!(data && data.done),
        doneAt: data && data.done ? new Date().toISOString() : null
      };
      p.milestones.push(m);
      p.updatedAt = new Date().toISOString();
      addAudit("新增里程碑", p.short + " · " + m.name, "create");
      store.commit("milestone-add");
      return m;
    },
    milestoneUpdate: function (planId, msId, data) {
      var p = state.plans.filter(function (x) { return x.id === planId; })[0] || null;
      if (!p) return null;
      var m = p.milestones.filter(function (x) { return x.id === msId; })[0];
      if (!m) return null;
      if (data && typeof data.name === "string" && data.name.trim()) m.name = data.name.trim();
      if (data && typeof data.date === "string") m.date = data.date;
      if (data && typeof data.done === "boolean") {
        m.done = data.done;
        m.doneAt = data.done ? (m.doneAt || new Date().toISOString()) : null;
      }
      if (!m.done) delete m.doneAt;
      p.updatedAt = new Date().toISOString();
      addAudit("编辑里程碑", p.short + " · " + m.name, "update");
      store.commit("milestone-update");
      return m;
    },
    milestoneDelete: function (planId, msId) {
      var p = state.plans.filter(function (x) { return x.id === planId; })[0] || null;
      if (!p) return false;
      var m = p.milestones.filter(function (x) { return x.id === msId; })[0];
      if (!m) return false;
      p.milestones = p.milestones.filter(function (x) { return x.id !== msId; });
      p.updatedAt = new Date().toISOString();
      addAudit("删除里程碑", p.short + " · " + m.name, "delete");
      store.commit("milestone-delete");
      return true;
    },
    milestoneToggle: function (planId, msId) {
      var p = state.plans.filter(function (x) { return x.id === planId; })[0] || null;
      if (!p) return null;
      var m = p.milestones.filter(function (x) { return x.id === msId; })[0];
      if (!m) return null;
      m.done = !m.done;
      m.doneAt = m.done ? new Date().toISOString() : null;
      if (!m.done) delete m.doneAt;
      p.updatedAt = new Date().toISOString();
      addAudit(m.done ? "完成里程碑" : "取消里程碑", p.short + " · " + m.name, "update");
      store.commit("milestone-toggle");
      return m;
    },
    markAllRead: function () {
      state.notifications.forEach(function (n) { n.read = true; });
      store.commit("notif-read");
    },
    unreadCount: function () {
      return state.notifications.filter(function (n) { return !n.read; }).length;
    },
    activeAlerts: function () {
      return state.alerts.filter(function (a) { return !a.ack; });
    },
    planTasks: function (planId) {
      return state.tasks.filter(function (t) { return t.planId === planId; });
    },
    weekDone: weekDone,
    weekDonePrev: weekDonePrev,
    weekDoneSeries: weekDoneSeries,
    isTaskOverdue: isTaskOverdue,
    planStats: planStats,
    storageBytes: storageBytes,
    storagePct: storagePct,
    STORAGE_CAP: STORAGE_CAP,
    taskStats: taskStats,
    taskById: taskById,
    taskChildren: taskChildren,
    taskDepth: taskDepth,
    taskLeaves: taskLeaves,
    taskProgress: taskProgress,
    taskDescendants: taskDescendants,
    taskRoots: taskRoots,
    deleteTaskTree: deleteTaskTree,
    TASK_MAX_DEPTH: TASK_MAX_DEPTH
  };

  window.WS.store = store;
})();
