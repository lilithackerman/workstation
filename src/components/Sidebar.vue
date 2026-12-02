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
const iconHtml = (name) => WS.ui.icon(name);

const GROUP_ORDER = ["概览", "执行", "资源", "工具", "管理"];
const MODULE_ORDER = [
  "dashboard", "assistant", "plans", "tasks", "daily", "knowledge",
  "mindmap", "workflow", "specs", "media", "engineering", "notes", "tools", "settings"
];

const groups = computed(() => {
  shell.tick;
  const routes = WS.router.ROUTES || [];
  const byGroup = new Map();
  routes.forEach((r) => {
    const g = r.group || "其他";
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(r);
  });
  const out = [];
  GROUP_ORDER.forEach((g) => {
    const items = byGroup.get(g);
    if (!items || !items.length) return;
    items.sort((a, b) => {
      const ia = MODULE_ORDER.indexOf(a.id);
      const ib = MODULE_ORDER.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    out.push({ name: g, items });
  });
  byGroup.forEach((items, g) => {
    if (!GROUP_ORDER.includes(g)) out.push({ name: g, items });
  });
  return out;
});

const currentId = computed(() => route.params.module || (route.path === "/guest" ? "" : "dashboard"));

const ws = computed(() => {
  shell.tick;
  return WS.store.state.workspace || { name: "我的工作室" };
});
const wsName = computed(() => ws.value.name || "我的工作室");
const wsSub = computed(() => {
  shell.tick;
  const s = WS.store.state;
  const n = (s.plans || []).length;
  return n ? n + " 个企划 · " + s.spaces.length + " 个空间" : "还没有企划，先建一个吧";
});

const user = computed(() => {
  shell.tick;
  return WS.store.state.user || {};
});
const avatarHtml = computed(() => {
  shell.tick;
  return WS.ui.avatar(user.value.name || "PW", "", user.value.avatarTone || "a1");
});

const pct = computed(() => Math.round(shell.storagePct * 10) / 10);
const storageSub = computed(() => (session.mode === "server" ? "服务端数据库 · 本机备份" : "浏览器本机存储 · 5MB 上限"));

function count(id) {
  const c = shell.navCounts || {};
  if (id === "tasks") return c.tasks || 0;
  if (id === "daily") return c.daily || 0;
  return 0;
}

function go(item) {
  router.push("/" + item.id);
  shell.sidebarOpen = false;
}

/* ------------------------------ 工作空间菜单 ------------------------------ */
function spaceMenu(ev) {
  const store = WS.store;
  const cur = store.state.workspace.id;
  const items = (store.state.workspaces || []).map((sp) => ({
    text: sp.name,
    sub: sp.desc || "",
    icon: sp.id === cur ? "check" : "folder",
    onClick: () => {
      if (sp.id === cur) return;
      store.switchSpace(sp.id);
      WS.ui.toast("已切换到「" + sp.name + "」", "ok");
      router.push("/dashboard");
    }
  }));
  items.push({ sep: true });
  items.push({ text: "新建工作空间", icon: "plus", onClick: openCreateSpace });
  items.push({ text: "重命名当前空间", icon: "edit", onClick: openRenameSpace });
  if ((store.state.workspaces || []).length > 1) {
    items.push({ text: "删除当前空间", icon: "trash", danger: true, onClick: removeSpace });
  }
  WS.ui.menu(ev.currentTarget, items);
}

function openCreateSpace() {
  const ui = WS.ui;
  const m = ui.modal({
    title: "新建工作空间",
    sub: "每个空间有独立的企划、任务、文档与素材",
    size: "narrow",
    body:
      '<div class="form-grid">' +
      '<label class="field span-2"><span class="label">空间名称</span>' +
      '<input class="input" id="spName" maxlength="24" placeholder="例如：游戏项目 / 客户 A" /></label>' +
      '<label class="field span-2"><span class="label">一句话描述（可选）</span>' +
      '<input class="input" id="spDesc" maxlength="40" placeholder="这个空间用来放什么" /></label>' +
      "</div>",
    actions: [
      { label: "取消", kind: "ghost" },
      {
        label: "创建", kind: "primary", close: false,
        onClick: function (close) {
          const nameEl = m.body.querySelector("#spName");
          const descEl = m.body.querySelector("#spDesc");
          const name = (nameEl.value || "").trim();
          if (!name) { ui.toast("请填写空间名称", "warn"); nameEl.focus(); return; }
          try {
            WS.store.createSpace(name, (descEl.value || "").trim(), "empty");
            ui.toast("已创建「" + name + "」", "ok");
            close();
            router.push("/dashboard");
            WS.router.render(true);
          } catch (e) { ui.toast(e && e.message ? e.message : "创建失败", "error"); }
        }
      }
    ]
  });
}

function openRenameSpace() {
  const ui = WS.ui;
  const cur = WS.store.state.workspace;
  const m = ui.modal({
    title: "重命名空间",
    size: "narrow",
    body:
      '<div class="form-grid">' +
      '<label class="field span-2"><span class="label">空间名称</span>' +
      '<input class="input" id="spName" maxlength="24" value="' + ui.esc(cur.name) + '" /></label>' +
      '<label class="field span-2"><span class="label">一句话描述</span>' +
      '<input class="input" id="spDesc" maxlength="40" value="' + ui.esc(cur.desc || "") + '" /></label>' +
      "</div>",
    actions: [
      { label: "取消", kind: "ghost" },
      {
        label: "保存", kind: "primary", close: false,
        onClick: function (close) {
          const name = (m.body.querySelector("#spName").value || "").trim();
          if (!name) { ui.toast("请填写空间名称", "warn"); return; }
          try {
            WS.store.renameSpace(cur.id, name, (m.body.querySelector("#spDesc").value || "").trim());
            ui.toast("已保存", "ok");
            close();
            WS.router.render(true);
          } catch (e) { ui.toast(e && e.message ? e.message : "保存失败", "error"); }
        }
      }
    ]
  });
}

function removeSpace() {
  const ui = WS.ui;
  const cur = WS.store.state.workspace;
  ui.confirm({
    title: "删除「" + cur.name + "」？",
    message: "这个空间里的企划、任务、文档、素材会一并删除，且无法恢复。会自动切换到其它空间。",
    okText: "删除空间",
    danger: true
  }).then((ok) => {
    if (!ok) return;
    try {
      WS.store.deleteSpace(cur.id);
      ui.toast("空间已删除", "ok");
      router.push("/dashboard");
      WS.router.render(true);
    } catch (e) { ui.toast(e && e.message ? e.message : "删除失败", "error"); }
  });
}

/* ------------------------------ 用户菜单 ------------------------------ */
function userMenu(ev) {
  const ui = WS.ui;
  const dark = WS.store.state.theme === "dark";
  const items = [
    { text: "编辑个人资料", icon: "user", onClick: () => WS.app && WS.app.openProfile && WS.app.openProfile() },
    { text: dark ? "切换到浅色主题" : "切换到深色主题", icon: dark ? "sun" : "moon", onClick: () => session.toggleTheme() },
    { text: "设置", icon: "settings", onClick: () => router.push("/settings") }
  ];
  if (session.mode === "server") {
    items.push({ sep: true });
    items.push({
      text: "退出登录", icon: "logout", danger: true,
      onClick: () => {
        WS.ui.confirm({ title: "退出登录？", message: "退出后需要重新点击演示登录。", okText: "退出" })
          .then((ok) => { if (ok) session.logout(); });
      }
    });
  }
  ui.menu(ev.currentTarget, items);
}
</script>

<template>
  <aside class="sidebar" id="sidebar" aria-label="主导航">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <svg class="pixel-mascot" viewBox="0 0 32 32" shape-rendering="crispEdges" focusable="false">
          <rect x="14" y="15" width="4" height="14" fill="#57a97a" />
          <rect x="8" y="19" width="5" height="4" fill="#6fc48f" />
          <rect x="19" y="22" width="5" height="4" fill="#6fc48f" />
          <rect x="10" y="14" width="12" height="8" fill="#ff9ec0" />
          <rect x="6" y="16" width="6" height="4" fill="#ffb8d2" />
          <rect x="20" y="16" width="6" height="4" fill="#ffb8d2" />
          <rect x="8" y="2" width="16" height="12" fill="#ff9ec0" />
          <rect x="10" y="4" width="12" height="8" fill="#ffd1e0" />
          <rect x="12" y="7" width="2" height="2" fill="#8a3d5c" />
          <rect x="18" y="7" width="2" height="2" fill="#8a3d5c" />
          <rect x="15" y="10" width="2" height="1" fill="#e2688f" />
        </svg>
      </div>
      <div class="brand-text">
        <strong>像素工作台</strong>
        <span>PIXEL WORKSTATION</span>
      </div>
    </div>

    <button class="ws-switch" type="button" aria-haspopup="menu" @click="spaceMenu">
      <span class="ws-dot" aria-hidden="true"></span>
      <span class="ws-meta">
        <span class="ws-name">{{ wsName }}</span>
        <span class="ws-sub">{{ wsSub }}</span>
      </span>
      <span class="ic-wrap" v-html="iconHtml('chevron-down')"></span>
    </button>

    <nav class="nav" id="nav">
      <template v-for="g in groups" :key="g.name">
        <div class="nav-label">{{ g.name }}</div>
        <a
          v-for="item in g.items"
          :key="item.id"
          class="nav-item"
          :class="{ active: currentId === item.id }"
          :href="'#/' + item.id"
          @click.prevent="go(item)"
        >
          <span class="ic-wrap" v-html="iconHtml(item.icon)"></span>
          <span class="nav-text">{{ item.title }}</span>
          <span v-if="count(item.id)" class="nav-count">{{ count(item.id) }}</span>
        </a>
      </template>
    </nav>

    <div class="sidebar-foot">
      <div class="storage">
        <div class="storage-top">
          <span class="ic-wrap" v-html="iconHtml('database')"></span>
          <span>存储配额</span>
          <b>{{ pct }}%</b>
        </div>
        <div class="bar bar-sm"><i :style="{ width: Math.max(1, Math.min(100, pct)) + '%' }"></i></div>
        <div class="storage-sub">{{ storageSub }}</div>
      </div>

      <button class="user-card" type="button" aria-haspopup="menu" @click="userMenu">
        <span v-html="avatarHtml"></span>
        <span class="user-meta">
          <strong>{{ user.name || "未命名" }}</strong>
          <span>{{ user.title || "独立创作者" }}</span>
        </span>
        <span class="ic-wrap" v-html="iconHtml('more')"></span>
      </button>
    </div>
  </aside>
</template>
