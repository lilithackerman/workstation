<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

const WS = window.WS;
const route = useRoute();

const props = defineProps({
  moduleId: { type: String, required: true }
});

const host = ref(null);
let offRerender = null;
let lastScrollHost = null;

function paint() {
  if (!host.value) return;
  const id = props.moduleId;
  const mod = WS.router.modules[id];
  WS.router.setCurrent(id, route.query || {});

  host.value.innerHTML = "";

  if (!mod) {
    host.value.innerHTML =
      '<div class="page"><div class="empty"><span class="empty-ic">' +
      WS.ui.icon("compass") +
      "</span><strong>没有找到这个页面</strong><p>它可能被重命名或删除了。</p></div></div>";
    return;
  }

  try {
    mod.render(host.value);
    if (typeof mod.mount === "function") mod.mount(host.value);
    WS.router.setRenderedAt(Date.now());
  } catch (e) {
    console.error("[view:" + id + "]", e);
    const msg = e && e.message ? String(e.message) : String(e);
    host.value.innerHTML =
      '<div class="page"><div class="empty error">' +
      '<span class="empty-ic">' + WS.ui.icon("alert-triangle") + "</span>" +
      "<strong>这个页面渲染失败了</strong>" +
      "<p>" + WS.ui.esc(msg) + "</p>" +
      '<button type="button" class="btn sm primary" data-retry>重新渲染</button></div></div>';
    const btn = host.value.querySelector("[data-retry]");
    if (btn) btn.addEventListener("click", () => paint());
  }

  const view = document.getElementById("view");
  if (view) view.scrollTop = 0;
}

onMounted(() => {
  offRerender = WS.router.onRerender(() => paint());
  paint();
});

onBeforeUnmount(() => {
  if (offRerender) offRerender();
});

watch(
  () => props.moduleId,
  async () => {
    await nextTick();
    paint();
  }
);

watch(
  () => route.query,
  () => paint()
);
</script>

<template>
  <div id="ws-view-host" ref="host" class="ws-view-host"></div>
</template>
