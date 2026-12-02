import { createRouter, createWebHashHistory } from "vue-router";
import LegacyView from "./views/LegacyView.vue";
import GuestView from "./views/GuestView.vue";
import NotFound from "./views/NotFound.vue";

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", redirect: "/dashboard" },
    { path: "/guest", name: "guest", component: GuestView, meta: { public: true } },
    {
      path: "/:module",
      name: "module",
      component: LegacyView,
      props: (route) => ({ moduleId: String(route.params.module || "") }),
      meta: { public: false }
    },
    { path: "/:pathMatch(.*)*", name: "not-found", component: NotFound, meta: { public: false } }
  ],
  scrollBehavior() {
    return { top: 0 };
  }
});
