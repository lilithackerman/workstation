# 像素工作台 · Pixel Workstation

一个给自己用的「一站式工作台」：企划、任务、文档、世界观图谱、工作流、规格手册、素材、每日任务、速记、AI 助手都收在一个页面里。

- 前端：**Vue 3 + Vue Router + Pinia + Vite**（外壳、路由、布局、状态桥接全部是 Vue）
- 页面：14 个业务视图以「旧版模块适配器」挂载（`src/views/LegacyView.vue`），可以逐个改写成 `.vue` 组件
- 后端：**零第三方依赖的 Node 服务**（只用 Node 内置模块），负责静态页面、数据持久化、Markdown 文章与素材文件
- 数据：默认存 `server/data/db.json`；文章是 `content/` 下的 `.md`，素材是 `uploads/` 里的真实文件

> 这是一个 **干净的初始模板**：不含任何业务数据，第一次启动会自动生成空数据库和演示账号。

---

## 一、快速开始

需要 **Node.js 18+**（开发验证于 Node 22）。

```bash
# 1. 安装依赖（只装前端构建需要的东西）
npm install

# 2. 启动后端（另开一个终端，或后台运行）
npm run api
# → http://127.0.0.1:8790/api/health

# 3. 启动前端开发服务器
npm run dev
# → 打开 http://127.0.0.1:5173  → 点「演示登录」
```

只想跑「生产版」（一个端口，最简单）：

```bash
npm install
npm run build          # 产物输出到 dist/
npm start              # node server/index.js，自动托管 dist/
# → http://127.0.0.1:8790
```

Windows 下也有快捷脚本：

```
start-server.bat        构建后启动服务并打开浏览器（首次需先 npm install && npm run build）
start-server-silent.vbs 无窗口启动（可放进 shell:startup 做开机自启）
stop-server.bat         停止 8790 上的服务
```

默认端口 `8790`，可用环境变量覆盖：

```powershell
$env:WS_PORT=9000; node server/index.js
```

首次启动会自动创建：

```
server/data/db.json     # 业务数据库（空数据）
content/articles/       # 知识库文章（.md）
content/plans/          # 企划文档（.md，按企划 ID 分子目录）
uploads/                # 素材文件
```

---

## 二、功能模块（14 个）

| # | 模块 | 路由 | 说明 |
|---|---|---|---|
| 1 | 工作台 | `#/dashboard` | KPI、健康状态、预警、企划进度、待办、每日任务、近期日程、动态、快捷入口、布局自定义 |
| 2 | 每日任务 | `#/daily` | 今日清单、习惯打卡、带入昨天、近 7 天节奏 |
| 3 | 企划面板 | `#/plans` | 卡片/列表、游戏开发 · 动画制作两类、进度由任务自动派生、里程碑增删改、企划文档在线读写 |
| 4 | 任务与日程 | `#/tasks` | 队列 / 看板 / 日历三视图；总任务 → 分任务 → 子任务；父任务进度自动计算 |
| 5 | 知识库 | `#/knowledge` | 服务端模式读取 `content/articles/*.md`，可在浏览器新建/编辑并写回文件 |
| 6 | 世界观图谱 | `#/mindmap` | 多个世界 → 每个世界一张词条关系图；拖拽、缩放、自动整理、导出 JSON |
| 7 | 工作流 | `#/workflow` | 两类图：**工序流程**（有向流程图）与 **脚本依赖**（网状关系图） |
| 8 | 规格手册 | `#/specs` | 分类树 + 条目，无限嵌套、搜索、可折叠；存放硬性规范与标准 |
| 9 | 素材库 | `#/media` | 上传（服务端落 `uploads/`）、网格浏览、预览、复制链接、配额 |
| 10 | 工程研发 | `#/engineering` | 仓库、构建、部署、服务器监控（演示数据，接真实 CI 时替换数据源） |
| 11 | 速记 | `#/notes` | 自动保存的随手记 |
| 12 | 工具箱 | `#/tools` | 时间戳、Base64、URL 编解码、颜色与对比度、JSON 校验、文本统计 |
| 13 | AI 助手 | `#/assistant` | 本地指令解析；在设置里配置 OpenAI 兼容 API 后可真正调用模型并把动作写回工作台 |
| 14 | 设置 | `#/settings` | 布局与外观、AI 接入、数据源与阈值、审计日志、导入导出重置、个人资料 |

---

## 三、项目结构

