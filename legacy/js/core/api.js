/* ============================================================
 * 工作台 · API 访问层（服务端模式）
 * 后端存在时：mode = "server"，业务数据全部走服务端
 * 后端不存在时：mode = "local"，退回纯静态 + localStorage
 * ============================================================ */
(function () {
  "use strict";
  window.WS = window.WS || {};

  var info = { mode: "local", online: false, user: null, rev: 0 };

  function request(method, url, body) {
    var opts = {
      method: method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {}
    };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = { raw: text }; }
        if (!res.ok) {
          var err = new Error((data && data.message) || res.statusText || ("HTTP " + res.status));
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  var api = {
    get mode() { return info.mode; },
    get online() { return info.online; },
    get user() { return info.user; },
    get rev() { return info.rev; },
    onUnauthorized: null,

    get: function (p) { return request("GET", p); },
    post: function (p, b) { return request("POST", p, b === undefined ? {} : b); },
    put: function (p, b) { return request("PUT", p, b === undefined ? {} : b); },
    del: function (p) { return request("DELETE", p); },

    /* 探测后端：/api/health 通 → 服务端模式，并尝试取当前登录用户 */
    init: function () {
      return request("GET", "/api/health").then(function (health) {
        if (!health || !health.ok) throw new Error("no-backend");
        info.mode = "server";
        info.online = true;
        return request("GET", "/api/me").then(function (me) {
          info.user = (me && me.user) || null;
          return info;
        }).catch(function (err) {
          if (err && err.status === 401) { info.user = null; return info; }
          throw err;
        });
      }).catch(function () {
        info.mode = "local";
        info.online = false;
        info.user = null;
        return info;
      });
    },

    me: function () {
      return request("GET", "/api/me").then(function (r) { info.user = r && r.user; return info.user; })
        .catch(function (err) { if (err.status === 401) { info.user = null; return null; } throw err; });
    },

    bootstrap: function () {
      return request("GET", "/api/bootstrap").then(function (r) {
        info.rev = (r && r.rev) || 0;
        if (r && r.user) info.user = r.user;
        return r;
      });
    },

    demoLogin: function () {
      return request("POST", "/api/auth/demo").then(function (r) {
        info.user = r && r.user;
        return info.user;
      });
    },

    logout: function () {
      return request("POST", "/api/auth/logout").then(function (r) {
        info.user = null;
        return r;
      });
    },

    saveState: function (state) {
      return request("PUT", "/api/state", { state: state }).then(function (r) {
        info.rev = (r && r.rev) || info.rev;
        return r;
      });
    },

    /* 素材上传：把文件原始字节 POST 到 /api/media，服务端保存到 uploads/ 并返回路径 */
    uploadMedia: function (file) {
      var name = (file && file.name) || "asset";
      return fetch("/api/media?name=" + encodeURIComponent(name), {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": (file && file.type) || "application/octet-stream" },
        body: file
      }).then(function (res) {
        return res.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = { raw: text }; }
          if (!res.ok) {
            var err = new Error((data && (data.message || data.error)) || ("HTTP " + res.status));
            err.status = res.status;
            err.data = data;
            throw err;
          }
          return data;
        });
      });
    },

    /* 文章 / 企划文档（后端读取服务端文件并处理，正文不落浏览器缓存） */
    articles: function () { return request("GET", "/api/articles"); },
    article: function (slug) { return request("GET", "/api/articles/" + encodeURIComponent(slug)); },
    planDocs: function (planId) { return request("GET", "/api/plans/" + encodeURIComponent(planId) + "/docs"); },
    planDoc: function (planId, docId) {
      return request("GET", "/api/plans/" + encodeURIComponent(planId) + "/docs/" + encodeURIComponent(docId));
    },

    /* 写回 md：知识库文章 */
    articleCreate: function (data) { return request("POST", "/api/articles", data || {}); },
    articleUpdate: function (slug, data) {
      return request("PUT", "/api/articles/" + encodeURIComponent(slug), data || {});
    },
    mediaDelete: function (url) {
      return request("DELETE", "/api/media?url=" + encodeURIComponent(url || ""));
    },
    mediaCleanup: function () {
      return request("POST", "/api/media/cleanup");
    },
    planDocsPurge: function (planId) {
      return request("DELETE", "/api/plans/" + encodeURIComponent(planId) + "/docs-dir");
    },
    articleDelete: function (slug) {
      return request("DELETE", "/api/articles/" + encodeURIComponent(slug));
    },

    /* 写回 md：企划文档 */
    planDocCreate: function (planId, data) {
      return request("POST", "/api/plans/" + encodeURIComponent(planId) + "/docs", data || {});
    },
    planDocUpdate: function (planId, docId, data) {
      return request("PUT", "/api/plans/" + encodeURIComponent(planId) + "/docs/" + encodeURIComponent(docId), data || {});
    },
    planDocDelete: function (planId, docId) {
      return request("DELETE", "/api/plans/" + encodeURIComponent(planId) + "/docs/" + encodeURIComponent(docId));
    },
    planScaffold: function (planId) {
      return request("POST", "/api/plans/" + encodeURIComponent(planId) + "/scaffold", {});
    }
  };

  window.WS.api = api;
})();
