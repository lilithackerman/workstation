<script setup>
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useSession } from "../stores/session";

const WS = window.WS;
const router = useRouter();
const session = useSession();

const icon = (name) => WS.ui.icon(name);

const articles = ref([]);
const loading = ref(true);
const failed = ref("");
const busy = ref(false);

onMounted(async () => {
  if (session.mode !== "server") { loading.value = false; return; }
  try {
    const res = await WS.api.articles();
    articles.value = (res && (res.items || res.articles)) || [];
  } catch (e) {
    failed.value = e && e.message ? e.message : "读取失败";
  } finally {
    loading.value = false;
  }
});

async function demoLogin() {
  busy.value = true;
  try {
    await session.demoLogin();
  } catch (e) {
    busy.value = false;
    WS.ui.toast("演示登录失败，请确认本地服务端正在运行", "error");
  }
}

function enterLocal() {
  router.push("/dashboard");
}

async function openArticle(a) {
  try {
    const res = await WS.api.article(a.slug);
    const doc = res && (res.article || res);
    WS.ui.modal({
      title: doc.title || a.title,
      sub: (doc.category ? doc.category + " · " : "") + (doc.readingMinutes ? doc.readingMinutes + " 分钟读完" : ""),
      size: "wide",
      body: '<div class="guest-read">' + (doc.html || "<p>（空文档）</p>") + "</div>",
      actions: [{ label: "关闭", kind: "ghost" }]
    });
  } catch (e) {
    WS.ui.toast("文章读取失败", "error");
  }
}
</script>

<template>
  <div class="guest-wrap">
    <section class="guest-hero">
      <span class="guest-badge">{{ session.mode === "server" ? "访客模式 · 数据由服务端托管" : "本机模式" }}</span>
      <h1>像素工作台</h1>
      <p class="guest-lead">
        企划、任务、文档、世界观、工作流与素材，收在一个页面里。<br />
        {{ session.mode === "server" ? "未登录时只能浏览标为公开的文章；登录后才能读写自己的工作台。" : "直接打开即可使用，数据保存在当前浏览器。" }}
      </p>
      <div class="guest-actions">
        <button v-if="session.mode === 'server'" class="btn primary lg" type="button" :disabled="busy" @click="demoLogin">
          <span class="ic-wrap" v-html="icon('sparkles')"></span>
          {{ busy ? "正在登录…" : "演示登录" }}
        </button>
        <button v-else class="btn primary lg" type="button" @click="enterLocal">
          <span class="ic-wrap" v-html="icon('arrow-right')"></span>
          进入工作台
        </button>
        <button class="btn ghost lg" type="button" @click="router.push('/dashboard')" :disabled="session.mode === 'server'">
          浏览公开内容
        </button>
      </div>
      <p class="guest-note">
        当前是演示登录，没有真实密码校验，请勿直接暴露到公网。
      </p>
    </section>

    <section class="guest-panel">
      <div class="guest-panel-head">
        <strong>公开文章</strong>
        <span class="faint">{{ articles.length }} 篇 · 来自 content/articles/</span>
      </div>

      <div v-if="loading" class="guest-empty">正在读取…</div>
      <div v-else-if="failed" class="guest-empty">读取失败：{{ failed }}</div>
      <div v-else-if="!articles.length" class="guest-empty">
        还没有公开文章。把 Markdown 放进 <code>content/articles/</code>，front-matter 里写 <code>visibility: public</code>。
      </div>
      <div v-else class="guest-articles">
        <button
          v-for="a in articles"
          :key="a.slug"
          type="button"
          class="guest-article"
          @click="openArticle(a)"
        >
          <span class="ga-dot" aria-hidden="true"></span>
          <span class="ga-main">
            <strong>{{ a.title }}</strong>
            <span class="ga-meta">{{ a.category || "未分类" }}<template v-if="a.words"> · {{ a.words }} 字</template></span>
          </span>
        </button>
      </div>

      <div class="guest-panel-foot">
        文章由后端读取文件并渲染，响应头为 <code>Cache-Control: no-store</code>，浏览器不缓存原文。
      </div>
    </section>
  </div>
</template>