```
index.html                  Vite 入口（图标 sprite、旧版样式与脚本、Vue 入口）
vite.config.js              5173 端口 + /api 代理到 8790
src/
  main.js                   启动：boot 会话 → 安装 Router → 挂载 App
  router.js                 Vue Router（hash 模式）
  App.vue                   外壳布局、自动刷新、在线离线、数据订阅重渲染
  stores/session.js         运行模式 / 登录 / 主题
  stores/shell.js           导航计数、命令面板、侧栏、在线状态
  components/Sidebar.vue    品牌、工作空间切换、分组导航、配额、用户菜单
  components/Topbar.vue     面包屑、搜索、环境、刷新、通知、帮助、设置
  views/LegacyView.vue      旧版模块适配器（render + mount + 重渲染）
  views/GuestView.vue       访客落地页（演示登录 + 公开文章）
  views/CommandPalette.vue  命令面板（Ctrl/⌘ + K）
  views/NotFound.vue
  styles/shell.css          Vue 外壳补充样式
legacy/                     旧版前端（被适配器加载，逻辑无需改动）
  css/*.css                 布局、组件、像素皮肤、各模块样式
  js/core/api.js            后端 HTTP 客户端
  js/core/store.js          唯一数据源与业务规则（派生统计、远程同步）
  js/core/ui.js             UI 工具库 + 手写 SVG 图表
  js/core/router-shim.js    旧版 router ↔ Vue Router 桥
  js/core/actions.js        模块间动作总线
  js/core/profile.js        个人资料弹窗
  js/modules/*.js           14 个业务视图
server/index.js             零依赖 Node 后端（静态服务 + API + Markdown + 上传）
content/                    Markdown 内容
uploads/                    上传的素材
```

---

## 四、数据存在哪里

| 内容 | 位置 | 说明 |
|---|---|---|
| 企划、任务、每日任务、速记、世界观、工作流、规格、审计、聊天、设置、头像 | `server/data/db.json` | 运行时生成，属于使用者的私有数据，不要随源码分发 |
| 知识库文章 | `content/articles/*.md` | 内容源文件，按需保留 |
| 企划文档 | `content/plans/<企划ID>/*.md` | 内容源文件，按需保留 |
| 上传的素材 | `uploads/YYYY-MM/*` | 运行时生成，不要随源码分发 |

备份：设置 → 数据管理 → **导出 JSON**；或直接复制 `server/data/db.json`。

> 不启动后端、直接打开 `index.html` 时会退化为「本机模式」：数据存浏览器 `localStorage`（键 `pixel-workstation.state.v1`），受 5MB 限制。

---

## 五、快捷键

| 快捷键 | 作用 |
|---|---|
| `Ctrl/Cmd + K` | 命令面板（页面、企划、任务、快捷操作） |
| `g` 然后按字母 | 快速跳转（`d` 工作台、`p` 企划、`t` 任务、`k` 知识库、`w` 工作流、`s` 设置…） |
| `/` | 全局搜索 |
| `r` | 刷新数据 |
| `?` | 帮助 |

> 快捷键由旧版 `legacy/js/core/...` 中的键盘映射提供；后续可以把它们迁到 Vue 的全局监听。

---

## 六、后端 API（摘要）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| POST | `/api/auth/demo` | 演示登录（写 Cookie 会话） |
| POST | `/api/auth/logout` | 退出登录 |
| GET/PATCH | `/api/me` | 当前用户 / 更新个人资料 |
| GET | `/api/bootstrap` | 拉取 `{rev, state, user}` |
| PUT | `/api/state` | 保存整棵状态（带 rev 冲突检测） |
| GET | `/api/articles`、`/api/articles/:slug` | 文章列表 / 正文（`no-store`） |
| POST/PUT/DELETE | `/api/articles`、`/api/articles/:slug` | 文章增改删（写回 `.md`） |
| GET/POST/PUT/DELETE | `/api/plans/:planId/docs[/:docId]` | 企划文档增删改查 |
| POST | `/api/plans/:planId/scaffold` | 生成企划文档模板 |
| POST | `/api/media` | 上传素材（写入 `uploads/`） |
| GET | `/api/tasks/tree` | 任务树 + 自动进度 |

详细设计见 [ARCHITECTURE.md](ARCHITECTURE.md)。

---

## 七、部署

- **本机常驻**：`npm run build` 后 `npm start`；或把 `start-server-silent.vbs` 放进 `shell:startup` 做开机自启。
- **公网**：任何能跑 Node 的机器都可以，Nginx 反代到 `127.0.0.1:8790` 并配 HTTPS。
  默认只监听本机，公网部署时放开：
  ```bash
  WS_HOST=0.0.0.0 WS_PORT=8790 node server/index.js
  ```
- 只要静态前端：把 `npm run build` 的 `dist/` 部署到任意静态托管（Vercel / Cloudflare Pages / Nginx），会退化为本地模式（没有文章读写与素材落盘）。

---

## 八、安全提示

- 当前是**演示登录**：一键以 owner 身份进入，**没有真实密码校验**，仅适合单机 / 内网。
- 暴露到公网前请先补真实认证（用户表 + 密码哈希 + 会话校验）。
- AI 的 API Key 目前保存在浏览器配置里；公网或多设备建议改为服务端代理。

---

## 九、License

MIT.
