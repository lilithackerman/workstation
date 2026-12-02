import { defineStore } from "pinia";
import { computed, ref } from "vue";

/**
 * 会话 / 启动流程。
 * 数据由旧版 store.js 托管，这里只负责：
 *   1) 判断运行模式（server / local）
 *   2) 服务端模式先拉取 bootstrap 再注入 store
 *   3) 登录 / 退出 / 主题
 */
export const useSession = defineStore("session", () => {
  const WS = window.WS;

  const ready = ref(false);
  const mode = ref("local");
  const user = ref(null);
  const error = ref("");

  const isGuest = computed(() => mode.value === "server" && !user.value);

  async function boot() {
    try {
      await WS.api.init();
    } catch (e) {
      error.value = e && e.message ? e.message : String(e);
    }

    mode.value = WS.api.mode || "local";

    if (mode.value === "server") {
      user.value = WS.api.user || null;
      if (user.value) {
        try {
          const payload = await WS.api.bootstrap();
          WS.store.hydrateRemote(payload);
        } catch (e) {
          // 会话失效：退回访客
          user.value = null;
          WS.store.hydrateLocal();
        }
      }
    } else {
      WS.store.hydrateLocal();
      user.value = WS.store.state.user;
    }

    applyTheme();
    ready.value = true;
  }

  function applyTheme() {
    const s = WS.store.state;
    document.documentElement.setAttribute("data-theme", s.theme || "light");
    document.documentElement.setAttribute("data-density", s.density || "comfy");
  }

  function toggleTheme() {
    const s = WS.store.state;
    s.theme = s.theme === "dark" ? "light" : "dark";
    WS.store.commit("theme");
    applyTheme();
  }

  async function demoLogin() {
    await WS.api.demoLogin();
    location.reload();
  }

  async function logout() {
    if (mode.value === "server") {
      try { await WS.api.logout(); } catch (e) { /* ignore */ }
      location.reload();
    }
  }

  return { ready, mode, user, error, isGuest, boot, applyTheme, toggleTheme, demoLogin, logout };
});
