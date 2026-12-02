import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import { router } from "./router";
import { useSession } from "./stores/session";

/* ------------------------------------------------------------------
 * 旧版页面（14 个模块）是 classic script，不经过 Vite 打包；
 * 这里按顺序动态加载，确保依赖顺序：core → modules。
 * ---------------------------------------------------------------- */
const LEGACY_SCRIPTS = [
  "legacy/js/core/api.js",
  "legacy/js/core/store.js",
  "legacy/js/core/ui.js",
  "legacy/js/core/profile.js",
  "legacy/js/core/router-shim.js",
  "legacy/js/core/actions.js",
  "legacy/js/modules/dashboard.js",
  "legacy/js/modules/plans.js",
  "legacy/js/modules/tasks.js",
  "legacy/js/modules/daily.js",
  "legacy/js/modules/knowledge.js",
  "legacy/js/modules/mindmap.js",
  "legacy/js/modules/workflow.js",
  "legacy/js/modules/media.js",
  "legacy/js/modules/engineering.js",
  "legacy/js/modules/notes.js",
  "legacy/js/modules/tools.js",
  "legacy/js/modules/specs.js",
  "legacy/js/modules/settings.js",
  "legacy/js/modules/assistant.js",
];

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = false;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("脚本加载失败：" + src));
    document.head.appendChild(el);
  });
}

async function loadLegacy() {
  for (const src of LEGACY_SCRIPTS) {
    await loadScript(src);
  }
  if (!window.WS || !window.WS.router) {
    throw new Error("旧版脚本未正确加载（window.WS 缺失）");
  }
}

async function bootstrap() {
  await loadLegacy();

  const app = createApp(App);
  const pinia = createPinia();
  app.use(pinia);

  const session = useSession(pinia);
  await session.boot();

  // 让旧版模块的 WS.router.go() 走 Vue Router
  window.WS.router.setNavigator((id, opts) => {
    const target = "/" + String(id || "").replace(/^#?\/?/, "");
    if (opts && opts.replace) router.replace(target);
    else router.push(target);
  });

  app.use(router);

  router.beforeEach((to) => {
    if (!session.ready) return true;
    if (!session.user && !to.meta.public) return "/guest";
    if (session.user && to.path === "/guest") return "/dashboard";
    if (to.path === "/") return session.user ? "/dashboard" : "/guest";
    return true;
  });

  app.mount("#app");
}

bootstrap().catch((err) => {
  console.error("[boot]", err);
  const el = document.getElementById("app");
  if (el) {
    el.innerHTML =
      '<div class="empty error" style="margin:80px auto;max-width:520px">' +
      "<strong>启动失败</strong>" +
      "<p>" +
      (err && err.message ? String(err.message) : "未知错误") +
      "</p>" +
      "<p class='faint'>确认后端已启动：node server/index.js，然后刷新页面。</p>" +
      "</div>";
  }
});
