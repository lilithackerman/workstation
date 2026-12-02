import { defineStore } from "pinia";
import { computed, ref } from "vue";

/** 外壳 UI 状态：导航计数、命令面板、侧栏抽屉、在线状态。 */
export const useShell = defineStore("shell", () => {
  const WS = window.WS;

  const tick = ref(0);           // store 变更时 +1，供组件建立依赖
  const paletteOpen = ref(false);
  const sidebarOpen = ref(false);
  const online = ref(typeof navigator === "undefined" ? true : navigator.onLine);

  const unread = computed(() => {
    tick.value;
    return WS.store.unreadCount ? WS.store.unreadCount() : 0;
  });

  const navCounts = computed(() => {
    tick.value;
    const s = WS.store.state;
    const tasks = (s.tasks || []).filter((t) => t.status !== "done" && t.status !== "paused");
    const overdue = tasks.filter((t) => WS.store.isTaskOverdue && WS.store.isTaskOverdue(t)).length;
    let dailyLeft = 0;
    try {
      if (WS.store.dailyStats) {
        const st = WS.store.dailyStats(WS.store.dayId(0));
        dailyLeft = st ? Math.max(0, st.total - st.completed) : 0;
      }
    } catch (e) { /* ignore */ }
    return { tasks: overdue, daily: dailyLeft };
  });

  const storagePct = computed(() => {
    tick.value;
    try { return WS.store.storagePct ? WS.store.storagePct() : 0; } catch (e) { return 0; }
  });

  function bump() { tick.value++; }
  function togglePalette(open) { paletteOpen.value = typeof open === "boolean" ? open : !paletteOpen.value; }

  return { tick, paletteOpen, sidebarOpen, online, unread, navCounts, storagePct, bump, togglePalette };
});
