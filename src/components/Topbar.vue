<script setup>
import { computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useSession } from "../stores/session";
import { useShell } from "../stores/shell";

const WS = window.WS;
const router = useRouter();
const route = useRoute();
const session = useSession();
const shell = useShell();

const icon = (name) => WS.ui.icon(name);

const current = computed(() => {
  shell.tick;
  const id = route.params.module || "dashboard";
  return (WS.router.routeMap && WS.router.routeMap[id]) || { id, title: "工作台", group: "概览" };
});

const env = computed(() => {
  shell.tick;
  return (WS.store.state.workspace && WS.store.state.workspace.env) || "prod";
});
const envLabel = computed(() => (env.value === "prod" ? "生产环境" : env.value === "test" ? "测试环境" : "开发环境"));

const unread = computed(() => shell.unread);

const theme = computed(() => {
  shell.tick;
  return WS.store.state.theme || "light";
});

const modeLabel = computed(() => (session.mode === "server" ? "服务端模式" : "本机模式"));

function go(id) { router.push("/" + id); }

function toggleSidebar() { shell.sidebarOpen = !shell.sidebarOpen; }

function envMenu(ev) {
  const ui = WS.ui;
  const items = [["prod", "生产环境"], ["test", "测试环境"], ["dev", "开发环境"]].map(([id, label]) => ({
    text: label,
    icon: env.value === id ? "check" : "globe",
    onClick: () => {
      WS.store.state.workspace.env = id;
      WS.store.commit("env-change");
      ui.toast("环境已切换到「" + label + "」", "ok");
    }
  }));
  ui.menu(ev.currentTarget, items);
}

function manualRefresh(ev) {
  const btn = ev.currentTarget;
  btn.classList.add("spinning");
  try {
    WS.store.refresh(false);
    WS.ui.toast("已刷新数据", "ok");
  } catch (e) {
    WS.ui.toast("刷新失败", "error");
  }
  window.setTimeout(() => btn.classList.remove("spinning"), 500);
}

function openNotifs(ev) {
  const ui = WS.ui;
  const s = WS.store.state;
  const list = (s.notifications || []).slice(0, 12);
  const alerts = (WS.store.activeAlerts ? WS.store.activeAlerts() : []) || [];
  const html =
    '<div class="panel-pop-head"><strong>通知中心</strong><span class="faint">' + list.length + " 条 · " + alerts.length + " 条预警</span></div>" +
    '<div class="panel-pop-body">' +
    (list.length
      ? list.map((n) =>
          '<div class="notif-item' + (n.read ? "" : " unread") + '" data-notif="' + n.id + '">' +
          '<span class="notif-ic">' + icon(n.type === "ci" ? "activity" : n.type === "mention" ? "message" : n.type === "change" ? "refresh" : "bell") + "</span>" +
          '<div class="notif-main"><div class="notif-title">' + ui.esc(n.title) + (n.read ? "" : '<i class="unread-dot"></i>') + "</div>" +
          '<div class="notif-body">' + ui.esc(n.body || "") + "</div>" +
          '<div class="notif-time">' + ui.timeAgo(n.time) + "</div></div></div>"
        ).join("")
      : ui.empty({ icon: "bell", title: "暂时没有通知", size: "sm" })) +
    "</div>" +
    '<div class="panel-pop-foot"><button type="button" class="btn sm ghost" data-readall>全部标为已读</button>' +
    '<button type="button" class="btn sm primary" data-alerts>查看异常预警</button></div>';
  const p = ui.popover(ev.currentTarget, html, { align: "left" });
  p.el.addEventListener("click", (e) => {
    const t = e.target.closest("[data-readall],[data-alerts],[data-notif]");
    if (!t) return;
    if (t.hasAttribute("data-readall")) { WS.store.markAllRead(); p.close(); return; }
    if (t.hasAttribute("data-alerts")) { router.push("/dashboard"); p.close(); return; }
    const id = t.getAttribute("data-notif");
    const n = WS.store.state.notifications.find((x) => x.id === id);
    if (n) { n.read = true; WS.store.commit("notif-open"); }
    p.close();
  });
}

function openHelp() {
  const ui = WS.ui;
  ui.modal({
    title: "帮助与快捷键",
    sub: "几个能省时间的小操作",
    body:
      '<div class="kv-list">' +
      '<div class="kv"><span>命令面板</span><b>Ctrl / ⌘ + K</b></div>' +
      '<div class="kv"><span>全局搜索</span><b>/</b></div>' +
      '<div class="kv"><span>刷新数据</span><b>r</b></div>' +
      '<div class="kv"><span>视图跳转</span><b>g 然后 d / p / t / k / m / w / q …</b></div>' +
      "</div>" +
      '<p class="faint" style="margin-top:12px">数据默认保存在本机服务端（server/data/db.json）；文档放在 content/ 下，素材放在 uploads/ 下。</p>',
    actions: [{ label: "知道了", kind: "primary" }]
  });
}

function logout() {
  const ui = WS.ui;
  if (session.mode !== "server") {
    ui.toast("本机模式无需登录", "info");
    return;
  }
  ui.confirm({ title: "退出登录？", message: "退出后需要重新点击演示登录。", okText: "退出" })
    .then((ok) => { if (ok) session.logout(); });
}
</script>

<template>
  <header class="topbar">
    <button class="icon-btn only-mobile" type="button" aria-label="打开导航" @click="toggleSidebar">
      <span class="ic-wrap" v-html="icon('menu')"></span>
    </button>

    <div class="crumbs" id="crumbs" aria-label="面包屑">
      <span class="crumb-muted">{{ current.group }}</span>
      <span class="crumb-sep">/</span>
      <strong>{{ current.title }}</strong>
    </div>

    <button class="search-trigger" type="button" @click="shell.togglePalette(true)">
      <span class="ic-wrap" v-html="icon('search')"></span>
      <span>搜索页面、企划、任务…</span>
      <kbd>Ctrl K</kbd>
    </button>

    <div class="top-actions">
      <button
        class="env-badge"
        :class="'env-' + env"
        type="button"
        title="切换环境"
        @click="envMenu"
      >
        <span class="env-dot"></span>
        <span>{{ envLabel }}</span>
      </button>

      <span class="mode-chip" :title="modeLabel">{{ modeLabel }}</span>

      <button class="icon-btn" type="button" title="刷新数据" @click="manualRefresh">
        <span class="ic-wrap" v-html="icon('refresh')"></span>
      </button>

      <button class="icon-btn" type="button" :title="theme === 'dark' ? '切换到浅色' : '切换到深色'" @click="session.toggleTheme()">
        <span class="ic-wrap" v-html="icon(theme === 'dark' ? 'sun' : 'moon')"></span>
      </button>

      <button class="icon-btn" type="button" title="AI 助手" @click="go('assistant')">
        <span class="ic-wrap" v-html="icon('sparkles')"></span>
      </button>

      <button class="icon-btn badge-btn" type="button" title="通知" @click="openNotifs">
        <span class="ic-wrap" v-html="icon('bell')"></span>
        <span v-if="unread" class="dot-badge">{{ unread > 9 ? "9+" : unread }}</span>
      </button>

      <button class="icon-btn only-desktop" type="button" title="帮助" @click="openHelp">
        <span class="ic-wrap" v-html="icon('help')"></span>
      </button>

      <button class="icon-btn" type="button" title="设置" @click="go('settings')">
        <span class="ic-wrap" v-html="icon('settings')"></span>
      </button>

      <button class="icon-btn" type="button" title="退出登录" @click="logout">
        <span class="ic-wrap" v-html="icon('logout')"></span>
      </button>
    </div>
  </header>
</template>
