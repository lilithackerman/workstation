<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import Sidebar from "./components/Sidebar.vue";
import Topbar from "./components/Topbar.vue";
import CommandPalette from "./views/CommandPalette.vue";
import { useSession } from "./stores/session";
import { useShell } from "./stores/shell";

const WS = window.WS;
const route = useRoute();
const session = useSession();
const shell = useShell();

const isGuest = computed(() => session.isGuest);

/* ---------------------------- 数据同步 ---------------------------- */
let unsub = null;

onMounted(() => {
  unsub = WS.store.subscribe(() => {
    shell.bump();
    if (skipRender()) return;
    WS.router.render(false);
  });

  shell.online = navigator.onLine;
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);

  document.documentElement.setAttribute("data-theme", WS.store.state.theme || "light");
  document.documentElement.setAttribute("data-density", WS.store.state.density || "comfy");

  startAutoRefresh();
  footerTimer = window.setInterval(() => { lastRefresh.value = WS.store.state.metrics.lastRefresh || lastRefresh.value; }, 15000);
});

onBeforeUnmount(() => {
  if (unsub) unsub();
  if (refreshTimer) window.clearInterval(refreshTimer);
  if (watchTimer) window.clearInterval(watchTimer);
  if (footerTimer) window.clearInterval(footerTimer);
  window.removeEventListener("online", onOnline);
  window.removeEventListener("offline", onOffline);
});

function skipRender() {
  const ae = document.activeElement;
  if (!ae) return false;
  if (!/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return false;
  const host = document.getElementById("ws-view-host");
  return !!(host && host.contains(ae));
}

function onOnline() { shell.online = true; WS.ui.toast("网络已恢复，正在同步", "ok"); WS.store.refresh(true); }
function onOffline() { shell.online = false; WS.ui.toast("网络已断开，本地改动会在恢复后同步", "warn"); }

/* ---------------------------- 自动刷新 ---------------------------- */
let refreshTimer = null;
let watchTimer = null;
let footerTimer = null;
let lastRefresh = ref(WS.store.state.metrics && WS.store.state.metrics.lastRefresh);

const cadenceText = computed(() => {
  const st = WS.store.state.settings || {};
  return st.autoRefresh ? (st.refreshInterval || 30) + "s" : "已暂停";
});

const refreshText = computed(() => {
  const t = lastRefresh.value;
  if (!t) return "刚刚同步";
  try { return WS.ui.timeAgo(t); } catch (e) { return "刚刚同步"; }
});

function startAutoRefresh() {
  scheduleRefresh();
  watchTimer = window.setInterval(() => {
    const st = WS.store.state.settings || {};
    if (st.autoRefresh && !refreshTimer) scheduleRefresh();
    if (!st.autoRefresh && refreshTimer) {
      window.clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }, 2000);
}

function scheduleRefresh() {
  const st = WS.store.state.settings || {};
  if (!st.autoRefresh) return;
  if (refreshTimer) window.clearInterval(refreshTimer);
  refreshTimer = window.setInterval(() => {
    try {
      WS.store.refresh(true);
      lastRefresh.value = WS.store.state.metrics && WS.store.state.metrics.lastRefresh;
    } catch (e) { /* ignore */ }
  }, Math.max(5, Number(st.refreshInterval) || 30) * 1000);
}

const year = new Date().getFullYear();
</script>

<template>
  <div v-if="isGuest" class="ws-guest">
    <router-view />
  </div>

  <div v-else class="app" :class="{ 'nav-open': shell.sidebarOpen }">
    <div class="scrim" :hidden="!shell.sidebarOpen" @click="shell.sidebarOpen = false"></div>

    <Sidebar />

    <div class="main">
      <Topbar />

      <div v-if="!shell.online" class="offline-banner">
        <span class="ic-wrap" v-html="WS.ui.icon('wifi-off')"></span>
        <span>网络已断开 · 正在使用本地缓存继续工作，恢复后自动同步</span>
      </div>

      <main class="view" id="view" tabindex="-1">
        <router-view />
      </main>

      <footer class="app-footer">
        <span class="garden" aria-hidden="true"></span>
        <span>像素工作台 v0.1 · 数据自动刷新 <b>{{ cadenceText }}</b></span>
        <span class="foot-meta">
          <span>{{ refreshText }}</span>
          <span class="sep">·</span>
          <span>{{ session.mode === "server" ? "服务端模式" : "本机模式" }}</span>
          <span class="sep">·</span>
          <span>© {{ year }} Pixel Workstation</span>
        </span>
      </footer>
    </div>

    <CommandPalette v-if="shell.paletteOpen" @close="shell.paletteOpen = false" />
  </div>
</template>
