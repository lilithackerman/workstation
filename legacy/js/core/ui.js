/* ============================================================
 * 像素工作台 · UI 基础库（DOM、格式化、图表、弹层）
 * 通过 window.WS.ui 访问；图表在 window.WS.chart
 * ============================================================ */
(function () {
  "use strict";
  var WS = window.WS || (window.WS = {});

  var WEEK = ["日", "一", "二", "三", "四", "五", "六"];

  /* ------------------------------ 基础 ------------------------------ */
  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function icon(name, cls) {
    return '<span class="ic-wrap ' + (cls || "") + '" aria-hidden="true"><svg class="ic"><use href="#i-' + name + '"></use></svg></span>';
  }
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = String(html).trim();
    return t.content.firstElementChild;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function num(n) { return (n == null ? 0 : n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 200);
    };
  }
  function uid(prefix) { return WS.store ? WS.store.uid(prefix) : (prefix || "id") + Date.now(); }
  /* 事件委托：同一 root 上相同的 event+selector 只保留一个监听器（内部总是调用最新 fn）。
     视图每次重渲染都会重新 bind，若不去重，监听器会不断累积，
     一次点击会被重复执行多次（曾导致任务勾选使「本周完成」一次 +22）。 */
  function delegate(root, selector, event, fn) {
    if (!root || !root.addEventListener) return;
    var reg = root.__wsDelegates || (root.__wsDelegates = {});
    var key = event + "::" + selector;
    if (reg[key]) { reg[key].fn = fn; return; }
    var entry = { fn: fn };
    reg[key] = entry;
    root.addEventListener(event, function (e) {
      var t = e.target;
      var target = t && t.closest ? t.closest(selector) : null;
      if (target && root.contains(target)) entry.fn.call(target, e, target);
    });
  }

  /* ------------------------------ 时间 ------------------------------ */
  function d2(x) { return x < 10 ? "0" + x : "" + x; }
  function fmtDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d)) return "—";
    return d.getFullYear() + "-" + d2(d.getMonth() + 1) + "-" + d2(d.getDate());
  }
  function fmtTime(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return d2(d.getHours()) + ":" + d2(d.getMinutes());
  }
  function fmtShort(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    return (d.getMonth() + 1) + "月" + d.getDate() + "日";
  }
  function fmtDue(iso) {
    if (!iso) return "未设置";
    var d = new Date(iso);
    if (isNaN(d)) return "—";
    var t = new Date();
    var key = function (x) { return x.getFullYear() + "-" + x.getMonth() + "-" + x.getDate(); };
    var diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
    var hm = fmtTime(iso);
    if (diff === 0) return "今天 " + hm;
    if (diff === 1) return "明天 " + hm;
    if (diff === -1) return "昨天 " + hm;
    if (diff > 1 && diff < 7) return "周" + WEEK[d.getDay()] + " " + hm;
    return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + (hm === "00:00" ? "" : hm);
  }
  function timeAgo(iso) {
    if (!iso) return "—";
    var diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (isNaN(diff)) return "—";
    if (diff < 45) return "刚刚";
    if (diff < 3600) return Math.round(diff / 60) + " 分钟前";
    if (diff < 86400) return Math.round(diff / 3600) + " 小时前";
    if (diff < 86400 * 2) return "昨天 " + fmtTime(iso);
    if (diff < 86400 * 7) return Math.round(diff / 86400) + " 天前";
    return fmtShort(iso);
  }
  function isOverdue(iso) {
    if (!iso) return false;
    return new Date(iso).getTime() < Date.now();
  }
  function isToday(iso) {
    if (!iso) return false;
    var a = new Date(iso), b = new Date();
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function weekday(iso) { return "周" + WEEK[new Date(iso).getDay()]; }
  function dateInput(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return d.getFullYear() + "-" + d2(d.getMonth() + 1) + "-" + d2(d.getDate());
  }
  function fromInputDate(v, h, m) {
    if (!v) return null;
    var p = v.split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2], h == null ? 18 : h, m || 0, 0, 0).toISOString();
  }
  function greeting() {
    var h = new Date().getHours();
    if (h < 6) return "夜深了";
    if (h < 11) return "早上好";
    if (h < 14) return "中午好";
    if (h < 18) return "下午好";
    return "晚上好";
  }

  /* ------------------------------ Toast ------------------------------ */
  function toast(msg, type, ms) {
    var box = document.getElementById("toasts");
    if (!box) return;
    var tone = type === "ok" || type === "success" ? "ok" : type === "warn" ? "warn" : type === "error" ? "error" : "info";
    var ic = tone === "ok" ? "check" : tone === "warn" ? "alert-triangle" : tone === "error" ? "alert-circle" : "info";
    var t = document.createElement("div");
    t.className = "toast " + tone;
    t.innerHTML = icon(ic) + "<span>" + esc(msg) + "</span>";
    box.appendChild(t);
    setTimeout(function () { t.classList.add("out"); setTimeout(function () { t.remove(); }, 240); }, ms || 2600);
  }

  /* ------------------------------ 弹层 ------------------------------ */
  var openModals = [];
  function modal(opts) {
    opts = opts || {};
    var mask = document.createElement("div");
    mask.className = "modal-mask";
    var size = opts.size === "wide" ? " wide" : opts.size === "narrow" ? " narrow" : "";
    var actions = opts.actions || [];
    var btnHtml = actions.map(function (a, i) {
      return '<button type="button" class="btn ' + (a.kind === "primary" ? "primary" : a.kind === "danger" ? "danger" : a.kind === "ghost" ? "ghost" : "") + '" data-act="' + i + '"' + (a.disabled ? " disabled" : "") + ">" + (a.icon ? icon(a.icon) : "") + esc(a.label) + "</button>";
    }).join("");
    mask.innerHTML =
      '<div class="modal' + size + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || "对话框") + '">' +
      '<div class="modal-head"><div><h3>' + esc(opts.title || "") + "</h3>" + (opts.sub ? '<div class="sub">' + esc(opts.sub) + "</div>" : "") + "</div>" +
      '<button type="button" class="icon-btn modal-close" aria-label="关闭" data-close>' + icon("x") + "</button></div>" +
      '<div class="modal-body"></div>' +
      (btnHtml ? '<div class="modal-foot">' + (opts.left ? '<div class="left">' + opts.left + "</div>" : "") + btnHtml + "</div>" : "") +
      "</div>";
    var body = mask.querySelector(".modal-body");
    if (typeof opts.body === "string") body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);
    document.getElementById("overlays").appendChild(mask);

    var lastFocus = document.activeElement;
    openModals.push(mask);
    function close() {
      openModals = openModals.filter(function (m) { return m !== mask; });
      mask.remove();
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (opts.onClose) opts.onClose();
    }
    mask.addEventListener("mousedown", function (e) {
      if (e.target === mask && opts.maskClose !== false) close();
    });
    mask.querySelector("[data-close]").addEventListener("click", close);
    mask.querySelectorAll("[data-act]").forEach(function (b, i) {
      b.addEventListener("click", function () {
        var a = actions[+b.dataset.act];
        if (!a) return;
        var keep = a.onClick ? a.onClick(close, mask) : null;
        if (keep !== false && a.close !== false) close();
      });
    });
    var focusable = mask.querySelector("input, textarea, select, button.btn, [tabindex]");
    if (focusable) setTimeout(function () { focusable.focus(); }, 30);
    return { el: mask, close: close, body: body };
  }

  function confirm(opts) {
    if (typeof opts === "string") opts = { title: "请确认", message: opts };
    opts = opts || {};
    return new Promise(function (resolve) {
      var done = false;
      var m = modal({
        title: opts.title || "请确认",
        size: "narrow",
        body: '<p style="font-size:12.5px;color:var(--text-2);line-height:1.7;margin:2px 0 8px">' + esc(opts.message || "") + "</p>",
        actions: [
          { label: opts.cancelText || "取消", kind: "ghost", onClick: function () { done = true; resolve(false); } },
          { label: opts.okText || "确认", kind: opts.danger ? "danger" : "primary", onClick: function () { done = true; resolve(true); } }
        ],
        onClose: function () { if (!done) resolve(false); }
      });
      return m;
    });
  }

  function drawer(opts) {
    opts = opts || {};
    var mask = document.createElement("div");
    mask.className = "drawer-mask";
    mask.innerHTML =
      '<aside class="drawer' + (opts.wide ? " wide" : "") + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || "详情") + '">' +
      '<div class="drawer-head"><div style="min-width:0"><h3>' + esc(opts.title || "") + "</h3>" + (opts.sub ? '<div class="sub" style="font-size:11px;color:var(--muted)">' + esc(opts.sub) + "</div>" : "") + "</div>" +
      '<div class="spacer"></div><div class="row" style="gap:4px">' + (opts.headActions || "") +
      '<button type="button" class="icon-btn" data-close aria-label="关闭">' + icon("x") + "</button></div></div>" +
      '<div class="drawer-body"></div>' +
      (opts.footer ? '<div class="drawer-foot">' + opts.footer + "</div>" : "") +
      "</aside>";
    var body = mask.querySelector(".drawer-body");
    if (typeof opts.body === "string") body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);
    document.getElementById("overlays").appendChild(mask);
    var lastFocus = document.activeElement;
    function close() { mask.remove(); if (lastFocus && lastFocus.focus) lastFocus.focus(); if (opts.onClose) opts.onClose(); }
    mask.addEventListener("mousedown", function (e) { if (e.target === mask) close(); });
    mask.querySelector("[data-close]").addEventListener("click", close);
    if (opts.onMount) opts.onMount(body, close, mask);
    return { el: mask, close: close, body: body };
  }

  /* 下拉菜单：anchor 为触发按钮元素 */
  function popover(anchor, content, opts) {
    opts = opts || {};
    var node = document.createElement("div");
    node.className = "popover";
    if (typeof content === "string") node.innerHTML = content;
    else node.appendChild(content);
    document.getElementById("overlays").appendChild(node);
    function place() {
      var r = anchor.getBoundingClientRect();
      var w = node.offsetWidth, h = node.offsetHeight;
      var left = opts.align === "left" ? r.left : r.right - w;
      left = clamp(left, 8, window.innerWidth - w - 8);
      var top = r.bottom + 6;
      if (top + h > window.innerHeight - 10) top = Math.max(8, r.top - h - 6);
      node.style.left = left + "px";
      node.style.top = top + "px";
      node.style.position = "fixed";
    }
    place();
    function outside(e) {
      if (!node.contains(e.target) && !anchor.contains(e.target)) close();
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    function close() {
      node.remove();
      document.removeEventListener("mousedown", outside, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      if (opts.onClose) opts.onClose();
    }
    setTimeout(function () {
      document.addEventListener("mousedown", outside, true);
      document.addEventListener("keydown", onKey);
      window.addEventListener("resize", close);
    }, 0);
    return { el: node, close: close };
  }

  function menu(anchor, items) {
    var html = items.map(function (it, i) {
      if (it.sep) return '<div class="menu-sep"></div>';
      if (it.label) return '<div class="menu-label">' + esc(it.label) + "</div>";
      return '<button type="button" class="menu-item ' + (it.danger ? "danger" : "") + '" data-mi="' + i + '">' +
        (it.icon ? icon(it.icon) : "") + "<span>" + esc(it.text) + "</span>" +
        (it.sub ? '<span class="menu-sub">' + esc(it.sub) + "</span>" : "") + "</button>";
    }).join("");
    var p = popover(anchor, html, { align: "left" });
    p.el.querySelectorAll("[data-mi]").forEach(function (b) {
      b.addEventListener("click", function () {
        var it = items[+b.dataset.mi];
        p.close();
        if (it && it.onClick) it.onClick();
      });
    });
    return p;
  }

  /* ------------------------------ 空状态 ------------------------------ */
  function empty(opts) {
    opts = opts || {};
    return '<div class="empty ' + (opts.size === "sm" ? "sm " : "") + (opts.error ? "error" : "") + '">' +
      '<div class="empty-ic">' + icon(opts.icon || "box") + "</div>" +
      "<strong>" + esc(opts.title || "暂无数据") + "</strong>" +
      (opts.desc ? "<p>" + esc(opts.desc) + "</p>" : "") +
      (opts.actionHtml ? opts.actionHtml : (opts.action ? '<button type="button" class="btn sm ghost" data-empty-action>' + esc(opts.action) + "</button>" : "")) +
      "</div>";
  }

  function copy(text, okMsg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); toast(okMsg || "已复制到剪贴板", "ok"); }
      catch (e) { toast("复制失败，请手动选择", "warn"); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || "已复制到剪贴板", "ok"); }, fallback);
    } else fallback();
  }

  /* ------------------------------ 图表 ------------------------------ */
  function sparkline(values, opts) {
    opts = opts || {};
    var w = opts.w || 74, h = opts.h || 26, pad = 2;
    var data = (values || []).filter(function (v) { return v != null; });
    if (data.length < 2) return "";
    var min = Math.min.apply(null, data), max = Math.max.apply(null, data);
    var span = max - min || 1;
    var stepX = (w - pad * 2) / (data.length - 1);
    var pts = data.map(function (v, i) {
      return [pad + i * stepX, h - pad - ((v - min) / span) * (h - pad * 2)];
    });
    var line = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
    var area = line + " L" + pts[pts.length - 1][0].toFixed(1) + " " + h + " L" + pts[0][0].toFixed(1) + " " + h + " Z";
    var color = opts.color || "var(--accent)";
    var gid = "sg-" + Math.random().toString(36).slice(2, 8);
    return '<svg class="kpi-spark" viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + color + '" stop-opacity="0.32"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
      '<path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      "</svg>";
  }

  function lineChart(opts) {
    opts = opts || {};
    var w = opts.w || 560, h = opts.h || 180;
    var padL = 30, padR = 12, padT = 14, padB = 24;
    var series = opts.series || [];
    var labels = opts.labels || [];
    var all = series.reduce(function (a, s) { return a.concat(s.values || []); }, []).filter(function (v) { return v != null; });
    if (!all.length) return empty({ title: "暂无趋势数据", desc: "接入数据源后会自动生成趋势图", size: "sm" });
    var min = opts.min != null ? opts.min : Math.min.apply(null, all);
    var max = opts.max != null ? opts.max : Math.max.apply(null, all);
    if (min === max) { min = min - 1; max = max + 1; }
    var range = max - min;
    var iw = w - padL - padR, ih = h - padT - padB;
    var n = Math.max.apply(null, series.map(function (s) { return s.values.length; }));
    var stepX = n > 1 ? iw / (n - 1) : iw;
    var grid = 4;
    var svg = '<svg viewBox="0 0 ' + w + " " + h + '" width="100%" height="' + h + '" preserveAspectRatio="none" role="img" aria-label="' + esc(opts.aria || "趋势图") + '">';
    for (var i = 0; i <= grid; i++) {
      var gy = padT + (ih / grid) * i;
      var val = Math.round(max - (range / grid) * i);
      svg += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (w - padR) + '" y2="' + gy.toFixed(1) + '" stroke="var(--line-soft)" stroke-width="1"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" font-size="9" fill="var(--faint)">' + val + "</text>";
    }
    series.forEach(function (s, si) {
      var vals = s.values || [];
      var color = s.color || "var(--accent)";
      var pts = vals.map(function (v, idx) {
        var x = padL + idx * stepX;
        var y = padT + ih - ((v - min) / range) * ih;
        return [x, y];
      });
      if (s.area && pts.length) {
        var area = "M" + pts[0][0] + " " + (padT + ih) + " " + pts.map(function (p) { return "L" + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ") + " L" + pts[pts.length - 1][0] + " " + (padT + ih) + " Z";
        var gid = "lg-" + Math.random().toString(36).slice(2, 8);
        svg = '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity="0.26"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' + svg;
        svg += '<path d="' + area + '" fill="url(#' + gid + ')"/>';
      }
      var d = pts.map(function (p, idx) { return (idx ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
      svg += '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="' + (s.dashed ? "4 4" : "none") + '"/>';
      if (pts.length && si === 0) {
        var lastP = pts[pts.length - 1];
        svg += '<circle cx="' + lastP[0] + '" cy="' + lastP[1] + '" r="3.2" fill="' + color + '" stroke="var(--panel-solid)" stroke-width="2"/>';
      }
    });
    labels.forEach(function (lb, idx) {
      if (!lb) return;
      if (n > 7 && idx % 2 === 1 && idx !== n - 1) return;
      var x = padL + idx * stepX;
      svg += '<text x="' + x.toFixed(1) + '" y="' + (h - 7) + '" text-anchor="middle" font-size="9" fill="var(--faint)">' + esc(lb) + "</text>";
    });
    svg += "</svg>";
    if (opts.legend && series.length > 1) {
      svg = '<div class="row" style="gap:14px;flex-wrap:wrap;margin-bottom:6px">' + series.map(function (s) {
        return '<span class="icon-text" style="font-size:10.5px"><i style="width:8px;height:3px;border-radius:2px;background:' + (s.color || "var(--accent)") + '"></i>' + esc(s.name || "") + "</span>";
      }).join("") + "</div>" + svg;
    }
    return svg;
  }

  function bars(values, opts) {
    opts = opts || {};
    var data = values || [];
    if (!data.length) return empty({ title: "暂无数据", size: "sm" });
    var max = Math.max.apply(null, data.map(function (v) { return typeof v === "object" ? v.value : v; })) || 1;
    return '<div class="mini-bars" style="display:flex;align-items:flex-end;gap:' + (opts.gap || 4) + "px;height:" + (opts.h || 42) + 'px">' + data.map(function (item, i) {
      var v = typeof item === "object" ? item.value : item;
      var color = (typeof item === "object" && item.color) || opts.color || "var(--accent)";
      var pct = Math.max(4, Math.round((v / max) * 100));
      return '<div title="' + esc((typeof item === "object" && item.label) || v) + '" style="flex:1;height:' + pct + "%;border-radius:4px 4px 2px 2px;background:" + color + ";opacity:" + (i === data.length - 1 ? 1 : 0.55) + ';min-width:4px;transition:height .4s var(--ease)"></div>';
    }).join("") + "</div>";
  }

  function ring(pct, opts) {
    opts = opts || {};
    var size = opts.size || 74, sw = opts.stroke || 7;
    var r = (size - sw) / 2, c = 2 * Math.PI * r;
    var val = clamp(pct || 0, 0, 100);
    var color = opts.color || "var(--accent)";
    var off = c - (val / 100) * c;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" aria-hidden="true" style="transform:rotate(-90deg)">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="' + sw + '"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" style="transition:stroke-dashoffset .7s var(--ease);filter:drop-shadow(0 0 5px ' + color + '55)"/>' +
      (opts.label !== false ? '<text x="50%" y="50%" transform="rotate(90 ' + size / 2 + " " + size / 2 + ')" text-anchor="middle" dominant-baseline="central" font-size="' + (size * 0.24) + '" font-weight="700" fill="var(--text)">' + Math.round(val) + "%</text>" : "") +
      "</svg>";
  }

  function donut(items, opts) {
    opts = opts || {};
    var size = opts.size || 96, sw = opts.stroke || 12;
    var total = items.reduce(function (a, b) { return a + b.value; }, 0) || 1;
    var r = (size - sw) / 2, c = 2 * Math.PI * r;
    var acc = 0;
    var circles = items.map(function (it) {
      var frac = it.value / total;
      var dash = Math.max(0, frac * c - 2);
      var gap = c - dash;
      var seg = '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + it.color + '" stroke-width="' + sw + '" stroke-dasharray="' + dash.toFixed(1) + " " + gap.toFixed(1) + '" stroke-dashoffset="' + (-acc).toFixed(1) + '" transform="rotate(-90 ' + size / 2 + " " + size / 2 + ')" stroke-linecap="butt"/>';
      acc += frac * c;
      return seg;
    }).join("");
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" aria-hidden="true">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--line-soft)" stroke-width="' + sw + '"/>' + circles + "</svg>";
  }

  /* ------------------------------ 常用片段 ------------------------------ */
  /* 统一头像：名字对应当前用户时，自动使用「个人资料」里设置的头像与配色，
     这样在左下角账号卡里换过头像后，动态流、知识库、部署记录、AI 对话等处一起同步。 */
  function avatarToneOf(m) {
    return (m && m.color) || "a1";
  }
  function avatar(name, size, color) {
    var st = WS.store ? WS.store.state : null;
    var u = st && st.user;
    var m = WS.store ? WS.store.member(name) : { initials: (name || "?")[0], color: color || "a1" };
    var mine = !!(u && name && (name === u.name || (m && m.id && u.id && m.id === u.id)));
    var tone = mine ? (u.avatarTone || avatarToneOf(m)) : (m.color || color || "a1");
    var initials = mine ? (u.initials || String(u.name || "IA").slice(0, 2)) : (m.initials || (name || "?")[0]);
    var cls = "avatar " + (size ? size + " " : "") + tone;
    var title = esc(name || "");
    if (mine && u.avatar) {
      return '<span class="' + cls + ' has-img" title="' + title + '"><img src="' + esc(u.avatar) + '" alt="" /></span>';
    }
    return '<span class="' + cls + '" title="' + title + '">' + esc(initials) + "</span>";
  }
  function avatars(names, size) {
    return '<div class="avatars">' + (names || []).slice(0, 4).map(function (n) { return avatar(n, size); }).join("") +
      (names && names.length > 4 ? '<span class="avatar sm">+' + (names.length - 4) + "</span>" : "") + "</div>";
  }
  function planDot(color) {
    return '<span style="width:7px;height:7px;border-radius:99px;background:' + (color || "var(--accent)") + ';display:inline-block;flex:none"></span>';
  }
  function healthBadge(health) {
    var map = { ok: ["正常", "ok"], warn: ["关注", "warn"], danger: ["风险", "danger"] };
    var m = map[health] || map.ok;
    return '<span class="badge ' + m[1] + ' dot">' + m[0] + "</span>";
  }

  WS.ui = {
    esc: esc, icon: icon, el: el, $: $, $$: $$, clamp: clamp, num: num, debounce: debounce,
    uid: uid, delegate: delegate,
    fmtDate: fmtDate, fmtTime: fmtTime, fmtShort: fmtShort, fmtDue: fmtDue, timeAgo: timeAgo,
    isOverdue: isOverdue, isToday: isToday, weekday: weekday, dateInput: dateInput, fromInputDate: fromInputDate,
    greeting: greeting, d2: d2,
    toast: toast, modal: modal, confirm: confirm, drawer: drawer, popover: popover, menu: menu,
    empty: empty, copy: copy,
    avatar: avatar, avatars: avatars, planDot: planDot, healthBadge: healthBadge
  };
  WS.chart = { spark: sparkline, line: lineChart, bars: bars, ring: ring, donut: donut };
})();
