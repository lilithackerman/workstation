<script setup>
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";

const WS = window.WS;
const router = useRouter();
const emit = defineEmits(["close"]);

const icon = (name) => WS.ui.icon(name);

const q = ref("");
const sel = ref(0);
const inputEl = ref(null);
const listEl = ref(null);

const openTasks = computed(() => {
  const s = WS.store.state;
  return (s.tasks || [])
    .filter((t) => t.status !== "done")
    .slice(0, 30);
});

const plans = computed(() => (WS.store.state.plans || []).slice(0, 12));

const groups = computed(() => {
  const out = [];

  const nav = (WS.router.ROUTES || []).map((r) => ({
    kind: "nav",
    id: "nav:" + r.id,
    icon: r.icon,
    title: r.title,
    sub: r.group,
    run: () => router.push("/" + r.id)
  }));
  out.push({ label: "页面", items: nav });

  const p = plans.value.map((plan) => ({
    kind: "plan",
    id: "plan:" + plan.id,
    icon: "folder",
    title: plan.name,
    sub: (plan.kind === "animation" ? "动画制作" : "游戏开发") + " · " + (plan.progress || 0) + "%",
    run: () => {
      router.push("/plans");
      window.setTimeout(() => WS.actions.run("plan:open", plan.id), 80);
    }
  }));
  out.push({ label: "企划", items: p });

  const t = openTasks.value.map((task) => ({
    kind: "task",
    id: "task:" + task.id,
    icon: "check-square",
    title: task.title,
    sub: (task.project === "animation" ? "🎬 动画" : task.project === "infra" ? "🧩 基建" : "🎮 游戏") + " · " + WS.ui.fmtDue(task.due),
    run: () => {
      router.push("/tasks");
      window.setTimeout(() => WS.actions.run("task:open", task.id), 80);
    }
  }));
  out.push({ label: "任务", items: t });

  const quick = [
    { kind: "act", id: "act:plan", icon: "plus", title: "新建企划", sub: "进入企划面板填写", run: () => WS.actions.run("plan:new") },
    { kind: "act", id: "act:task", icon: "plus", title: "新建任务", sub: "任务与日程", run: () => WS.actions.run("task:new") },
    { kind: "act", id: "act:doc", icon: "file-text", title: "新建文档", sub: "知识库", run: () => WS.actions.run("doc:new") },
    { kind: "act", id: "act:theme", icon: "palette", title: "切换主题", sub: "浅色 / 深色", run: () => WS.app && WS.store && toggleTheme() }
  ];
  out.push({ label: "快捷操作", items: quick });

  return out;
});

function toggleTheme() {
  const s = WS.store.state;
  s.theme = s.theme === "dark" ? "light" : "dark";
  WS.store.commit("theme");
  document.documentElement.setAttribute("data-theme", s.theme);
}

const flat = computed(() => {
  const qq = q.value.trim().toLowerCase();
  const all = [];
  groups.value.forEach((g) => {
    const items = g.items.filter((it) => {
      if (!qq) return true;
      return (it.title + " " + (it.sub || "")).toLowerCase().indexOf(qq) !== -1;
    });
    if (items.length) all.push({ label: g.label, items });
  });
  return all;
});

const visible = computed(() => flat.value.flatMap((g) => g.items));

watch(visible, () => { sel.value = 0; });

function pick(item) {
  if (!item) return;
  emit("close");
  try { item.run(); } catch (e) { console.error(e); }
}

function onKey(e) {
  if (e.key === "Escape") { emit("close"); return; }
  if (e.key === "ArrowDown") { e.preventDefault(); sel.value = (sel.value + 1) % Math.max(1, visible.value.length); scrollSel(); return; }
  if (e.key === "ArrowUp") { e.preventDefault(); sel.value = (sel.value - 1 + visible.value.length) % Math.max(1, visible.value.length); scrollSel(); return; }
  if (e.key === "Enter") { e.preventDefault(); pick(visible.value[sel.value]); }
}

function scrollSel() {
  nextTick(() => {
    const el = listEl.value && listEl.value.querySelector(".cmdk-item.sel");
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  });
}

let index = 0;
function selectIndex(item) {
  const i = visible.value.indexOf(item);
  return i >= 0 ? i : 0;
}

onMounted(() => {
  if (inputEl.value) inputEl.value.focus();
});
</script>

<template>
  <div class="cmdk-mask" @mousedown.self="emit('close')">
    <div class="cmdk" role="dialog" aria-label="命令面板">
      <div class="cmdk-input">
        <span class="ic-wrap" v-html="icon('search')"></span>
        <input
          ref="inputEl"
          v-model="q"
          type="text"
          placeholder="搜索页面、企划、任务，或输入操作…"
          @keydown="onKey"
        />
        <kbd>Esc</kbd>
      </div>

      <div ref="listEl" class="cmdk-body">
        <template v-for="g in flat" :key="g.label">
          <div class="cmdk-group-label">{{ g.label }}</div>
          <button
            v-for="item in g.items"
            :key="item.id"
            type="button"
            class="cmdk-item"
            :class="{ sel: selectIndex(item) === sel }"
            @mouseenter="sel = selectIndex(item)"
            @click="pick(item)"
          >
            <span class="ic-wrap" v-html="icon(item.icon)"></span>
            <span class="cmdk-main"><strong>{{ item.title }}</strong><span class="cmdk-sub">{{ item.sub }}</span></span>
          </button>
        </template>
        <div v-if="!visible.length" class="cmdk-empty">没有匹配的结果</div>
      </div>

      <div class="cmdk-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
        <span><kbd>Enter</kbd> 打开</span>
        <span><kbd>Esc</kbd> 关闭</span>
      </div>
    </div>
  </div>
</template>
