/* ============================================================
 * 像素工作台 · 工具箱模块
 * 路由：tools
 * 六个纯本地工具：时间戳 / Base64 / URL / 颜色 / JSON / 文本
 * 不读写 state，也不触发 commit
 * ============================================================ */
(function () {
  "use strict";

  var WS = window.WS;
  var ui = WS.ui;

  var WEEK = ["日", "一", "二", "三", "四", "五", "六"];

  /* ------------------------------ 通用小工具 ------------------------------ */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function localValue(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function fmtLocal(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function fmtUtc(d) {
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) +
      " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds()) + " UTC";
  }

  function weekdayCN(d) { return "星期" + WEEK[d.getDay()]; }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function setErr(id, msg) {
    var el = document.getElementById(id);
    if (!el) return;
    if (msg) {
      el.hidden = false;
      el.innerHTML = ui.icon("alert-triangle") + "<span>" + ui.esc(msg) + "</span>";
    } else {
      el.hidden = true;
      el.innerHTML = "";
    }
  }

  function kvRow(label, id) {
    return '<div class="tl-kv-row">' +
      '<span class="tl-k">' + ui.esc(label) + "</span>" +
      '<span class="tl-v" id="' + ui.esc(id) + '">—</span>' +
      '<button type="button" class="icon-btn tl-copy" data-copy="' + ui.esc(id) + '"' +
        ' aria-label="复制' + ui.esc(label) + '" title="复制' + ui.esc(label) + '">' + ui.icon("copy") + "</button>" +
    "</div>";
  }

  function statBox(label, id) {
    return '<div class="tl-stat"><b id="' + ui.esc(id) + '">0</b><span>' + ui.esc(label) + "</span></div>";
  }

  /* ------------------------------ 页面骨架 ------------------------------ */
  function headHtml() {
    return '<header class="page-head">' +
      '<div>' +
        '<div class="eyebrow">TOOLBOX</div>' +
        '<h1>' + ui.icon("wrench") + ' 工具箱 <span class="badge accent">6 个工具</span></h1>' +
        '<div class="sub">不离开工作台的常用小工具，全部在本地运行。</div>' +
      "</div>" +
      '<div class="head-actions"><span class="badge ok dot">本地运行</span></div>' +
    "</header>";
  }

  function tsCardHtml() {
    return '<article class="card tl-card" aria-labelledby="tl-ts-title">' +
      '<div class="card-head"><h3 id="tl-ts-title">' + ui.icon("clock") + ' 时间戳转换</h3>' +
        '<div class="spacer"></div><span class="tag">TIME</span></div>' +
      '<div class="card-body tl-body">' +
        '<p class="tl-desc">秒与毫秒自动识别，双向换算本地时间、UTC 与 ISO。</p>' +
        '<div class="field">' +
          '<label for="tl-ts-input">时间戳（秒或毫秒）</label>' +
          '<div class="tl-row">' +
            '<input class="input" id="tl-ts-input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="例如 1735689600 或 1735689600000">' +
            '<button type="button" class="btn sm" id="tl-ts-now">' + ui.icon("refresh") + "当前时间</button>" +
          "</div>" +
          '<div class="hint" id="tl-ts-unit">等待输入，将自动识别单位</div>' +
        "</div>" +
        '<div class="tl-kv">' +
          kvRow("本地时间", "tl-ts-local") +
          kvRow("UTC", "tl-ts-utc") +
          kvRow("ISO 8601", "tl-ts-iso") +
          kvRow("星期", "tl-ts-week") +
        "</div>" +
        '<div class="divider"></div>' +
        '<div class="field">' +
          '<label for="tl-ts-dt">日期时间（本地时区）</label>' +
          '<input class="input" id="tl-ts-dt" type="datetime-local">' +
        "</div>" +
        '<div class="tl-kv">' +
          kvRow("秒级时间戳", "tl-ts-sec") +
          kvRow("毫秒级时间戳", "tl-ts-ms") +
        "</div>" +
      "</div>" +
    "</article>";
  }

  function b64CardHtml() {
    return '<article class="card tl-card" aria-labelledby="tl-b64-title">' +
      '<div class="card-head"><h3 id="tl-b64-title">' + ui.icon("key") + ' Base64 编解码</h3>' +
        '<div class="spacer"></div><span class="tag">BASE64</span></div>' +
      '<div class="card-body tl-body">' +
        '<p class="tl-desc">UTF-8 安全，中文与 emoji 均可无损还原。</p>' +
        '<div class="segmented" role="group" id="tl-b64-seg" aria-label="Base64 模式">' +
          '<button type="button" class="active" data-b64-mode="encode">编码</button>' +
          '<button type="button" data-b64-mode="decode">解码</button>' +
        "</div>" +
        '<div class="field">' +
          '<label class="sr-only" for="tl-b64-in">Base64 输入</label>' +
          '<textarea class="textarea tl-ta" id="tl-b64-in" spellcheck="false" placeholder="输入要编码的文本…"></textarea>' +
        "</div>" +
        '<div class="tl-out-head">' +
          '<span class="tl-meta" id="tl-b64-meta">编码结果会显示在这里</span>' +
          '<button type="button" class="btn xs ghost" data-copy="tl-b64-out">' + ui.icon("copy") + "复制结果</button>" +
        "</div>" +
        '<div class="tl-err" id="tl-b64-err" hidden></div>' +
        '<pre class="tl-out" id="tl-b64-out" aria-live="polite"></pre>' +
      "</div>" +
    "</article>";
  }

  function urlCardHtml() {
    return '<article class="card tl-card" aria-labelledby="tl-url-title">' +
      '<div class="card-head"><h3 id="tl-url-title">' + ui.icon("link") + ' URL 编解码</h3>' +
        '<div class="spacer"></div><span class="tag">URL</span></div>' +
      '<div class="card-body tl-body">' +
        '<p class="tl-desc">按 encodeURIComponent 规则转义参数值，适合拼接查询串。</p>' +
        '<div class="segmented" role="group" id="tl-url-seg" aria-label="URL 模式">' +
          '<button type="button" class="active" data-url-mode="encode">编码</button>' +
          '<button type="button" data-url-mode="decode">解码</button>' +
        "</div>" +
        '<div class="field">' +
          '<label class="sr-only" for="tl-url-in">URL 输入</label>' +
          '<textarea class="textarea tl-ta" id="tl-url-in" spellcheck="false" placeholder="输入需要编码的文本或参数值…"></textarea>' +
        "</div>" +
        '<div class="tl-out-head">' +
          '<span class="tl-meta" id="tl-url-meta">编码结果会显示在这里</span>' +
          '<button type="button" class="btn xs ghost" data-copy="tl-url-out">' + ui.icon("copy") + "复制结果</button>" +
        "</div>" +
        '<div class="tl-err" id="tl-url-err" hidden></div>' +
        '<pre class="tl-out" id="tl-url-out" aria-live="polite"></pre>' +
      "</div>" +
    "</article>";
  }

  function colorCardHtml() {
    return '<article class="card tl-card" aria-labelledby="tl-color-title">' +
      '<div class="card-head"><h3 id="tl-color-title">' + ui.icon("palette") + ' 颜色工具</h3>' +
        '<div class="spacer"></div><span class="tag">COLOR</span></div>' +
      '<div class="card-body tl-body">' +
        '<p class="tl-desc">HEX / RGB / HSL 互转，并计算 WCAG 对比度与 AA / AAA 等级。</p>' +
        '<div class="tl-color-swatch" id="tl-color-swatch">#7C8CFF</div>' +
        '<div class="tl-color-row">' +
          '<label class="sr-only" for="tl-color-picker">选择颜色</label>' +
          '<input type="color" class="tl-color-input" id="tl-color-picker" value="#7c8cff">' +
          '<label class="sr-only" for="tl-color-hex">HEX 色值</label>' +
          '<input class="input" id="tl-color-hex" type="text" value="#7C8CFF" spellcheck="false" autocomplete="off" maxlength="7" placeholder="#7C8CFF">' +
        "</div>" +
        '<div class="tl-kv">' +
          kvRow("HEX", "tl-color-hex-out") +
          kvRow("RGB", "tl-color-rgb-out") +
          kvRow("HSL", "tl-color-hsl-out") +
        "</div>" +
        '<div class="tl-contrast">' +
          '<div class="tl-contrast-item">' +
            '<span class="tl-dot" style="background:#ffffff" aria-hidden="true"></span>' +
            '<div class="tl-contrast-info"><span>白色背景</span><b id="tl-color-cw">—</b></div>' +
            '<span id="tl-color-cw-badge"></span>' +
          "</div>" +
          '<div class="tl-contrast-item">' +
            '<span class="tl-dot" style="background:#0b0f17" aria-hidden="true"></span>' +
            '<div class="tl-contrast-info"><span>深色背景</span><b id="tl-color-cb">—</b></div>' +
            '<span id="tl-color-cb-badge"></span>' +
          "</div>" +
        "</div>" +
        '<p class="tl-hint">对比度按 WCAG 相对亮度计算：常规文本 AA ≥ 4.5:1，AAA ≥ 7:1。</p>' +
      "</div>" +
    "</article>";
  }

  function jsonCardHtml() {
    return '<article class="card tl-card" aria-labelledby="tl-json-title">' +
      '<div class="card-head"><h3 id="tl-json-title">' + ui.icon("code") + ' JSON 格式化</h3>' +
        '<div class="spacer"></div><span class="tag">JSON</span></div>' +
      '<div class="card-body tl-body">' +
        '<p class="tl-desc">格式化、压缩与校验 JSON，报错信息直接定位到解析原因。</p>' +
        '<div class="field">' +
          '<label class="sr-only" for="tl-json-in">JSON 输入</label>' +
          '<textarea class="textarea tl-ta" id="tl-json-in" spellcheck="false" placeholder="粘贴或输入 JSON 文本…"></textarea>' +
        "</div>" +
        '<div class="tl-actions">' +
          '<button type="button" class="btn sm primary" id="tl-json-format">格式化</button>' +
          '<button type="button" class="btn sm" id="tl-json-minify">压缩</button>' +
          '<button type="button" class="btn sm" id="tl-json-validate">校验</button>' +
          '<button type="button" class="btn sm ghost" data-copy="tl-json-out">' + ui.icon("copy") + "复制结果</button>" +
        "</div>" +
        '<div class="tl-meta" id="tl-json-meta">等待输入</div>' +
        '<div class="tl-err" id="tl-json-err" hidden></div>' +
        '<pre class="tl-out tl-json-out" id="tl-json-out" aria-live="polite"></pre>' +
      "</div>" +
    "</article>";
  }

  function textCardHtml() {
    return '<article class="card tl-card" aria-labelledby="tl-text-title">' +
      '<div class="card-head"><h3 id="tl-text-title">' + ui.icon("file-text") + ' 文本处理</h3>' +
        '<div class="spacer"></div><span class="tag">TEXT</span></div>' +
      '<div class="card-body tl-body">' +
        '<p class="tl-desc">实时统计字符、中文、单词与行数，并提供常用文本清洗操作。</p>' +
        '<div class="field">' +
          '<label class="sr-only" for="tl-text-in">文本输入</label>' +
          '<textarea class="textarea tl-ta" id="tl-text-in" spellcheck="false" placeholder="粘贴或输入文本，统计会实时更新…"></textarea>' +
        "</div>" +
        '<div class="tl-stats">' +
          statBox("字符数", "tl-text-chars") +
          statBox("中文字数", "tl-text-chinese") +
          statBox("单词数", "tl-text-words") +
          statBox("行数", "tl-text-lines") +
        "</div>" +
        '<div class="tl-actions">' +
          '<button type="button" class="btn sm" data-text-act="upper">全部大写</button>' +
          '<button type="button" class="btn sm" data-text-act="lower">全部小写</button>' +
          '<button type="button" class="btn sm" data-text-act="trimlines">去空行</button>' +
          '<button type="button" class="btn sm" data-text-act="trim">去首尾空格</button>' +
          '<button type="button" class="btn sm" data-text-act="reverse">反转</button>' +
          '<button type="button" class="btn sm ghost" data-copy="tl-text-in">' + ui.icon("copy") + "复制文本</button>" +
        "</div>" +
        '<p class="tl-hint">大小写转换仅影响拉丁字母；反转按 Unicode 字符处理。</p>' +
      "</div>" +
    "</article>";
  }

  /* ------------------------------ 复制按钮 ------------------------------ */
  function bindCopies(root) {
    ui.$$("[data-copy]", root).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = document.getElementById(btn.getAttribute("data-copy"));
        if (!target) return;
        var value = target.tagName === "INPUT" || target.tagName === "TEXTAREA"
          ? target.value : target.textContent;
        value = String(value == null ? "" : value).trim();
        if (!value || value === "—") {
          ui.toast("暂无可复制内容", "warn");
          return;
        }
        ui.copy(value, "已复制");
      });
    });
  }

  /* ------------------------------ 1. 时间戳 ------------------------------ */
  function bindTimestamp(view) {
    var input = ui.$("#tl-ts-input", view);
    var dt = ui.$("#tl-ts-dt", view);
    var unit = ui.$("#tl-ts-unit", view);

    function clearOut() {
      ["tl-ts-local", "tl-ts-utc", "tl-ts-iso", "tl-ts-week"].forEach(function (id) { setText(id, "—"); });
    }

    function runTs() {
      var raw = String(input.value || "").trim();
      unit.classList.remove("text-danger");
      if (!raw) {
        clearOut();
        unit.textContent = "等待输入，将自动识别单位";
        return;
      }
      if (!/^-?\d+$/.test(raw)) {
        clearOut();
        unit.textContent = "请输入纯数字的秒或毫秒时间戳";
        unit.classList.add("text-danger");
        return;
      }
      var digits = raw.replace("-", "").length;
      var n = Number(raw);
      if (!isFinite(n)) {
        clearOut();
        unit.textContent = "数值超出可处理范围";
        unit.classList.add("text-danger");
        return;
      }
      var isMs = digits >= 13;
      var d = new Date(isMs ? n : n * 1000);
      if (isNaN(d.getTime())) {
        clearOut();
        unit.textContent = "时间戳超出可表示的日期范围";
        unit.classList.add("text-danger");
        return;
      }
      unit.textContent = "已识别为" + (isMs ? "毫秒" : "秒") + "级时间戳（" + digits + " 位）";
      setText("tl-ts-local", fmtLocal(d));
      setText("tl-ts-utc", fmtUtc(d));
      setText("tl-ts-iso", d.toISOString());
      setText("tl-ts-week", weekdayCN(d));
    }

    function runDt() {
      var raw = String(dt.value || "");
      if (!raw) {
        setText("tl-ts-sec", "—");
        setText("tl-ts-ms", "—");
        return;
      }
      var d = new Date(raw);
      if (isNaN(d.getTime())) {
        setText("tl-ts-sec", "—");
        setText("tl-ts-ms", "—");
        return;
      }
      var ms = d.getTime();
      setText("tl-ts-sec", String(Math.floor(ms / 1000)));
      setText("tl-ts-ms", String(ms));
    }

    input.addEventListener("input", runTs);
    dt.addEventListener("input", runDt);
    dt.addEventListener("change", runDt);

    var nowBtn = ui.$("#tl-ts-now", view);
    if (nowBtn) {
      nowBtn.addEventListener("click", function () {
        var now = new Date();
        input.value = String(now.getTime());
        dt.value = localValue(now);
        runTs();
        runDt();
        input.focus();
      });
    }

    /* 初始值：当前时间 */
    var init = new Date();
    input.value = String(init.getTime());
    dt.value = localValue(init);
    runTs();
    runDt();
  }

  /* ------------------------------ 2. Base64 ------------------------------ */
  function utf8ToBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var chunks = [];
    for (var i = 0; i < bytes.length; i++) chunks.push(String.fromCharCode(bytes[i]));
    return btoa(chunks.join(""));
  }

  function base64ToUtf8(raw) {
    var clean = String(raw || "").replace(/\s+/g, "");
    var bin = atob(clean);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }

  function bindBase64(view) {
    var input = ui.$("#tl-b64-in", view);
    var out = ui.$("#tl-b64-out", view);
    var meta = ui.$("#tl-b64-meta", view);
    var seg = ui.$("#tl-b64-seg", view);
    var mode = "encode";

    function run() {
      setErr("tl-b64-err", "");
      var raw = input.value;
      if (!raw) {
        out.textContent = "";
        meta.textContent = mode === "encode" ? "编码结果会显示在这里" : "解码结果会显示在这里";
        return;
      }
      try {
        var result = mode === "encode" ? utf8ToBase64(raw) : base64ToUtf8(raw);
        out.textContent = result;
        meta.textContent = (mode === "encode" ? "Base64 · " : "解码 · ") + result.length + " 字符";
      } catch (e) {
        out.textContent = "";
        meta.textContent = "处理失败";
        var msg;
        if (e && e.name === "InvalidCharacterError") {
          msg = "不是有效的 Base64 字符串，请检查是否包含非法字符。";
        } else if (e && e.name === "TypeError") {
          msg = "Base64 内容不是合法的 UTF-8 文本。";
        } else {
          msg = "处理失败：" + (e && e.message ? e.message : "未知错误");
        }
        setErr("tl-b64-err", msg);
      }
    }

    ui.$$("[data-b64-mode]", seg).forEach(function (btn) {
      btn.addEventListener("click", function () {
        mode = btn.getAttribute("data-b64-mode");
        ui.$$("[data-b64-mode]", seg).forEach(function (b) { b.classList.toggle("active", b === btn); });
        input.placeholder = mode === "encode" ? "输入要编码的文本…" : "粘贴 Base64 字符串…";
        run();
      });
    });
    input.addEventListener("input", run);
    run();
  }

  /* ------------------------------ 3. URL ------------------------------ */
  function bindUrl(view) {
    var input = ui.$("#tl-url-in", view);
    var out = ui.$("#tl-url-out", view);
    var meta = ui.$("#tl-url-meta", view);
    var seg = ui.$("#tl-url-seg", view);
    var mode = "encode";

    function run() {
      setErr("tl-url-err", "");
      var raw = input.value;
      if (!raw) {
        out.textContent = "";
        meta.textContent = mode === "encode" ? "编码结果会显示在这里" : "解码结果会显示在这里";
        return;
      }
      try {
        var result = mode === "encode" ? encodeURIComponent(raw) : decodeURIComponent(raw);
        out.textContent = result;
        meta.textContent = (mode === "encode" ? "URL 编码 · " : "URL 解码 · ") + result.length + " 字符";
      } catch (e) {
        out.textContent = "";
        meta.textContent = "处理失败";
        setErr("tl-url-err", mode === "encode"
          ? "编码失败：文本包含无法编码的字符。"
          : "解码失败：不是合法的 URI 编码字符串，请检查 % 转义序列。");
      }
    }

    ui.$$("[data-url-mode]", seg).forEach(function (btn) {
      btn.addEventListener("click", function () {
        mode = btn.getAttribute("data-url-mode");
        ui.$$("[data-url-mode]", seg).forEach(function (b) { b.classList.toggle("active", b === btn); });
        input.placeholder = mode === "encode" ? "输入需要编码的文本或参数值…" : "粘贴需要解码的 URL 编码文本…";
        run();
      });
    });
    input.addEventListener("input", run);
    run();
  }

  /* ------------------------------ 4. 颜色 ------------------------------ */
  function hexToRgb(hex) {
    var v = String(hex || "").replace("#", "");
    if (v.length === 3) {
      v = v.charAt(0) + v.charAt(0) + v.charAt(1) + v.charAt(1) + v.charAt(2) + v.charAt(2);
    }
    var n = parseInt(v, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function normalizeHex(value) {
    var v = String(value || "").trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(v)) {
      v = v.charAt(0) + v.charAt(0) + v.charAt(1) + v.charAt(1) + v.charAt(2) + v.charAt(2);
    }
    if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
    return "#" + v.toLowerCase();
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b);
    var min = Math.min(r, g, b);
    var h = 0;
    var s = 0;
    var l = (max + min) / 2;
    var d = max - min;
    if (d) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function relLuminance(r, g, b) {
    function channel(c) {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  }

  function wcagBadge(ratio) {
    if (ratio >= 7) return '<span class="badge ok">AAA</span>';
    if (ratio >= 4.5) return '<span class="badge info">AA</span>';
    if (ratio >= 3) return '<span class="badge warn">AA 大字</span>';
    return '<span class="badge danger">不达标</span>';
  }

  function bindColor(view) {
    var picker = ui.$("#tl-color-picker", view);
    var hexInput = ui.$("#tl-color-hex", view);
    var swatch = ui.$("#tl-color-swatch", view);

    function render(hex) {
      var rgb = hexToRgb(hex);
      var lum = relLuminance(rgb.r, rgb.g, rgb.b);
      var cw = 1.05 / (lum + 0.05);
      var cb = (lum + 0.05) / 0.05;
      var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

      picker.value = hex;
      swatch.style.background = hex;
      swatch.textContent = hex.toUpperCase();
      swatch.style.color = cb > cw ? "#0b0f17" : "#ffffff";
      setText("tl-color-hex-out", hex.toUpperCase());
      setText("tl-color-rgb-out", "rgb(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ")");
      setText("tl-color-hsl-out", "hsl(" + hsl.h + ", " + hsl.s + "%, " + hsl.l + "%)");
      setText("tl-color-cw", cw.toFixed(2) + ":1");
      setText("tl-color-cb", cb.toFixed(2) + ":1");
      var cwBadge = document.getElementById("tl-color-cw-badge");
      if (cwBadge) cwBadge.innerHTML = wcagBadge(cw);
      var cbBadge = document.getElementById("tl-color-cb-badge");
      if (cbBadge) cbBadge.innerHTML = wcagBadge(cb);
    }

    picker.addEventListener("input", function () {
      var hex = normalizeHex(picker.value);
      if (!hex) return;
      hexInput.value = hex.toUpperCase();
      hexInput.classList.remove("invalid");
      render(hex);
    });

    hexInput.addEventListener("input", function () {
      var hex = normalizeHex(hexInput.value);
      if (!hex) {
        hexInput.classList.add("invalid");
        return;
      }
      hexInput.classList.remove("invalid");
      render(hex);
    });

    hexInput.addEventListener("blur", function () {
      var hex = normalizeHex(hexInput.value) || "#7c8cff";
      hexInput.value = hex.toUpperCase();
      hexInput.classList.remove("invalid");
      render(hex);
    });

    render("#7c8cff");
  }

  /* ------------------------------ 5. JSON ------------------------------ */
  function countKeys(value) {
    if (Array.isArray(value)) {
      return value.reduce(function (sum, item) { return sum + countKeys(item); }, 0);
    }
    if (value && typeof value === "object") {
      return Object.keys(value).reduce(function (sum, key) {
        return sum + 1 + countKeys(value[key]);
      }, 0);
    }
    return 0;
  }

  function bindJson(view) {
    var input = ui.$("#tl-json-in", view);
    var out = ui.$("#tl-json-out", view);
    var meta = ui.$("#tl-json-meta", view);
    var timer = null;

    function parseInput() {
      try {
        return { ok: true, value: JSON.parse(input.value) };
      } catch (e) {
        return { ok: false, error: e };
      }
    }

    function fail(error) {
      out.textContent = "";
      meta.textContent = "解析失败";
      setErr("tl-json-err", "解析失败：" + (error && error.message ? error.message : String(error)));
    }

    function succeed(value, text, label) {
      setErr("tl-json-err", "");
      out.textContent = text;
      meta.textContent = label;
    }

    function requireInput() {
      if (String(input.value || "").trim()) return true;
      out.textContent = "";
      meta.textContent = "等待输入";
      setErr("tl-json-err", "");
      return false;
    }

    function doFormat() {
      if (!requireInput()) return;
      var res = parseInput();
      if (!res.ok) { fail(res.error); return; }
      var text = JSON.stringify(res.value, null, 2);
      succeed(res.value, text, "有效 JSON · " + countKeys(res.value) + " 个键 · 格式化后 " + text.length + " 字符");
    }

    function doMinify() {
      if (!requireInput()) return;
      var res = parseInput();
      if (!res.ok) { fail(res.error); return; }
      var text = JSON.stringify(res.value);
      succeed(res.value, text, "有效 JSON · " + countKeys(res.value) + " 个键 · 压缩后 " + text.length + " 字符");
    }

    function doValidate() {
      if (!requireInput()) return;
      var res = parseInput();
      if (!res.ok) { fail(res.error); return; }
      var text = JSON.stringify(res.value, null, 2);
      succeed(res.value, text, "JSON 有效 · 共 " + countKeys(res.value) + " 个键");
    }

    var formatBtn = ui.$("#tl-json-format", view);
    if (formatBtn) formatBtn.addEventListener("click", doFormat);
    var minifyBtn = ui.$("#tl-json-minify", view);
    if (minifyBtn) minifyBtn.addEventListener("click", doMinify);
    var validateBtn = ui.$("#tl-json-validate", view);
    if (validateBtn) validateBtn.addEventListener("click", doValidate);

    input.addEventListener("input", function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        if (!String(input.value || "").trim()) {
          meta.textContent = "等待输入";
          return;
        }
        var res = parseInput();
        meta.textContent = res.ok
          ? "JSON 有效 · 共 " + countKeys(res.value) + " 个键"
          : "JSON 格式有误";
      }, 400);
    });
  }

  /* ------------------------------ 6. 文本处理 ------------------------------ */
  function bindText(view) {
    var ta = ui.$("#tl-text-in", view);

    function stats() {
      var text = ta.value;
      var chinese = (text.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length;
      var words = text.trim() ? text.trim().split(/\s+/).length : 0;
      var lines = text.length ? text.split(/\r\n|\r|\n/).length : 0;
      setText("tl-text-chars", String(text.length));
      setText("tl-text-chinese", String(chinese));
      setText("tl-text-words", String(words));
      setText("tl-text-lines", String(lines));
    }

    function apply(kind) {
      var text = ta.value;
      if (kind === "upper") ta.value = text.toUpperCase();
      else if (kind === "lower") ta.value = text.toLowerCase();
      else if (kind === "trimlines") {
        ta.value = text.split(/\r\n|\r|\n/).filter(function (line) { return line.trim() !== ""; }).join("\n");
      } else if (kind === "trim") ta.value = text.trim();
      else if (kind === "reverse") ta.value = Array.from(text).reverse().join("");
      stats();
      ta.focus();
    }

    ui.$$("[data-text-act]", view).forEach(function (btn) {
      btn.addEventListener("click", function () { apply(btn.getAttribute("data-text-act")); });
    });
    ta.addEventListener("input", stats);
    stats();
  }

  /* ------------------------------ 渲染入口 ------------------------------ */
  function render(view) {
    view.innerHTML = '<div class="page">' + headHtml() +
      '<div class="callout">' + ui.icon("info") +
        "<div>所有计算均在浏览器本地完成，输入内容不会上传；刷新页面后自动清空。</div>" +
      "</div>" +
      '<div class="tl-grid">' +
        tsCardHtml() +
        b64CardHtml() +
        urlCardHtml() +
        colorCardHtml() +
        jsonCardHtml() +
        textCardHtml() +
      "</div>" +
    "</div>";

    bindCopies(view);
    bindTimestamp(view);
    bindBase64(view);
    bindUrl(view);
    bindColor(view);
    bindJson(view);
    bindText(view);
  }

  WS.router.register("tools", {
    title: "工具箱",
    icon: "wrench",
    group: "工具",
    desc: "时间戳、编码、色彩与文本校验小工具",
    render: render
  });
})();
