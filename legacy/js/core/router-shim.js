/* ============================================================================
 * router-shim.js —— 旧版模块 ↔ Vue Router 的桥
 *
 * 旧版 14 个页面模块（js/modules/*.js）都会调用 WS.router.register(...) 注册，
 * 并在交互后调用 WS.router.render()/refresh()/go()/current()。
 * Vue 负责真正的路由与渲染，所以这里只提供最小兼容层：
 *   - register()        收集模块与路由元信息
 *   - render(refresh)   通知当前挂载的 LegacyView 重新渲染（Vue 侧订阅）
 *   - go(id)            转发给 Vue Router
 *   - current()         由 Vue Router 同步进来
 *   - lastRenderedAt()  供 engineering.js 判断“是否已经重绘”
 *   - query()           当前路由的 query 对象
 * ==========================================================================*/
(function () {
  "use strict";

  var WS = window.WS = window.WS || {};

  var modules = {};        // id -> { title, icon, group, desc, render, mount }
  var ROUTES = [];         // [{ id, title, icon, group, desc }]
  var routeMap = {};
  var rerenders = [];      // LegacyView 注册的重绘函数
  var changeListeners = [];
  var navigator = null;    // 由 Vue 注入：function go(id)
  var currentId = "";
  var currentQuery = {};
  var lastAt = 0;

  function register(id, mod) {
    if (!id || !mod) return;
    modules[id] = mod;
    var meta = {
      id: id,
      title: mod.title || id,
      icon: mod.icon || "grid",
      group: mod.group || "其他",
      desc: mod.desc || ""
    };
    if (!routeMap[id]) {
      ROUTES.push(meta);
      routeMap[id] = meta;
    } else {
      Object.assign(routeMap[id], meta);
    }
  }

  function render(force) {
    for (var i = 0; i < rerenders.length; i++) {
      try { rerenders[i](force !== false); } catch (e) { /* 单个视图异常不影响其它 */ }
    }
    if (force) lastAt = Date.now();
  }

  function refresh() { render(false); }

  function go(id, opts) {
    if (navigator) return navigator(id, opts);
    try { location.hash = "#/" + id; } catch (e) { /* ignore */ }
  }

  function current() { return currentId; }
  function lastRenderedAt() { return lastAt; }
  function query() { return currentQuery; }

  function onChange(fn) {
    if (typeof fn === "function") changeListeners.push(fn);
    return function () {
      var i = changeListeners.indexOf(fn);
      if (i >= 0) changeListeners.splice(i, 1);
    };
  }

  function onRerender(fn) {
    if (typeof fn === "function") rerenders.push(fn);
    return function () {
      var i = rerenders.indexOf(fn);
      if (i >= 0) rerenders.splice(i, 1);
    };
  }

  function setCurrent(id, q) {
    currentId = id || "";
    currentQuery = q || {};
    for (var i = 0; i < changeListeners.length; i++) {
      try { changeListeners[i](currentId); } catch (e) { /* ignore */ }
    }
  }

  function setNavigator(fn) { navigator = fn || null; }

  function setRenderedAt(t) { lastAt = t || Date.now(); }

  function init() { /* Vue Router 接管，无需初始化 */ }

  WS.router = {
    ROUTES: ROUTES,
    routeMap: routeMap,
    modules: modules,
    register: register,
    render: render,
    refresh: refresh,
    go: go,
    current: current,
    lastRenderedAt: lastRenderedAt,
    query: query,
    onChange: onChange,
    onRerender: onRerender,
    setCurrent: setCurrent,
    setNavigator: setNavigator,
    setRenderedAt: setRenderedAt,
    init: init
  };
})();
