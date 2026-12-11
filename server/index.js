/* ============================================================
 * 像素工作台 · 本地后端服务（零依赖，仅 Node 内置模块）
 * 启动：node server/index.js      默认 http://127.0.0.1:8790
 *
 * 职责：
 *  1. 业务数据统一存服务端（server/data/db.json），浏览器不落库
 *  2. 账号 / 会话 / 个人资料（演示登录：POST /api/auth/demo）
 *  3. 文章与企划文档：读取 content/ 目录下的 Markdown，处理后返回
 *  4. 未登录（guest）只能浏览 visibility=public 的文章
 * ============================================================ */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const CONTENT_DIR = path.join(ROOT, "content");
const UPLOAD_DIR = path.join(ROOT, "uploads");

// 前端构建产物目录：存在 dist/index.html 时优先从 dist 提供静态资源
const WEB_ROOT = fs.existsSync(path.join(ROOT, "dist", "index.html"))
  ? path.join(ROOT, "dist")
  : ROOT;
const PORT = Number(process.env.WS_PORT || 8790);
const HOST = process.env.WS_HOST || "127.0.0.1";
const SESSION_DAYS = 30;

/* ------------------------------ 小工具 ------------------------------ */
function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); }

function json(res, code, body, headers) {
  const data = JSON.stringify(body);
  res.writeHead(code, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(data)
  }, headers || {}));
  res.end(data);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > (limit || 20 * 1024 * 1024)) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function readRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > (limit || 20 * 1024 * 1024)) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach(part => {
    const i = part.indexOf("=");
    if (i === -1) return;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function uid(prefix) {
  return (prefix || "id") + "-" + crypto.randomBytes(8).toString("hex");
}

function nowISO() { return new Date().toISOString(); }

/* ------------------------------ 数据库（单文件 JSON） ------------------------------ */
const DEFAULT_DB = {
  rev: 1,
  updatedAt: nowISO(),
  users: [{
    id: "u-demo",
    email: "demo@local",
    name: "站长",
    title: "独立创作者",
    initials: "站",
    bio: "",
    avatar: "",
    avatarTone: "a1",
    role: "owner"
  }],
  state: null
};

let db = null;
function loadDB() {
  ensureDir(DATA_DIR);
  if (fs.existsSync(DB_FILE)) {
    try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch (e) { db = null; }
  }
  if (!db || typeof db !== "object") db = JSON.parse(JSON.stringify(DEFAULT_DB));
  if (!Array.isArray(db.users) || !db.users.length) db.users = DEFAULT_DB.users;
  if (!db.rev) db.rev = 1;
}
function saveDB() {
  db.updatedAt = nowISO();
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_FILE);
}

/* ------------------------------ 会话 ------------------------------ */
const sessions = new Map(); // sid -> { userId, expiresAt }

function createSession(userId) {
  const sid = crypto.randomBytes(32).toString("hex");
  sessions.set(sid, { userId, expiresAt: Date.now() + SESSION_DAYS * 864e5 });
  return sid;
}
function sessionUser(req) {
  const sid = parseCookies(req).ws_sid;
  if (!sid) return null;
  const s = sessions.get(sid);
  if (!s) return null;
  if (s.expiresAt < Date.now()) { sessions.delete(sid); return null; }
  return db.users.find(u => u.id === s.userId) || null;
}
function publicUser(u) {
  if (!u) return null;
  return { id: u.id, email: u.email, name: u.name, title: u.title, initials: u.initials, bio: u.bio, avatar: u.avatar, avatarTone: u.avatarTone, role: u.role };
}
function setSessionCookie(res, sid) {
  res.setHeader("Set-Cookie", "ws_sid=" + sid + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + SESSION_DAYS * 86400);
}

/* ------------------------------ Markdown（轻量渲染，输出前已转义，天然防 XSS） ------------------------------ */
function escHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function parseFrontMatter(raw) {
  const meta = {};
  let body = raw;
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (m) {
    body = raw.slice(m[0].length);
    m[1].split(/\r?\n/).forEach(line => {
      const i = line.indexOf(":");
      if (i === -1) return;
      const key = line.slice(0, i).trim();
      let val = line.slice(i + 1).trim();
      if (!key) return;
      if (/^\[.*\]$/.test(val)) {
        val = val.slice(1, -1).split(",").map(x => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
      } else {
        val = val.replace(/^["']|["']$/g, "");
      }
      meta[key] = val;
    });
  }
  return { meta, body };
}

function slugifyHeading(text, index) {
  const base = text.toLowerCase().replace(/[^\w\u4e00-\u9fa5]+/g, "-").replace(/^-+|-+$/g, "");
  return (base || "section") + "-" + index;
}

function renderMarkdown(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const toc = [];
  let inCode = false;
  let codeLines = [];
  let listType = null;
  let para = [];

  function flushPara() {
    if (para.length) { out.push("<p>" + inline(para.join(" ")) + "</p>"); para = []; }
  }
  function flushList() {
    if (listType) { out.push(listType === "ul" ? "</ul>" : "</ol>"); listType = null; }
  }
  function inline(text) {
    let s = escHtml(text);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (all, alt, src) => {
      return /^https?:\/\//i.test(src) ? '<img src="' + src + '" alt="' + alt + '" loading="lazy" />' : all;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, txt, href) => {
      return /^(https?:\/\/|\/|#)/i.test(href) ? '<a href="' + href + '" rel="noopener noreferrer">' + txt + "</a>" : all;
    });
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
    return s;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      if (inCode) { out.push("<pre><code>" + escHtml(codeLines.join("\n")) + "</code></pre>"); codeLines = []; inCode = false; }
      else { flushPara(); flushList(); inCode = true; }
      continue;
    }
    if (inCode) { codeLines.push(line); continue; }
    if (/^\s*$/.test(line)) { flushPara(); flushList(); continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flushPara(); flushList();
      const level = h[1].length;
      const text = h[2].trim();
      const anchor = slugifyHeading(text, toc.length + 1);
      if (level === 2 || level === 3) toc.push({ level, text, anchor });
      out.push("<h" + level + ' id="' + anchor + '">' + inline(text) + "</h" + level + ">");
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flushPara(); flushList(); out.push("<hr />"); continue; }
    if (/^\s*>\s?/.test(line)) {
      flushPara(); flushList();
      const quote = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) { quote.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
      i--;
      out.push("<blockquote>" + inline(quote.join(" ")) + "</blockquote>");
      continue;
    }
    const li = line.match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
    if (li) {
      flushPara();
      const type = /\d+\./.test(li[1]) ? "ol" : "ul";
      if (listType !== type) { flushList(); out.push(type === "ul" ? "<ul>" : "<ol>"); listType = type; }
      out.push("<li>" + inline(li[2]) + "</li>");
      continue;
    }
    para.push(line.trim());
  }
  if (inCode) out.push("<pre><code>" + escHtml(codeLines.join("\n")) + "</code></pre>");
  flushPara(); flushList();
  return { html: out.join("\n"), toc };
}

/* ------------------------------ 内容目录：文章 / 企划文档 ------------------------------ */
function safeJoin(base, rel) {
  const full = path.resolve(base, rel);
  const root = path.resolve(base);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

function listMarkdownFiles(dir) {
  const out = [];
  function walk(d, rel) {
    if (!fs.existsSync(d)) return;
    for (const name of fs.readdirSync(d)) {
      if (name.startsWith(".")) continue;
      const full = path.join(d, name);
      const st = fs.statSync(full);
      if (st.isDirectory()) walk(full, path.join(rel, name));
      else if (/\.(md|markdown)$/i.test(name)) out.push({ full, rel: path.join(rel, name), mtime: st.mtime.toISOString(), size: st.size });
    }
  }
  walk(dir, "");
  return out;
}

function articleMeta(item) {
  const raw = fs.readFileSync(item.full, "utf8");
  const { meta } = parseFrontMatter(raw);
  const rel = item.rel.replace(/\\/g, "/");
  return {
    slug: meta.slug || rel.replace(/\.(md|markdown)$/i, "").replace(/\//g, "--"),
    title: meta.title || path.basename(item.full).replace(/\.(md|markdown)$/i, ""),
    category: meta.category || (path.dirname(rel) === "." ? "未分类" : path.dirname(rel)),
    tags: Array.isArray(meta.tags) ? meta.tags : (meta.tags ? String(meta.tags).split(",").map(s => s.trim()) : []),
    summary: meta.summary || "",
    visibility: meta.visibility || "public",
    author: meta.author || "",
    updated: meta.updated || item.mtime.slice(0, 10),
    planId: meta.plan || "",
    order: Number(meta.order || 0),
    words: raw.replace(/^---[\s\S]*?---/, "").length,
    file: item.rel
  };
}

function listArticles(includePrivate) {
  const dir = path.join(CONTENT_DIR, "articles");
  return listMarkdownFiles(dir)
    .map(item => { try { return Object.assign(articleMeta(item), { __file: item.full }); } catch (e) { return null; } })
    .filter(Boolean)
    .filter(a => includePrivate || a.visibility === "public")
    .sort((a, b) => (a.order || 0) - (b.order || 0) || String(b.updated).localeCompare(String(a.updated)))
    .map(a => {
      const copy = Object.assign({}, a);
      delete copy.__file;
      return copy;
    });
}

function getArticle(slug, includePrivate) {
  const all = listArticles(true);
  const found = all.find(a => a.slug === slug);
  if (!found) return null;
  if (!includePrivate && found.visibility !== "public") return null;
  const raw = fs.readFileSync(path.join(CONTENT_DIR, "articles", found.file), "utf8");
  const { meta, body } = parseFrontMatter(raw);
  const rendered = renderMarkdown(body);
  const payload = {
    slug: found.slug,
    title: found.title,
    category: found.category,
    tags: found.tags,
    summary: found.summary,
    visibility: found.visibility,
    author: found.author,
    updated: found.updated,
    planId: found.planId,
    words: body.length,
    readingMinutes: Math.max(1, Math.round(body.length / 400)),
    toc: rendered.toc,
    html: rendered.html,
    meta
  };
  /* 登录用户额外拿到原始 Markdown，供「编辑」回填（访客拿不到） */
  if (includePrivate) payload.body = body;
  return payload;
}

function listPlanDocs(planId) {
  const dir = safeJoin(path.join(CONTENT_DIR, "plans"), planId);
  if (!dir) return [];
  if (!fs.existsSync(dir)) { try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { return []; } }
  return listMarkdownFiles(dir).map(item => {
    const raw = fs.readFileSync(item.full, "utf8");
    const { meta } = parseFrontMatter(raw);
    return {
      id: item.rel.replace(/\\/g, "/"),
      filename: path.basename(item.full),
      title: meta.title || path.basename(item.full).replace(/\.(md|markdown)$/i, ""),
      order: Number(meta.order || 0),
      updated: item.mtime.slice(0, 10),
      size: item.size
    };
  }).sort((a, b) => (a.order || 0) - (b.order || 0) || a.filename.localeCompare(b.filename));
}

function getPlanDoc(planId, docId) {
  const file = safeJoin(path.join(CONTENT_DIR, "plans"), path.join(planId, docId));
  if (!file || !/\.(md|markdown)$/i.test(file) || !fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, "utf8");
  const { meta, body } = parseFrontMatter(raw);
  const rendered = renderMarkdown(body);
  return {
    title: meta.title || path.basename(file).replace(/\.(md|markdown)$/i, ""),
    updated: meta.updated || "",
    order: Number(meta.order || 0),
    toc: rendered.toc,
    html: rendered.html,
    body: body,
    meta: meta
  };
}

/* ------------------------------ 文档写入（浏览器新建 / 编辑 → 写回 md） ------------------------------ */
const DOC_MAX_CHARS = 200 * 1024;

function safeSlug(s) {
  return String(s || "").trim().toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function safePart(s) { return /^[\w\u4e00-\u9fa5.-]+$/.test(String(s || "")); }

function yamlValue(v) {
  var s = String(v == null ? "" : v).replace(/[\r\n]+/g, " ").replace(/"/g, "'").trim();
  if (!s) return '""';
  if (/[:#\[\]{}&*!|>'"%@`,]/.test(s) || /^[-\d]/.test(s)) return '"' + s + '"';
  return s;
}

function buildFrontMatter(fields) {
  const keys = ["title", "slug", "category", "tags", "visibility", "author", "summary", "order", "updated", "plan"];
  const lines = ["---"];
  keys.forEach(function (k) {
    const v = fields[k];
    if (v === undefined || v === null || v === "") return;
    if (k === "tags") {
      const arr = Array.isArray(v) ? v : String(v).split(/[,，]/);
      const clean = arr.map(function (x) { return String(x).trim(); }).filter(Boolean);
      if (clean.length) lines.push("tags: [" + clean.map(yamlValue).join(", ") + "]");
      return;
    }
    if (k === "order") { lines.push("order: " + (Number(v) || 0)); return; }
    lines.push(k + ": " + yamlValue(v));
  });
  lines.push("---", "");
  return lines.join("\n");
}

function nextOrder(items) {
  return items.reduce(function (max, it) { return Math.max(max, Number(it.order) || 0); }, 0) + 1;
}

function articleBySlug(slug) {
  return listArticles(true).find(function (a) { return a.slug === slug; }) || null;
}

function plansBase() { return path.join(CONTENT_DIR, "plans"); }

/* ------------------------------ 任务进度（服务端派生，不允许手填） ------------------------------ */
function taskProgress(tasks) {
  const byId = new Map(tasks.map(t => [t.id, t]));
  const childrenOf = new Map();
  tasks.forEach(t => {
    const key = t.parentId || null;
    if (!childrenOf.has(key)) childrenOf.set(key, []);
    childrenOf.get(key).push(t);
  });
  function leaves(t) {
    const kids = childrenOf.get(t.id) || [];
    if (!kids.length) return [t];
    return kids.reduce((acc, k) => acc.concat(leaves(k)), []);
  }
  return function progressOf(id) {
    const t = byId.get(id);
    if (!t) return { done: 0, total: 0, pct: 0 };
    const leaf = leaves(t);
    const done = leaf.filter(x => x.status === "done").length;
    return { done, total: leaf.length, pct: leaf.length ? Math.round(done * 100 / leaf.length) : 0 };
  };
}

/* ------------------------------ 静态文件 ------------------------------ */
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2"
};

function serveStatic(req, res, pathname) {
  const decoded = decodeURIComponent(pathname);
  const rel = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  // 优先使用 dist 构建产物；找不到时回退到项目根目录（content/、uploads/ 等运行期文件）
  const staticBases = [WEB_ROOT, ROOT];
  let file = null;
  for (const base of staticBases) {
    const cand = safeJoin(base, rel);
    if (cand && fs.existsSync(cand) && !fs.statSync(cand).isDirectory()) { file = cand; break; }
  }
  if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 Not Found");
    return;
  }
  const ext = path.extname(file).toLowerCase();
  const noCache = ext === ".html";
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": noCache ? "no-store" : "no-cache"
  });
  fs.createReadStream(file).pipe(res);
}

/* ------------------------------ 路由 ------------------------------ */
async function handleApi(req, res, url) {
  const p = url.pathname;
  const user = sessionUser(req);

  if (p === "/api/health" && req.method === "GET") {
    return json(res, 200, { ok: true, app: "pixel-workstation", rev: db.rev, authenticated: !!user });
  }

  /* 演示登录 */
  if (p === "/api/auth/demo" && req.method === "POST") {
    const demo = db.users.find(u => u.email === "demo@local") || db.users[0];
    const sid = createSession(demo.id);
    setSessionCookie(res, sid);
    return json(res, 200, { user: publicUser(demo), demo: true });
  }
  if (p === "/api/auth/logout" && req.method === "POST") {
    const sid = parseCookies(req).ws_sid;
    if (sid) sessions.delete(sid);
    res.setHeader("Set-Cookie", "ws_sid=; Path=/; HttpOnly; Max-Age=0");
    return json(res, 200, { ok: true });
  }
  if (p === "/api/me" && req.method === "GET") {
    if (!user) return json(res, 401, { error: "unauthorized", message: "需要登录" });
    return json(res, 200, { user: publicUser(user) });
  }
  if (p === "/api/me" && req.method === "PATCH") {
    if (!user) return json(res, 401, { error: "unauthorized", message: "需要登录" });
    const body = JSON.parse((await readBody(req)) || "{}");
    ["name", "title", "bio", "avatar", "avatarTone", "initials"].forEach(k => {
      if (typeof body[k] === "string") user[k] = body[k].slice(0, 200);
    });
    saveDB();
    return json(res, 200, { user: publicUser(user) });
  }

  /* 公开文章：guest 也能读 public */
  if (p === "/api/articles" && req.method === "GET") {
    return json(res, 200, { articles: listArticles(!!user) });
  }
  if (p.startsWith("/api/articles/") && req.method === "GET") {
    const slug = decodeURIComponent(p.slice("/api/articles/".length));
    const article = getArticle(slug, !!user);
    if (!article) return json(res, user ? 404 : 401, { error: "not_found", message: "文章不存在或无权访问" });
    return json(res, 200, article);
  }

  /* 以下接口需要登录 */
  if (!user) return json(res, 401, { error: "unauthorized", message: "需要登录后才能访问" });

  /* 素材上传：原始字节落盘到 uploads/<年-月>/，前端只保存 URL */
  if (p === "/api/media" && req.method === "POST") {
    if (!user) return json(res, 401, { error: "unauthorized", message: "需要登录后才能上传素材" });
    const rawName = String(url.searchParams.get("name") || "file");
    const ctype = String(req.headers["content-type"] || "").split(";")[0] || "application/octet-stream";
    const MAX = 25 * 1024 * 1024;
    const tooBig = Number(req.headers["content-length"] || 0) > MAX;
    if (tooBig) return json(res, 413, { error: "too_large", message: "文件超过 25MB" });
    let buf;
    try { buf = await readRawBody(req, MAX); } catch (e) { return json(res, 413, { error: "too_large", message: "文件超过 25MB" }); }
    if (!buf || !buf.length) return json(res, 400, { error: "empty", message: "空文件" });
    let ext = (path.extname(rawName).toLowerCase() || "").replace(/[^.a-z0-9]/g, "");
    if (ctype === "image/jpeg") ext = ext || ".jpg";
    if (!ext) {
      const byType = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif",
        "image/svg+xml": ".svg", "application/pdf": ".pdf", "application/zip": ".zip", "text/plain": ".txt" };
      ext = byType[ctype] || ".bin";
    }
    const allowed = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".pdf", ".zip", ".md", ".txt", ".psd", ".ai", ".fig", ".bin"];
    if (allowed.indexOf(ext) === -1) {
      return json(res, 415, { error: "unsupported", message: "不支持的文件类型：" + ext });
    }
    const month = nowISO().slice(0, 7);
    const dir = path.join(UPLOAD_DIR, month);
    ensureDir(dir);
    const base = path.basename(rawName, path.extname(rawName))
      .replace(/[^\w\u4e00-\u9fa5.-]+/g, "_").slice(0, 48) || "file";
    const filename = uid("m") + "-" + base + ext;
    fs.writeFileSync(path.join(dir, filename), buf);
    const relUrl = "/uploads/" + month + "/" + filename;
    console.log("[media] 已保存", relUrl, buf.length + "B");
    return json(res, 200, {
      ok: true, url: relUrl, name: rawName, size: buf.length, type: ctype,
      path: "uploads/" + month + "/" + filename, uploadedAt: nowISO()
    });
  }

  /* 素材删除：删除 uploads/ 下的真实文件 */
  if (p === "/api/media" && req.method === "DELETE") {
    const rel = String(url.searchParams.get("url") || "");
    if (!/^\/uploads\/[^?]*$/.test(rel) || rel.indexOf("..") !== -1) {
      return json(res, 400, { error: "bad_request", message: "只允许删除 uploads/ 下的文件" });
    }
    const file = safeJoin(ROOT, rel.replace(/^\//, ""));
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return json(res, 404, { error: "not_found", message: "文件不存在（可能已被删除）" });
    }
    const size = fs.statSync(file).size;
    fs.unlinkSync(file);
    try {
      const parent = path.dirname(file);
      if (parent !== UPLOAD_DIR && fs.readdirSync(parent).length === 0) fs.rmdirSync(parent);
    } catch (e) {}
    console.log("[media] 已删除", rel, size + "B");
    return json(res, 200, { ok: true, url: rel, freed: size });
  }

  /* 清理孤儿素材文件：uploads/ 中真实存在、但 state.media 未引用 */
  if (p === "/api/media/cleanup" && req.method === "POST") {
    const state = db.state || {};
    const refs = new Set();
    (Array.isArray(state.media) ? state.media : []).forEach(function (m) {
      if (m && typeof m.url === "string" && m.url.indexOf("/uploads/") === 0) refs.add(m.url);
      if (m && typeof m.path === "string" && m.path) refs.add("/" + m.path.replace(/^\//, ""));
    });
    const removed = [];
    let freed = 0, scanned = 0;
    (function walk(dir) {
      if (!fs.existsSync(dir)) return;
      fs.readdirSync(dir).forEach(function (name) {
        const full = path.join(dir, name);
        const st = fs.statSync(full);
        if (st.isDirectory()) { walk(full); return; }
        scanned++;
        const relUrl = "/" + path.relative(ROOT, full).split(path.sep).join("/");
        if (!refs.has(relUrl)) {
          freed += st.size;
          try { fs.unlinkSync(full); removed.push(relUrl); } catch (e) {}
        }
      });
    })(UPLOAD_DIR);
    (function prune(dir) {
      if (!fs.existsSync(dir)) return;
      fs.readdirSync(dir).forEach(function (name) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) {
          prune(full);
          try { if (fs.readdirSync(full).length === 0) fs.rmdirSync(full); } catch (e) {}
        }
      });
    })(UPLOAD_DIR);
    console.log("[media] 清理孤儿文件", removed.length + " 个", freed + "B");
    return json(res, 200, { ok: true, scanned: scanned, deleted: removed.length, freed: freed, files: removed.slice(0, 50) });
  }

  /* 知识库文章写入：创建 / 编辑 / 删除，落盘 content/articles/<slug>.md */
  if (p === "/api/articles" && req.method === "POST") {
    const body = JSON.parse((await readBody(req, DOC_MAX_CHARS * 3)) || "{}");
    const title = String(body.title || "").trim();
    if (!title) return json(res, 400, { error: "bad_request", message: "标题不能为空" });
    if (title.length > 120) return json(res, 400, { error: "bad_request", message: "标题不能超过 120 字" });
    const text = String(body.body || "");
    if (text.length > DOC_MAX_CHARS) return json(res, 413, { error: "too_large", message: "正文超过 200KB" });
    const all = listArticles(true);
    let base = safeSlug(body.slug || title) || uid("a");
    let slug = base;
    let n = 2;
    while (all.some(function (a) { return a.slug === slug; })) { slug = base + "-" + n; n++; }
    const meta = {
      title: title,
      slug: slug,
      category: String(body.category || "未分类").trim() || "未分类",
      tags: body.tags || "",
      visibility: body.visibility === "public" ? "public" : "private",
      author: user.name,
      summary: String(body.summary || "").trim(),
      order: Number(body.order) > 0 ? Number(body.order) : nextOrder(all),
      updated: nowISO().slice(0, 10),
      plan: String(body.plan || "").trim()
    };
    const full = safeJoin(path.join(CONTENT_DIR, "articles"), slug + ".md");
    if (!full) return json(res, 400, { error: "bad_request", message: "slug 不合法" });
    fs.writeFileSync(full, buildFrontMatter(meta) + "\n" + text, "utf8");
    console.log("[articles] 已创建 content/articles/" + slug + ".md");
    return json(res, 201, { ok: true, article: getArticle(slug, true) });
  }
  if (p.startsWith("/api/articles/") && (req.method === "PUT" || req.method === "DELETE")) {
    let slug = "";
    try { slug = decodeURIComponent(p.slice("/api/articles/".length)); } catch (e) { return json(res, 400, { error: "bad_request" }); }
    const found = articleBySlug(slug);
    if (!found) return json(res, 404, { error: "not_found", message: "文章不存在" });
    const full = safeJoin(path.join(CONTENT_DIR, "articles"), found.file);
    if (!full || !fs.existsSync(full)) return json(res, 404, { error: "not_found", message: "文件不存在" });
    if (req.method === "DELETE") {
      fs.unlinkSync(full);
      console.log("[articles] 已删除 content/articles/" + found.file);
      return json(res, 200, { ok: true, slug: slug });
    }
    const body = JSON.parse((await readBody(req, DOC_MAX_CHARS * 3)) || "{}");
    const parsed = parseFrontMatter(fs.readFileSync(full, "utf8"));
    const old = parsed.meta || {};
    const text = body.body === undefined ? parsed.body : String(body.body || "");
    if (text.length > DOC_MAX_CHARS) return json(res, 413, { error: "too_large", message: "正文超过 200KB" });
    const title = body.title !== undefined ? String(body.title).trim() : String(old.title || found.title || "");
    if (!title) return json(res, 400, { error: "bad_request", message: "标题不能为空" });
    const meta = {
      title: title,
      slug: slug,
      category: body.category !== undefined ? (String(body.category).trim() || "未分类") : (old.category || found.category),
      tags: body.tags !== undefined ? body.tags : (old.tags || ""),
      visibility: body.visibility !== undefined ? (body.visibility === "public" ? "public" : "private") : (old.visibility || found.visibility),
      author: old.author || user.name,
      summary: body.summary !== undefined ? String(body.summary).trim() : (old.summary || ""),
      order: body.order !== undefined && body.order !== "" ? Number(body.order) || 0 : (Number(old.order) || Number(found.order) || 0),
      updated: nowISO().slice(0, 10),
      plan: body.plan !== undefined ? String(body.plan || "").trim() : (old.plan || "")
    };
    fs.writeFileSync(full, buildFrontMatter(meta) + "\n" + text, "utf8");
    console.log("[articles] 已更新 content/articles/" + found.file);
    return json(res, 200, { ok: true, article: getArticle(slug, true) });
  }

  /* 删除企划文档目录：DELETE /api/plans/:planId/docs-dir */
  if (/^\/api\/plans\/[^/]+\/docs-dir$/.test(p) && req.method === "DELETE") {
    const rawId = p.slice("/api/plans/".length, -"/docs-dir".length);
    let planId = "";
    try { planId = decodeURIComponent(rawId); } catch (e) { return json(res, 400, { error: "bad_request" }); }
    if (!safePart(planId)) return json(res, 400, { error: "bad_request", message: "企划 ID 不合法" });
    const dir = path.join(plansBase(), planId);
    let count = 0;
    if (fs.existsSync(dir)) {
      count = fs.readdirSync(dir).filter(function (f) { return fs.statSync(path.join(dir, f)).isFile(); }).length;
      fs.rmSync(dir, { recursive: true, force: true });
    }
    console.log("[plan-docs] 已删除文档目录 content/plans/" + planId + "（" + count + " 个文件）");
    return json(res, 200, { ok: true, planId: planId, removed: count, dir: "content/plans/" + planId });
  }

  /* 企划文档写入：POST /api/plans/:planId/docs、PUT/DELETE /api/plans/:planId/docs/:docId */
  if (/^\/api\/plans\/[^/]+\/docs(\/.*)?$/.test(p) && (req.method === "POST" || req.method === "PUT" || req.method === "DELETE")) {
    const rest = p.slice("/api/plans/".length);
    const cut = rest.indexOf("/docs");
    let planId = "", tail = "";
    try {
      planId = decodeURIComponent(rest.slice(0, cut));
      tail = rest.slice(cut + "/docs".length).replace(/^\//, "");
    } catch (e) { return json(res, 400, { error: "bad_request" }); }
    if (!safePart(planId)) return json(res, 400, { error: "bad_request", message: "企划 ID 不合法" });
    const dir = path.join(plansBase(), planId);
    ensureDir(dir);
    const docId = tail ? decodeURIComponent(tail) : "";
    const existing = listPlanDocs(planId);
    if (req.method === "DELETE") {
      const full = docId ? safeJoin(dir, docId) : null;
      if (!full || !fs.existsSync(full) || !/\.(md|markdown)$/i.test(full)) return json(res, 404, { error: "not_found", message: "文档不存在" });
      fs.unlinkSync(full);
      try { if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir); } catch (e) {}
      console.log("[plan-docs] 已删除 content/plans/" + planId + "/" + docId);
      return json(res, 200, { ok: true, planId: planId, docId: docId });
    }
    if (req.method === "PUT") {
      const full = docId ? safeJoin(dir, docId) : null;
      if (!full || !fs.existsSync(full) || !/\.(md|markdown)$/i.test(full)) return json(res, 404, { error: "not_found", message: "文档不存在" });
      const body = JSON.parse((await readBody(req, DOC_MAX_CHARS * 3)) || "{}");
      const parsed = parseFrontMatter(fs.readFileSync(full, "utf8"));
      const text = body.body === undefined ? parsed.body : String(body.body || "");
      if (text.length > DOC_MAX_CHARS) return json(res, 413, { error: "too_large", message: "正文超过 200KB" });
      const fallbackTitle = path.basename(full).replace(/\.(md|markdown)$/i, "");
      const title = body.title !== undefined ? String(body.title).trim() : String(parsed.meta.title || fallbackTitle);
      if (!title) return json(res, 400, { error: "bad_request", message: "标题不能为空" });
      const meta = {
        title: title,
        order: body.order !== undefined && body.order !== "" ? Number(body.order) || 0 : (Number(parsed.meta.order) || 0),
        updated: nowISO().slice(0, 10),
        author: user.name
      };
      fs.writeFileSync(full, buildFrontMatter(meta) + "\n" + text, "utf8");
      console.log("[plan-docs] 已更新 content/plans/" + planId + "/" + docId);
      return json(res, 200, {
        ok: true, planId: planId,
        document: { id: docId, filename: path.basename(full), title: title, order: meta.order, updated: meta.updated, size: fs.statSync(full).size }
      });
    }
    /* POST：新建企划文档 */
    const body = JSON.parse((await readBody(req, DOC_MAX_CHARS * 3)) || "{}");
    const title = String(body.title || "").trim();
    if (!title) return json(res, 400, { error: "bad_request", message: "标题不能为空" });
    if (title.length > 120) return json(res, 400, { error: "bad_request", message: "标题不能超过 120 字" });
    const text = String(body.body || "");
    if (text.length > DOC_MAX_CHARS) return json(res, 413, { error: "too_large", message: "正文超过 200KB" });
    let base = safeSlug(body.filename || title) || uid("doc");
    let filename = base + ".md", n = 2;
    while (existing.some(function (d) { return d.filename === filename; })) { filename = base + "-" + n + ".md"; n++; }
    const meta = {
      title: title,
      order: Number(body.order) > 0 ? Number(body.order) : nextOrder(existing),
      updated: nowISO().slice(0, 10),
      author: user.name
    };
    fs.writeFileSync(path.join(dir, filename), buildFrontMatter(meta) + "\n" + text, "utf8");
    console.log("[plan-docs] 已创建 content/plans/" + planId + "/" + filename);
    const st = fs.statSync(path.join(dir, filename));
    return json(res, 201, {
      ok: true, planId: planId,
      document: { id: filename, filename: filename, title: title, order: meta.order, updated: meta.updated, size: st.size }
    });
  }

  /* 新建企划后自动建目录与「企划案-总览.md」模板 */
  if (/^\/api\/plans\/[^/]+\/scaffold$/.test(p) && req.method === "POST") {
    let planId = "";
    try { planId = decodeURIComponent(p.split("/")[3]); } catch (e) { return json(res, 400, { error: "bad_request" }); }
    if (!safePart(planId)) return json(res, 400, { error: "bad_request", message: "企划 ID 不合法" });
    const dir = path.join(plansBase(), planId);
    ensureDir(dir);
    const created = [];
    const tplName = "企划案-总览.md";
    const tpl = path.join(dir, tplName);
    if (!fs.existsSync(tpl)) {
      const meta = { title: "企划案 · 总览", order: 1, updated: nowISO().slice(0, 10), author: user.name };
      const body = [
        "# 企划案 · 总览", "",
        "## 一句话定位", "",
        "（用一句话说清这个企划要做什么、给谁看）", "",
        "## 目标与验收", "",
        "- 目标一：",
        "- 目标二：", "",
        "## 里程碑", "",
        "- [ ] 阶段一：",
        "- [ ] 阶段二：", "",
        "## 参考资料", "",
        "- （链接、参考作品、竞品、灵感）", ""
      ].join("\n");
      fs.writeFileSync(tpl, buildFrontMatter(meta) + "\n" + body, "utf8");
      created.push(tplName);
      console.log("[plans] 已创建模板 content/plans/" + planId + "/" + tplName);
    }
    return json(res, 200, { ok: true, planId: planId, dir: "content/plans/" + planId, created: created });
  }

  if (p === "/api/bootstrap" && req.method === "GET") {
    return json(res, 200, { rev: db.rev, state: db.state, user: publicUser(user) });
  }
  if (p === "/api/state" && req.method === "PUT") {
    const body = JSON.parse((await readBody(req)) || "{}");
    if (body.state && typeof body.state === "object") {
      const next = body.state;
      /* 服务端硬约束：任务不允许携带 progress 字段 */
      if (Array.isArray(next.tasks)) {
        next.tasks.forEach(t => { delete t.progress; });
      }
      db.state = next;
      db.rev = (db.rev || 0) + 1;
      saveDB();
      return json(res, 200, { rev: db.rev, savedAt: db.updatedAt });
    }
    return json(res, 400, { error: "bad_request", message: "缺少 state" });
  }
  if (p === "/api/tasks/tree" && req.method === "GET") {
    const state = db.state || {};
    const tasks = Array.isArray(state.tasks) ? state.tasks : [];
    const progressOf = taskProgress(tasks);
    const byParent = new Map();
    tasks.forEach(t => {
      const key = t.parentId || null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(t);
    });
    const build = (parentId) => (byParent.get(parentId) || [])
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map(t => ({
        id: t.id, title: t.title, depth: t.parentId ? ((byParent.get(t.id) || [])[0] ? 2 : 1) : 0,
        status: t.status, project: t.project, category: t.category, priority: t.priority,
        progress: (byParent.get(t.id) || []).length ? progressOf(t.id) : null,
        children: build(t.id)
      }));
    return json(res, 200, { tree: build(null) });
  }
  if (p.startsWith("/api/plans/") && p.indexOf("/docs") !== -1 && req.method === "GET") {
    const rest = p.slice("/api/plans/".length);
    const [planId, tail] = rest.split("/docs");
    if (!planId) return json(res, 400, { error: "bad_request" });
    if (!tail || tail === "/") {
      return json(res, 200, { documents: listPlanDocs(decodeURIComponent(planId)) });
    }
    const docId = decodeURIComponent(tail.replace(/^\//, ""));
    const doc = getPlanDoc(decodeURIComponent(planId), docId);
    if (!doc) return json(res, 404, { error: "not_found", message: "文档不存在" });
    return json(res, 200, doc);
  }
  if (p === "/api/content/tree" && req.method === "GET") {
    return json(res, 200, {
      articles: listArticles(true),
      planDocs: (db.state && Array.isArray(db.state.plans) ? db.state.plans : []).map(pl => ({ planId: pl.id, documents: listPlanDocs(pl.id) }))
    });
  }
  return json(res, 404, { error: "not_found", message: "接口不存在" });
}

/* ------------------------------ 启动 ------------------------------ */
ensureDir(CONTENT_DIR);
ensureDir(path.join(CONTENT_DIR, "articles"));
ensureDir(path.join(CONTENT_DIR, "plans"));
ensureDir(UPLOAD_DIR);
loadDB();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://" + (req.headers.host || HOST));
  try {
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Method Not Allowed");
    }
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error("[server]", e && e.stack || e);
    json(res, 500, { error: "internal_error", message: String(e && e.message || e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log("像素工作台后端已启动");
  console.log("  http://" + HOST + ":" + PORT + "/");
  console.log("  数据文件 " + DB_FILE);
  console.log("  内容目录 " + CONTENT_DIR);
  console.log("  演示登录 POST /api/auth/demo");
});
