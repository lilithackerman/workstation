# 架构说明 · Pixel Workstation

这份文档说明：代码怎么分层、数据怎么流、旧版页面如何挂进 Vue、以及怎么加新页面。

---

## 1. 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端框架 | Vue 3（`<script setup>` SFC） | 外壳、路由、布局、状态桥接 |
| 状态 | Pinia + 旧版 `WS.store` | 会话/UI 状态用 Pinia；业务数据仍由 `legacy/js/core/store.js` 作为唯一真源 |
| 路由 | Vue Router 4（hash 模式） | `#/dashboard`、`#/tasks` … |
| 构建 | Vite 6 | `npm run dev` / `npm run build` |
| 样式 | 原生 CSS + CSS 变量 | `legacy/css/*` 提供设计系统与像素皮肤，`src/styles/shell.css` 只补外壳差异 |
| 后端 | Node 内置模块（零第三方依赖） | HTTP、文件、Cookie 会话、Markdown 渲染、上传 |
| 存储 | JSON 文件 + Markdown + 文件目录 | `server/data/db.json`、`content/**`、`uploads/**` |

---

## 2. 启动流程

```
index.html
 ├─ 加载 legacy/css/*（样式）
 ├─ 加载 legacy/js/core/{api,store,ui,profile,router-shim,actions}
 ├─ 加载 legacy/js/modules/*（14 个视图，各自调用 WS.router.register 注册）
 └─ <script type="module" src="/src/main.js">

main.js
 ├─ createApp + Pinia
 ├─ session.boot()
 │   ├─ WS.api.init()          → 判断 server / local 模式
 │   ├─ server 且已登录        → GET /api/bootstrap → WS.store.hydrateRemote()
 │   ├─ server 未登录          → 访客页（GuestView）
 │   └─ local                 → WS.store.hydrateLocal()（localStorage）
 ├─ 注入 WS.router.setNavigator(id => router.push(id))
 ├─ 安装路由守卫（未登录只能看 /guest）
 └─ mount('#app')
```

`App.vue` 负责：侧栏 + 顶栏 + `<router-view>` + 页脚；订阅 `WS.store`，数据变更后通知旧版视图重渲染；自动刷新定时器；在线/离线提示。

---

## 3. 数据流

业务数据只有一份：`legacy/js/core/store.js` 里的 `state`。

```
页面交互
  → store API（如 store.toggleTask / store.addWfNode）
  → 修改 state + 写审计
  → save()：server 模式 → 300ms 防抖 PUT /api/state；local 模式 → localStorage
  → emit(reason)
  → App.vue 订阅到 emit → shell.bump() + WS.router.render()
  → LegacyView 重新调用模块的 render(hostEl)
```

「派生统计」不落盘，每次渲染现算：`store.planStats()`、`store.taskStats()`、`store.dailyStats()`、`store.weekDone()`。

---

## 4. 旧版页面如何挂进 Vue

`legacy/js/core/router-shim.js` 提供旧版 `WS.router` 的最小实现：

| 方法 | 作用 |
|---|---|
| `register(id, mod)` | 收集模块与导航元信息（title/icon/group/desc/render/mount） |
| `render(force)` | 通知当前挂载的 LegacyView 重新渲染 |
| `refresh()` | 同上（不强制） |
| `go(id)` | 转发给 Vue Router |
| `current()` | 当前路由 id（由 LegacyView 同步） |
| `query()` / `lastRenderedAt()` | 兼容旧模块的小查询 |
| `onRerender(fn)` | LegacyView 注册重绘回调 |

`src/views/LegacyView.vue` 在 `onMounted` 时：

```js
const mod = WS.router.modules[moduleId];
host.innerHTML = "";
mod.render(host);          // 旧模块自己渲染 HTML
if (mod.mount) mod.mount(host);
WS.router.setRenderedAt(Date.now());
```

所以：**旧模块一行不用改**，功能全部保留；想改成原生 Vue 时，把该模块注册替换成真正的 `.vue` 页面即可（见下一节）。

---

## 5. 怎么加新页面

### 5.1 纯 Vue 页面（推荐新功能用这个）

1. 新建 `src/views/FooView.vue`；
2. `src/router.js` 加路由 `{ path: "/foo", component: FooView }`；
3. `src/components/Sidebar.vue` 的 `MODULE_ORDER` 里加 `"foo"`，并在 `WS.router.routeMap` 里不存在时补一条导航元信息（或直接在 Sidebar 里过滤出该路由）；
4. 需要业务数据时用 `window.WS.store`，提交改动用 `WS.store.commit("foo-change")`。

### 5.2 旧版模块（沿用现有写法）

1. 新建 `legacy/js/modules/foo.js`，IIFE 内 `WS.router.register("foo", { title, icon, group, desc, render })`；
2. `index.html` 加 `<script src="legacy/js/modules/foo.js"></script>`；
3. 自动出现在侧栏与 Vue Router（`/:module`）。

---

## 6. 后端 API 一览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | `{ok, app, rev, authenticated}` |
| POST | `/api/auth/demo` | 演示登录，Set-Cookie `ws_sid` |
| POST | `/api/auth/logout` | 清会话 |
| GET/PATCH | `/api/me` | 当前用户 / 更新资料 |
| GET | `/api/bootstrap` | `{rev, state, user}` |
| PUT | `/api/state` | 保存整棵 state，服务端删除任务 `progress` 字段 |
| GET | `/api/articles` | 文章索引（guest 只返回 `visibility: public`） |
| GET | `/api/articles/:slug` | 文章正文 + toc，`Cache-Control: no-store` |
| POST/PUT/DELETE | `/api/articles[/:slug]` | 写回 `content/articles/<slug>.md` |
| GET/POST/PUT/DELETE | `/api/plans/:planId/docs[/:docId]` | 企划文档读写 |
| POST | `/api/plans/:planId/scaffold` | 生成 `企划案-总览.md` 模板 |
| POST | `/api/media` | 原始字节上传，落 `uploads/YYYY-MM/` |
| GET | `/api/tasks/tree` | 服务端派生任务进度 |
| GET | `/api/content/tree` | 内容目录树 |

认证：除 `health`、`auth/*`、公开文章外都需要 Cookie 会话；未登录返回 401。

---

## 7. 关键数据模型

- **任务三级**：`tasks[].parentId`；`depth 0/1/2`；父任务进度 = 已完成叶子 / 叶子总数（前端 `store.taskProgress()` 与服务端 `/api/tasks/tree` 都按同一规则计算，禁止手填）。
- **企划进度**：不存字段，由 `store.planStats(planId)` 从任务派生。
- **工作流**：`state.workflows[]`，`kind: "process" | "script"`；`nodes[]`、`edges[]`；自连/悬空在加载时清理。
- **规格手册**：`state.specs[]` 扁平节点，`kind: "category" | "entry"`，靠 `parentId` 组树，防环。
- **空间隔离**：`state.spaces[空间ID]` 存快照，切换空间时互相不影响。

---

## 8. 已知限制

- 旧版模块在切换路由时不会自动解绑 document 级监听（例如画布的 pointermove）；大部分模块内部已有清理，但改写为 Vue 组件后会更干净。
- 演示登录没有真实鉴权，不适合直接公网暴露。
- 图片素材与头像走 base64/文件两种模式，大文件建议接对象存储。
- `npm run dev` 需要同时跑 `npm run api`（Vite 已代理 `/api`）。
